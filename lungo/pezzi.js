/**
 * Voce 4 dei video lunghi (27/12, audit): quali frasi si dicono di seguito. Un pezzo e fatto di 2-3 frasi e dura 8-14 secondi stimati, li le
 * misure della voce sono affidabili; non passa mai da un capitolo all altro, finisce prima di una frase vera di Dino, resta intero in una parte.
 *   const { pezzi, parti } = dividi(copione, 8)   pezzi: [[1, 2], [3, 4, 5]] numeri di frase da 1; parti: [0, 3] la parte di ogni pezzo
 *   node lungo/pezzi.js --prova      node lungo/pezzi.js <copione.json>   stampa la divisione (solo numeri)
 */
'use strict';
const SECONDI = 0.0524;   // secondi per carattere, misurati su 33 frasi della voce 4 (27/12); scarto dell 11% fra frase e frase
const MIN = 8, MAX = 14, PIENO = 3;
const secondi = f => String(f).trim().length * SECONDI;
const SOLA = 40, SCENA = 3;   // una frase sola solo se non c e altro modo; a pari durata il pezzo resta nella stessa scena

/** Costo di un pezzo: fuori da 8-14 secondi pesa sempre di piu, e troppo lungo e peggio che corto. */
function costo(p) {
  const d = p.reduce((s, x) => s + x.s, 0);
  return (d < MIN ? (MIN - d) ** 2 : d > MAX ? 3 * (d - MAX) ** 2 : 0) + (p.length === 1 ? SOLA : 0) + SCENA * p.filter((x, i) => i && x.scena !== p[i - 1].scena).length;
}
/** Un tratto di frasi di seguito, la divisione che costa meno. */
function taglia(f) {
  const m = [{ c: 0, p: [] }];
  for (let i = 1; i <= f.length; i++) for (let k = 1; k <= Math.min(PIENO, i); k++) {
    const q = f.slice(i - k, i), c = m[i - k].c + costo(q);
    if (!m[i] || c < m[i].c - 1e-9) m[i] = { c, p: m[i - k].p.concat([q]) };
  }
  return m[f.length].p;
}
function dividi(cop, quante) {
  const tratti = [[]]; let n = 0;
  cop.scene.forEach((s, scena) => {
    if (s.tipo === 'capitolo') tratti.push([]);
    const vere = (Array.isArray(s.veri) ? s.veri : []).map(x => Number(x && x.frase));   // come estratti.js: posto della frase nella scena, da 0
    (s.frasi || []).forEach((t, i) => { n++; if (vere.includes(i)) tratti.push([]); tratti[tratti.length - 1].push({ n, s: secondi(t), scena }); });
  });
  const p = [].concat(...tratti.filter(t => t.length).map(taglia)), peso = p.map(x => x.reduce((s, y) => s + y.s, 0));
  // il pezzo piu lungo per primo, nella parte piu scarica: le parti finiscono quasi insieme
  const carico = Array(quante).fill(0), parti = Array(p.length);
  p.map((_, i) => i).sort((a, b) => peso[b] - peso[a] || a - b).forEach(i => { const k = carico.indexOf(Math.min(...carico)); parti[i] = k; carico[k] += peso[i]; });
  return { pezzi: p.map(x => x.map(y => y.n)), parti, secondi: peso.map(x => Math.round(x * 10) / 10) };
}
module.exports = { dividi, secondi, MIN, MAX };

if (require.main === module) {
  if (process.argv[2] !== '--prova') { const c = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8')); console.log(JSON.stringify(dividi(c, 8))); process.exit(0); }
  const assert = require('assert'), fr = (k, l) => Array.from({ length: k }, () => 'x'.repeat(l || 76)), sc = (tipo, frasi) => (frasi ? { tipo, frasi } : { tipo });
  const cop = scene => ({ scene }), J = JSON.stringify;
  const giusto = (c, quante) => {   // le regole che valgono sempre
    const d = dividi(c, quante), tutte = [].concat(...d.pezzi), cap = [], vere = []; let n = 0, k = 0; c.scene.forEach(s => { if (s.tipo === 'capitolo') k++; (s.frasi || []).forEach((t, i) => { cap[++n] = k; if ((s.veri || []).some(v => v.frase === i)) vere.push(n); }); });
    assert.deepStrictEqual(tutte, Array.from({ length: n }, (_, i) => i + 1), 'ogni frase una volta sola e in ordine');
    d.pezzi.forEach(p => { assert.ok(p.length >= 1 && p.length <= 3, 'da 1 a 3 frasi: ' + p); assert.strictEqual(new Set(p.map(x => cap[x])).size, 1, 'a cavallo di un capitolo: ' + p); });
    vere.forEach(v => assert.ok(d.pezzi.some(p => p[0] === v), 'un pezzo comincia alla frase vera ' + v));
    assert.strictEqual(d.parti.length, d.pezzi.length); d.parti.forEach(x => assert.ok(x >= 0 && x < quante)); return d;
  };
  const prove = [
    ['mai a cavallo di un capitolo', () => { const d = giusto(cop([sc('valori', fr(3)), sc('capitolo'), sc('schema', fr(4))]), 8); assert.strictEqual(J(d.pezzi), '[[1,2,3],[4,5],[6,7]]'); }],
    ['tre frasi lunghe: mai un pezzo da tre', () => { const d = giusto(cop([sc('valori', fr(4, 130))]), 8); assert.strictEqual(J(d.pezzi), '[[1,2],[3,4]]'); }],
    ['frasi corte: pezzi da tre', () => { const d = giusto(cop([sc('valori', fr(6, 60))]), 8); assert.strictEqual(J(d.pezzi), '[[1,2,3],[4,5,6]]'); }],
    ['una frase sola nel capitolo resta sola', () => { const d = giusto(cop([sc('valori', fr(2)), sc('capitolo'), sc('schema', fr(1, 30)), sc('capitolo'), sc('elenco', fr(2))]), 8); assert.strictEqual(J(d.pezzi), '[[1,2],[3],[4,5]]'); }],
    ['due scene da una frase stanno insieme', () => { const d = giusto(cop([sc('valori', fr(1)), sc('schema', fr(1)), sc('finale', fr(2))]), 8); assert.strictEqual(J(d.pezzi), '[[1,2],[3,4]]'); }],
    ['a pari durata il pezzo resta nella scena', () => { const d = giusto(cop([sc('valori', fr(2, 80)), sc('schema', fr(3, 80))]), 8); assert.strictEqual(J(d.pezzi), '[[1,2],[3,4,5]]'); }],
    ['meglio due scene insieme che un pezzo troppo lungo', () => { const d = giusto(cop([sc('valori', fr(3, 100)), sc('schema', fr(3, 100))]), 8); assert.strictEqual(J(d.pezzi), '[[1,2],[3,4],[5,6]]'); }],
    ['il pezzo finisce prima della frase vera', () => { const d = giusto(cop([sc('valori', fr(1)), Object.assign(sc('schema', fr(5)), { veri: [{ frase: 1 }] })]), 8); assert.strictEqual(J(d.pezzi), '[[1,2],[3,4],[5,6]]'); giusto(cop([Object.assign(sc('valori', fr(6)), { veri: [{ frase: 2 }, { frase: 5 }] })]), 8); }],
    ['70 frasi: durate giuste e parti pari', () => {
      const d = giusto(cop(Array.from({ length: 7 }, (_, i) => [sc('capitolo'), sc('schema', fr(5, 60 + 5 * i)), sc('elenco', fr(5, 90 - 5 * i))]).flat()), 8);
      assert.ok(d.secondi.every(x => x >= 6 && x <= MAX + 0.5) && d.secondi.filter(x => x >= MIN).length >= 0.7 * d.secondi.length, 'durate ' + d.secondi); const c = Array(8).fill(0); d.pezzi.forEach((p, i) => { c[d.parti[i]] += d.secondi[i]; }); assert.ok(Math.max(...c) - Math.min(...c) <= MAX, 'carichi ' + c);
    }],
    ['meno pezzi che parti: qualche parte resta vuota', () => { const d = giusto(cop([sc('valori', fr(4))]), 8); assert.strictEqual(new Set(d.parti).size, d.pezzi.length); }],
    ['il copione di esempio', () => { const d = giusto(require('./esempio.json'), 8); assert.ok(d.pezzi.length >= 16 && !d.pezzi.some(p => p.length === 1), J(d.pezzi)); }]
  ];
  let ko = 0; prove.forEach(([n, f]) => { try { f(); console.log('ok  ' + n); } catch (e) { ko++; console.log('KO  ' + n + ': ' + e.message.split('\n')[0]); } });
  console.log(ko ? ko + ' KO' : 'prova dei pezzi: ok'); process.exit(ko ? 1 : 0);
}
