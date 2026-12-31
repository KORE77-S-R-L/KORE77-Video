/**
 * Schermate dei video lunghi (31/12): scene della libreria unica (video/scene: prezzi a confronto, messaggi del cliente, promozioni, permessi...)
 * disegnate sopra la scheda per le frasi che le raccontano, al posto di riprese che non c entrano. Arrivano nel campo schermi della regia:
 *   regia.schermi: [ { n: 'S1', da: [frase, parola?], fino: [frase, parola?], tempi: [[frase, parola?], ...], titolo?, scena: { tipo, ... } } ]
 * frase: da 1, su tutte le frasi del copione, come i pezzi (lungo/pezzi.js). tempi: quando la voce nomina ogni cosa. Tempi, da e fino dentro la stessa scena.
 * tempi vuoti per i tipi che si muovono da soli (messaggi, accesso, corsa...). regia.miniatura (facoltativo, 18 lettere): la domanda della miniatura con il confronto.
 * Una schermata non valida si toglie con il motivo: sotto c e la scheda. Con Dino nel cerchio si stringe a sinistra. Contano come immagini nella quota (lungo/pezzi.js, regole), mai come riprese vere.
 *   node lungo/schermi.js --prova
 */
'use strict';
const M = require('../video/scene'), MO = require('./mostra.js');
M.registra(require('./scene/mercati.js'));   // scena solo di questo formato
const FPS = 30, MIN = 2.4, LETTURA = 0.9, PASSO = 0.35, MAX = 24, ACCANTO = 1.2, TITOLO = 42;   // secondi: durata minima, ultima cosa che entra prima della fine, vuoto che si chiude verso il pezzo accanto
const BOX = { x: 120, y: 190, w: 1680, h: 728 };
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r2 = x => Math.round(x * 100) / 100;
const frasiDi = cop => [].concat(...cop.scene.map((s, i) => (s.frasi || []).map(f => ({ f, i }))));

/** { ok: [{ ...schermata, a, b (secondi), v (tempi in secondi), scenaN }], ko: [motivi] }. pezzi: quelli di pezzi.js gia ai tempi veri, hanno la precedenza. */
function colloca(regia, cop, T, pezzi) {
  const ko = [], ok = [], fr = frasiDi(cop), testi = fr.map(x => x.f), P = (pezzi || []).map(p => [p.f0 / FPS, p.f1 / FPS]);
  const l = regia && regia.schermi; if (l == null) return { ok, ko };
  if (!Array.isArray(l) || l.length > MAX) return { ok, ko: ['schermate non valide'] };
  const nomi = new Set(), quando = q => MO.istante(q, testi, T.frasi);
  const una = (x, k) => {
    const n = `schermata ${(x && x.n) || k + 1}`, no = m => { ko.push(`${n}: ${m}`); };
    if (!x || !/^S[1-9][0-9]?$/.test(String(x.n)) || nomi.has(x.n) || !x.scena) return no('nome non valido o senza scena'); nomi.add(x.n);
    if (x.titolo != null && (typeof x.titolo !== 'string' || !x.titolo || x.titolo.length > TITOLO)) return no('titolo non valido');
    let q; try { q = M.controllaScena(Object.assign({ larga: true }, x.scena)); } catch (e) { q = ['dati non validi']; } if (q.length) return no(`${x.scena.tipo}: ${q.slice(0, 3).join('; ')}`);
    if (!Array.isArray(x.da) || !Array.isArray(x.fino) || !Array.isArray(x.tempi)) return no('senza tempi');
    let a = quando(x.da); const u = x.fino[0], fu = Number.isInteger(u) ? fr[u - 1] : null; if (a == null || !fu) return no('frase non trovata');
    const i = fr[x.da[0] - 1].i; if (fu.i !== i || u < x.da[0]) return no('a cavallo di due capitoli');
    if (x.da[1] == null && (x.da[0] === 1 || fr[x.da[0] - 2].i !== i)) a = x.da[0] === 1 ? 0 : T.scene[i].start;
    let b = x.fino[1] != null ? quando(x.fino) : u < fr.length && fr[u].i === i ? T.frasi[u].start : i < T.scene.length - 1 ? T.scene[i + 1].start : T.frasi[u - 1].start + T.frasi[u - 1].dur;
    if (b == null) return no('fine non trovata');
    let v = x.tempi.map(quando); if (v.some(t => t == null)) return no('un tempo non si trova nella voce');
    if (v.slice(0, MO.inOrdine(x.scena, v.length)).some((t, j, l) => j && t < l[j - 1] - 0.01)) return no('tempi non in ordine');
    // i pezzi stanno sopra: la schermata si ferma dove cominciano, o parte dove finiscono
    for (const [p, z] of P) { if (z <= a || p >= b) continue; if (p <= a + 0.05) a = z; else b = Math.min(b, p); }
    for (const y of ok) if (a < y.b - 0.01 && b > y.a + 0.01) return no('si sovrappone a ' + y.n);
    for (const [p, z] of P.concat(ok.map(y => [y.a, y.b]))) { if (a - z > 0 && a - z < ACCANTO) a = z; if (p - b > 0 && p - b < ACCANTO) b = p; }
    if (b - a < MIN) return no(`dura ${r2(Math.max(0, b - a))} s`);
    // le ultime cose si vedono almeno LETTURA secondi: se la voce le dice in fondo entrano un attimo prima
    v = v.map((t, j) => r2(Math.max(a + 0.15, Math.min(t, b - LETTURA - (v.length - 1 - j) * PASSO)))); if (v.length && b - a < LETTURA + v.length * PASSO) return no('troppo breve per ' + v.length + ' cose');
    // tabella: la prima riga c e subito. In attesa della parola restavano solo le intestazioni, uno schermo quasi vuoto per un secondo (31/12/2026)
    if (x.scena.tipo === 'tabella' && !x.scena.riempie && v.length) v[0] = r2(a + 0.02);
    ok.push(Object.assign({}, x, { a: Math.floor(a * 100 + 1e-6) / 100, b: r2(b), v, i }));
  };
  l.forEach((x, k) => { try { una(x, k); } catch (e) { ko.push(`schermata ${k + 1}: dati non validi`); } });   // una schermata sbagliata non ferma mai il video
  ok.sort((p, q) => p.a - q.a); return { ok, ko };
}

/** Mette le schermate nella pagina, sopra le schede. Torna le scritte mostrate, per il controllo. */
function disegna(o) {
  const { ok, tema, el, tl } = o, veri = o.veri || [], C = M.TEMI[tema], q = {}, dati = ok.map(x => Object.assign({ larga: true, viva: true }, x.a === 0 ? { subito: true } : {}, x.scena));   // viva: niente posti vuoti in attesa della voce; subito: il primo fotogramma del video ha gia il primo prezzo
  if (ok.length) M.scritte({ copertina: dati[0], punti: dati.slice(1) }).forEach((y, j) => { q[j] = y; });
  return ok.map((x, k) => {
    const D = r2(x.b - x.a), id = 'sch' + (k + 1), tempi = x.v.map((t, j) => r2(Math.max(!j && x.scena.tipo === 'tabella' && !x.scena.riempie ? 0.02 : 0.15, t - x.a)));
    const h = M.scena(id + 's', Object.assign({}, dati[k], { tempi }), BOX, x.a, D, tl, false, { tema, scala: 1.5, scritta: q[k], apre: x.a === 0 || x.scena.tipo === 'confronto' });
    const tit = x.titolo ? `<div class="mo mo-t" id="${id}-h" style="left:${BOX.x}px;top:76px;font-size:68px;white-space:nowrap;">${esc(x.titolo)}</div>` : '';
    // la camera si avvicina piano per tutta la schermata, come nelle schede: mai un immagine ferma
    tl.push(`tl.fromTo('#${id}-z', { scale: 1 }, { scale: ${r2(1 + Math.min(0.06, D * 0.007))}, duration: ${D}, ease: 'none' }, ${x.a});`);
    const dino = veri.some(y => y[0] < x.b - 0.01 && y[1] > x.a + 0.01), s = dino ? `transform:scale(${o.stringi});transform-origin:${BOX.x}px ${BOX.y}px;` : '';
    // 60: sopra le schede (2 + scena), sotto il cerchio di Dino (98-100, lungo/veri.js)
    el.push(`<div id="${id}" class="clip sc" data-start="${x.a}" data-duration="${D}" data-track-index="${20 + (k % 2)}" style="z-index:${60 + k};"><div class="fill" style="background:${C.fondo};"></div><div style="position:absolute;left:0;top:0;width:1920px;height:1080px;${s}"><div id="${id}-z" style="position:absolute;left:0;top:0;width:1920px;height:1080px;transform-origin:960px 540px;">${tit}${h}</div></div></div>`);
    return { n: x.n, scena: x.i + 1, tipo: x.scena.tipo, da: x.a, a: x.b };
  });
}
/** Il primo confronto di prezzi fra le schermate valide: serve alla miniatura e alla chiusura. */
const confronto = regia => { const x = ((regia && Array.isArray(regia.schermi) && regia.schermi) || []).find(y => y && y.scena && y.scena.tipo === 'confronto' && !M.controllaScena(Object.assign({ larga: true }, y.scena)).length); return x ? x.scena.canali : null; };
module.exports = { confronto, colloca, disegna, css: M.css, font: M.font, MIN, MAX };

function provaMercati() {
  const as = require('assert'), ok = { tipo: 'mercati', larga: true, esempio: true, fonte: 'Gestionale', base: '189 €', centro: 'K-Orchestrator', mercati: [['Italia', 'prezzo base', '189 €'], ['Francia', '+ 10 €', '199 €'], ['Germania', '+ 5%', '198 €']], nota: 'Una regola per ogni mercato' };
  const no = (x, re) => { const l = M.controllaScena(Object.assign({}, ok, x)).join(); as.ok(re.test(l), re + ' | ' + l); };
  as.deepStrictEqual(M.controllaScena(ok), []); no({ mercati: [['Italia', 'prezzo base', '189 €'], ['Francia', '+ 10 €', '209 €']] }, /il prezzo e 199/); no({ mercati: [['Italia', 'prezzo base', '189 €'], ['Francia', 'prezzo base', '189 €']] }, /stesso prezzo/); no({ mercati: [['Italia', 'maggiorato', '189 €'], ['Francia', '+ 10 €', '199 €']] }, /non e un conto/); no({ larga: false }, /solo nei video lunghi/); no({ esempio: undefined }, /esempio/);
  // stessi casi in K-Hub (youtube-schermi.test.js): base, regola, prezzo, passa
  [['20 €', '+ 1 €', '21,90 €', 0], ['20 €', '+ 1 €', '21 €', 1], ['20 €', '+ 4%', '20 €', 0], ['20 €', '+ 4%', '20,80 €', 1], ['20 €', '+ 4%', '21 €', 1], ['20 €', '+ 1%', '20 €', 0], ['189 €', '+ 10 €', '200 €', 0], ['189 €', '+ 10 €', '199 €', 1], ['189 €', '+ 5%', '198 €', 1], ['95 €', '+ 5%', '99,75 €', 1], ['95 €', '+ 5%', '99,80 €', 0], ['189 €', '+ 0%', '189 €', 0], ['1.250 €', '+ 10%', '1.375 €', 1], ['1250 €', '+ 10%', '1.375 €', 1], ['1.250 €', '- 250 €', '1.000 €', 1], ['1.250 €', '+ 10 €', '1.250 €', 0], ['20 €', '+ 1 €', '21.90 €', 0], ['189 €', 'listino', '189 €', 0]].forEach(([b, r, p, si]) => { const l = M.controllaScena(Object.assign({}, ok, { base: b, mercati: [['Italia', 'prezzo base', b], ['Francia', r, p]] })).filter(x => !/stesso prezzo/.test(x)); as.strictEqual(!l.length, !!si, [b, r, p, l].join(' ')); });
  as.ok(!M.TIPI.includes('mercati'), 'i reel non la conoscono');
  // la corsa: chi e indietro continua fino in fondo alla scena e il traguardo si vede; senza viva (reel) il disegno e quello di sempre
  const c = { tipo: 'corsa', larga: true, evento: 'Apertura', corsie: [['A mano', 'Settimane', false], ['Regole', 'Collegato', true]], tempi: [] }, f = x => { const tl = [], h = M.scena('q', Object.assign({}, c, x), { x: 120, y: 190, w: 1680, h: 728 }, 0, 10, tl, false, { scala: 1.5 }); return h + tl.join(); };
  as.ok(/q-z0/.test(f({ viva: true })) && /"scaleX":0.59/.test(f({ viva: true })) && !/q-z0|0\.59/.test(f({})));
  // il primo fotogramma del video: struttura e primo prezzo gia in scena
  const g = (a, x) => { const tl = [], el = []; disegna({ ok: [{ n: 'S1', a, b: a + 6, v: [a + 1, a + 3], i: 0, scena: { tipo: 'confronto', esempio: true, capo: 'Blazer blu notte', disegno: 'blazer blu', canali: [['Sito', '189 €'], ['Email', '159 €']] } }], tema: 'avorio', el, tl }); return tl.join('\n'); };
  as.ok(!/sch1s-p0', \{"opacity":0/.test(g(0)) && /sch1s-p0', \{"opacity":0/.test(g(8)) && /sch1s-p1', \{"opacity":0/.test(g(0)));
  as.ok(/sch1s-d1', \{"opacity":0/.test(g(0)) && !/sch1s-d0|sch2s-d/.test(g(0)) && !/sch1s-d1/.test(g(8)), 'in apertura il prezzo non ancora detto ha il suo segnaposto, che sparisce quando arriva');
}
function prova() {
  provaMercati();
  const as = require('assert'), fr = ['Sul sito il blazer costa di piu, per posta costa meno.', 'Il cliente chiede quale prezzo vale.', 'Qui cambia capitolo e si parla di regole.', 'La regola vale per ogni canale.'];
  const cop = { scene: [{ tipo: 'titolo', frasi: fr.slice(0, 2) }, { tipo: 'capitolo', numero: 1, titolo: 'x' }, { tipo: 'elenco', frasi: fr.slice(2) }] };
  const T = { dur: 26, frasi: [[0.8, 5], [6, 4], [13, 4], [17.2, 5]].map(x => ({ start: x[0], dur: x[1] })), scene: [{ start: 0, dur: 10.3 }, { start: 10.3, dur: 2.7 }, { start: 13, dur: 13 }] };
  const S = (n, o) => Object.assign({ n: 'S' + n, da: [1], fino: [1], tempi: [[1, 'sito'], [1, 'posta']], scena: { tipo: 'confronto', esempio: true, capo: 'Blazer', disegno: 'blazer blu', canali: [['Sito', '209 \u20ac'], ['Email', '189 \u20ac']] } }, o), R = (...l) => ({ v: 1, schermi: l });
  let q = colloca(R(S(1)), cop, T, []); as.deepStrictEqual(q.ko, []); as.strictEqual(q.ok[0].a, 0); as.strictEqual(q.ok[0].b, 6); as.ok(q.ok[0].v[0] < q.ok[0].v[1] && q.ok[0].v[1] <= 5.1);
  const no = (x, re, P) => { const y = colloca(R(x), cop, T, P || []); as.strictEqual(y.ok.length, 0); as.ok(re.test(y.ko.join()), y.ko.join()); };
  no(S(1, { n: 'X' }), /nome/); no(S(1, { fino: [3] }), /capitoli/); no(S(1, { tempi: [[1, 'marte']] }), /non si trova/); no(S(1, { tempi: [[1, 'posta'], [1, 'sito']] }), /ordine/); no(S(1, { scena: { tipo: 'boh' } }), /boh/); no(S(1, { scena: { tipo: 'confronto' } }), /confronto/); no(S(1), /dura/, [{ f0: 0, f1: 150 }]);
  q = colloca(R(S(1), S(2)), cop, T, []); as.strictEqual(q.ok.length, 1); as.ok(/sovrappone/.test(q.ko[0]));
  q = colloca(R(S(1)), cop, T, [{ f0: 150, f1: 300 }]); as.strictEqual(q.ok[0].b, 5, 'si ferma dove comincia la ripresa');
  [60, 61, 62].forEach(f => { const y = colloca(R(S(1, { tempi: [] , scena: { tipo: 'messaggi', nome: 'Ufficio', messaggi: [['noi', 'a'], ['loro', 'b'], ['noi', 'c']], esito: 'd' } })), cop, T, [{ f0: 0, f1: f }]); as.ok(y.ok[0].a <= f / 30 && y.ok[0].a > (f - 1) / 30, 'mai un fotogramma di scheda dopo la ripresa'); });
  const TB = o => S(1, { tempi: [[1, 'posta'], [1, 'posta']], scena: Object.assign({ tipo: 'tabella', esempio: true, colonne: ['Dove', 'Cosa'], righe: [['Sito', 'Ritocchi'], ['Email', 'Promo']] }, o) });
  q = colloca(R(TB()), cop, T, []); as.deepStrictEqual(q.ko, []); as.ok(q.ok[0].v[0] - q.ok[0].a < 0.04 && q.ok[0].v[1] > q.ok[0].v[0] + 0.3, 'tabella: la prima riga subito, la seconda con la voce');
  q = colloca(R(Object.assign(TB({ riempie: [1, 1] }), { tempi: [[1, 'posta']] })), cop, T, []); as.deepStrictEqual(q.ko, []); as.ok(q.ok[0].v[0] - q.ok[0].a > 0.3, 'tabella da riempire: la casella aspetta la voce');
  const M4 = S(3, { da: [4], fino: [4], tempi: [], scena: { tipo: 'messaggi', nome: 'Ufficio', messaggi: [['noi', 'a'], ['loro', 'b'], ['noi', 'c']], esito: 'd' } }); q = colloca(R(M4), cop, T, []); as.deepStrictEqual(q.ko, []); as.strictEqual(q.ok[0].b, 22.2);
  const el = [], tl = []; disegna({ ok: colloca(R(S(1), M4), cop, T, []).ok, tema: 'avorio', el, tl, stringi: 0.83, veri: [[18, 20]] }); as.strictEqual(el.length, 2); as.ok(!/scale\(0.83\)/.test(el[0]) && /scale\(0.83\)/.test(el[1])); as.ok(tl.some(x => /sch1-z/.test(x)));
  as.ok(/z-index:60/.test(el[0]), 'sotto il cerchio'); [[true], ['1'], [null], []].forEach(f => as.strictEqual(colloca(R(S(1, { fino: f })), cop, T, []).ok.length, 0)); [null, 3, 'x', []].forEach(x => as.strictEqual(colloca(R(x), cop, T, []).ok.length, 0));
  as.strictEqual(colloca({ v: 1 }, cop, T, []).ok.length, 0); as.strictEqual(confronto(R(S(1))).length, 2); as.strictEqual(confronto({}), null);
  console.log('schermate: prove ok');
}
if (require.main === module) { if (process.argv[2] === '--prova') prova(); else { console.error('uso: schermi.js --prova'); process.exit(2); } }
