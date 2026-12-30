/**
 * Montaggio dei video di un articolo dalle riprese del sito (video/sito-ripresa.js): pilota del 2026-12-09, lancio del sito.
 *
 * Uso: node video/sito-montaggio.js scaletta.json cartella-lavoro cartella-uscita
 * Nella cartella di lavoro servono i clip desktop-<n>.mp4 e telefono-<n>.mp4 della ripresa, f-titolo.ttf, f-testo.ttf, logo.png
 * e cuore.png (li prepara prepara() da kore77.com e fc-match). Esce con:
 *   sito-16x9.mp4      1920x1080, per l articolo (e la versione sito-16x9-720.mp4 a 1280x720 per il sito)
 *   reel.mp4           1080x1920, circa 25 s: aggancio, i 3 punti, chiusura con LEGGI SU KORE77.COM, cuore che batte
 *   storia.mp4         1080x1920, 13 s: aggancio, LEGGI SU KORE77.COM, cuore che batte
 * Stessi colori, font, musiche e finale delle storie e dei reel del carosello (video/storia.js).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { adatta, R } = require('./storia'), { FEED } = require('./hf-reel');
const ALTO = 230;   // storia: testi da qui. Il reel parte da FEED.su (zona che si vede nel feed di Facebook, video/hf-reel.js), come hf-sito.js

const FPS = 30, X = 0.5;   // dissolvenza tra le scene (s)
const C = { fondo: 'F6EEDD', titolo: '3A4A54', testo: '4F5F69', accento: '7A5A15', linea: 'C9A962', bottone: 'C9A962', bottoneTesto: '1F2A30', scuro: '1F2A30' };
const r2 = x => Math.round(x * 100) / 100;

let SP = 0;   // spessore finto del grassetto con i font variabili (prove su Windows)
let LAV = '';
let N_TESTI = 0;
const testo = t => { const n = `tx${N_TESTI++}.txt`; fs.writeFileSync(path.join(LAV, n), String(t), 'utf8'); return n; };
const dt = o => `drawtext=fontfile=${o.font || 'f-titolo.ttf'}:textfile=${testo(o.t)}:expansion=none:fontcolor=0x${o.c}:fontsize=${o.pt}` +
  ((o.font || 'f-titolo.ttf') === 'f-titolo.ttf' && SP ? `:borderw=${SP}:bordercolor=0x${o.c}` : '') + `:x=${o.x}:y=${o.y}` + (o.alpha ? `:alpha=${o.alpha}` : '');
const entra = (t0, d) => `'if(lt(t,${t0}),0,min(1,(t-${t0})/${d}))'`;

function ff(args) { execFileSync('ffmpeg', ['-y', '-v', 'error', ...args], { cwd: LAV, stdio: 'inherit' }); }
function durata(file) {
  return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { cwd: LAV, encoding: 'utf8' }).trim());
}
/** Scena senza audio: ffmpeg con gli ingressi e il grafo, uscita [v] */
function scena(nome, ingressi, grafo, dur) {
  fs.writeFileSync(path.join(LAV, nome + '.txt'), grafo, 'utf8');
  ff([...ingressi, '-filter_complex', grafo.replace(/\n/g, ''), '-map', '[v]', '-t', String(dur), '-r', String(FPS), '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', nome + '.mp4']);
  return { file: nome + '.mp4', dur: r2(durata(nome + '.mp4')) };
}
const immagine = (f, dur) => ['-framerate', String(FPS), '-loop', '1', '-t', String(dur), '-i', f];

/** Finale: avorio, il cuore di KORE77 che batte due volte, l indirizzo sotto. */
function finale(nome, W, H, dur, scritta) {
  const CW = Math.round(Math.min(W, H) * 0.28), batt = [1.0, 2.0];
  const battito = batt.map(a => `0.13*exp(-pow((t-${a})/0.07,2))+0.08*exp(-pow((t-${a + 0.26})/0.07,2))`).join('+');
  const g = [
    `color=c=0x${C.fondo}:s=${W}x${H}:d=${dur}:r=${FPS}[bg]`,
    `[0:v]scale=${CW * 2}:-1:flags=lanczos,format=rgba,scale=w='trunc(${CW}*(1+${battito})/2)*2':h=-2:eval=frame:flags=bicubic,fade=t=in:st=0.2:d=0.5:alpha=1[cu]`,
    `[bg][cu]overlay=x='(W-w)/2':y='(H-h)/2-${Math.round(H * 0.04)}'[a]`,
    `[a]${dt({ t: scritta, c: C.accento, pt: Math.round(Math.min(W, H) * 0.04), x: '(w-text_w)/2', y: Math.round(H / 2 + CW * 0.55), alpha: entra(0.9, 0.5) })},fade=t=out:st=${r2(dur - 0.5)}:d=0.5:color=0x${C.fondo}[v]`
  ];
  return scena(nome, immagine('cuore.png', dur), g.join(';\n'), dur);
}

/** Scene una dopo l altra con dissolvenze, la musica sotto, uscita mp4. */
function unisci(scene, uscita, musica, W, crf) {
  const ing = [];
  scene.forEach(s => ing.push('-i', s.file));
  const g = [];
  let prec = '[0:v]', off = 0;
  for (let i = 1; i < scene.length; i++) {
    off += scene[i - 1].dur - X;
    g.push(`${prec}[${i}:v]xfade=transition=fade:duration=${X}:offset=${r2(off)}[x${i}]`);
    prec = `[x${i}]`;
  }
  const tot = r2(scene.reduce((s, x) => s + x.dur, 0) - X * (scene.length - 1));
  g.push(`${prec}scale=${W}:-2:flags=lanczos,format=yuv420p[v]`);
  const a = scene.length;
  if (musica.file) ing.push('-ss', String(musica.da), '-stream_loop', '-1', '-i', musica.file);
  else ing.push('-f', 'lavfi', '-t', String(tot), '-i', 'anullsrc=r=48000:cl=stereo');
  fs.writeFileSync(path.join(LAV, 'unisci.txt'), g.join(';\n'), 'utf8');
  ff([...ing, '-filter_complex', g.join(';'), '-map', '[v]', '-map', `${a}:a`,
    '-af', `afade=t=in:st=0:d=0.6,afade=t=out:st=${r2(tot - 2)}:d=2,volume=${musica.volume || 0.85}`, '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf || 20), '-profile:v', 'high', '-r', String(FPS), '-t', String(tot), '-movflags', '+faststart', path.resolve(uscita)]);
  return tot;
}

/* ---------------- impaginazione comune: il sito sempre in un dispositivo, le parole sempre fuori ---------------- */
const SABBIA = 'EFE5CF';   // fondo delle scene con il dispositivo, un tono sotto l avorio del sito

/** Blocco di testo (occhiello, riga oro, titolo, testo) a partire da y; allinea 'sx' (da x) o 'centro' (W = larghezza del video). */
function blocco(o) {
  const tit = adatta(String(o.titolo).toUpperCase(), o.w, o.ptTit, o.ptTit - 14, 0.70, o.righeTit || 3);
  const tx = adatta(o.testo || '', o.w, o.ptTx, o.ptTx - 6, 0.53, o.righeTx || 3);
  const hTit = Math.round(tit.pt * 1.2), hTx = Math.round(tx.pt * 1.45), hOcc = o.occhiello ? Math.round(o.ptOcc * 1.7) : 0;
  const X = o.allinea === 'centro' ? '(w-text_w)/2' : o.x;
  const f = [];
  let y = o.y;
  if (o.occhiello) { f.push(dt({ t: o.occhiello.toUpperCase(), c: C.accento, pt: o.ptOcc, x: X, y, alpha: entra(o.da, 0.5) })); y += hOcc; }
  f.push(`drawbox=x=${o.allinea === 'centro' ? Math.round((o.W - 90) / 2) : o.x}:y=${y}:w=90:h=5:color=0x${C.linea}@1:t=fill:enable='gte(t,${o.da})'`);
  y += 34;
  tit.righe.forEach((r, i) => f.push(dt({ t: r, c: C.titolo, pt: tit.pt, x: X, y: y + i * hTit, alpha: entra(r2(o.da + 0.1 + 0.12 * i), 0.5) })));
  y += tit.righe.length * hTit;
  if (tx.righe.length) {
    y += 18;
    tx.righe.forEach((r, i) => f.push(dt({ font: 'f-testo.ttf', t: r, c: C.testo, pt: tx.pt, x: X, y: y + i * hTx, alpha: entra(r2(o.da + 0.45), 0.5) })));
    y += tx.righe.length * hTx;
  }
  return { filtri: f, h: y - o.y };
}

/** Ombra morbida di un rettangolo arrotondato (PNG grigio usato come alfa di un nero), bordo di 2*sfoca per lato. */
function ombra(nome, w, h, r, sfoca) {
  const m = 'tmp-' + nome;
  maschera(m, w, h, r);
  ff(['-i', m, '-vf', `pad=${w + 4 * sfoca}:${h + 4 * sfoca}:${2 * sfoca}:${2 * sfoca}:black,boxblur=${sfoca}:2`, '-frames:v', '1', nome]);
}

/** Barra del browser: fondo chiaro, tre pallini, campo dell indirizzo. */
function barra(nome, w, h) {
  const cy = h / 2, campo = `lte(abs(X-${w / 2}),${w / 2 - 130})*lte(abs(Y-${cy}),${cy - 9})`;
  const pall = [30, 54, 78].map(x => `lte(hypot(X-${x},Y-${cy}),7)`).join('+');
  const col = (a, b, c) => `'if(${pall},${a},if(${campo},${b},${c}))'`;
  ff(['-f', 'lavfi', '-i', `color=c=black:s=${w}x${h}`, '-vf', `format=rgb24,geq=r=${col(0xD6, 0xFA, 0xEA)}:g=${col(0xC6, 0xF6, 0xE0)}:b=${col(0xA6, 0xEE, 0xCA)}`, '-frames:v', '1', nome]);
}

/** Indirizzo da mostrare nella barra: kore77.com/insights */
const indirizzo = u => { const s = String(u).replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, ''); return s.length > 60 ? s.substring(0, 57) + '...' : s; };

/** Telefono: ripresa (clip da "da" per dur) in una cornice scura arrotondata con ombra, a (px, py) alto PH, sul fondo sabbia con le scritte. */
function scenaTelefono(nome, W, H, clip, da, dur, PH, px, py, scritte) {
  // misure pari: con i dispari pad e alphamerge sbagliano di un pixel (successo su GitHub con il font in grassetto vero)
  PH = 2 * Math.round(PH / 2); px = Math.round(px); py = Math.round(py);
  const PW = 2 * Math.round(PH * 1080 / 3840), B = 2 * Math.round(PH * 0.008), RAD = Math.round(PH * 0.05), S = 24;
  const ms = `m-sch-${PH}.png`, mc = `m-cor-${PH}.png`, mo = `m-omb-${PH}.png`;
  if (!fs.existsSync(path.join(LAV, mo))) { maschera(ms, PW, PH, RAD - B); maschera(mc, PW + 2 * B, PH + 2 * B, RAD); ombra(mo, PW + 2 * B, PH + 2 * B, RAD, S); }
  return scena(nome, ['-ss', String(da), '-i', clip, ...immagine(ms, dur), ...immagine(mc, dur), ...immagine(mo, dur)], [
    `color=c=0x${SABBIA}:s=${W}x${H}:d=${dur}:r=${FPS}[bg]`,
    `color=c=black:s=${PW + 2 * B + 4 * S}x${PH + 2 * B + 4 * S}:d=${dur}:r=${FPS}[os]`, `[3:v]format=gray,lut=y='clip((val-18)*0.33,0,255)'[mo]`, `[os][mo]alphamerge[omb]`,
    `color=c=0x${C.scuro}:s=${PW + 2 * B}x${PH + 2 * B}:d=${dur}:r=${FPS}[cs]`, `[2:v]format=gray[mc]`, `[cs][mc]alphamerge[cornice]`,
    `[0:v]tpad=stop_mode=clone:stop_duration=3,trim=duration=${dur},setpts=PTS-STARTPTS,scale=${PW}:${PH}:flags=lanczos[sc]`, `[1:v]format=gray[ms]`, `[sc][ms]alphamerge[schermo]`,
    `[bg][omb]overlay=${px - B - 2 * S}:${py - B - 2 * S + 14}[a0]`,
    `[a0][cornice]overlay=${px - B}:${py - B}[a]`, `[a][schermo]overlay=${px}:${py}:shortest=1[b]`,
    `[b]${scritte.length ? scritte.join(',') : 'null'}[v]`
  ].join(';\n'), dur);
}

/* ---------------- 16:9 per l articolo ---------------- */
function orizzontale(sc, uscita, musica) {
  const W = 1920, H = 1080, T = sc.testi, sc16 = [];
  // apertura: logo, titolo e sottotitolo su avorio
  const dIn = 3.6;
  sc16.push(scena('o-apertura', immagine('logo.png', dIn), [
    `color=c=0x${C.fondo}:s=${W}x${H}:d=${dIn}:r=${FPS}[bg]`,
    `[0:v]scale=520:-1,format=rgba,fade=t=in:st=0.2:d=0.7:alpha=1[lg]`,
    `[bg][lg]overlay=(W-w)/2:'250+max(0,30*(1-(t-0.2)/0.7))'[a]`,
    `[a]drawbox=x=${(W - 120) / 2}:y=470:w=120:h=5:color=0x${C.linea}@1:t=fill:enable='gte(t,0.6)',` +
    dt({ t: T.titolo.toUpperCase(), c: C.titolo, pt: 78, x: '(w-text_w)/2', y: 530, alpha: entra(0.7, 0.6) }) + ',' +
    dt({ font: 'f-testo.ttf', t: T.sottotitolo, c: C.testo, pt: 38, x: '(w-text_w)/2', y: 650, alpha: entra(1.3, 0.6) }) + '[v]'
  ].join(';\n'), dIn));
  // riprese desktop nella finestra del browser, il testo nella colonna libera; la finestra cambia lato a ogni scena
  const FW = 1220, FH = Math.round(FW * 9 / 16), BH = 46, RAD = 18, S = 28, MARG = 100, GAP = 80, COL = W - FW - 2 * MARG - GAP;
  const fy = Math.round((H - FH - BH) / 2);
  barra('barra.png', FW, BH);
  maschera('m-fin.png', FW, FH + BH, RAD);
  ombra('m-fin-omb.png', FW, FH + BH, RAD, S);
  (sc.formati.desktop || []).forEach((s, i) => {
    const f = `desktop-${i + 1}.mp4`, dur = r2(durata(f)), d = T.didascalie[i] || { titolo: '' };
    const dx = i % 2 === 0, fx = dx ? W - MARG - FW : MARG, tx = dx ? MARG : MARG + FW + GAP;
    const z = d.zoom, zx = z && z.x !== undefined ? z.x : 1, zy = z && z.y !== undefined ? z.y : 1;
    const zf = z ? `zoompan=z='1+${(z.fattore || 2) - 1}*(0.5-0.5*cos(PI*min(1,max(0,(it-${z.da || 1})/${z.durata || 1.2}))))':x='(iw-iw/zoom)*${zx}':y='(ih-ih/zoom)*${zy}':d=1:s=1920x1080:fps=${FPS},` : '';
    const opz = { x: tx, w: COL, titolo: d.titolo, testo: d.testo, ptTit: 46, ptTx: 28, righeTit: 4, righeTx: 4, da: 0.5, occhiello: String(i + 1).padStart(2, '0'), ptOcc: 30 };
    const scritte = d.titolo ? blocco({ ...opz, y: Math.round((H - blocco({ ...opz, y: 0 }).h) / 2) }).filtri : [];
    sc16.push(scena(`o-d${i + 1}`, ['-i', f, ...immagine('barra.png', dur), ...immagine('m-fin.png', dur), ...immagine('m-fin-omb.png', dur)], [
      `color=c=0x${SABBIA}:s=${W}x${H}:d=${dur}:r=${FPS}[bg]`,
      `color=c=black:s=${FW + 4 * S}x${FH + BH + 4 * S}:d=${dur}:r=${FPS}[os]`, `[3:v]format=gray,lut=y='clip((val-18)*0.29,0,255)'[mo]`, `[os][mo]alphamerge[omb]`,
      `[1:v]format=rgb24,${dt({ font: 'f-testo.ttf', t: indirizzo(s.url), c: C.testo, pt: 19, x: '(w-text_w)/2', y: '(h-text_h)/2' })}[br]`,
      `[0:v]${zf}scale=${FW}:${FH}:flags=lanczos,format=rgb24[sc]`,
      `[br][sc]vstack=shortest=1[fin]`, `[2:v]format=gray[mf]`, `[fin][mf]alphamerge[finestra]`,
      `[bg][omb]overlay=${fx - 2 * S}:${fy - 2 * S + 16}[a0]`, `[a0][finestra]overlay=${fx}:${fy}:shortest=1[a]`,
      `[a]${scritte.length ? scritte.join(',') : 'null'}[v]`
    ].join(';\n'), dur));
  });
  // telefono a destra, il testo a sinistra
  const PH = 900, PWt = Math.round(PH * 1080 / 1920), pxT = W - MARG - 160 - PWt;
  const opzT = { x: 220, w: 760, titolo: T.telefono.titolo, testo: T.telefono.testo, ptTit: 60, ptTx: 36, da: 0.4 };
  const tbf = blocco({ ...opzT, y: Math.round((H - blocco({ ...opzT, y: 0 }).h) / 2) }).filtri;
  sc16.push(scenaTelefono('o-telefono', W, H, 'telefono-1.mp4', 0, r2(Math.min(8, durata('telefono-1.mp4'))), PH, pxT, (H - PH) / 2, tbf));
  sc16.push(finale('o-finale', W, H, 3.6, 'KORE77.COM'));
  const tot = unisci(sc16, path.join(uscita, 'sito-16x9.mp4'), musica, W, 20);
  ff(['-i', path.resolve(path.join(uscita, 'sito-16x9.mp4')), '-vf', 'scale=1280:720:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', path.resolve(path.join(uscita, 'sito-16x9-720.mp4'))]);
  return tot;
}

/** Maschera con gli angoli arrotondati (bianco dentro, nero fuori) per alphamerge. */
function maschera(nome, w, h, r) {
  const e = `if(gt(abs(X-W/2),W/2-${r})*gt(abs(Y-H/2),H/2-${r}),if(lte(hypot(abs(X-W/2)-(W/2-${r}),abs(Y-H/2)-(H/2-${r})),${r}),255,0),255)`;
  ff(['-f', 'lavfi', '-i', `color=c=black:s=${w}x${h}`, '-vf', `format=gray,geq=lum='${e}'`, '-frames:v', '1', nome]);
}

/* ---------------- 9:16: reel e storia ---------------- */
// Il testo sta in alto, sotto la fascia coperta dall interfaccia di Instagram (ALTO nella storia) o tagliata dal feed (FEED.su nel reel); il telefono sotto, centrato.
function verticale(sc, uscita, musica) {
  const W = 1080, H = 1920, T = sc.testi, TW = W - 2 * 90;
  const PH = 1130, PX = Math.round((W - PH * 1080 / 1920) / 2), PY = 730, SU = FEED.su + 10;
  const testoAlto = o => blocco({ allinea: 'centro', W, x: 0, y: SU, w: TW, ptTit: 58, ptTx: 34, righeTit: 2, righeTx: 2, ptOcc: 30, ...o }).filtri;
  const rs = [];
  rs.push(scenaTelefono('v-aggancio', W, H, 'telefono-1.mp4', 0, r2(R.COP + X), PH, PX, PY, testoAlto({ occhiello: 'KORE77 Insights', titolo: T.titolo, testo: T.sottotitolo, da: 0.2 })));
  const clipPunti = [['telefono-1.mp4', R.COP], ['telefono-2.mp4', 0], ['telefono-3.mp4', 0]];
  T.punti.slice(0, 3).forEach((p, k) => {
    rs.push(scenaTelefono(`v-punto${k + 1}`, W, H, clipPunti[k][0], clipPunti[k][1], r2(R.PUNTO + X), PH, PX, PY, testoAlto({ occhiello: '0' + (k + 1), ptOcc: 40, titolo: p.titolo, testo: p.testo, da: 0.35 })));
  });
  // chiusura: telefono piu piccolo in basso, sopra la frase e il pulsante LEGGI SU KORE77.COM
  const dCh = r2(R.CHIUSURA + 0.6), bw = 640, bx = (W - bw) / 2;
  const ch = blocco({ allinea: 'centro', W, x: 0, y: SU, w: TW, titolo: T.chiusura, testo: '', ptTit: 58, ptTx: 30, righeTit: 3, da: 0.2 });
  const by = SU + ch.h + 50, pyC = by + 96 + 80, PHc = Math.min(980, H - pyC - 90);
  rs.push(scenaTelefono('v-chiusura', W, H, 'telefono-4.mp4', 0, dCh, PHc, Math.round((W - PHc * 1080 / 1920) / 2), pyC, [...ch.filtri,
    `drawbox=x=${bx}:y=${by}:w=${bw}:h=96:color=0x${C.bottone}@1:t=fill:enable='gte(t,0.6)'`,
    dt({ t: sc.lingua === 'en' ? 'READ ON KORE77.COM' : 'LEGGI SU KORE77.COM', c: C.bottoneTesto, pt: 32, x: `${bx}+(${bw}-text_w)/2`, y: by + 30, alpha: entra(0.6, 0.01) })]));
  rs.push(finale('v-finale', W, H, 3.4, 'KORE77.COM'));
  const totReel = unisci(rs, path.join(uscita, 'reel.mp4'), musica, W, 20);
  // storia: aggancio con LEGGI SU KORE77.COM sotto il testo (anche su Facebook, che non ha la bio), poi il cuore
  const dSt = 10.1, st = blocco({ allinea: 'centro', W, x: 0, y: ALTO + 20, w: TW, occhiello: 'KORE77 Insights', ptOcc: 30, titolo: T.titolo, testo: T.sottotitolo, ptTit: 58, ptTx: 34, righeTit: 2, righeTx: 2, da: 0.2 });
  const sb = 640, sx = (W - sb) / 2, sy = ALTO + 20 + st.h + 36, pyS = sy + 88 + 60, PHs = Math.min(1220, H - pyS - 90);
  const s1 = scenaTelefono('s-aggancio', W, H, 'telefono-1.mp4', 0, dSt, PHs, Math.round((W - PHs * 1080 / 1920) / 2), pyS, [...st.filtri,
    `drawbox=x=${sx}:y=${sy}:w=${sb}:h=88:color=0x${C.bottone}@1:t=fill:enable='gte(t,2.5)'`,
    dt({ t: sc.lingua === 'en' ? 'READ ON KORE77.COM' : 'LEGGI SU KORE77.COM', c: C.bottoneTesto, pt: 32, x: `${sx}+(${sb}-text_w)/2`, y: sy + 27, alpha: entra(2.5, 0.01) })]);
  const totSt = unisci([s1, finale('s-finale', W, H, 3.4, 'KORE77.COM/INSIGHTS')], path.join(uscita, 'storia.mp4'), musica, W, 20);
  return { totReel, totSt };
}

/** Font, logo e cuore nella cartella di lavoro: font dati (locale) o trovati con fc-match (GitHub). */
async function prepara(lavoro, opz) {
  const font = nome => {   // come prepara.js: se fc-match ripiega su un altra famiglia (DejaVu) si ferma, mai un font sbagliato in silenzio
    const f = execFileSync('fc-match', ['-f', '%{file}', nome], { encoding: 'utf8' }).trim();
    if (!f || path.basename(f).toLowerCase().indexOf(nome.split(':')[0].toLowerCase()) < 0) throw new Error('font ' + nome + ' non installato (trovato ' + f + ')');
    return f;
  };
  fs.copyFileSync(opz.fontTitolo || font('Montserrat:bold'), path.join(lavoro, 'f-titolo.ttf'));
  fs.copyFileSync(opz.fontTesto || font('Inter:regular'), path.join(lavoro, 'f-testo.ttf'));
  for (const [u, n] of [['https://www.kore77.com/images/KORE77_footer.png', 'logo.png'], ['https://www.kore77.com/images/KORE77_logo.png', 'cuore.png']]) {
    const r = await fetch(u);
    if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`);
    fs.writeFileSync(path.join(lavoro, n), Buffer.from(await r.arrayBuffer()));
  }
}

async function main() {
  const [file, lavoro, uscita, ...resto] = process.argv.slice(2);
  if (!file || !lavoro || !uscita) { console.error('uso: node video/sito-montaggio.js scaletta.json lavoro uscita [--font-titolo f] [--font-testo f] [--spessore 3]'); process.exit(2); }
  const opz = {};
  for (let i = 0; i < resto.length; i += 2) opz[resto[i].replace(/^--/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = resto[i + 1];
  SP = Number(opz.spessore) || 0;
  LAV = path.resolve(lavoro);
  fs.mkdirSync(uscita, { recursive: true });
  const sc = JSON.parse(fs.readFileSync(file, 'utf8'));
  await prepara(LAV, opz);
  const { scegliMusica } = require('./storia');
  const musica = scegliMusica({ id: sc.id, musica: sc.musica });
  const t16 = orizzontale(sc, uscita, musica);
  const v = verticale(sc, uscita, musica);
  console.log(`ok: 16:9 ${t16} s, reel ${v.totReel} s, storia ${v.totSt} s, musica ${musica.nome || 'nessuna'}`);
}

module.exports = { verticale, imposta: o => { LAV = o.lavoro; } };   // per video/prova-sito.js
if (require.main === module) main().catch(e => { console.error(e.stack || e.message); process.exit(1); });
