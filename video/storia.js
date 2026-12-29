/**
 * Storia video di Instagram e Facebook (1080x1920, 12 s) dai testi del carosello: monta il video con ffmpeg.
 * Gira nel workflow .github/workflows/storia-video.yml (avviato da K-Hub con repository_dispatch) e in locale per le prove.
 *
 * Uso: node video/storia.js dati.json cartella-lavoro uscita.mp4 [reel]
 * Con "reel" monta il reel (26 s, costruisciReel) dagli stessi dati piu punti, chiusuraTitolo e chiusuraTesto del carosello.
 * Struttura (13 s): foto in movimento, logo e testi che entrano, pulsante LEGGI SU KORE77.COM; dal secondo 9,6 il cuore di KORE77 che batte.
 * dati.json: { occhiello, titolo, sottotitolo, modello: notte|avorio|editoriale, movimento: 0-4, musica: nome file in video/musica (facoltativo),
 *              foto: percorso locale della foto, logo e cuore: percorsi locali dei loghi, fontTitolo, fontTesto, spessore: 0 (font statici) o 3 (font variabili in locale) }
 *              scene (facoltative, solo reel, regia di Claude): 3 scene { file, x, y, zoom, movimento, titolo, testo } al posto dei 3 punti
 * Nessun dato riservato: testi e foto sono gli stessi pubblicati sul sito.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const W = 1080, H = 1920, DUR = 13, FPS = 30, N = DUR * FPS;
// Finale: i contenuti sfumano nel colore del finale (avorio, anche nel tema notte) e compare il cuore di KORE77 con due battiti (tum-tum), poi dissolvenza.
const FINE = 9.6, CUORE = 10.0, BATTITI = [10.7, 11.7], CUORE_W = 300;
const MOVIMENTI = ['zoomDentro', 'zoomFuori', 'versoDestra', 'versoSinistra', 'diagonale'];

const TEMI = {
  notte:      { fondo: '0F172A', titolo: 'F8FAFC', testo: 'A9B6C8', accento: 'C9A962', linea: 'B5850D', bottone: 'B5850D', bottoneTesto: '0F172A', url: 'B5850D', finale: 'F6EEDD' },
  avorio:     { fondo: 'F6EEDD', titolo: '3A4A54', testo: '4F5F69', accento: '7A5A15', linea: 'C9A962', bottone: 'C9A962', bottoneTesto: '1F2A30', url: '7A5A15' },
  editoriale: { fondo: 'F6EEDD', titolo: '0F172A', testo: '4F5F69', accento: '7A5A15', linea: 'B5850D', bottone: '0F172A', bottoneTesto: 'F6EEDD', url: '7A5A15' }
};

/** A capo per parole con una stima della larghezza dei caratteri (em medio), come _igRighe_ in K-Hub. */
// Post del profilo LinkedIn personale (id profilo-...): nessun articolo sul sito, niente link in bio ne inviti a leggere.
const profilo = dati => /^profilo-/.test(String((dati && dati.id) || ''));
// Indirizzo sotto il pulsante: per i post del profilo nessuno (decisione di Dino del 2026-12-21: SEGUI KORE77 e basta, niente dominio)
const urlFinale = dati => profilo(dati) ? '' : 'KORE77.COM/INSIGHTS';

function aCapo(testo, larghezza, pt, em) {
  const max = Math.max(1, Math.floor(larghezza / (pt * em))), righe = [];
  String(testo || '').split(/\s+/).filter(Boolean).forEach(p => {
    const ultima = righe.length ? righe[righe.length - 1] : null;
    if (ultima !== null && (ultima + ' ' + p).length <= max) righe[righe.length - 1] = ultima + ' ' + p;
    else righe.push(p);
  });
  return righe;
}
/** Corpo piu grande (da max a min) con cui il testo sta in maxRighe; altrimenti il minimo, tagliato a maxRighe. */
function adatta(testo, larghezza, max, min, em, maxRighe) {
  for (let pt = max; pt >= min; pt -= 2) {
    const r = aCapo(testo, larghezza, pt, em);
    if (r.length <= maxRighe) return { pt, righe: r };
  }
  return { pt: min, righe: aCapo(testo, larghezza, min, em).slice(0, maxRighe) };
}

/** Movimento della foto: zoompan su una copia ingrandita 3 volte, cosi gli spostamenti cadono su frazioni di pixel e non scattano. */
function movimento(n, pw, ph, nf) {
  nf = nf || N;
  const p = `(on/${nf - 1})`, e = `(0.5*${p}+0.25*(1-cos(PI*${p})))`;   // metà lineare e metà sinusoidale: parte e finisce morbido senza fermarsi
  const centro = { x: "'(iw-iw/zoom)/2'", y: "'(ih-ih/zoom)/2'" };
  const m = [
    { z: `'1+0.14*${e}'`, ...centro },
    { z: `'1.14-0.14*${e}'`, ...centro },
    { z: `'1.16+0.02*${e}'`, x: `'(iw-iw/zoom)*${e}'`, y: centro.y },
    { z: `'1.16+0.02*${e}'`, x: `'(iw-iw/zoom)*(1-${e})'`, y: centro.y },
    { z: `'1.04+0.12*${e}'`, x: `'(iw-iw/zoom)*(0.15+0.7*${e})'`, y: `'(ih-ih/zoom)*(0.2+0.6*${e})'` }
  ][((n % 5) + 5) % 5];
  return `crop=w='min(iw,ih*${pw}/${ph})':h='min(ih,iw*${ph}/${pw})',scale=${pw * 3}:${ph * 3}:flags=lanczos,` +
         `zoompan=z=${m.z}:x=${m.x}:y=${m.y}:d=${nf}:s=${pw}x${ph}:fps=${FPS}`;
}

/** Entrata di un testo: dissolvenza e piccola salita (o scorrimento da sinistra nell editoriale). */
function entra(t0, d, dy) {
  return { alpha: `'if(lt(t,${t0}),0,min(1,(t-${t0})/${d}))'`, off: `max(0,${dy}*(1-(t-${t0})/${d}))` };
}

function costruisci(dati, lavoro) {
  const T = TEMI[dati.modello] || TEMI.notte, ed = dati.modello === 'editoriale';
  const sp = Number(dati.spessore) || 0;
  const M = 80, L = W - 2 * M;
  // Foto: notte e avorio a tutta larghezza in alto; editoriale incorniciata con i margini, testi allineati a sinistra.
  const foto = ed ? { x: M, y: 170, w: L, h: 700 } : { x: 0, y: 0, w: W, h: 820 };
  const lineaY = foto.y + foto.h - (ed ? 0 : 4);
  const logoY = foto.y + foto.h + (ed ? 60 : 80), logoW = ed ? 360 : 420;
  let y = logoY + Math.round(logoW * 324 / 1173) + (ed ? 50 : 60);

  const tit = adatta(String(dati.titolo || '').toUpperCase(), L, 64, 48, 0.70, 3);
  const sot = adatta(dati.sottotitolo || '', L, 34, 30, 0.53, 3);
  const file = (nome, testo) => { fs.writeFileSync(path.join(lavoro, nome), testo, 'utf8'); return nome; };
  const x = ed ? `${M}` : '(w-text_w)/2';
  const dt = (opz) => `drawtext=fontfile=${opz.font}:textfile=${opz.file}:expansion=none:fontcolor=0x${opz.colore}:fontsize=${opz.pt}` +
    (opz.bordo ? `:borderw=${opz.bordo}:bordercolor=0x${opz.colore}` : '') + `:x=${opz.x || x}:y=${opz.y}` +
    (opz.alpha ? `:alpha=${opz.alpha}` : '') + (opz.da !== undefined ? `:enable='gte(t,${opz.da})'` : '');

  const f = [];
  f.push(`color=c=0x${T.fondo}:s=${W}x${H}:d=${DUR}:r=${FPS}[bg]`);
  f.push(`[0:v]${movimento(Number(dati.movimento) || 0, foto.w, foto.h)},format=rgba,fade=t=in:st=0:d=0.8:alpha=1[ph]`);
  f.push(`[bg][ph]overlay=${foto.x}:${foto.y}:shortest=1[a]`);
  const box = ed
    ? `[a]drawbox=x=${M}:y=${lineaY}:w=${L}:h=6:color=0x${T.linea}@1:t=fill:enable='gte(t,0.6)'[a2]`
    : `[a]drawbox=x=0:y=${lineaY}:w=${W}:h=6:color=0x${T.linea}@1:t=fill:enable='gte(t,0.6)'[a2]`;
  f.push(box);
  f.push(`[1:v]scale=${logoW}:-1,format=rgba,fade=t=in:st=0.6:d=0.8:alpha=1[lg]`);
  f.push(`[a2][lg]overlay=${ed ? M : '(W-w)/2'}:'${logoY}+max(0,30*(1-(t-0.6)/0.8))'[b]`);

  const testi = [];
  const occ = entra(1.2, 0.5, 25);
  testi.push(dt({ font: 'f-titolo.ttf', file: file('occ.txt', String(dati.occhiello || '').toUpperCase()), colore: T.accento, pt: 32, bordo: sp ? 1 : 0, y: `'${y}+${occ.off}'`, alpha: occ.alpha }));
  y += 70;
  const ht = Math.round(tit.pt * 1.25);
  tit.righe.forEach((r, i) => {
    const a = entra(1.6 + 0.3 * i, 0.6, 40);
    testi.push(dt({ font: 'f-titolo.ttf', file: file(`t${i}.txt`, r), colore: T.titolo, pt: tit.pt, bordo: sp, y: `'${y + i * ht}+${a.off}'`, alpha: a.alpha }));
  });
  y += tit.righe.length * ht + 30;
  const hs = Math.round(sot.pt * 1.42);
  sot.righe.forEach((r, i) => {
    const a = entra(3.0 + 0.3 * i, 0.7, 0);
    testi.push(dt({ font: 'f-testo.ttf', file: file(`s${i}.txt`, r), colore: T.testo, pt: sot.pt, bordo: sp ? 1 : 0, y: `${y + i * hs}`, alpha: a.alpha }));
  });
  // Pulsante e indirizzo in basso, sopra la zona coperta dalla risposta di Instagram (circa 250 px).
  const btnY = 1590, bw = 640, bx = ed ? M : (W - bw) / 2;
  testi.push(`drawbox=x=${bx}:y=${btnY}:w=${bw}:h=96:color=0x${T.bottone}@1:t=fill:enable='gte(t,5.2)'`);
  testi.push(dt({ font: 'f-titolo.ttf', file: file('btn.txt', profilo(dati) ? 'SEGUI KORE77' : 'LEGGI SU KORE77.COM'), colore: T.bottoneTesto, pt: 34, bordo: sp ? 2 : 0, x: `${bx}+(${bw}-text_w)/2`, y: `${btnY + 30}`, da: 5.2 }));
  const u = entra(5.8, 0.6, 0);
  if (urlFinale(dati)) testi.push(dt({ font: 'f-titolo.ttf', file: file('url.txt', urlFinale(dati)), colore: T.url, pt: 28, bordo: sp ? 1 : 0, x: ed ? `${M}` : '(w-text_w)/2', y: `${btnY + 130}`, alpha: u.alpha }));
  f.push(`[b]${testi.join(',')}[c]`);
  // Finale: velo del colore del finale sopra tutto, poi il cuore al centro che batte (scala per fotogramma) e dissolvenza nello stesso colore.
  // Nel tema notte il finale è avorio: sul blu la metà scura del cuore si perderebbe, e il logo non si ricolora né si mette su un disco.
  const fin = T.finale || T.fondo;
  f.push(`color=c=0x${fin}:s=${W}x${H}:d=${DUR}:r=${FPS},format=rgba,fade=t=in:st=${FINE}:d=0.6:alpha=1[velo]`);
  f.push(`[c][velo]overlay=0:0[d]`);
  const battito = BATTITI.map(a => `0.13*exp(-pow((t-${a})/0.07,2))+0.08*exp(-pow((t-${a + 0.26})/0.07,2))`).join('+');
  f.push(`[2:v]scale=${CUORE_W * 2}:-1:flags=lanczos[cu1]`);
  f.push(`[cu1]format=rgba,scale=w='trunc(${CUORE_W}*(1+${battito})/2)*2':h=-2:eval=frame:flags=bicubic,fade=t=in:st=${CUORE}:d=0.5:alpha=1[cu]`);
  f.push(`[d][cu]overlay=x='(W-w)/2':y='(H-h)/2-40':enable='gte(t,${CUORE})'[e]`);
  f.push(`[e]fade=t=out:st=${DUR - 0.6}:d=0.6:color=0x${fin},format=yuv420p[v]`);
  return f.join(';\n');
}

/* ---------------- reel (2026-12-08) ---------------- */
// Reel di Instagram e Facebook (1080x1920, 26 s) dagli stessi testi del carosello, senza costi di Claude: copertina con la foto in
// movimento e il titolo (l aggancio dei primi secondi), i 3 punti chiave uno alla volta con il numero, la chiusura con LEGGI SU KORE77.COM
// e l indirizzo, poi il cuore di KORE77 che batte come nella storia. Zona sicura dei reel: niente testi o foto sopra i 315 px (il feed di Facebook
// ritaglia il 9:16 in 4:5: FEED in video/hf-reel.js), sotto i 1480 px (didascalia, audio e profilo) e oltre i 960 px a destra (pulsanti Mi piace, commenti, condivisioni).
const R = { COP: 5.6, PUNTO: 4.5, CHIUSURA: 3.4, ALTO: 315, ZONA: 425, BASSO: 1480, SX: 72, DX: 960 };
R.P0 = R.COP; R.C0 = R.P0 + 3 * R.PUNTO; R.FINE = R.C0 + R.CHIUSURA; R.CUORE = R.FINE + 0.4;
R.BATTITI = [R.FINE + 1.1, R.FINE + 2.1]; R.DUR = Math.round((R.FINE + 3.4) * 10) / 10;
const r2 = x => Math.round(x * 100) / 100;

/** Finestra di un testo: entra da a (dissolvenza e piccola salita di dy px) ed esce sfumando entro b. */
function finestra(a, b, dy) {
  const fi = 0.35, fo = 0.3, A = r2(a), B = r2(b);
  return { alpha: `'if(lt(t,${A}),0,if(lt(t,${r2(A + fi)}),(t-${A})/${fi},if(lt(t,${r2(B - fo)}),1,max(0,(${B}-t)/${fo}))))'`,
           off: `max(0,${dy || 0}*(1-(t-${A})/${fi}))`, en: `'between(t,${A},${B})'` };
}

/**
 * Inquadratura e movimento di una foto del racconto per immagini, da a a b secondi, in un riquadro w x h.
 * s: { x, y } punto da inquadrare (0-1 della foto), zoom (1-2,5: quanto stringere sul punto), movimento: avvicina | allontana | scorri.
 * La foto passa prima a 3 volte il riquadro (gli spostamenti cadono su frazioni di pixel e non scattano), poi zoompan per fotogramma.
 */
function inquadra(s, w, h, a, b) {
  const cl = (v, m, M, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(m, Math.min(M, v)) : d; };
  const fx = cl(s.x, 0, 1, 0.5), fy = cl(s.y, 0, 1, 0.5), z = cl(s.zoom, 1, 2.5, 1.4), mv = s.movimento;
  const p = `min(1,max(0,(it-${a})/${r2(b - a)}))`, e = `(0.5-0.5*cos(PI*${p}))`;
  const zz = mv === 'allontana' ? `${z}-(${r2(z - 1)})*${e}` : mv === 'scorri' ? `${z}` : `1+(${r2(z - 1)})*${e}`;
  const cx = mv === 'scorri' ? `(${r2(Math.max(0, fx - 0.12))}+0.24*${e})` : `${fx}`;
  return `scale=${w * 3}:${h * 3}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w * 3}:${h * 3},` +
    `zoompan=z='${zz}':x='max(0,min(iw-iw/zoom,iw*${cx}-iw/zoom/2))':y='max(0,min(ih-ih/zoom,ih*${fy}-ih/zoom/2))':d=1:s=${w}x${h}:fps=${FPS}`;
}

function costruisciReel(dati, lavoro) {
  const T = TEMI[dati.modello] || TEMI.notte, ed = dati.modello === 'editoriale';
  const sp = Number(dati.spessore) || 0, NR = Math.round(R.DUR * FPS), L = R.DX - R.SX;
  // racconto per immagini (regia di Claude, dati.scene): le 3 scene prendono il posto dei 3 punti, ognuna con la sua foto
  const scene = Array.isArray(dati.scene) && dati.scene.length === 3 ? dati.scene : null;
  const punti = scene || (Array.isArray(dati.punti) ? dati.punti : []).filter(p => p && p.titolo).slice(0, 3);
  if (punti.length !== 3) throw new Error('per il reel servono i 3 punti del carosello');
  const file = (nome, testo) => { fs.writeFileSync(path.join(lavoro, nome), testo, 'utf8'); return nome; };
  const sinistra = `${R.SX}`, centro = `${R.SX}+(${L}-text_w)/2`, xt = ed ? sinistra : centro;
  const dt = (o) => `drawtext=fontfile=${o.font}:textfile=${o.file}:expansion=none:fontcolor=0x${o.colore}:fontsize=${o.pt}` +
    (o.bordo ? `:borderw=${o.bordo}:bordercolor=0x${o.colore}` : '') + `:x=${o.x}:y=${o.y}` + (o.alpha ? `:alpha=${o.alpha}` : '') + (o.en ? `:enable=${o.en}` : '');
  const f = [];
  f.push(`color=c=0x${T.fondo}:s=${W}x${H}:d=${R.DUR}:r=${FPS}[bg]`);

  // 1) copertina: foto in movimento (nell editoriale incorniciata sotto l intestazione), occhiello, titolo e sottotitolo. La foto prende lo spazio che i testi lasciano
  const tit = adatta(String(dati.titolo || '').toUpperCase(), L, 76, 46, 0.70, 4), ht = Math.round(tit.pt * 1.22), sot = adatta(dati.sottotitolo || '', L, 36, 28, 0.53, 3), hs = Math.round(sot.pt * 1.4);
  const spazio = 2 * Math.floor(Math.max(360, R.BASSO - R.ALTO - 70 - 72 - tit.righe.length * ht - 28 - sot.righe.length * hs) / 2);
  const foto = ed ? { x: R.SX, y: R.ALTO, w: L, h: Math.min(640, spazio) } : { x: 0, y: R.ALTO, w: W, h: Math.min(700, spazio) };
  f.push(`[0:v]${movimento(Number(dati.movimento) || 0, foto.w, foto.h, NR)},format=rgba,fade=t=in:st=0:d=0.5:alpha=1[ph]`);
  f.push(`[bg][ph]overlay=${foto.x}:${foto.y}:shortest=1[a]`);
  const lineaY = foto.y + foto.h - (ed ? 0 : 4);
  f.push(`[a]drawbox=x=${ed ? R.SX : 0}:y=${lineaY}:w=${ed ? L : W}:h=6:color=0x${T.linea}@1:t=fill[a2]`);
  const cop = [];
  let y = lineaY + 70;
  const occ = finestra(0.15, R.COP, 25);
  cop.push(dt({ font: 'f-titolo.ttf', file: file('r-occ.txt', String(dati.occhiello || '').toUpperCase() || 'KORE77 INSIGHTS'), colore: T.accento, pt: 34, bordo: sp ? 1 : 0, x: xt, y: `'${y}+${occ.off}'`, alpha: occ.alpha, en: occ.en }));
  y += 72;
  tit.righe.forEach((r, i) => {
    const a = finestra(0.35 + 0.25 * i, R.COP, 40);
    cop.push(dt({ font: 'f-titolo.ttf', file: file(`r-t${i}.txt`, r), colore: T.titolo, pt: tit.pt, bordo: sp, x: xt, y: `'${y + i * ht}+${a.off}'`, alpha: a.alpha, en: a.en }));
  });
  y += tit.righe.length * ht + 28;
  sot.righe.forEach((r, i) => {
    const a = finestra(1.5 + 0.25 * i, R.COP, 0);
    cop.push(dt({ font: 'f-testo.ttf', file: file(`r-s${i}.txt`, r), colore: T.testo, pt: sot.pt, bordo: sp ? 1 : 0, x: xt, y: `${y + i * hs}`, alpha: a.alpha, en: a.en }));
  });
  f.push(`[a2]${cop.join(',')}[b]`);

  // 2) velo del colore del tema sopra la copertina, logo piccolo in alto e i 3 punti uno alla volta (numero, titolo, testo)
  f.push(`color=c=0x${T.fondo}:s=${W}x${H}:d=${R.DUR}:r=${FPS},format=rgba,fade=t=in:st=${r2(R.COP - 0.35)}:d=0.35:alpha=1[velo1]`);
  f.push(`[b][velo1]overlay=0:0[c]`);
  const logoW = 300;
  f.push(`[1:v]scale=${logoW}:-1,format=rgba,fade=t=in:st=${R.COP}:d=0.5:alpha=1[lg]`);
  f.push(`[c][lg]overlay=x='${ed ? R.SX : `${R.SX}+(${L}-w)/2`}':y=${R.ALTO + 10}:enable='gte(t,${R.COP})'[d]`);
  const corpo = [];
  // blocchi centrati in verticale tra il logo e la zona della didascalia
  const centra = h => Math.round(R.ZONA + Math.max(0, (R.BASSO - R.ZONA - h) / 2));
  // racconto per immagini: ogni scena ha la sua foto in alto (inquadratura e movimento scelti da Claude), il testo sotto e il numero piu piccolo
  const gal = scene ? 3 : 0, FG = { x: R.SX, y: R.ZONA, w: L, h: 580 };
  if (gal) {
    let ult = '[d]';
    punti.forEach((p, k) => {
      const a = r2(R.P0 + k * R.PUNTO), b = r2(R.P0 + (k + 1) * R.PUNTO);
      f.push(`[${4 + k}:v]${inquadra(p, FG.w, FG.h, a, b)},format=rgba,fade=t=in:st=${a}:d=0.35:alpha=1,fade=t=out:st=${r2(b - 0.3)}:d=0.3:alpha=1[gl${k}]`);
      f.push(`${ult}[gl${k}]overlay=${FG.x}:${FG.y}:enable='between(t,${a},${b})'[dg${k}]`);
      ult = `[dg${k}]`;
    });
    f.push(`${ult}null[dgal]`);
  }
  punti.forEach((p, k) => {
    const a = R.P0 + k * R.PUNTO + 0.1, b = R.P0 + (k + 1) * R.PUNTO - 0.05;
    const pt = adatta(p.titolo, L, gal ? 52 : 60, gal ? 40 : 44, 0.66, gal ? 2 : 3), hp = Math.round(pt.pt * 1.22);
    const tx = adatta(p.testo || '', L, gal ? 34 : 40, gal ? 28 : 32, 0.53, gal ? 4 : 7), hx = Math.round(tx.pt * 1.42);
    const hn = gal ? 100 : 200;
    let yy = gal ? FG.y + FG.h + 30 : centra(hn + pt.righe.length * hp + 34 + tx.righe.length * hx);
    const n = finestra(a, b, 30);
    corpo.push(dt({ font: 'f-titolo.ttf', file: file(`r-n${k}.txt`, '0' + (k + 1)), colore: T.accento, pt: gal ? 70 : 140, bordo: sp ? 2 : 0, x: sinistra, y: `'${yy}+${n.off}'`, alpha: n.alpha, en: n.en }));
    yy += hn;
    pt.righe.forEach((r, i) => {
      const w = finestra(a + 0.25 + 0.15 * i, b, 30);
      corpo.push(dt({ font: 'f-titolo.ttf', file: file(`r-p${k}t${i}.txt`, r), colore: T.titolo, pt: pt.pt, bordo: sp, x: sinistra, y: `'${yy + i * hp}+${w.off}'`, alpha: w.alpha, en: w.en }));
    });
    yy += pt.righe.length * hp + 34;
    tx.righe.forEach((r, i) => {
      const w = finestra(a + 0.7, b, 0);
      corpo.push(dt({ font: 'f-testo.ttf', file: file(`r-p${k}x${i}.txt`, r), colore: T.testo, pt: tx.pt, bordo: sp ? 1 : 0, x: sinistra, y: `${yy + i * hx}`, alpha: w.alpha, en: w.en }));
    });
  });

  // 3) chiusura: la domanda del carosello, il testo, il pulsante LEGGI SU KORE77.COM e l indirizzo
  const ca = R.C0 + 0.1, cb = r2(R.FINE + 0.6);
  const ct = adatta(String(dati.chiusuraTitolo || ''), L, 62, 46, 0.66, 4), hc = Math.round(ct.pt * 1.22);
  const cx = adatta(String(dati.chiusuraTesto || ''), L, 38, 32, 0.53, 3), hx2 = Math.round(cx.pt * 1.42);
  let yc = centra(ct.righe.length * hc + (ct.righe.length ? 40 : 0) + cx.righe.length * hx2 + 50 + 140 + 40);
  ct.righe.forEach((r, i) => {
    const w = finestra(ca + 0.15 * i, cb, 30);
    corpo.push(dt({ font: 'f-titolo.ttf', file: file(`r-c${i}.txt`, r), colore: T.titolo, pt: ct.pt, bordo: sp, x: xt, y: `'${yc + i * hc}+${w.off}'`, alpha: w.alpha, en: w.en }));
  });
  yc += ct.righe.length * hc + (ct.righe.length ? 40 : 0);
  cx.righe.forEach((r, i) => {
    const w = finestra(ca + 0.6, cb, 0);
    corpo.push(dt({ font: 'f-testo.ttf', file: file(`r-cx${i}.txt`, r), colore: T.testo, pt: cx.pt, bordo: sp ? 1 : 0, x: xt, y: `${yc + i * hx2}`, alpha: w.alpha, en: w.en }));
  });
  yc += cx.righe.length * hx2 + 50;
  const bw = 640, bx = ed ? R.SX : R.SX + (L - bw) / 2, bOn = r2(ca + 1.0);   // LEGGI SU KORE77.COM: vale su Instagram e Facebook (nel video niente e cliccabile)
  corpo.push(`drawbox=x=${bx}:y=${yc}:w=${bw}:h=96:color=0x${T.bottone}@1:t=fill:enable='between(t,${bOn},${cb})'`);
  corpo.push(dt({ font: 'f-titolo.ttf', file: file('r-btn.txt', profilo(dati) ? 'SEGUI KORE77' : 'LEGGI SU KORE77.COM'), colore: T.bottoneTesto, pt: 32, bordo: sp ? 2 : 0, x: `${bx}+(${bw}-text_w)/2`, y: `${yc + 30}`, en: `'between(t,${bOn},${cb})'` }));
  const u = finestra(ca + 1.4, cb, 0);
  if (urlFinale(dati)) corpo.push(dt({ font: 'f-titolo.ttf', file: file('r-url.txt', urlFinale(dati)), colore: T.url, pt: 32, bordo: sp ? 1 : 0, x: xt, y: `${yc + 140}`, alpha: u.alpha, en: u.en }));
  f.push(`${gal ? '[dgal]' : '[d]'}${corpo.join(',')}[e0]`);

  // 4) finale come nella storia: velo avorio (anche nel tema notte), il cuore che batte due volte e dissolvenza
  const fin = T.finale || T.fondo;
  f.push(`color=c=0x${fin}:s=${W}x${H}:d=${R.DUR}:r=${FPS},format=rgba,fade=t=in:st=${r2(R.FINE)}:d=0.6:alpha=1[velo2]`);
  f.push(`[e0][velo2]overlay=0:0[e1]`);
  const battito = R.BATTITI.map(a => `0.13*exp(-pow((t-${r2(a)})/0.07,2))+0.08*exp(-pow((t-${r2(a + 0.26)})/0.07,2))`).join('+');
  f.push(`[2:v]scale=${CUORE_W * 2}:-1:flags=lanczos[cu1]`);
  f.push(`[cu1]format=rgba,scale=w='trunc(${CUORE_W}*(1+${battito})/2)*2':h=-2:eval=frame:flags=bicubic,fade=t=in:st=${r2(R.CUORE)}:d=0.5:alpha=1[cu]`);
  f.push(`[e1][cu]overlay=x='(W-w)/2':y='(H-h)/2-40':enable='gte(t,${r2(R.CUORE)})'[e2]`);
  f.push(`[e2]fade=t=out:st=${r2(R.DUR - 0.6)}:d=0.6:color=0x${fin},format=yuv420p[v]`);
  return f.join(';\n');
}

/** Musica: quella indicata in dati.musica se c'è in video/musica, altrimenti uno dei file .mp3 della cartella scelto dall id
 *  dell articolo (sempre lo stesso per lo stesso articolo, diverso tra articoli). dati.musica === false: senza musica. */
function scegliMusica(dati) {
  const dir = path.join(__dirname, 'musica');
  if (dati.musica === false) return {};
  let el = [];
  try { el = fs.readdirSync(dir).filter(n => /^[a-z0-9-]+\.mp3$/.test(n)).sort(); } catch (e) { el = []; }
  if (!el.length) return {};
  let nome = el.indexOf(path.basename(String(dati.musica || ''))) >= 0 ? path.basename(String(dati.musica)) : '';
  if (!nome) { let h = 7; for (const c of String(dati.id || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; nome = el[h % el.length]; }
  let info = {};
  try { info = JSON.parse(fs.readFileSync(path.join(dir, nome.replace(/\.mp3$/, '.json')), 'utf8')) || {}; } catch (e) { info = {}; }
  const da = Number(info.da) || 0, vol = Number(info.volume) || 0.85;
  return { file: path.join(dir, nome), nome, da: Math.max(0, Math.min(120, da)), volume: Math.max(0.2, Math.min(1.5, vol)), bpm: Number(info.bpm) || 0, battito: Number(info.battito) };   // bpm e battito: tagli sul battito in video/hf-reel.js
}

function main() {
  const [datiFile, lavoro, uscita, formato] = process.argv.slice(2);
  if (!datiFile || !lavoro || !uscita) { console.error('uso: node video/storia.js dati.json cartella-lavoro uscita.mp4 [reel]'); process.exit(2); }
  const reel = formato === 'reel', dur = reel ? R.DUR : DUR;
  const dati = JSON.parse(fs.readFileSync(datiFile, 'utf8'));
  fs.mkdirSync(lavoro, { recursive: true });
  fs.copyFileSync(dati.fontTitolo, path.join(lavoro, 'f-titolo.ttf'));
  fs.copyFileSync(dati.fontTesto, path.join(lavoro, 'f-testo.ttf'));
  fs.copyFileSync(dati.foto, path.join(lavoro, 'foto.jpg'));
  fs.copyFileSync(dati.logo, path.join(lavoro, 'logo.png'));
  fs.copyFileSync(dati.cuore, path.join(lavoro, 'cuore.png'));
  // racconto per immagini del reel: le foto delle 3 scene, ingressi 4, 5 e 6 dopo foto, logo, cuore e audio
  if (!reel || !Array.isArray(dati.scene) || dati.scene.length !== 3 || !dati.scene.every(s => s && s.file && fs.existsSync(s.file))) dati.scene = null;
  const gal = dati.scene ? dati.scene.map(s => s.file) : [];
  gal.forEach((g, k) => fs.copyFileSync(g, path.join(lavoro, 'scena-' + k + path.extname(g))));
  const grafo = reel ? costruisciReel(dati, lavoro) : costruisci(dati, lavoro);
  fs.writeFileSync(path.join(lavoro, 'filtri.txt'), grafo, 'utf8');
  const musica = scegliMusica(dati);
  const args = ['-y', '-v', 'error', '-i', 'foto.jpg', '-framerate', String(FPS), '-loop', '1', '-t', String(dur), '-i', 'logo.png', '-framerate', String(FPS), '-loop', '1', '-t', String(dur), '-i', 'cuore.png'];
  // Audio: la musica scelta (dal secondo indicato nel suo .json, se c'è), altrimenti silenzio: una traccia audio c'è sempre.
  if (musica.file) args.push('-ss', String(musica.da), '-stream_loop', '-1', '-i', musica.file);
  else args.push('-f', 'lavfi', '-t', String(dur), '-i', 'anullsrc=r=48000:cl=stereo');
  gal.forEach((g, k) => args.push('-framerate', String(FPS), '-loop', '1', '-t', String(dur), '-i', 'scena-' + k + path.extname(g)));
  args.push('-filter_complex', grafo.replace(/\n/g, ''), '-map', '[v]', '-map', '3:a',
    '-af', `afade=t=in:st=0:d=0.6,afade=t=out:st=${dur - 1.5}:d=1.5,volume=${musica.volume || 0.85}`, '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2');
  args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-profile:v', 'high', '-r', String(FPS), '-t', String(dur), '-movflags', '+faststart', path.resolve(uscita));
  execFileSync('ffmpeg', args, { cwd: lavoro, stdio: 'inherit' });
  console.log('ok', uscita, reel ? 'reel ' + R.DUR + ' s' : 'storia', MOVIMENTI[((Number(dati.movimento) || 0) % 5 + 5) % 5], dati.modello, musica.nome || 'senza musica');
}

if (require.main === module) main();
module.exports = { urlFinale, costruisci, costruisciReel, inquadra, aCapo, adatta, scegliMusica, MOVIMENTI, TEMI, R };
