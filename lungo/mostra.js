/**
 * Video lunghi con le scene della libreria unica (video/scene, 2026-12-25). Il copione resta quello di sempre: ogni scena puo avere in piu
 *   mostra: [ { da: [frase, parola?], tempi: [[frase, parola?], ...], titolo?, cerchio?, clip?, scena: { tipo, ... } }, ... ]
 * da 1 a 8 immagini una dopo l altra. frase: da 1, dentro la scena; parola: quella su cui parte il cambio (senza: inizio della frase).
 * clip: true = dietro c e la ripresa della scena (media/<n>.mp4). cerchio: true = lascia libero il volto in basso a destra.
 * RIPIEGHI: un immagine non valida toglie "mostra" a tutta la scena, che resta quella di sempre (voci, passi, colonne...); una clip che manca o
 * non si legge diventa la foto media/<n>.jpg, e senza foto il fondo pieno. Il video esce comunque, i motivi vanno in ripieghi.json.
 * Senza "mostra" in tutto il copione il progetto e identico a prima.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const M = require('../video/scene');
const { capo } = require('../video/scene/disegni/capo.js');
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const BOX = { x: 120, y: 190, w: 1680, h: 728 };   // margini uguali, libero l ultimo 15%: li YouTube mette i sottotitoli
// colonna del volto (25/12): solo apertura e chiusura, solo con cop.colonna === true. Il disegno finisce a 1460, il volto sta fra 1512 e 1830
const BOX_COLONNA = Object.assign({}, BOX, { w: 1340 });
const { larghezza } = require('./larghezza.js');
const TITOLO_FONT = path.join(__dirname, '..', 'video', 'font', 'Montserrat-ExtraBold.otf');
/** Corpo del titolo accanto alla colonna: da 68 a 56 px, quello che finisce entro il disegno (misura vera, non lettere contate); null se non ci sta. */
const corpoTitolo = s => { for (let f = 68; f >= 56; f--) if (larghezza(s, f, TITOLO_FONT) <= BOX_COLONNA.w) return f; return null; };
const MIN_S = 1.2;   // un immagine piu corta non si fa in tempo a leggerla
const LETTURA = 0.7;   // quello che entra resta almeno tanto prima del cambio
const nudo = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Secondo in cui la voce dice la parola: in proporzione alle lettere della frase (l audio non da i tempi delle parole). null se non c e. */
function istante(q, frasi, F) {
  const k = Array.isArray(q) ? q[0] : q, p = Array.isArray(q) ? q[1] : null;
  if (!Number.isInteger(k) || k < 1 || k > frasi.length) return null;
  const f = F ? F[k - 1] : { start: k * 10, dur: 9 };
  if (p == null || p === '') return f.start;
  const i = nudo(frasi[k - 1]).search(new RegExp('(^|[^a-z0-9])' + nudo(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)'));
  return i < 0 ? null : f.start + f.dur * (i / Math.max(1, frasi[k - 1].length));
}

/** Quanti tempi devono andare in ordine: in tabella e promo quelli dopo (colonne, etichette) sono di contorno e seguono la voce per conto loro. */
const inOrdine = (s, n) => (s.tipo === 'tabella' ? (s.riempie ? 1 : (s.righe || []).length + (s.vuota ? 1 : 0)) : s.tipo === 'promo' ? 3 : n);

/** Secondo in cui finiscono le immagini della scena i: l inizio della scena dopo; nel finale quando entrano marchio e indirizzo (il cuore dura 3 s). */
function fineImmagini(cop, T, i) {
  if (i < cop.scene.length - 1) return T.scene[i + 1].start;
  const u = T.frasi[T.frasi.length - 1], f = T.scene[i].start + T.scene[i].dur;
  return cop.scene[i].tipo === 'finale' ? Math.max(u.start + u.dur - 0.5, f - 7) : f;
}

/** Problemi di "mostra" di una scena (vuoto se va bene). F, inizio e fine: secondi veri, se ci sono; senza si controlla solo la forma. */
function problemi(s, F, inizio, fine) {
  const ko = [], fr = s.frasi || [], m = s.mostra;
  if (!Array.isArray(m) || !m.length || m.length > 8) return ['servono da 1 a 8 immagini'];
  if (!fr.length) return ['la scena non ha voce'];
  const veri = !!F, da = m.map((x, i) => (i ? istante(x && x.da, fr, F) : veri ? inizio : 0)), a = veri ? fine : (fr.length + 1) * 10;
  m.forEach((x, i) => {
    const n = `immagine ${i + 1}`;
    if (!x || !x.scena) { ko.push(`${n}: senza scena`); return; }
    M.controllaScena(Object.assign({ larga: true }, x.scena)).forEach(q => ko.push(`${n} (${x.scena.tipo}): ${q}`));
    if (x.titolo != null && (typeof x.titolo !== 'string' || !x.titolo || x.titolo.length > 42)) ko.push(`${n}: titolo oltre 42 caratteri`);
    if (da[i] == null) { ko.push(`${n}: "da" non trovato nella voce`); return; }
    const b = i < m.length - 1 ? da[i + 1] : a;
    if (b != null && b - da[i] < MIN_S) ko.push(`${n}: dura ${r2(b - da[i])} s, non si fa in tempo a leggerla`);
    if (!Array.isArray(x.tempi) || !x.tempi.length) { ko.push(`${n}: senza tempi`); return; }
    const v = x.tempi.map(q => istante(q, fr, F)), k = inOrdine(x.scena, v.length);
    v.forEach((t, j) => {
      if (t == null) { ko.push(`${n}, tempo ${j + 1}: non trovato nella voce`); return; }
      if (t < da[i] - 0.05 && j < k) ko.push(`${n}, tempo ${j + 1}: prima che l immagine cominci`);
      if (b != null && t > b - LETTURA) ko.push(`${n}, tempo ${j + 1}: arriva quando l immagine e finita o sta per finire`);
      if (j && j < k && v[j - 1] != null && t < v[j - 1] - 0.01) ko.push(`${n}, tempo ${j + 1}: prima del tempo ${j}`);
    });
  });
  return ko;
}

/** Scene del copione con "mostra" utilizzabile; le altre tornano al tipo di sempre e il motivo finisce nell elenco. T: tempi.json, se c e. */
function scegli(cop, T) {
  const ok = {}, ripieghi = []; let nf = 0;
  cop.scene.forEach((s, i) => {
    const n = (s.frasi || []).length, F = T ? T.frasi.slice(nf, nf + n) : null; nf += n;
    if (s.mostra == null) return;
    const ko = problemi(s, F, T && T.scene[i].start, T && fineImmagini(cop, T, i));
    if (ko.length) ripieghi.push({ scena: i + 1, tipo: 'scena', motivo: ko.slice(0, 5) }); else ok[i] = true;
  });
  return { ok, ripieghi };
}

/**
 * "Numeri di esempio" una volta sola per video, sulla prima immagine con un numero inventato (Dino, 2026-12-26): la stessa regola dei reel
 * (M.scritte). Contano solo le scene che si montano davvero (ok di scegli). Torna { 'scena-immagine': 'si' | 'no' }, da 0.
 */
function scritte(cop, ok) {
  const l = [], out = {};
  cop.scene.forEach((s, i) => { if (ok[i]) s.mostra.forEach((x, k) => l.push([`${i}-${k}`, Object.assign({ larga: true }, x.scena)])); });
  if (l.length) M.scritte({ copertina: l[0][1], punti: l.slice(1).map(x => x[1]) }).forEach((q, j) => { out[l[j][0]] = q; });
  return out;
}

/** Durata in secondi di una clip leggibile per intero (si decodifica l ultimo secondo: un file troncato si ferma li); 0 se rotta. */
function durataClip(f) {
  try {
    const d = Number(String(execFileSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=duration', '-of', 'csv=p=0', f], { stdio: ['ignore', 'pipe', 'ignore'] })).trim().split('\n')[0]);
    if (!(d > 0.5)) return 0;
    const e = execFileSync(process.env.FFMPEG || 'ffmpeg', ['-nostdin', '-v', 'error', '-xerror', '-sseof', '-1', '-i', f, '-f', 'framemd5', '-'], { stdio: ['ignore', 'pipe', 'ignore'] });
    return new Set(String(e).split('\n').filter(r => r && r[0] !== '#').map(r => r.split(',').pop().trim())).size >= 10 ? d : 0;   // fotogrammi diversi fra loro: un fermo immagine o un colore pieno non e una ripresa
  } catch (e) { return 0; }
}

/** Scritte di una scena, per il controllo (lungo/controllo.js). */
const parole = v => (Array.isArray(v) ? v.reduce((q, y) => q.concat(parole(y)), []) : v && typeof v === 'object' ? Object.keys(v).filter(k => k !== 'tipo' && k !== 'disegno').reduce((q, k) => q.concat(parole(v[k])), []) : typeof v === 'string' && v ? [v] : []);

/** Secondi in cui qualcosa si muove davvero, letti dalle animazioni scritte e non dai tempi dichiarati. */
// contano solo le animazioni che si vedono come un cambio: qualcosa entra, esce, cambia testo o colore, una barra si riempie. Zoom, spostamenti e aloni no.
const CAMBIO = /\b(opacity|color|borderColor|backgroundColor|textDecorationColor|scaleX|scaleY|width|height|strokeDashoffset)"?\s*:/;
const ingressi = (righe, a, b) => [...new Set(righe.filter(q => !/glow|alone/.test(q) && CAMBIO.test(String(q).replace(/borderWidth/g, ''))).map(q => { const m = String(q).match(/,\s*([\d.]+)\s*\);?\s*$/); return m ? Number(m[1]) : NaN; }).filter(t => t >= a - 0.01 && t < b))].sort((x, y) => x - y);

/** Perche una scena non sta accanto alla colonna del volto (vuoto se ci sta). Tipi mai provati a questa larghezza: no. */
function strette(s) {
  const ko = [];
  s.mostra.forEach((x, i) => {
    const q = x.scena, no = m => ko.push(`immagine ${i + 1} (${q.tipo}): ${m}`);
    if (['confronto', 'frase', 'errore', 'tabella'].indexOf(q.tipo) < 0) no('tipo non previsto con la colonna del volto');
    else if (x.clip) no('ripresa a tutto schermo');
    else if (q.tipo === 'confronto' && q.canali.some(v => v[0].length > 12)) no('nome di canale oltre 12 caratteri');
    else M.controllaScena(Object.assign({ larga: true }, q, { stretta: true })).forEach(no);
    if (x.titolo && corpoTitolo(x.titolo) == null) no('titolo troppo largo');
  });
  return ko;
}
/** Parti del video con la colonna libera: { i: 'apertura' | 'chiusura' }. Tutte e due o nessuna: se una non ci sta restano intere entrambe, mai un vuoto senza volto. */
function colonne(cop, mo) {
  const out = {}, u = cop.scene.length - 1;
  if (cop.colonna !== true) return out;
  [[0, 'apertura'], [u, 'chiusura']].forEach(([i, parte]) => {
    const ko = !mo.ok[i] ? ['scena senza immagini della libreria'] : i === u && cop.scene[i].tipo !== 'finale' ? ['l ultima scena non e il finale'] : strette(cop.scene[i]);
    if (ko.length) mo.ripieghi.push({ scena: i + 1, tipo: 'colonna', motivo: ko.slice(0, 5) }); else out[i] = parte;
  });
  return Object.keys(out).length === 2 ? out : {};
}

/** Disegna le immagini di una scena: aggiunge gli elementi a el, le animazioni a tl, le righe alla scaletta. */
function disegna(o) {
  const { s, i, F, sc, fine, tema, media, assets, el, tl, scaletta, ripieghi } = o, C = M.TEMI[tema], fr = s.frasi, B = o.colonna ? BOX_COLONNA : BOX, veri = o.veri || [];
  let usata = 0;   // secondi di ripresa gia mostrati: due immagini della stessa scena non rivedono lo stesso pezzo
  s.mostra.forEach((x, k) => {
    const a = k ? istante(x.da, fr, F) : sc.start, b = k < s.mostra.length - 1 ? istante(s.mostra[k + 1].da, fr, F) : fine, D = b - a, id = `m${i}-${k}`, z = 2 + i * 10 + k;
    let fondo = `<div class="fill" style="background:${C.fondo};"></div>`, clip = x.clip === true;
    if (clip) {
      const v = path.join(media, `${i + 1}.mp4`), g = path.join(media, `${i + 1}.jpg`), d = fs.existsSync(v) ? durataClip(v) : 0;
      if (d >= usata + D) {
        fs.copyFileSync(v, path.join(assets, `${id}.mp4`));
        el.push(`<video id="${id}-v" class="clip" src="assets/${id}.mp4" muted playsinline data-start="${r2(a)}" data-duration="${r2(D)}" data-media-start="${r2(usata)}" data-track-index="${10 + (z % 2)}" style="position:absolute;left:0;top:0;width:1920px;height:1080px;object-fit:cover;z-index:${z};"></video>`);
        fondo = ''; usata += D;
      } else {
        const foto = fs.existsSync(g);
        ripieghi.push({ scena: i + 1, tipo: 'clip', motivo: [(!fs.existsSync(v) ? 'clip assente' : d ? `clip di ${r2(d)} s per ${r2(usata + D)} s` : 'clip non leggibile') + (foto ? ', usata la foto' : ', nessuna foto: fondo pieno')] });
        if (foto) { fs.copyFileSync(g, path.join(assets, `${id}.jpg`)); fondo = `<img src="assets/${id}.jpg" style="position:absolute;left:0;top:0;width:1920px;height:1080px;object-fit:cover;">`; } else clip = false;
      }
    }
    // Dino nel cerchio durante questa immagine (27/12): tutto il disegno si stringe a sinistra per l intera immagine, senza salti. Accanto alla colonna e gia stretto
    const dino = !o.colonna && veri.some(q => q[0] < b - 0.01 && q[1] > a + 0.01), stretto = h => dino ? `<div style="position:absolute;left:0;top:0;width:1920px;height:1080px;transform:scale(${o.stringi});transform-origin:${B.x}px ${B.y}px;">${h}</div>` : h;
    const tempi = x.tempi.map(q => r2(Math.max(0, istante(q, fr, F) - a))), dati = Object.assign({ larga: true }, x.scena, { tempi, cerchio: x.cerchio === true && !o.colonna && !dino, clip }, o.colonna ? { stretta: true } : null);
    const tit = x.titolo ? `<div id="${id}-h" class="mo mo-t" style="left:${BOX.x}px;top:${clip ? 60 : 76}px;font-size:${o.colonna ? corpoTitolo(x.titolo) : 68}px;white-space:nowrap;${clip ? `background:${C.carta};border-radius:18px;padding:14px 32px;` : ''}">${esc(x.titolo)}</div>` : '';
    if (tit) tl.push(`tl.fromTo('#${id}-h', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }, ${r2(a + 0.05)});`);
    const prima = tl.length;
    el.push(`<div id="${id}" class="clip sc" data-start="${r2(a)}" data-duration="${r2(D)}" data-track-index="${12 + (z % 2)}" style="z-index:${z};">${fondo}${tit}${stretto(M.scena(id + 's', dati, B, a, D, tl, false, { tema, scala: 1.5, scritta: o.scritte[`${i}-${k}`] }))}</div>`);
    scaletta.push({ scena: i + 1, immagine: k + 1, tipo: x.scena.tipo, titolo: x.titolo || '', testi: parole(x.scena), da: r2(a), a: r2(b), clip, ingressi: ingressi(tl.slice(prima), a, b), voce: fr.filter((f, j) => F[j].start < b - 0.05 && F[j].start + F[j].dur > a + 0.05) });
  });
}
/** Copertina 1280x720 dal primo confronto del copione o, se le scene non ne hanno, da cop.confronto ([[canale, prezzo]], preso da K-Hub dall articolo
 * solo per la miniatura: il video non cambia). E quella approvata il 25/12: domanda in alto su una riga, capo al centro, un
 * cartellino oro per canale con nome e prezzo, marchio senza il motto. Le scritte partono dal corpo approvato e scendono se non ci stanno.
 * Sempre nel tema avorio, anche se il video e scuro: sul blu il cuore del logo sparisce, e il logo non si ricolora (scelta di Dino).
 * null, e resta la miniatura di sempre, se non c e di che farla, se il font non ha un carattere o se a 168 px le scritte non si leggerebbero:
 * domanda sotto DOMANDA_MIN (a chi scrive: al massimo 18 lettere) o nomi dei canali sotto NOME_MIN. */
const DOMANDA_MIN = 95, NOME_MIN = 48;
const POSTI = { 2: [[36, 278, -2], [836, 278, 2]], 3: [[36, 162, -2], [36, 394, 2], [836, 278, 2]], 4: [[36, 162, -2], [36, 394, 2], [836, 162, 2], [836, 394, -2]] };
const corpoFino = (testi, max, largo) => { const w = Math.max(...testi.map(s => larghezza(s, 100, TITOLO_FONT))); return Math.min(max, Math.floor((largo * 100) / w)); };
function miniatura(cop) {
  let x = cop.miniatura && scegli(cop).ok && cop.scene.reduce((q, s) => q || (Array.isArray(s.mostra) && !problemi(s).length && s.mostra.find(m => m.scena.tipo === 'confronto')) || null, null);
  if (!x && cop.miniatura && cop.confronto) { const scena = { tipo: 'confronto', esempio: true, larga: true, capo: 'Blazer', disegno: 'blazer blu', canali: cop.confronto }; if (!M.controllaScena(scena).length) x = { scena }; }
  if (!x) return null;
  const C = M.TEMI.avorio, s = x.scena, posti = POSTI[s.canali.length], ft = corpoFino([cop.miniatura], 118, 1200), fn = corpoFino(s.canali.map(v => v[0]), 55, 368), fp = corpoFino(s.canali.map(v => v[1]), 104, 368);
  if (ft < DOMANDA_MIN || fn < NOME_MIN || !fp) return null;
  const st = 'letter-spacing:-.02em;white-space:nowrap;', logo = '<img src="assets/logo.png" style="position:absolute;left:519px;top:618px;width:242px;clip-path:polygon(0 0, 100% 0, 100% 65%, 24.81% 65%, 24.81% 100%, 0 100%);">';   // cuore intero e KORE77, senza il motto (illeggibile a 168 px)
  return `<div class="fill" style="background:${C.fondo};"></div><div class="mo-t" style="position:absolute;left:0;top:${18 + Math.round((118 - ft) / 2)}px;width:1280px;text-align:center;color:${C.avorio};font-size:${ft}px;line-height:1;${st}">${esc(cop.miniatura)}</div>` +
    `<div class="mo" style="left:402px;top:140px;">${capo(s.disegno, 476, C, 'miniatura')}</div>` +
    s.canali.map((v, j) => `<div class="mo-t" style="position:absolute;left:${posti[j][0]}px;top:${posti[j][1]}px;width:408px;height:200px;box-sizing:border-box;border-radius:24px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;background:${C.pieno};color:${C.suPieno};transform:rotate(${posti[j][2]}deg);"><div style="font-size:${fn}px;line-height:1.05;${st}">${esc(v[0])}</div><div style="font-size:${fp}px;line-height:1;${st}">${esc(v[1])}</div></div>`).join('') + logo;
}
module.exports = { inOrdine, colonne, fineImmagini, ingressi, miniatura, scegli, scritte, problemi, istante, durataClip, disegna, css: M.css, font: M.font, TEMI: M.TEMI };
