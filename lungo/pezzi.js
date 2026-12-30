/**
 * Pezzi sopra le schede dei video lunghi (28/12): riprese vere scelte da K-Hub (K-Hub - YouTube Regia.gs) e messe ai tempi veri della voce.
 * Arrivano nel campo "regia" dei dati; senza quel campo questo file non lavora e il video resta quello di sempre.
 *   regia: { v: 1, regole: { quota, scheda, riprese }, pezzi: [ { n, tipo, da: [frase, parola?], fino: [frase, parola?], clip: { id, url, pagina, autore, visto: [da, a] } } ] }
 * frase: da 1, su tutte le frasi del copione. da: inizio della frase, o della parola. fino: con la parola fin li, senza fino all inizio della frase dopo.
 * clip: Pixabay con l indirizzo, Coverr con l id cv-... e senza indirizzo (arriva cifrato, lungo/coverr.js): in chiaro qui e un errore.
 * visto: secondi della clip che Claude ha guardato in K-Hub. Fuori da quel tratto non si mostra niente, nemmeno un fotogramma.
 * Tipi: ripresa; 3d (29/12) = una scena animata nostra di lungo/scene-3d.json, clip: { id: 'k3d-<nome>', visto } e mai un indirizzo, al massimo due per
 * video e mai la stessa due volte; conta nella quota di immagini, non nel minimo di riprese vere. estratto: passo 4, ancora rifiutato.
 * Le frasi senza pezzo restano alla scheda.
 *   node lungo/pezzi.js --prova
 */
'use strict';
const FPS = 30, X = 6;   // dissolvenza di 6 fotogrammi, solo fra un pezzo e la scheda; fra due pezzi taglio netto
const TIPI = ['ripresa', '3d', 'estratto'], FATTI = ['ripresa', '3d'], MAX_3D = 2;
const MIN_PEZZO = 1.2, MIN_SCHEDA = 1.2, MAX_PEZZI = 80;   // secondi: sotto, un pezzo non si legge e una scheda fra due pezzi e un lampo
const INTERA = 1.6, FERME = ['titolo', 'capitolo', 'finale'];   // secondi finali in cui una scheda gia vista a meta torna intera; queste entrano ed escono da sole
const REGOLE = { quota: 0.45, scheda: 10, riprese: 5 };      // default di K-Hub: arrivano nei dati e qui non possono scendere sotto questi
const PIXABAY = /^https:\/\/(?:[a-z0-9-]+\.)*pixabay\.com\/[^\s"'<>\\]*$/i;
/** Clip di Pixabay (numero e indirizzo) o di Coverr (id cv-, mai l indirizzo in chiaro). */
const clipOk = c => (/^cv-/.test(String(c.id)) ? /^cv-[A-Za-z0-9_-]{4,40}$/.test(c.id) && c.url === undefined : /^[0-9]{1,12}$/.test(String(c.id)) && PIXABAY.test(String(c.url || '')));
/** Scene 3D nostre: elenco chiuso, il file sta in lungo/scene-3d/ e il montaggio ne controlla l impronta (lungo/riprese.js). null se l id non c e. */
const SCENE_3D = require('./scene-3d.json').scene;
const scena3d = id => SCENE_3D.find(s => s.id === id) || null;
/** Una scena 3D arriva solo con il nome: un indirizzo o un altro campo vuol dire dati sbagliati. */
const clip3dOk = c => !!scena3d(c.id) && Object.keys(c).every(k => k === 'id' || k === 'visto');
const r3 = x => Math.round(x * 1000) / 1000;

const nudo = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Secondo in cui la voce dice la parola, in proporzione alle lettere (come lungo/mostra.js); null se nella frase non c e. */
function istante(testo, f, parola) {
  const i = nudo(testo).search(new RegExp('(^|[^a-z0-9])' + nudo(parola).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z0-9]|$)'));
  return i < 0 ? null : f.start + f.dur * (i / Math.max(1, testo.length));
}
const frasiDi = cop => [].concat(...((cop || {}).scene || []).map(s => s.frasi || []));

/** Forma dei dati, prima della voce: elenco dei problemi, vuoto se va bene. */
function controlla(regia, cop) {
  const ko = [], fr = frasiDi(cop);
  if (!regia || regia.v !== 1 || !Array.isArray(regia.pezzi) || !regia.pezzi.length || regia.pezzi.length > MAX_PEZZI) return ['regia non valida'];
  const nomi = new Set(), clip = new Set(), q = regia.regole || {};
  for (const k of Object.keys(REGOLE)) if (q[k] !== undefined && !(typeof q[k] === 'number' && (k === 'scheda' ? q[k] > 0 && q[k] <= REGOLE[k] : q[k] >= REGOLE[k]))) ko.push(`regia: regola ${k} piu larga di quella minima`);
  regia.pezzi.forEach((p, i) => {
    const n = `regia, pezzo ${p && p.n || i + 1}`;
    if (!p || !/^R[1-9][0-9]?$/.test(String(p.n)) || nomi.has(p.n)) { ko.push(`${n}: nome non valido o ripetuto`); return; } nomi.add(p.n);
    if (!TIPI.includes(p.tipo)) { ko.push(`${n}: tipo sconosciuto`); return; }
    if (!FATTI.includes(p.tipo)) { ko.push(`${n}: tipo ${p.tipo} non ancora costruito`); return; }
    for (const c of ['da', 'fino']) { const x = p[c]; if (!Array.isArray(x) || !Number.isInteger(x[0]) || x[0] < 1 || x[0] > fr.length || (x[1] != null && istante(fr[x[0] - 1], { start: 0, dur: 1 }, x[1]) == null)) ko.push(`${n}: "${c}" non trovato nella voce`); }
    const c = p.clip || {}, v = c.visto;
    if (!(p.tipo === '3d' ? clip3dOk(c) : clipOk(c))) ko.push(`${n}: clip non valida`);
    else if (clip.has(String(c.id))) ko.push(`${n}: clip usata due volte`); else clip.add(String(c.id));
    if (!Array.isArray(v) || !(v[0] >= 0 && v[1] - v[0] >= MIN_PEZZO)) ko.push(`${n}: tratto guardato non valido`);
    else if (p.tipo === '3d' && scena3d(c.id) && v[1] > scena3d(c.id).durata + 0.05) ko.push(`${n}: tratto oltre la fine della scena 3D`);
  });
  const tre = regia.pezzi.filter(p => p && p.tipo === '3d').length; if (tre > MAX_3D) ko.push(`regia: ${tre} scene 3D, al massimo ${MAX_3D}`);
  return ko;
}

/** Secondo in cui la voce del video finisce. */
const fineVoce = T => { const f = T.frasi[T.frasi.length - 1]; return f.voce ? f.voce[1] : f.start + f.dur; };

/**
 * Una scheda che si riempie con la voce (elenco, tabella, passi, schema) e che si e vista a meta torna intera negli ultimi INTERA secondi della sua scena:
 * il pezzo che la copriva fino in fondo si accorcia, o cade se resterebbe un lampo (30/12: una tabella con tre righe su quattro mai riempite).
 * I fotogrammi ceduti restano nel conto della quota: li toglie questa regola, non la regia di K-Hub.
 * Una scheda coperta per tutta la scena resta coperta: chi guarda non l ha mai vista.
 */
function intere(P, cop, T) {
  cop.scene.forEach((s, i) => {
    if (FERME.includes(s.tipo) || !T.scene[i]) return;
    const a = Math.round(T.scene[i].start * FPS), b = Math.round((T.scene[i].start + T.scene[i].dur) * FPS), lim = b - Math.round(INTERA * FPS);
    const dentro = P.filter(p => p.f1 > a && p.f0 < b).sort((x, y) => x.f0 - y.f0);
    let da = a, vista = false; dentro.forEach(p => { if (p.f0 - da >= X * 2) vista = true; da = Math.max(da, p.f1); }); if (!vista || da <= lim) return;   // mai vista, o gia intera alla fine
    dentro.filter(p => p.f1 > lim && p.f1 <= b + 1).reverse().forEach(p => { 
      const k = P.indexOf(p); if (lim - p.f0 >= MIN_PEZZO * FPS) { p.ceduti = (p.ceduti || 0) + p.f1 - lim; p.f1 = lim; } else if (P.length > 1) { const v = P[k - 1] || P[k + 1]; v.ceduti = (v.ceduti || 0) + p.f1 - p.f0 + (p.ceduti || 0); P.splice(k, 1); }
    });
  });
}

/** Pezzi ai tempi veri: { pezzi: [{ n, tipo, id, f0, f1, tratto, massimo }], ko }. f0 e f1 in fotogrammi; massimo: ultimo fotogramma coperto dal tratto guardato. */
function colloca(regia, cop, T) {
  const ko = [], fr = frasiDi(cop), dove = []; cop.scene.forEach((s, i) => (s.frasi || []).forEach(() => dove.push(i)));
  if (!T || !Array.isArray(T.frasi) || T.frasi.length !== fr.length || T.scene.length !== cop.scene.length) return { pezzi: [], ko: ['regia: tempi e copione non corrispondono'] };
  const inizio = x => (x[1] != null ? istante(fr[x[0] - 1], T.frasi[x[0] - 1], x[1]) : x[0] === 1 ? 0 : T.frasi[x[0] - 1].start);
  const fine = x => { if (x[1] != null) return istante(fr[x[0] - 1], T.frasi[x[0] - 1], x[1]); const k = x[0]; if (k === fr.length) return T.frasi[k - 1].start + T.frasi[k - 1].dur; return dove[k] === dove[k - 1] ? T.frasi[k].start : T.scene[dove[k - 1] + 1].start; };
  const P = regia.pezzi.map(p => ({ n: p.n, tipo: p.tipo, id: String(p.clip.id), tratto: p.clip.visto[0], visto: p.clip.visto[1] - p.clip.visto[0], f0: Math.round(inizio(p.da) * FPS), f1: Math.round(fine(p.fino) * FPS) })).sort((a, b) => a.f0 - b.f0);
  const margine = p => Math.floor(p.visto * FPS) - X - 2;   // fotogrammi mostrabili senza uscire dal tratto guardato
  P.forEach((p, i) => {
    const q = P[i + 1];
    if (p.f1 - p.f0 > margine(p)) p.f1 = p.f0 + margine(p);   // la voce vera e piu lunga della stima: il resto torna alla scheda
    if (!q) return;
    if (p.f1 > q.f0) { ko.push(`${q.n} si sovrappone a ${p.n}`); return; }
    const vuoto = q.f0 - p.f1; if (!vuoto || vuoto >= MIN_SCHEDA * FPS) return;
    // scheda troppo breve fra due pezzi: la copre quello prima, o quello dopo, sempre dentro il guardato
    const a = Math.min(vuoto, margine(p) - (p.f1 - p.f0)); p.f1 += a; const resta = q.f0 - p.f1;
    if (resta && margine(q) - (q.f1 - q.f0) >= resta) q.f0 = p.f1; else if (resta) { const via = Math.ceil(MIN_SCHEDA * FPS) - resta; if (p.f1 - p.f0 - via >= MIN_PEZZO * FPS) p.f1 -= via; else ko.push(`scheda di ${(resta / FPS).toFixed(1)} s fra ${p.n} e ${q.n}`); }
  });
  intere(P, cop, T);
  const veri = (Array.isArray(T.veri) ? T.veri : []).map(v => T.frasi[v.n - 1]).filter(Boolean);
  // accanto a una frase vera di Dino il pezzo lascia 0,3 s; se ci sta sopra, piu sotto si ferma tutto
  veri.forEach(f => P.forEach(p => { const a = Math.floor((f.start - 0.3) * FPS), b = Math.ceil((f.start + f.dur + 0.3) * FPS); if (p.f0 < a && p.f1 > a && p.f1 <= (f.start + 0.05) * FPS) p.f1 = a; if (p.f1 > b && p.f0 < b && p.f0 >= (f.start + f.dur - 0.05) * FPS) p.f0 = b; }));
  P.forEach(p => {
    if (p.f1 - p.f0 < MIN_PEZZO * FPS) ko.push(`${p.n} dura ${((p.f1 - p.f0) / FPS).toFixed(1)} s`);
    if (veri.some(f => p.f0 / FPS < f.start + f.dur + 0.29 && p.f1 / FPS > f.start - 0.29)) ko.push(`${p.n} copre una frase vera di Dino`);
    if (p.f1 > T.dur * FPS) ko.push(`${p.n} oltre la fine`);
    p.massimo = p.f0 + margine(p);
  });
  return { pezzi: P, ko };
}

/** Le regole sul video vero: quota non scheda sulla durata intera, tratti di scheda fino alla fine della voce, riprese diverse. */
function regole(P, T, q) {
  const g = Object.assign({}, REGOLE, q || {}), ko = [], fine = fineVoce(T), tot = P.reduce((s, p) => s + (p.f1 - p.f0) / FPS, 0), quota = tot / T.dur;
  const conta = quota + P.reduce((s, p) => s + (p.ceduti || 0), 0) / FPS / T.dur;   // vedi intere()
  if (!(conta >= g.quota)) ko.push(`riprese per il ${Math.floor(quota * 100)}% del video, almeno ${Math.round(g.quota * 100)}%`);
  let da = 0; for (const p of P.concat([{ f0: fine * FPS, f1: Infinity }])) { const d = p.f0 / FPS - da; if (d > g.scheda + 0.05) ko.push(`scheda di ${d.toFixed(1)} s da ${da.toFixed(1)} s, al massimo ${g.scheda}`); da = Math.max(da, p.f1 / FPS); }
  const ids = P.filter(p => p.tipo === 'ripresa').map(p => p.id), diverse = new Set(ids).size;
  if (diverse < g.riprese) ko.push(`${diverse} riprese diverse, almeno ${g.riprese}`);
  if (diverse < ids.length) ko.push('una ripresa ripetuta');
  const tre = P.filter(p => p.tipo === '3d').map(p => p.id);
  if (tre.length > MAX_3D) ko.push(`${tre.length} scene 3D, al massimo ${MAX_3D}`); if (new Set(tre).size < tre.length) ko.push('una scena 3D ripetuta');
  return { ko, quota: r3(quota) };
}
module.exports = { FPS, X, REGOLE, PIXABAY, MAX_3D, SCENE_3D, scena3d, clipOk, MIN_SCHEDA, controlla, colloca, regole, fineVoce };

function prova() {
  const as = require('assert'), F = n => Array.from({ length: n }, (_, i) => `Questa frase numero ${i + 1} parla di magazzino e listino.`);
  const cop = { scene: [{ tipo: 'titolo', frasi: F(2) }, { tipo: 'capitolo', titolo: 'x', numero: 1 }, { tipo: 'elenco', frasi: F(8) }, { tipo: 'finale', frasi: F(2) }] };
  let t = 0.8; const frasi = [], scene = []; cop.scene.forEach(s => { const a = t; if (!s.frasi) t += 2; (s.frasi || []).forEach(() => { frasi.push({ start: t, dur: 4 }); t += 4.4; }); scene.push({ start: a, dur: t - a }); }); const T = { dur: t + 4, scene, frasi };
  const R = (n, da, fino, x) => ({ n: 'R' + n, tipo: 'ripresa', da: [].concat(da), fino: [].concat(fino), clip: Object.assign({ id: String(100 + n), url: 'https://cdn.pixabay.com/v/' + n + '.mp4', visto: [1, 9] }, x) }), G = (...p) => ({ v: 1, pezzi: p });
  const buona = () => G(R(1, 1, 1), R(2, 3, [4, 'magazzino']), R(3, [4, 'magazzino'], 4), R(4, 6, 6), R(5, 8, 8), R(6, 10, 10));
  as.deepStrictEqual(controlla(buona(), cop), []); let c = colloca(buona(), cop, T); as.deepStrictEqual(c.ko, []);
  as.deepStrictEqual([c.pezzi[0].f0, c.pezzi[0].f1], [0, Math.round(5.2 * 30)], 'la prima apre il video'); as.strictEqual(c.pezzi[1].f1, c.pezzi[2].f0, 'taglio netto sulla parola');
  as.strictEqual(c.pezzi[5].f1, Math.round(scene[3].start * 30) - 48, 'a fine scena torna la scheda, intera per 1,6 s');
  as.strictEqual(colloca(G(R(1, 1, 2, { visto: [1, 13] })), cop, T).pezzi[0].f1, Math.round(scene[1].start * 30), 'titolo: nessun taglio');
  { // pezzo corto in fondo: cade; scheda mai vista: resta coperta fino in fondo; scheda gia intera alla fine: niente cambia
    const corto = colloca(G(R(1, 3, 3), R(2, [10, 'magazzino'], 10)), cop, T).pezzi; as.ok(corto.length >= 1 && corto.every(p => p.f1 <= Math.round(scene[3].start * 30) - 48 && p.f1 - p.f0 >= 36), JSON.stringify(corto));
    const c3 = { scene: [{ tipo: 'tabella', frasi: F(2) }] }, T3 = { dur: 9, scene: [{ start: 0, dur: 8.8 }], frasi: [{ start: 0, dur: 4 }, { start: 4.4, dur: 4 }] };
    as.deepStrictEqual(colloca(G(R(1, 1, 1), R(2, 2, 2)), c3, T3).pezzi.map(p => [p.f0, p.f1]), [[0, 132], [132, 252]]);
    as.deepStrictEqual(colloca(G(R(1, 1, 1)), c3, T3).pezzi.map(p => [p.f0, p.f1]), [[0, 132]]); as.deepStrictEqual(colloca(G(R(1, 2, 2)), c3, T3).pezzi.map(p => [p.f0, p.f1]), [[132, 216]]);
  } as.deepStrictEqual(regole(c.pezzi, T).ko, []);
  // sbagliate di proposito: la forma
  const male = (f, re) => { const g = buona(); f(g); const k = controlla(g, cop); as.ok(k.some(x => re.test(x)), re + ': ' + k.join()); };
  male(g => { g.pezzi[1].clip.id = '101'; }, /usata due volte/); male(g => { g.pezzi[1].clip.url = 'https://evil.example/x.mp4'; }, /clip non valida/); male(g => { g.pezzi[1].clip.id = 'cv-abcd1'; }, /clip non valida/); male(g => { g.pezzi[1].clip = { id: 'cv-../x', visto: [1, 9] }; }, /clip non valida/); male(g => { g.pezzi[1].tipo = 'estratto'; }, /non ancora costruito/); male(g => { g.pezzi[1].tipo = 'x'; }, /tipo sconosciuto/);
  male(g => { g.pezzi[1].da = [99]; }, /"da" non trovato/); male(g => { g.pezzi[1].fino = [4, 'assente']; }, /"fino" non trovato/); male(g => { delete g.pezzi[1].clip.visto; }, /tratto guardato/); male(g => { g.regole = { quota: 0.2 }; }, /regola quota/); male(g => { g.regole = { scheda: 20 }; }, /regola scheda/); male(g => { g.pezzi[1].n = 'R1'; }, /ripetuto/);
  as.deepStrictEqual(controlla(null, cop), ['regia non valida']); as.deepStrictEqual(controlla(G(), cop), ['regia non valida']);
  const cv = buona(); cv.pezzi[1].clip = { id: 'cv-S1YbPl1NfI', visto: [1, 9] }; as.deepStrictEqual(controlla(cv, cop), [], 'Coverr senza indirizzo'); as.deepStrictEqual(colloca(cv, cop, T).ko, []);
  // scene 3D: solo dall elenco, senza indirizzo, due al massimo, nella quota ma non fra le riprese vere
  const TD = (g, i, k, x) => { g.pezzi[i].tipo = '3d'; g.pezzi[i].clip = Object.assign({ id: SCENE_3D[k].id, visto: [0, 6] }, x); return g; };
  const td = G(...buona().pezzi, R(7, 12, 12)); TD(td, 1, 0); as.deepStrictEqual(controlla(td, cop), []); c = colloca(td, cop, T); as.deepStrictEqual(c.ko, []); as.deepStrictEqual(regole(c.pezzi, T).ko, []);
  as.strictEqual(regole(c.pezzi, T).quota, regole(c.pezzi.map(p => Object.assign({}, p, { tipo: 'ripresa' })), T).quota, 'stesso peso nella quota');
  male(g => { g.pezzi[1].tipo = '3d'; }, /clip non valida/); male(g => { TD(g, 1, 0, { id: 'k3d-inventata' }); }, /clip non valida/); male(g => { TD(g, 1, 0, { id: 'k3d-../x' }); }, /clip non valida/); male(g => { TD(g, 1, 0, { url: 'https://cdn.pixabay.com/a.mp4' }); }, /clip non valida/);
  male(g => { g.pezzi[1].clip = { id: SCENE_3D[0].id, visto: [0, 6] }; }, /clip non valida/); male(g => { TD(g, 1, 0, { visto: [3, 60] }); }, /oltre la fine della scena/); male(g => { TD(TD(g, 1, 0), 3, 0); }, /usata due volte/); male(g => { TD(TD(TD(g, 1, 0), 2, 1), 3, 2); }, /3 scene 3D, al massimo 2/);
  // la scena 3D non fa numero: con 4 riprese vere e una scena mancano ancora le 5 riprese
  const q4 = buona(); q4.pezzi.splice(5, 1); TD(q4, 1, 0); as.ok(/4 riprese diverse, almeno 5/.test(regole(colloca(q4, cop, T).pezzi, T).ko.join()));
  const q3 = colloca(buona(), cop, T).pezzi; q3.slice(1, 4).forEach(p => { p.tipo = '3d'; p.id = SCENE_3D[0].id; }); as.ok(/3 scene 3D, al massimo 2.*una scena 3D ripetuta/.test(regole(q3, T).ko.join()));
  // mai oltre il tratto guardato: il pezzo si accorcia e il resto torna alla scheda
  c = colloca(G(R(1, 3, 4, { visto: [1, 6] })), cop, T); as.ok(c.pezzi[0].f1 - c.pezzi[0].f0 + X + 2 <= 5 * 30 && !c.ko.length);
  // scheda di un attimo fra due pezzi: si chiude, e se non si puo il pezzo si accorcia
  c = colloca(G(R(1, 3, [3, 'listino']), R(2, 4, 4)), cop, T); as.strictEqual(c.pezzi[0].f1, c.pezzi[1].f0);
  c = colloca(G(R(1, 3, [3, 'listino'], { visto: [1, 4.8] }), R(2, 4, 4, { visto: [1, 5.8] })), cop, T); as.ok((c.pezzi[1].f0 - c.pezzi[0].f1) / 30 >= MIN_SCHEDA - 0.04, JSON.stringify(c));
  c = colloca(G(R(1, 3, 3), R(2, 5, 5)), cop, Object.assign({ veri: [{ n: 4 }] }, T)); as.ok(!c.ko.length && c.pezzi[0].f1 / 30 <= frasi[3].start - 0.29 && c.pezzi[1].f0 / 30 >= frasi[3].start + frasi[3].dur + 0.29, 'accanto a Dino: 0,3 s di aria');
  as.ok(/copre una frase vera/.test(colloca(G(R(1, 3, 3)), cop, Object.assign({ veri: [{ n: 3 }] }, T)).ko.join())); as.ok(/sovrappone/.test(colloca(G(R(1, 3, 4), R(2, 4, 4)), cop, T).ko.join())); as.ok(/non corrispondono/.test(colloca(buona(), cop, { frasi: [], scene: [] }).ko.join()));
  // sbagliate di proposito: le regole
  const con = (...p) => regole(colloca(G(...p), cop, T).pezzi, T).ko.join('; ');
  as.ok(/riprese per il \d+% del video, almeno 45%/.test(con(R(1, 1, 1), R(2, 6, 6)))); as.ok(/scheda di 1\d\.\d s da/.test(con(R(1, 1, 1), R(2, 6, 6)))); as.ok(/2 riprese diverse, almeno 5/.test(con(R(1, 1, 1), R(2, 6, 6))));
  const due = colloca(buona(), cop, T).pezzi; due[1].id = due[0].id; as.ok(/ripetuta/.test(regole(due, T).ko.join()));
  console.log('prova dei pezzi: ok');
}
if (require.main === module) { if (process.argv[2] === '--prova') prova(); else { console.error('uso: pezzi.js --prova'); process.exit(2); } }
