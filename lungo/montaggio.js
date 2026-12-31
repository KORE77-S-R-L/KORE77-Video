/**
 * Montaggio dei video lunghi di produzione (23/12): mini-tutorial 16:9 da un articolo di Insights con scene GENERICHE, cosi il
 * copione lo scrive K-Hub (Claude) per qualsiasi articolo. Stesso motore, colori, font e cuore finale del prototipo
 * (tutorial/montaggio.js) e dei reel. Ogni elemento entra quando la voce lo nomina: tempi veri da tutorial/audio.py (tempi.json).
 *
 *   node lungo/montaggio.js copione.json tempi.json cartella-progetto [miniatura]
 * Con media/<n>.jpg nella cartella del copione (n = indice della scena da 1, scaricate e controllate dal workflow) la scena ha
 * la foto di Pixabay come sfondo tenue. Scrive anche capitoli.json, capitoli.txt e sottotitoli.srt nella cartella.
 *
 * Tipi di scena (contratto con K-Hub, video-lungo-contratto.md):
 *   titolo   { frasi }                                  titolo e sottotitolo del copione
 *   capitolo { numero, titolo }                         cartello senza voce
 *   valori   { frasi, titolo?, voci: [[etichetta, valore]] }        2-4 schede
 *   colonne  { frasi, titolo?, colonne: [[titolo, riga, ...]] }     2-4 colonne, 1-3 righe
 *   schema   { frasi, titolo?, centro, attorno: [..] }              centro e 3-6 nodi
 *   elenco   { frasi, titolo?, voci: [[titolo, testo]] }            2-4 punti numerati
 *   sequenza { frasi, titolo?, passi: [..] }                        3-6 passi su una linea
 *   tabella  { frasi, titolo?, colonne: [..], righe: [[..]] }       al massimo 6 colonne e 6 righe
 *   finale   { frasi }                                  marchio, indirizzo, cuore
 * In piu, facoltativo: tema del copione (notte o avorio), miniatura (24 caratteri, 3 o 4 parole) e "mostra" in una scena, le immagini della libreria (testata di lungo/mostra.js).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const MO = require('./mostra.js');
const VE = require('./veri.js');
const AV = require('../avatar/nel-video.js');
const SK = require('./schede.js');
let W = 1920, H = 1080;
const FPS = 30;
const C = { fondo: '#0F172A', fondo2: '#16223A', carta: '#1B2944', bordo: 'rgba(201,169,98,0.35)', oro: '#C9A962', avorio: '#F6EEDD',
  testo: '#B9C4D4', tenue: '#6F7F98', ko: '#E07A6B', ok: '#7FB685' };
const LIMITI = { valori: [2, 4], colonne: [2, 4], schema: [3, 6], elenco: [2, 4], sequenza: [3, 6] };
const r2 = x => Math.round(x * 100) / 100;
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const parole = s => esc(s).split(' ').map(p => `<span class="pm"><span class="pi">${p}</span></span>`).join(' ');
// corpo del testo secondo la lunghezza: i testi li scrive Claude, nessuna misura del browser prima del render
const piuLungo = a => a.reduce((m, x) => (String(x || '').length > String(m).length ? String(x || '') : m), '');
const corpo = (s, base, min, lungo) => Math.max(min, Math.round(base * Math.min(1, lungo / Math.max(1, String(s || '').length))));

/** Controlla il copione: errore leggibile invece di un video rotto. Restituisce l elenco dei problemi (vuoto se va bene). */
function controlla(cop) {
  const ko = [];
  if (!cop || !Array.isArray(cop.scene) || !cop.scene.length) return ['copione senza scene'];
  if (!cop.titolo) ko.push('manca il titolo');
  if (cop.miniatura != null && (typeof cop.miniatura !== 'string' || !cop.miniatura || cop.miniatura.length > 24)) ko.push('miniatura: al massimo 24 caratteri');
  if (cop.tema != null && !MO.TEMI[cop.tema]) ko.push('tema sconosciuto (notte o avorio)');
  const tipi = ['titolo', 'capitolo', 'valori', 'colonne', 'schema', 'elenco', 'sequenza', 'tabella', 'finale'];
  cop.scene.forEach((s, i) => {
    const n = `scena ${i + 1} (${s.tipo})`;
    if (tipi.indexOf(s.tipo) < 0) { ko.push(`${n}: tipo sconosciuto`); return; }
    if (s.tipo === 'capitolo') { if (!s.titolo || !(s.numero > 0)) ko.push(`${n}: servono numero e titolo`); if (s.frasi && s.frasi.length) ko.push(`${n}: il capitolo non ha voce`); return; }
    if (!Array.isArray(s.frasi) || !s.frasi.length) ko.push(`${n}: senza frasi`);
    (s.frasi || []).forEach((f, k) => {
      const p = String(f).trim().split(/\s+/).length;
      if (p < 3 || p > 30) ko.push(`${n}, frase ${k + 1}: ${p} parole (3-30)`);
      if (/[\u2013\u2014]/.test(f)) ko.push(`${n}, frase ${k + 1}: trattino lungo`);
    });
    const lista = { valori: s.voci, colonne: s.colonne, schema: s.attorno, elenco: s.voci, sequenza: s.passi }[s.tipo];
    if (LIMITI[s.tipo]) {
      const [a, b] = LIMITI[s.tipo];
      if (!Array.isArray(lista) || lista.length < a || lista.length > b) ko.push(`${n}: servono da ${a} a ${b} elementi`);
    }
    if (s.tipo === 'schema' && !s.centro) ko.push(`${n}: manca il centro`);
    if (s.tipo === 'tabella') {
      if (!Array.isArray(s.colonne) || s.colonne.length < 2 || s.colonne.length > 6) ko.push(`${n}: da 2 a 6 colonne`);
      if (!Array.isArray(s.righe) || !s.righe.length || s.righe.length > 6) ko.push(`${n}: da 1 a 6 righe`);
      (s.righe || []).forEach((r, j) => { if (!Array.isArray(r) || r.length !== (s.colonne || []).length + 1) ko.push(`${n}, riga ${j + 1}: servono ${(s.colonne || []).length + 1} celle (nome e una per colonna)`); });
    }
  });
  if (cop.scene[cop.scene.length - 1].tipo !== 'finale') ko.push('l ultima scena deve essere il finale');
  return ko;
}

/** Colori di un copione con il tema: gli stessi della libreria, anche per i tipi di sempre. Senza tema non cambia niente. */
function colora(tema) {
  const L = MO.TEMI[tema];
  Object.assign(C, { fondo: L.fondo, fondo2: L.carta2, carta: L.carta, bordo: L.bordo, oro: L.oro, avorio: L.avorio, testo: L.testo, tenue: L.testo, ko: L.ko, ok: L.ok });
}

function css() {
  return `
  @font-face { font-family: Montserrat; font-weight: 400; src: url(assets/Montserrat-Regular.otf); }
  @font-face { font-family: Montserrat; font-weight: 700; src: url(assets/Montserrat-Bold.otf); }
  @font-face { font-family: Montserrat; font-weight: 800; src: url(assets/Montserrat-ExtraBold.otf); }
  @font-face { font-family: Inter; font-weight: 400; src: url(assets/Inter-Regular.otf); }
  @font-face { font-family: Inter; font-weight: 700; src: url(assets/Inter-Bold.otf); }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: ${C.fondo}; }
  #root { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; font-family: Inter, sans-serif; color: ${C.testo}; }
  .fill { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; }
  .sc { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; }
  .ab { position: absolute; }
  .pm { display: inline-block; overflow: hidden; vertical-align: top; padding-bottom: 0.08em; }
  .pi { display: inline-block; }
  .occ { font-family: Montserrat, sans-serif; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: ${C.oro}; font-size: 24px; }
  .tit { font-family: Montserrat, sans-serif; font-weight: 800; text-transform: uppercase; color: ${C.avorio}; line-height: 1.08; letter-spacing: -0.01em; }
  .h2 { font-family: Montserrat, sans-serif; font-weight: 800; color: ${C.avorio}; font-size: 54px; line-height: 1.12; }
  .txt { color: ${C.testo}; font-size: 30px; line-height: 1.4; }
  .card { position: absolute; background: ${C.carta}; border: 2px solid ${C.bordo}; border-radius: 22px; box-shadow: 0 24px 60px rgba(0,0,0,0.35); overflow: hidden; }
  .lab { font-family: Montserrat, sans-serif; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; font-size: 22px; color: ${C.oro}; }
  .val { font-family: Montserrat, sans-serif; font-weight: 800; color: ${C.avorio}; line-height: 1.1; }
  .chip { position: absolute; padding: 14px 30px; border-radius: 40px; border: 2px solid ${C.oro}; color: ${C.avorio}; font-family: Montserrat, sans-serif; font-weight: 700; font-size: 26px; text-align: center; }
  .riga { position: absolute; height: 4px; background: ${C.oro}; transform-origin: 0 50%; }
  .glow { position: absolute; width: 1600px; height: 1600px; border-radius: 50%; background: radial-gradient(circle, rgba(201,169,98,0.16) 0%, rgba(201,169,98,0) 60%); }
  .griglia { background-image: linear-gradient(rgba(201,169,98,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(201,169,98,0.05) 1px, transparent 1px); background-size: 80px 80px; }
  .foto { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; object-fit: cover; opacity: 0.22; filter: saturate(0.7); }
  .velo { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; background: linear-gradient(90deg, rgba(15,23,42,0.97) 30%, rgba(15,23,42,0.7)); }
  table.tb { position: absolute; border-collapse: separate; border-spacing: 8px; table-layout: fixed; }
  table.tb td, table.tb th { background: ${C.carta}; border-radius: 10px; padding: 12px 16px; color: ${C.avorio}; text-align: left; vertical-align: middle; border: 2px solid transparent; overflow: hidden; }
  table.tb th { background: transparent; color: ${C.oro}; font-family: Montserrat, sans-serif; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
  table.tb td.rl { font-family: Montserrat, sans-serif; font-weight: 800; color: ${C.oro}; }
  `;
}

function main() {
  const [copF, tempiF, dir, modo] = process.argv.slice(2);
  const cop = JSON.parse(fs.readFileSync(copF, 'utf8'));
  const ko = controlla(cop);
  if (ko.length) { console.error('COPIONE NON VALIDO:\n- ' + ko.join('\n- ')); process.exit(3); }
  if (cop.tema) colora(cop.tema);
  const qui = path.dirname(copF), radice = path.join(__dirname, '..');
  const assets = path.join(dir, 'assets');
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(assets, { recursive: true });
  for (const f of ['logo.png', 'cuore.png']) fs.copyFileSync(path.join(radice, 'tutorial', 'assets', f), path.join(assets, f));
  const font = path.join(radice, 'video', 'font');
  for (const f of fs.readdirSync(font).filter(f => f.endsWith('.otf'))) fs.copyFileSync(path.join(font, f), path.join(assets, f));
  const media = {};
  cop.scene.forEach((s, i) => { const f = path.join(qui, 'media', `${i + 1}.jpg`); if (fs.existsSync(f)) { fs.copyFileSync(f, path.join(assets, `m${i + 1}.jpg`)); media[i] = `assets/m${i + 1}.jpg`; } });
  // gsap prima della miniatura (23/12 notte, run 51437200311): anche la copertina usa la timeline, senza il render restava bloccato
  fs.copyFileSync(process.env.GSAP || require.resolve('gsap/dist/gsap.min.js'), path.join(assets, 'gsap.min.js'));
  if (!(fs.statSync(path.join(assets, 'gsap.min.js')).size > 10000)) throw new Error('gsap.min.js mancante o vuoto in assets');
  if (modo === 'miniatura') { W = 1280; H = 720; return miniatura(cop, dir, media, qui); }
  const T = JSON.parse(fs.readFileSync(tempiF, 'utf8'));
  const nFrasi = [].concat(...cop.scene.map(s => s.frasi || [])).length;
  if (T.frasi.length !== nFrasi || T.scene.length !== cop.scene.length) { console.error(`tempi.json non corrisponde al copione (${T.frasi.length}/${nFrasi} frasi, ${T.scene.length}/${cop.scene.length} scene)`); process.exit(3); }

  const el = [], tl = [];
  const add = s => tl.push(s);
  const tw = (sel, da, a, t) => add(`tl.fromTo(${JSON.stringify(sel)}, ${JSON.stringify(da)}, ${JSON.stringify(a)}, ${r2(t)});`);
  const to = (sel, a, t) => add(`tl.to(${JSON.stringify(sel)}, ${JSON.stringify(a)}, ${r2(t)});`);
  const entra = (sel, t, y) => tw(sel, { opacity: 0, y: y == null ? 24 : y }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, t);
  const pop = (sel, t) => tw(sel, { opacity: 0, scale: 0.88 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(1.5)' }, t);
  const titolo = (sel, t) => tw(sel + ' .pi', { yPercent: 110 }, { yPercent: 0, duration: 0.65, ease: 'power3.out', stagger: 0.07 }, t);

  el.push(`<div class="fill" style="background:${C.fondo};"></div><div class="fill griglia" id="griglia"></div><div class="glow" id="glow" style="left:${W / 2 - 800}px;top:${H / 2 - 800}px;"></div>`);
  tw('#glow', { x: -380, y: -120 }, { x: 380, y: 120, duration: T.dur, ease: 'sine.inOut' }, 0);
  tw('#griglia', { backgroundPositionY: '0px' }, { backgroundPositionY: '80px', duration: T.dur, ease: 'none' }, 0);

  const mo = MO.scegli(cop, T), conMostra = Object.keys(mo.ok).length > 0, tema = cop.tema || 'notte', scaletta = [], colonna = MO.colonne(cop, mo), scritte = MO.scritte(cop, mo.ok), parti = [];
  if (conMostra) MO.font(assets);
  const ve = VE.scegli(cop, T, process.env.VERI_DIR || path.join(qui, 'veri')), av = AV.scegli(cop, T, process.env.AVATAR_DIR || path.join(qui, 'avatar')), fineMostra = {};   // frasi vere: solo dove l audio e gia il suo
  // con la regia (riprese sopra le schede) si usano le schede nuove (lungo/schede.js); senza, tutto come sempre
  const nuove = !cop.tema && !conMostra && fs.existsSync(path.join(qui, 'regia.json')), disegni = [], regia = nuove ? JSON.parse(fs.readFileSync(path.join(qui, 'regia.json'), 'utf8')) : {}, riprese = nuove ? (r => { try { return r.pezzi ? require('./pezzi.js').colloca(r, cop, T).pezzi : []; } catch (e) { return []; } })(regia) : [];
  // schermate (31/12, lungo/schermi.js): sopra la scheda, sotto le riprese. La scheda le conta come tratti coperti
  const SM = require('./schermi.js'), sm = nuove ? SM.colloca(regia, cop, T, riprese) : { ok: [], ko: [] }, coperti = riprese.map(p => [p.f0 / 30, p.f1 / 30]).concat(sm.ok.map(x => [x.a, x.b])).sort((p, q) => p[0] - q[0]);
  if (sm.ok.length) SM.font(assets);
  sm.ko.forEach(x => console.log(x));
  let nf = 0, capitolo = null; const incompiute = [];
  const capitoli = [{ t: 0, titolo: 'Introduzione' }];
  cop.scene.forEach((s, i) => {
    const sc = T.scene[i], id = 's' + i, F = [];
    for (const _ of (s.frasi || [])) F.push(T.frasi[nf++]);
    const E = (k, q) => { const f = F[Math.max(0, Math.min(F.length - 1, k))]; return f.start + (q || 0) * f.dur; };
    // momento in cui entra l elemento j di k: le voci si distribuiscono sulle frasi dopo la prima (che di solito introduce)
    const quando = (j, k) => {
      if (!F.length) return sc.start + 0.3 + j * 0.3;
      const da = F.length > k ? 1 : 0, pos = da + (j * (F.length - da)) / k, fr = Math.floor(pos);
      return E(fr, 0.1 + 0.8 * (pos - fr));
    };
    const sovra = s.tipo === 'capitolo' ? 0.3 : 0.5;
    const fineSc = i < cop.scene.length - 1 ? T.scene[i + 1].start : sc.start + sc.dur, ultima = F[F.length - 1];
    // finale con le immagini: restano fino a marchio e indirizzo, che entrano con l ultima parola (il cuore dura 3 s e non 4)
    const marchio = mo.ok[i] && s.tipo === 'finale' ? MO.fineImmagini(cop, T, i) : null;
    if (mo.ok[i]) fineMostra[i] = marchio || fineSc;
    if (mo.ok[i]) { MO.disegna({ stringi: VE.STRINGI, veri: ve.ok.concat(av).filter(x => x.scena === i + 1).map(x => [x.f.start, x.f.start + x.d]), s, i, F, sc, fine: marchio || fineSc, tema, media: path.join(qui, 'media'), assets, el, tl, scaletta, ripieghi: mo.ripieghi, scritte, colonna: !!colonna[i] }); if (colonna[i]) parti.push({ parte: colonna[i], scena: i + 1, da: r2(sc.start), a: r2(marchio || fineSc) }); if (marchio == null) return; }
    let h = '';
    if (media[i] && s.tipo !== 'capitolo' && s.tipo !== 'finale') {
      h += `<img class="foto" id="${id}-fo" src="${media[i]}"><div class="velo"></div>`;
      tw(`#${id}-fo`, { scale: 1.08 }, { scale: 1, duration: sc.dur + 0.5, ease: 'none' }, sc.start);
    }
    let y0 = 150;   // inizio del contenuto sotto l eventuale titolo della scena
    if (s.titolo && s.tipo !== 'capitolo') {
      h += `<div class="ab h2" id="${id}-h" style="left:160px;top:120px;width:1600px;font-size:${corpo(s.titolo, 54, 40, 40)}px;">${esc(s.titolo)}</div>`;
      entra(`#${id}-h`, sc.start + 0.15); y0 = 270;
    }
    if (s.tipo === 'capitolo') { capitolo = s; capitoli.push({ t: sc.start, titolo: s.titolo }); }
    if (nuove) {
      const q = SK.scena({ s, i, sc: i ? sc : { start: 0, dur: sc.start + sc.dur }, F, fine: fineSc, cop: sm.ok.length && !cop.confronto ? Object.assign({ confronto: SM.confronto(regia) || undefined }, cop) : cop, tl, coperti, ultima: i === cop.scene.length - 1 });
      disegni.push({ scena: i + 1, tipo: s.tipo, nuova: !q.ko, motivo: q.ko || '' }); if (q.manca && q.manca.length) incompiute.push(`scheda ${i + 1} (${s.tipo}) incompiuta: ${q.manca.slice(0, 3).join('; ')}`);
      if (q.html) { el.push(q.html); return; }
    }
    if (s.tipo === 'capitolo') {
      h += `<div class="ab tit" id="${id}-n" style="left:160px;top:330px;font-size:190px;color:${C.oro};">${String(s.numero).padStart(2, '0')}</div>`;
      h += `<div class="riga" id="${id}-r" style="left:166px;top:560px;width:220px;"></div>`;
      h += `<div class="ab tit" id="${id}-t" style="left:160px;top:600px;width:1600px;font-size:${corpo(s.titolo, 76, 52, 36)}px;">${parole(s.titolo)}</div>`;
      tw(`#${id}-n`, { opacity: 0, x: -40 }, { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out' }, sc.start + 0.1);
      tw(`#${id}-r`, { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'power3.out' }, sc.start + 0.3);
      titolo(`#${id}-t`, sc.start + 0.4);
    } else if (s.tipo === 'titolo') {
      h += `<div class="ab occ" id="${id}-o" style="left:160px;top:300px;">KORE77 Insights &middot; Mini-tutorial</div>`;
      h += `<div class="ab tit" id="${id}-t" style="left:160px;top:360px;width:1500px;font-size:${corpo(cop.titolo, 104, 66, 32)}px;">${parole(cop.titolo)}</div>`;
      if (cop.sottotitolo) h += `<div class="ab txt" id="${id}-s" style="left:164px;top:640px;width:1400px;font-size:38px;color:${C.avorio};">${esc(cop.sottotitolo)}</div>`;
      entra(`#${id}-o`, sc.start + 0.1, 12); titolo(`#${id}-t`, sc.start + 0.25); if (cop.sottotitolo) entra(`#${id}-s`, sc.start + 1.0);
    } else if (s.tipo === 'valori') {
      const k = s.voci.length, gap = 40, w = Math.min(420, (1600 - gap * (k - 1)) / k), x0 = (W - (k * w + (k - 1) * gap)) / 2, top = Math.max(y0 + 40, 330);
      const fl = corpo(piuLungo(s.voci.map(v => v[0])), 22, 17, 18), fv = corpo(piuLungo(s.voci.map(v => v[1])), 64, 34, 9);
      s.voci.forEach(([n, v], j) => {
        h += `<div class="card" id="${id}-c${j}" style="left:${x0 + j * (w + gap)}px;top:${top}px;width:${w}px;height:320px;">` +
          `<div class="ab lab" style="left:36px;top:40px;width:${w - 72}px;font-size:${fl}px;">${esc(n)}</div>` +
          `<div class="ab val" style="left:36px;top:130px;width:${w - 72}px;font-size:${fv}px;">${esc(v)}</div></div>`;
        pop(`#${id}-c${j}`, quando(j, k));
      });
    } else if (s.tipo === 'colonne') {
      const k = s.colonne.length, gap = 44, w = (1600 - gap * (k - 1)) / k, x0 = 160, top = y0 + 20, alt = H - top - 140;
      const fl = corpo(piuLungo(s.colonne.map(c => c[0])), 24, 18, 18), fr = corpo(piuLungo([].concat(...s.colonne.map(c => c.slice(1, 4)))), 28, 21, 40);
      s.colonne.forEach(([n, ...righe], j) => {
        const x = x0 + j * (w + gap);
        h += `<div class="card" id="${id}-c${j}" style="left:${x}px;top:${top}px;width:${w}px;height:${alt}px;">` +
          `<div class="ab lab" style="left:32px;top:34px;width:${w - 64}px;font-size:${fl}px;">${esc(n)}</div>`;
        righe.slice(0, 3).forEach((r, q) => {
          h += `<div class="ab" id="${id}-r${j}-${q}" style="left:32px;top:${110 + q * ((alt - 140) / 3)}px;width:${w - 64}px;padding:18px 20px;border-radius:14px;background:${C.fondo2};border:2px solid rgba(185,196,212,0.18);">` +
            `<div class="txt" style="font-size:${fr}px;color:${C.avorio};">${esc(r)}</div></div>`;
        });
        h += '</div>';
        entra(`#${id}-c${j}`, quando(j, k), 40);
        righe.slice(0, 3).forEach((r, q) => entra(`#${id}-r${j}-${q}`, quando(j, k) + 0.35 + q * 0.25, 12));
      });
    } else if (s.tipo === 'schema') {
      const fn = corpo(piuLungo(s.attorno), 26, 19, 20), k = s.attorno.length, cx = W / 2, cy = (y0 + H - 110) / 2 + 10, rx = 640, ry = Math.min(330, (H - 110 - y0) / 2 - 40);
      let svg = `<svg class="fill" viewBox="0 0 ${W} ${H}">`;
      const pos = s.attorno.map((_, j) => { const a = -Math.PI / 2 + (j * 2 * Math.PI) / k + (k % 2 ? 0 : Math.PI / k); return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
      pos.forEach(([x, y], j) => { svg += `<line id="${id}-l${j}" x1="${cx}" y1="${cy}" x2="${r2(x)}" y2="${r2(y)}" stroke="${C.oro}" stroke-width="3" stroke-dasharray="900" stroke-dashoffset="900" opacity="0.7"/>`; });
      h += svg + '</svg>';
      h += `<div class="card" id="${id}-ce" style="left:${cx - 230}px;top:${cy - 80}px;width:460px;height:160px;border-color:${C.oro};display:flex;align-items:center;justify-content:center;">` +
        `<div class="val" style="font-size:${corpo(s.centro, 44, 28, 18)}px;text-align:center;padding:0 24px;">${esc(s.centro)}</div></div>`;
      pop(`#${id}-ce`, F.length ? E(0, 0.15) : sc.start + 0.3);
      s.attorno.forEach((n, j) => {
        const [x, y] = pos[j];
        h += `<div class="chip" id="${id}-n${j}" style="left:${r2(x - 170)}px;top:${r2(y - 34)}px;width:340px;background:${C.fondo};font-size:${fn}px;">${esc(n)}</div>`;
        const t = quando(j, k);
        to(`#${id}-l${j}`, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.inOut' }, t - 0.2);
        pop(`#${id}-n${j}`, t);
      });
    } else if (s.tipo === 'elenco') {
      const k = s.voci.length, top = y0 + 10, passo = Math.min(235, (H - 120 - top) / k), alt = passo - 30;
      const ft = corpo(piuLungo(s.voci.map(v => v[0])), 44, 32, 40), fd = corpo(piuLungo(s.voci.map(v => v[1])), 28, 21, 95);
      s.voci.forEach(([t, d], j) => {
        h += `<div class="card" id="${id}-c${j}" style="left:160px;top:${top + j * passo}px;width:1600px;height:${alt}px;">` +
          `<div class="ab tit" style="left:44px;top:${alt / 2 - 55}px;font-size:96px;color:${C.oro};">${j + 1}</div>` +
          `<div class="ab h2" style="left:150px;top:${d ? 30 : alt / 2 - 28}px;width:1400px;font-size:${ft}px;">${esc(t)}</div>` +
          (d ? `<div class="ab txt" style="left:152px;top:${30 + 62}px;width:1400px;font-size:${fd}px;">${esc(d)}</div>` : '') + '</div>';
        const tj = quando(j, k);
        tw(`#${id}-c${j}`, { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: 0.6, ease: 'power3.out' }, tj);
        to(`#${id}-c${j}`, { borderColor: C.oro, duration: 0.3 }, tj);
        if (j) to(`#${id}-c${j - 1}`, { opacity: 0.5, borderColor: 'rgba(201,169,98,0.35)', duration: 0.4 }, tj);
      });
    } else if (s.tipo === 'sequenza') {
      const k = s.passi.length, x0 = 300, x1 = W - 300, dx = (x1 - x0) / (k - 1), lp = Math.min(dx - 24, 440), y = Math.round((y0 + H - 140) / 2), fp = corpo(piuLungo(s.passi), 30, 21, 26);
      h += `<div class="riga" id="${id}-ln" style="left:${x0}px;top:${y - 2}px;width:${x1 - x0}px;opacity:0.5;"></div>`;
      s.passi.forEach((p, j) => {
        const x = x0 + j * dx;
        h += `<div class="ab" id="${id}-d${j}" style="left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border-radius:50%;background:${C.fondo};border:4px solid ${C.oro};"></div>`;
        h += `<div class="ab lab" id="${id}-k${j}" style="left:${x - 40}px;width:80px;text-align:center;top:${y - 90}px;font-size:26px;">${String(j + 1).padStart(2, '0')}</div>`;
        h += `<div class="ab txt" id="${id}-p${j}" style="left:${r2(x - lp / 2)}px;width:${r2(lp)}px;text-align:center;top:${y + 50}px;font-size:${fp}px;color:${C.avorio};">${esc(p)}</div>`;
        const t = quando(j, k);
        pop(`#${id}-d${j}`, t); entra(`#${id}-k${j}`, t, 8); entra(`#${id}-p${j}`, t + 0.15, 14);
        to(`#${id}-d${j}`, { backgroundColor: C.oro, duration: 0.3 }, t + 0.2);
      });
      tw(`#${id}-ln`, { scaleX: 0 }, { scaleX: 1, duration: Math.max(1, quando(k - 1, k) - quando(0, k)), ease: 'none' }, quando(0, k));
    } else if (s.tipo === 'tabella') {
      const nc = s.colonne.length + 1, nr = s.righe.length, altR = Math.min(110, (H - 140 - y0 - 60) / nr), top = Math.round(y0 + Math.max(0, (H - 140 - y0 - 60 - nr * (altR + 8)) / 2));
      const lungo = Math.max(...[].concat(...s.righe).map(c => String(c || '').length), 1), fs_ = Math.max(18, Math.min(28, Math.round(28 * 22 / Math.max(22, lungo))));
      h += `<table class="tb" id="${id}-tb" style="left:100px;top:${top}px;width:1720px;font-size:${fs_}px;"><tr><th style="width:${Math.round(1720 / nc * 0.85)}px;height:56px;"></th>` +
        s.colonne.map((c, q) => `<th id="${id}-h${q}" style="font-size:${Math.max(15, fs_ - 4)}px;">${esc(c)}</th>`).join('') + '</tr>' +
        s.righe.map((r, j) => `<tr><td class="rl" id="${id}-r${j}" style="height:${altR}px;">${esc(r[0])}</td>` + r.slice(1).map((c, q) => `<td id="${id}-x${j}-${q}">${esc(c)}</td>`).join('') + '</tr>').join('') + '</table>';
      add(`tl.set("#${id}-tb td, #${id}-tb th", { opacity: 0 }, ${r2(sc.start)});`);
      s.colonne.forEach((c, q) => to(`#${id}-h${q}`, { opacity: 1, duration: 0.3 }, quando(0, 2) + q * 0.12));
      s.righe.forEach((r, j) => {
        const t = quando(1 + j, nr + 1);
        to(`#${id}-r${j}`, { opacity: 1, duration: 0.3 }, t);
        r.slice(1).forEach((c, q) => { to(`#${id}-x${j}-${q}`, { opacity: 1, duration: 0.3 }, t + 0.15 + q * 0.08); if (!c) to(`#${id}-x${j}-${q}`, { borderColor: C.ko, duration: 0.3 }, t + 0.5); });
      });
    } else if (s.tipo === 'finale') {
      const fin = sc.start + sc.dur;
      h += `<img id="${id}-logo" class="ab" src="assets/logo.png" style="left:${W / 2 - 230}px;top:260px;width:460px;">`;
      if (conMostra) h += `<div class="ab tit" id="${id}-u" style="left:0;top:560px;width:${W}px;text-align:center;font-size:96px;text-transform:none;">kore77.com</div>`;   // corto, si ricorda: il link intero e nella descrizione
      else h += `<div class="chip" id="${id}-u" style="left:${W / 2 - 280}px;width:560px;top:560px;background:${C.oro};color:${C.fondo};font-size:32px;">${esc(cop.url || 'kore77.com/insights')}</div>`;
      h += `<div class="fill" id="${id}-v" style="background:#F6EEDD;opacity:0;"></div><img id="${id}-cu" class="ab" src="assets/cuore.png" style="left:${W / 2 - 150}px;top:${H / 2 - 170}px;width:300px;opacity:0;">`;
      entra(`#${id}-logo`, marchio ? marchio + 0.1 : E(0, 0.05), 20); pop(`#${id}-u`, marchio ? marchio + 0.4 : E(F.length - 1, 0.2));
      const c0 = fin - (marchio ? 3.0 : 4.0);
      to(`#${id}-v`, { opacity: 1, duration: 0.7, ease: 'power1.inOut' }, c0);
      tw(`#${id}-cu`, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'power2.out' }, c0 + 0.5);
      (marchio ? [c0 + 1.3] : [c0 + 1.3, c0 + 2.3]).forEach(t => { to(`#${id}-cu`, { scale: 1.12, duration: 0.09 }, t); to(`#${id}-cu`, { scale: 1, duration: 0.14 }, t + 0.09); to(`#${id}-cu`, { scale: 1.07, duration: 0.08 }, t + 0.26); to(`#${id}-cu`, { scale: 1, duration: 0.16 }, t + 0.34); });
      to(`#${id}-cu`, { opacity: 0, duration: 0.6 }, fin - 0.7);
    }
    if (conMostra) {   // stacco netto su fondo pieno: mai lo schema di prima sotto il numero del capitolo
      el.push(`<div id="${id}" class="clip sc" data-start="${r2(marchio || sc.start)}" data-duration="${r2(fineSc - (marchio || sc.start))}" data-track-index="${1 + (i % 2)}" style="z-index:${2 + i * 10 + (marchio ? 9 : 0)};background:${C.fondo};">${h}</div>`);
      return;
    }
    const dur = sc.dur + (i < cop.scene.length - 1 ? sovra : 0);
    el.push(`<div id="${id}" class="clip sc" data-start="${r2(sc.start)}" data-duration="${r2(dur)}" data-track-index="${1 + (i % 2)}" style="z-index:${2 + i};">${h}</div>`);
    tw('#' + id, { opacity: 0 }, { opacity: 1, duration: i ? 0.5 : 0.8, ease: 'power1.out' }, sc.start);
    if (i < cop.scene.length - 1) to('#' + id, { opacity: 0, duration: sovra, ease: 'power1.in' }, sc.start + dur - sovra);
    if (capitolo && s.tipo !== 'capitolo' && s.tipo !== 'finale')
      el.push(`<div id="${id}-cap" class="clip ab occ" data-start="${r2(sc.start)}" data-duration="${r2(sc.dur)}" data-track-index="5" style="left:60px;top:40px;font-size:20px;z-index:90;color:${C.tenue};">` +
        `<span style="color:${C.oro};">${String(capitolo.numero).padStart(2, '0')}</span> &middot; ${esc(capitolo.titolo)}</div>`);
  });

  const finale = T.scene[T.scene.length - 1].start;
  let barra = `<div id="barra" class="clip ab" data-start="0" data-duration="${r2(finale)}" data-track-index="6" style="left:60px;top:${H - 34}px;width:${W - 120}px;height:4px;border-radius:2px;background:rgba(201,169,98,0.18);z-index:97;">` +
    `<div id="barra-i" style="width:100%;height:100%;border-radius:2px;background:${C.oro};transform-origin:0 50%;"></div>`;
  capitoli.slice(1).forEach(c => { barra += `<div class="ab" style="left:${(c.t / T.dur) * (W - 120) - 2}px;top:-5px;width:4px;height:14px;background:${C.avorio};opacity:0.6;"></div>`; });
  if (sm.ok.length || sm.ko.length) fs.writeFileSync(path.join(dir, 'schermi.json'), JSON.stringify({ messe: SM.disegna({ ok: sm.ok, tema: 'avorio', el, tl, stringi: VE.STRINGI, veri: ve.ok.concat(av).map(x => [x.f.start, x.f.start + x.d]) }), tolte: sm.ko }, null, 1));
  if (!conMostra && !nuove) el.push(barra + '</div>');   // con le immagini nuove niente barra ne logo piccolo: l angolo e del volto, il fondo dei sottotitoli
  if (!conMostra && !nuove) tw('#barra-i', { scaleX: 0 }, { scaleX: finale / T.dur, duration: finale, ease: 'none' }, 0);
  if (!conMostra && !nuove) el.push(`<img id="logo-p" class="clip ab" src="assets/logo.png" data-start="0" data-duration="${r2(finale)}" data-track-index="7" style="left:${W - 250}px;top:${H - 92}px;width:180px;opacity:0.55;z-index:97;">`);

  ve.ok.concat(av).forEach(x => VE.disegna(x, { C, H, esc, corpo, el, tl, assets, sopra: x.f.start + x.d <= (fineMostra[x.scena - 1] || 0) + 0.01 || sm.ok.some(y => y.a <= x.f.start + 0.05 && y.b >= x.f.start + x.d - 0.05) })); mo.ripieghi.push(...ve.ripieghi);
  if (ve.ok.length) console.log('riprese di Dino: ' + ve.ok.map(x => `${x.e.id} alla frase ${x.n}`).join(', '));
  if (av.length) console.log('avatar: ' + av.map(x => `${x.e.id} alla frase ${x.n}`).join(', '));
  if (conMostra || mo.ripieghi.length) {
    fs.writeFileSync(path.join(dir, 'scaletta.json'), JSON.stringify(scaletta, null, 1)); fs.writeFileSync(path.join(dir, 'ripieghi.json'), JSON.stringify(mo.ripieghi, null, 1));
    if (cop.colonna === true) fs.writeFileSync(path.join(dir, 'colonna.json'), JSON.stringify(parti, null, 1));   // secondi esatti in cui la colonna del volto e libera
    console.log(`immagini della libreria: ${scaletta.length}, ripieghi: ${mo.ripieghi.length}`); mo.ripieghi.forEach(x => console.log(`ripiego scena ${x.scena} (${x.tipo})`));
  }
  if (nuove) { fs.writeFileSync(path.join(dir, 'schede.json'), JSON.stringify(disegni, null, 1)); disegni.filter(x => !x.nuova).forEach(x => console.log(`scheda ${x.scena} (${x.tipo}) con il disegno di sempre: ${x.motivo}`)); }
  // 31/12: una scheda vuota o con una riga a meta non arriva mai nel video: ci si ferma qui, con il motivo per K-Hub (ko/montaggio.txt)
  if (incompiute.length) { incompiute.forEach(x => console.log('KO: ' + x)); if (process.env.GITHUB_ACTIONS) { fs.mkdirSync('ko', { recursive: true }); fs.writeFileSync('ko/montaggio.txt', incompiute.slice(0, 5).join('\n') + '\n'); } process.exit(4); }
  scrivi(dir, el, tl, T.dur, conMostra ? MO.css(tema) : nuove ? SK.CSS + (sm.ok.length ? SM.css('avorio') : '') : '');
  // capitoli per YouTube: 0:00 per primo, almeno 3 e ognuno di almeno 10 s, se no la descrizione non li mostra (K-Hub li toglie)
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const validi = capitoli.length >= 3 && capitoli.every((c, k) => (k < capitoli.length - 1 ? capitoli[k + 1].t : T.dur) - c.t >= 10);
  fs.writeFileSync(path.join(dir, 'capitoli.json'), JSON.stringify({ validi, capitoli: capitoli.map(c => ({ t: r2(c.t), titolo: c.titolo })) }));
  fs.writeFileSync(path.join(dir, 'capitoli.txt'), capitoli.map(c => `${mmss(c.t)} ${c.titolo}`).join('\n') + '\n');
  const tutte = [].concat(...cop.scene.map(s => s.frasi || []));
  ve.ok.forEach(x => { tutte[x.n - 1] = VE.frase(x.e.testo); });   // nei sottotitoli le parole che dice lui
  const ts = t => { const ms = Math.round(t * 1000); return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  fs.writeFileSync(path.join(dir, 'sottotitoli.srt'), T.frasi.map((f, k) => `${k + 1}\n${ts(f.start)} --> ${ts(f.start + f.dur)}\n${tutte[k]}\n`).join('\n'));
  console.log('progetto', dir, r2(T.dur) + ' s', cop.scene.length + ' scene', capitoli.length + ' capitoli', validi ? '' : '(capitoli non validi per YouTube)');
}

function scrivi(dir, el, tl, dur, piu) {
  const html = `<!doctype html>
<html lang="it">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=${W}, height=${H}">
<script src="assets/gsap.min.js"></script>
<style>${css()}${piu || ''}</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${r2(dur)}" data-width="${W}" data-height="${H}" data-fps="${FPS}">
${el.join('\n')}
</div>
<script>
var tl = gsap.timeline({ paused: true });
${tl.join('\n')}
window.__timelines = window.__timelines || {};
window.__timelines["main"] = tl;
tl.seek(0);
</script>
</body>
</html>
`;
  fs.writeFileSync(path.join(dir, 'index.html'), html, 'utf8');
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'kore77-video-lungo', private: true, type: 'module' }, null, 2));
}

/** Miniatura 1280x720: titolo grande, sottotitolo in oro, i valori della prima scena "valori" (se c e) o la prima foto, marchio. */
function miniatura(cop, dir, media, qui) {
  const rf = path.join(qui, 'regia.json'), rg = !cop.confronto && fs.existsSync(rf) ? JSON.parse(fs.readFileSync(rf, 'utf8')) : {}, cf = require('./schermi.js').confronto(rg);   // schermate (31/12): i prezzi del primo confronto e la domanda della regia
  if (cf && (cop.miniatura || (typeof rg.miniatura === 'string' && rg.miniatura && rg.miniatura.length <= 24))) cop = Object.assign({}, cop, { confronto: cf, miniatura: cop.miniatura || rg.miniatura });
  const nuova = MO.miniatura(cop);   // con le immagini della libreria: il capo, i suoi prezzi e poche parole
  if (nuova) { scrivi(dir, [`<div class="clip sc" data-start="0" data-duration="1" data-track-index="1">${nuova}</div>`], [], 1, MO.css(cop.tema || 'notte')); console.log('miniatura con il capo', dir); return; }
  let h = `<div class="fill" style="background:${C.fondo};"></div><div class="fill griglia"></div><div class="glow" style="left:-300px;top:-700px;"></div>`;
  const v = cop.scene.find(s => s.tipo === 'valori'), fi = Object.keys(media)[0];
  if (!v && fi != null) h += `<img class="ab" src="${media[fi]}" style="left:760px;top:0;width:520px;height:720px;object-fit:cover;opacity:0.55;"><div class="ab" style="left:700px;top:0;width:580px;height:720px;background:linear-gradient(90deg, ${C.fondo} 10%, rgba(15,23,42,0.2));"></div>`;
  h += `<div class="ab occ" style="left:70px;top:70px;font-size:22px;">Mini-tutorial</div>`;
  h += `<div class="ab tit" style="left:66px;top:115px;width:${v ? 720 : 800}px;font-size:${corpo(cop.titolo, 84, 52, 22)}px;">${esc(cop.titolo)}</div>`;
  if (cop.sottotitolo) h += `<div class="ab tit" style="left:70px;top:420px;width:700px;font-size:${corpo(cop.sottotitolo, 40, 28, 30)}px;color:${C.oro};text-transform:none;">${esc(cop.sottotitolo)}</div>`;
  if (v) v.voci.slice(0, 4).forEach(([n, val], j) => {
    h += `<div class="card" style="left:${830 + (j % 2) * 210}px;top:${110 + Math.floor(j / 2) * 200}px;width:190px;height:170px;transform:rotate(${[-3, 2, 2, -2][j]}deg);">` +
      `<div class="ab lab" style="left:20px;top:22px;width:150px;font-size:14px;">${esc(n)}</div><div class="ab val" style="left:20px;top:70px;width:160px;font-size:${corpo(val, 38, 22, 8)}px;">${esc(val)}</div></div>`;
  });
  h += `<img class="ab" src="assets/logo.png" style="left:70px;top:600px;width:220px;">`;
  scrivi(dir, [`<div class="clip sc" data-start="0" data-duration="1" data-track-index="1">${h}</div>`], [], 1);
  console.log('miniatura', dir);
}

if (require.main === module) main();
module.exports = { controlla };
