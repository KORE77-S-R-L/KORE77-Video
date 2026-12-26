/**
 * Prova degli eventi delle scene per il suono: node video/prova-eventi.js. Ogni tipo del catalogo, disegnato con il suo esempio, deve dare
 * eventi validi, in ordine, sul fotogramma e dentro la scena; la scena ferma (ritorno ad anello) nessuno; e il disegno non deve cambiare.
 */
'use strict';
const assert = require('assert'), M = require('./scene/index.js'), EV = require('./scene/disegni/eventi.js'), cat = require('./scene/catalogo.json').tipi;
const b = { x: 72, y: 290, w: 828, h: 680 };
let ko = 0, n = 0;
const prova = (nome, f) => { n++; try { f(); console.log('ok  ' + nome); } catch (e) { ko++; console.log('KO  ' + nome + ': ' + String(e.message).slice(0, 300)); } };
prova('le soglie: opacita al 15%, movimento al 4%, colore a un quarto', () => {
  const v = (da, al) => Math.round(EV.visto({ da, al, t: 1 }) * 1000) / 1000;
  assert.strictEqual(v({ opacity: 0 }, { opacity: 1, duration: 1, ease: 'none' }), 1.15);
  assert.strictEqual(v(undefined, { color: '#fff', duration: 1, ease: 'none' }), 1.25);
  assert.strictEqual(v({ x: 0 }, { x: 9, duration: 1, ease: 'none' }), 1.04);
  assert.throws(() => v({ x: 0 }, { x: 9, duration: 1, ease: 'elastic.out' }), /curva sconosciuta/);
});
Object.keys(cat).forEach(tipo => prova(tipo, () => {
  const s = Object.assign({ tipo }, cat[tipo].esempio), D = 4.5, a = 5.7, ev = [], t1 = [], t2 = [], fermi = [];
  assert.deepStrictEqual(M.controllaScena(s), []);
  const h1 = M.scena('p', s, b, a, D, t1, false, { eventi: ev }), h2 = M.scena('p', s, b, a, D, t2, false, {});
  assert.ok(h1 === h2 && t1.join() === t2.join(), 'il disegno cambia');
  assert.ok(ev.length >= 1 && ev.length <= 18, 'eventi: ' + ev.length);
  ev.forEach((e, i) => assert.ok(EV.TIPI.indexOf(e.tipo) >= 0 && e.t >= a && e.t < a + D + 0.04 && Math.abs(e.t * 30 - Math.round(e.t * 30)) < 0.02 && (!i || e.t >= ev[i - 1].t), JSON.stringify(e)));
  M.scena('p', s, b, a, D, [], true, { eventi: fermi }); assert.strictEqual(fermi.length, 0);
}));
prova('capi con sfumature: ognuno ha le sue, anche con tre capi in due scene e uno nascosto', () => {
  const navy = cat.capi.esempio && Object.assign({ tipo: 'capi' }, cat.capi.esempio, { disegno: 'blazer navy' }), metro = Object.assign({ tipo: 'misura' }, cat.misura.esempio, { disegno: 'blazer navy' });
  const pagina = () => M.scena('p0', navy, b, 0, 4.5, [], false, {}) + M.scena('p1', navy, b, 4.5, 4.5, [], false, {}) + M.scena('p2', metro, b, 9, 4.5, [], false, {});
  const h = pagina(), id = [...h.matchAll(/\bid="([^"]+)"/g)].map(x => x[1]), capi = h.split('<svg').filter(x => /url\(#bz-/.test(x));
  assert.strictEqual(capi.length, 7); assert.strictEqual(new Set(id).size, id.length, 'id ripetuti'); assert.strictEqual(pagina(), h, 'stessi dati, disegno diverso');
  capi.forEach(x => [...x.matchAll(/url\(#([^)]+)\)/g)].forEach(u => assert.ok(x.includes('id="' + u[1] + '"'), 'sfumatura presa da un altro capo: ' + u[1])));
  Object.keys(cat).filter(t => cat[t].campi && cat[t].campi.disegno).forEach(t => { const y = M.scena('q', Object.assign({ tipo: t }, cat[t].esempio, { disegno: 'blazer navy' }), b, 0, 4.5, [], false, {}); assert.ok(/id="bz-d-q/.test(y), t + ': capo senza sigla sua'); });
});
prova('fondi pieni: la scritta con una riga sua sale a 44', () => {
  const { grande } = require('./pieno.js');
  ['capi', 'misura', 'tabella'].forEach(t => assert.ok(/font-size:44px;line-height:\d+px;[^"]*"[^>]*>(Numeri|Dati)&nbsp;/.test(grande(M.scena('p', Object.assign({ tipo: t }, cat[t].esempio, { esempio: true }), b, 0, 4.5, [], false, { scritta: 'si' }))), t));
});
prova('TikTok senza scene: un suono per ogni testo che compare, mai negli altri formati ne quando ci sono le scene', () => {
  const os = require('os'), fs = require('fs'), path = require('path'), H = require('./hf-reel.js'), img = f => path.join(__dirname, '../tutorial/assets', f), p = { titolo: 'Titolo del punto', testo: 'Testo del punto.' };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eventi-')), logo = img(fs.readdirSync(img('')).find(f => /\.png$/.test(f)));
  const d = { id: 'prova', formato: 'testo', titolo: 'Titolo di prova', sottotitolo: 'Sottotitolo di prova', modello: 'notte', punti: [p, p, p], chiusuraTitolo: 'Chiusura', chiusuraTesto: 'Testo.', logo, cuore: logo, gsap: __filename };
  const eventi = (x, tt) => { H.attivaTiktok(tt); return H.progetto(Object.assign({}, d, x), path.join(dir, 'x'), 'reel').tempi.eventi; };
  const e = eventi({}, true), a = [3, 6, 9], c = 12;   // senza musica i tempi sono fissi: copertina e schede di 3 s
  assert.deepStrictEqual(e.map(x => x.tipo), Array(9).fill('comparsa'));
  [0.9].concat(...a.map(x => [x + 0.15, x + 0.7]), [c + 0.7, c + 1.1]).forEach((t, i) => assert.ok(e[i].t > t && e[i].t < t + 0.15 && Math.abs(e[i].t * 30 - Math.round(e[i].t * 30)) < 0.02, i + ': ' + e[i].t + ' per ' + t));
  assert.strictEqual(eventi({}, false), undefined, 'reel');
  const s = Object.assign({ tipo: 'corsa' }, cat.corsa.esempio), m = { copertina: s, punti: [s, s, s] }, k = eventi({ formato: undefined, mostra: m }, true);
  assert.ok(k.length > 9 && !k.some(x => Math.abs(x.t - e[0].t) < 0.001 && x.tipo === 'comparsa'), 'con le scene solo i loro eventi'); fs.rmSync(dir, { recursive: true, force: true });
});
prova('corsa: esito di 28 caratteri solo con sbaglia', () => {
  const c = (n, x) => M.controllaScena(Object.assign({ tipo: 'corsa' }, cat.corsa.esempio, { corsie: [['Noi', 'M'.repeat(n), true], ['Loro', 'In attesa', false]] }, x)).length;
  assert.deepStrictEqual([c(22), c(23), c(28, { sbaglia: true }), c(29, { sbaglia: true })].map(Boolean), [false, true, false, true]);
});
console.log(`${n - ko}/${n}`); process.exit(ko ? 1 : 0);
