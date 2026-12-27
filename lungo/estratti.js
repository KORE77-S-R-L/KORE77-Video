/**
 * Frasi vere di Dino nella colonna sonora dei video lunghi (27/12). Aggiunta in coda al lavoro di sempre: il mix con la sola voce e gia finito e
 * controllato, qui se ne prova un secondo con gli estratti. Un dubbio su un estratto lo toglie, e se non ne resta nessuno vale il mix con la voce.
 * Le riprese stanno in veri/<id>.mp4, fuori da lavoro/: mai in un artefatto. Nel log solo numeri di frase, id e misure.
 *   node lungo/estratti.js metti copione.json frasi/ veri/ esclusi.json uscita.json   toglie la voce e mette l audio vero; copione-veri.json accanto a uscita
 *   node lungo/estratti.js verifica mix/ frasi/ uscita.json esclusi.json              livello, fondo, sincronia nel mix; segna gli esclusi
 *   node lungo/estratti.js copione copione.json tempi.json                            testi veri al posto di quelli della voce (per le misure)
 *   node lungo/estratti.js video video.mp4 frasi/ tempi.json                          sincronia sul video finito: uscita 1 se non torna
 *   node lungo/estratti.js immagini muto.mp4 copione.json tempi.json veri/         labbra: la ripresa sta nel video allo stesso istante; uscita 1 se no
 *   node lungo/estratti.js nota misura.json copione.json tempi.json esclusi.json scelta.json   campo veri di misura.json, per K-Hub
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const VE = require('./veri.js');
const LIVELLO_DB = 1, SCARTO_MS = 40, SOMIGLIA = 0.5, FONDO_DB = -50, SOPRA_DB = 6, CERCA_S = 0.25, FINESTRA_S = 0.7, DIVERSA = 20;   // DIVERSA: scarto medio dei grigi, su 255
const ff = a => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y'].concat(a), { maxBuffer: 1 << 30 });
const jl = f => JSON.parse(fs.readFileSync(f, 'utf8')), js = (f, x) => fs.writeFileSync(f, JSON.stringify(x, null, 1)), db = x => 20 * Math.log10(x + 1e-9);
/** Campioni mono fra -1 e 1; da e t in secondi. */
function pcm(f, sr, da, t) {
  const b = ff([].concat(da != null ? ['-ss', String(Math.max(0, da)), '-t', String(t)] : [], ['-i', f, '-vn', '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-']));
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)));
}
const rms = (x, a, b) => { let s = 0; a = Math.max(0, a); b = Math.min(x.length, b); for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
/** Volume come livello() di tutorial/audio.py: 90esimo percentile di finestre da 0,4 s ogni 0,1. */
function livello(x, sr) { const w = Math.round(0.4 * sr), p = Math.round(0.1 * sr), b = []; for (let i = 0; i < Math.max(1, x.length - w); i += p) b.push(rms(x, i, i + w)); b.sort((m, n) => m - n); return db(b[Math.min(b.length - 1, Math.floor(0.9 * (b.length - 1) + 0.5))]); }
/** Fondo della ripresa: 5 per cento piu basso delle finestre da 20 ms. */
function fondo(x, sr) { const w = Math.round(0.02 * sr), b = []; for (let i = 0; i + w <= x.length; i += w) b.push(rms(x, i, i + w)); b.sort((m, n) => m - n); return db(b[Math.floor(0.05 * b.length)] || 0); }
const mediana = v => { const s = v.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
/** Estratti chiesti: [{ n (da 1), scena, e }], nello stesso ordine di veri.js. */
function chiesti(cop) { const out = []; let n = 0; cop.scene.forEach((s, i) => { const b = n; n += (s.frasi || []).length; (Array.isArray(s.veri) ? s.veri : []).forEach(e => out.push({ n: b + Number(e && e.frase) + 1, scena: i, e, id: String(e && e.id || '') })); }); return out; }
/** Spostamento in ms di un pezzo della frase rispetto a dove dovrebbe stare in y (che comincia CERCA_S prima), e somiglianza da 0 a 1. */
function sposta(pezzo, y, sr) {
  let ep = 0; for (const v of pezzo) ep += v * v;
  let e = 0, m = { c: -1, k: 0 }; const n = pezzo.length, max = y.length - n; if (max < 0 || !ep) return { ms: Infinity, c: 0 };
  for (let i = 0; i < n; i++) e += y[i] * y[i];
  for (let k = 0; k <= max; k++) {
    let s = 0; for (let i = 0; i < n; i++) s += pezzo[i] * y[k + i];
    const c = s / Math.sqrt(ep * e + 1e-12); if (c > m.c) m = { c, k };
    if (k < max) e += y[k + n] * y[k + n] - y[k] * y[k];
  }
  return { ms: Math.round(1000 * (m.k / sr - CERCA_S)), c: m.c };
}
/** Sincronia fra la frase vera e il punto del mix o del video dove deve stare: inizio e fine. Vuoto se va bene. */
function sincronia(frase, dove, start) {
  const sr = 8000, x = pcm(frase, sr), n = Math.min(x.length, Math.round(FINESTRA_S * sr)), out = [];
  for (const [nome, a] of [['inizio', 0], ['fine', x.length - n]]) {
    // y comincia CERCA_S prima del punto giusto; all inizio del file si completa con silenzio
    const t = start + a / sr - CERCA_S, y0 = pcm(dove, sr, t, n / sr + 2 * CERCA_S), pre = t < 0 ? Math.round(-t * sr) : 0, y = new Float32Array(n + Math.round(2 * CERCA_S * sr)); y.set(y0.subarray(0, Math.max(0, y.length - pre)), pre);
    const r = sposta(x.subarray(a, a + n), y, sr);
    if (r.c < SOMIGLIA) out.push(`${nome} non riconosciuto`); else if (Math.abs(r.ms) > SCARTO_MS) out.push(`${nome} fuori di ${r.ms} ms`);
  }
  return out.join(', ');
}
function metti(copF, frasi, veri, esclF, uscF) {
  const cop = jl(copF), no = fs.existsSync(esclF) ? jl(esclF) : {}, tutte = [].concat(...cop.scene.map(s => s.frasi || [])), ok = [], visti = {};
  const fuori = (x, m) => { no[x.id || 'frase ' + x.n] = m; console.log(`estratto ${x.id} alla frase ${x.n}: resta la voce, ${m}`); };
  if (cop.inizi) { chiesti(cop).forEach(x => fuori(x, 'il copione ha i tempi fissi')); js(esclF, no); js(uscF, []); return; }
  chiesti(cop).forEach(x => {
    if (no[x.id]) return;
    if (!/^[A-Za-z0-9_-]{1,20}$/.test(x.id) || !(x.n >= 1 && x.n <= tutte.length) || !x.e.testo || !x.e.fonte) return fuori(x, 'dati non validi');
    if (visti[x.id] || visti[x.n]) return fuori(x, 'ripetuto');
    if (!VE.fonteOk(x.id, x.e.fonte)) return fuori(x, 'fonte senza il nome di Dino e il luogo');
    const f = path.join(veri, x.id + '.mp4'), m = fs.existsSync(f) ? VE.leggi(f) : null, dif = VE.difetto(m);
    if (dif) return fuori(x, dif);
    if (!(Math.abs(m.d - Number(x.e.durata)) <= VE.SCARTO)) return fuori(x, `ripresa di ${m.d.toFixed(2)} s, in elenco ${x.e.durata}`);
    visti[x.id] = visti[x.n] = true; ok.push(Object.assign(x, { f, m }));
  });
  const nuovi = ok.map(x => x.n);
  const pronti = ok.filter(x => {
    const sr = 48000, dest = path.join(frasi, `f-${x.n - 1}.wav`), mono = path.join(frasi, 'mono.wav');
    // le riprese sono stereo: ffmpeg porta a mono con 3 dB in piu in virgola mobile che negli interi. Si misura il file mono gia scritto (27/12)
    ff(['-i', x.f, '-vn', '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', mono]);
    const v = pcm(mono, sr), L = livello(v, sr); let picco = 0; for (const c of v) picco = Math.max(picco, Math.abs(c));
    // volume: quello delle frasi con la voce della stessa scena, o di tutto il video se nella scena non ce ne sono
    let base = 0; for (let i = 0; i < x.scena; i++) base += (cop.scene[i].frasi || []).length;
    let vic = (cop.scene[x.scena].frasi || []).map((_, i) => base + i + 1).filter(n => nuovi.indexOf(n) < 0); if (!vic.length) vic = tutte.map((_, i) => i + 1).filter(n => nuovi.indexOf(n) < 0);
    if (!vic.length) { fuori(x, 'nessuna frase con la voce per il confronto'); return false; }
    const mira = mediana(vic.map(n => livello(pcm(path.join(frasi, `f-${n - 1}.wav`), sr), sr))), g = Math.min(mira - L, -1 - db(picco));
    if (Math.abs(L + g - mira) > LIVELLO_DB) { fuori(x, `volume ${(L + g - mira).toFixed(1)} dB lontano dalla voce`); return false; }
    const d = Math.min(x.m.d, v.length / sr);
    ff(['-i', mono, '-af', `volume=${g.toFixed(2)}dB,atrim=0:${d.toFixed(4)},afade=t=in:d=0.012,afade=t=out:st=${(d - 0.02).toFixed(4)}:d=0.02`, '-ac', '1', '-ar', '48000', '-c:a', 'pcm_s16le', dest]);
    try { fs.unlinkSync(path.join(frasi, `orig-${x.n - 1}.wav`)); } catch (e) { /* non c e */ }
    x.vic = vic; console.log(`estratto ${x.id} alla frase ${x.n}: ${d.toFixed(2)} s, guadagno ${g.toFixed(1)} dB`); return true;
  });
  fs.rmSync(path.join(frasi, 'mono.wav'), { force: true });
  js(esclF, no); js(uscF, pronti.map(x => ({ n: x.n, id: x.id, sha256: crypto.createHash('sha256').update(fs.readFileSync(x.f)).digest('hex'), vic: x.vic })));
  js(path.join(path.dirname(uscF), 'copione-veri.json'), testi(cop, pronti));
}
/** Fotogrammi in grigio 80x90 di un file; filtro: ritaglio del riquadro o niente. */
function foto(f, filtro, da, t) { const b = ff([].concat(da != null ? ['-ss', da.toFixed(4)] : [], ['-i', f], t ? ['-t', t.toFixed(4)] : [], ['-an', '-vf', filtro + 'scale=80:90:flags=area,format=gray', '-f', 'rawvideo', '-'])), n = 7200, out = []; for (let i = 0; i + n <= b.length; i += n) out.push(b.subarray(i, i + n)); return out; }
const diff2 = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return s / a.length; };
/** Labbra (audit, 26/12): in tre punti della frase, 5 fotogrammi l uno, il riquadro del video deve somigliare di piu alla ripresa dello stesso istante che a
 *  quella di prima o di dopo. Il montaggio va a 30 al secondo, la ripresa a 25: scarto ammesso un fotogramma. Vuoto se va bene. */
function immagine(video, ripresa, start, d) {
  const Q = VE.RIQUADRO, FV = 30, FR = 25, C = foto(ripresa, `fps=${FR},`), k0 = Math.ceil(start * FV - 1e-6);
  const V = foto(video, `fps=${FV},crop=${Q.w}:${Q.h}:${Q.x}:${Q.y},`, (k0 - 0.5) / FV, d), male = [];
  [0.15, 0.5, 0.8].forEach((p, i) => {
    const j0 = Math.floor(p * V.length), err = {};
    for (let ms = -200; ms <= 200; ms += 20) { let s = 0, n = 0; for (let j = j0; j < j0 + 5 && j < V.length; j++) { const c = C[Math.floor(((k0 + j) / FV - start + ms / 1000) * FR + 1e-6)]; if (c) { s += diff2(V[j], c); n++; } } if (n >= 4) err[ms] = s / n; }
    const tutti = Object.keys(err).map(Number); if (tutti.length < 5) return male.push('punto ' + (i + 1) + ' non leggibile');
    const meglio = tutti.reduce((a, b) => err[b] < err[a] ? b : a), vicino = Math.min(...tutti.filter(m => Math.abs(m) <= SCARTO_MS).map(m => err[m]));
    if (Math.sqrt(vicino) > DIVERSA) male.push(`punto ${i + 1}: nel riquadro non c e la ripresa`);
    else if (vicino > err[meglio] * 1.1 + 0.05) male.push(`punto ${i + 1}: immagine fuori di ${meglio} ms`);
  });
  return male.join(', ');
}
/** Copione con le parole vere di Dino nelle frasi scambiate: le misure rileggono quelle. */
function testi(cop, messi) { const c = JSON.parse(JSON.stringify(cop)), per = {}; messi.forEach(x => { per[x.n] = x.id; }); chiesti(cop).forEach(x => { if (per[x.n] === x.id) c.scene[x.scena].frasi[Number(x.e.frase)] = VE.frase(x.e.testo); }); return c; }
function verifica(mix, frasi, uscF, esclF) {
  const T = jl(path.join(mix, 'tempi.json')), messi = jl(uscF), no = jl(esclF), sr = 48000, mu = path.join(mix, 'musica.wav'); let ko = 0;
  messi.forEach(x => {
    const f = T.frasi[x.n - 1], v = pcm(path.join(mix, 'voce-sola.wav'), sr, f.start, f.dur), L = livello(v, sr), fo = fondo(v, sr), perche = [];
    // confronto con le frasi vicine lette dallo stesso mix: stessa misura per tutte, e livella() puo averle spostate
    const mira = mediana(x.vic.map(n => livello(pcm(path.join(mix, 'voce-sola.wav'), sr, T.frasi[n - 1].start, T.frasi[n - 1].dur), sr)));
    if (Math.abs(L - mira) > LIVELLO_DB) perche.push(`volume ${(L - mira).toFixed(1)} dB lontano dalla voce`);
    // il fondo della stanza non deve comparire e sparire ai bordi: o e gia quasi silenzio, o sta sotto la musica
    const m = fs.existsSync(mu) ? Math.min(...[[f.start - 0.3, 0.3], [f.start + f.dur, 0.3]].map(([a, t]) => { const y = pcm(mu, sr, a, t); return db(rms(y, 0, y.length)); })) : -200;
    if (fo > Math.max(FONDO_DB, m - SOPRA_DB)) perche.push(`fondo a ${fo.toFixed(0)} dB, si sentirebbe ai bordi`);
    const s = sincronia(path.join(frasi, `f-${x.n - 1}.wav`), path.join(mix, 'audio.wav'), f.start); if (s) perche.push('fuori sincrono: ' + s);
    console.log(`estratto ${x.id} alla frase ${x.n}: volume ${(L - mira).toFixed(1)} dB, fondo ${fo.toFixed(0)} dB, ${perche.length ? 'NO, ' + perche.join('; ') : 'ok'}`);
    if (perche.length) { no[x.id] = perche.join('; '); ko++; }
  });
  js(esclF, no);
  T.veri = messi.map(x => ({ n: x.n, id: x.id, sha256: x.sha256 })); fs.writeFileSync(path.join(mix, 'tempi.json'), JSON.stringify(T, null, 1));
  return ko;
}
function nota(misF, copF, temF, esclF, scF) {
  if (!fs.existsSync(misF)) return; const ch = chiesti(jl(copF)); if (!ch.length) return;
  const mis = jl(misF), sc = fs.existsSync(scF) ? jl(scF) : {}, no = Object.assign({}, fs.existsSync(esclF) ? jl(esclF) : {}, sc.no || {}), messi = sc.veri === true ? (jl(temF).veri || []).map(x => x.id) : [];
  mis.veri = { messi, motivi: ch.filter(x => messi.indexOf(x.id) < 0).map(x => `${x.id}: ${no[x.id] || 'ripresa non arrivata'}`).slice(0, 10) }; js(misF, mis);
}
if (require.main === module) {
  const [c, ...a] = process.argv.slice(2);
  if (c === 'metti') metti(...a);
  else if (c === 'verifica') process.exit(verifica(...a) ? 1 : 0);
  else if (c === 'copione') js(a[0], testi(jl(a[0]), jl(a[1]).veri || []));
  else if (c === 'video') { const T = jl(a[2]), inizi = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,start_time', '-of', 'json', a[0]], { encoding: 'utf8' })).streams.map(s => Number(s.start_time) || 0), sf = Math.max(...inizi) - Math.min(...inizi), ko = (T.veri || []).map(x => [x, sincronia(path.join(a[1], `f-${x.n - 1}.wav`), a[0], T.frasi[x.n - 1].start)]).filter(x => x[1]); ko.forEach(([x, m]) => console.log(`frase ${x.n}: voce di Dino, ${m}`)); const st = (T.veri || []).length && sf * 1000 > SCARTO_MS; if (st) console.log(`immagine e suono del video partono a ${Math.round(sf * 1000)} ms di distanza`); process.exit(ko.length || st ? 1 : 0); }
  else if (c === 'immagini') { const T = jl(a[2]), ko = VE.scegli(jl(a[1]), T, a[3]).ok.map(x => [x, immagine(a[0], x.file, x.f.start, x.d)]); ko.forEach(([x, m]) => console.log(`frase ${x.n}: volto di Dino, ${m || 'immagine al suo posto'}`)); process.exit(ko.length === (T.veri || []).length && ko.every(x => !x[1]) ? 0 : 1); }
  else if (c === 'nota') nota(...a);
  else { console.error('uso: metti | verifica | copione | immagini | video | nota'); process.exit(2); }
}
module.exports = { chiesti, immagine, sincronia, sposta, testi, livello, fondo };
