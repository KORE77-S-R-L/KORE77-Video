/**
 * Prova degli eventi delle scene per il suono: node video/prova-eventi.js. Ogni tipo del catalogo, disegnato con il suo esempio, deve dare
 * eventi validi, in ordine, sul fotogramma e dentro la scena; la scena ferma (ritorno ad anello) nessuno; e il disegno non deve cambiare.
 */
'use strict';
const assert = require('assert'), M = require('./scene/index.js'), EV = require('./scene/disegni/eventi.js'), cat = require('./scene/catalogo.json').tipi;
const b = { x: 72, y: 290, w: 828, h: 680 };
let ko = 0, n = 0;
const prova = (nome, f) => { n++; try { f(); console.log('ok  ' + nome); } catch (e) { ko++; console.log('KO  ' + nome + ': ' + String(e.message).slice(0, 300)); } };
prova('le soglie: opacita a un quarto, colore a meta, spostamento a un decimo', () => {
  const v = (da, al) => Math.round(EV.visto({ da, al, t: 1 }) * 1000) / 1000;
  assert.strictEqual(v({ opacity: 0 }, { opacity: 1, duration: 1, ease: 'none' }), 1.25);
  assert.strictEqual(v(undefined, { color: '#fff', duration: 1, ease: 'none' }), 1.5);
  assert.strictEqual(v({ x: 0 }, { x: 9, duration: 1, ease: 'none' }), 1.1);
  assert.throws(() => v({ x: 0 }, { x: 9, duration: 1, ease: 'elastic.out' }), /curva sconosciuta/);
});
Object.keys(cat).forEach(tipo => prova(tipo, () => {
  const s = Object.assign({ tipo }, cat[tipo].esempio), D = 4.5, a = 5.7, ev = [], t1 = [], t2 = [], fermi = [];
  assert.deepStrictEqual(M.controllaScena(s), []);
  const h1 = M.scena('p', s, b, a, D, t1, false, { eventi: ev }), h2 = M.scena('p', s, b, a, D, t2, false, {});
  assert.ok(h1 === h2 && t1.join() === t2.join(), 'il disegno cambia');
  assert.ok(ev.length >= 1 && ev.length <= 16, 'eventi: ' + ev.length);
  ev.forEach((e, i) => assert.ok(EV.TIPI.indexOf(e.tipo) >= 0 && e.t >= a && e.t < a + D + 0.04 && Math.abs(e.t * 30 - Math.round(e.t * 30)) < 0.02 && (!i || e.t >= ev[i - 1].t), JSON.stringify(e)));
  M.scena('p', s, b, a, D, [], true, { eventi: fermi }); assert.strictEqual(fermi.length, 0);
}));
console.log(`${n - ko}/${n}`); process.exit(ko ? 1 : 0);
