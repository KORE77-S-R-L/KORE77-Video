/*
 * Ambiente voce-5 del montaggio dei reel (29/12): i segreti della voce nuova si vedono solo con il metodo 5; senza, il lavoro non deve
 * nominare nessun ambiente. Legge l espressione vera di video.yml e la calcola con le regole di GitHub (campo che manca = null, == che
 * converte in numero, stringa vuota = nessun ambiente).   node video/prova-ambiente.js
 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const y = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'video.yml'), 'utf8').replace(/\r\n/g, '\n');
const righe = y.split('\n').filter(r => /^\s*environment:/.test(r));
assert.strictEqual(righe.length, 1, 'un solo environment nel workflow');
const m = /^ {4}environment: \$\{\{ (.+) \}\}$/.exec(righe[0]);
assert.ok(m, 'environment a livello di lavoro, tutto in una espressione');

const num = v => v === null || v === undefined ? 0 : typeof v === 'boolean' ? +v : typeof v === 'string' ? (v.trim() === '' ? 0 : Number(v)) : typeof v === 'number' ? v : NaN;
const uguali = (a, b) => typeof a === 'string' && typeof b === 'string' ? a.toLowerCase() === b.toLowerCase() : num(a) === num(b);
const js = m[1].replace(/(fromJSON\([^)]*\)[\w.]*|github[\w.]*) == (\d+)/g, 'uguali($1, $2)').replace(/([\w)])\.(?=[a-z])/g, '$1?.');
const ambiente = event => new Function('github', 'fromJSON', 'uguali', 'return ' + js)({ event }, JSON.parse, uguali);
const dispatch = d => ambiente({ inputs: { dati: JSON.stringify(d) } }), payload = d => ambiente({ client_payload: d });

const V = { testi: ['a', 'b', 'c', 'd', 'e'], canali: ['ig'] };
[dispatch, payload].forEach(f => {
  assert.strictEqual(f({ id: 'x', voce: Object.assign({ metodo: 5 }, V) }), 'voce-5', 'con il metodo 5');
  [{ id: 'x' }, { id: 'x', voce: V }, { id: 'x', voce: null }, { id: 'x', voce: Object.assign({ metodo: 4 }, V) }, { id: 'x', metodo: 5 }].forEach(d => assert.strictEqual(f(d), '', JSON.stringify(d)));
});
assert.strictEqual(ambiente({}), '', 'senza dati');

// i segreti della voce nuova stanno in un passo solo, che parte solo con il metodo 5
const passi = y.split(/\n(?= {6}- )/).filter(p => /secrets\.VOCE5_/.test(p));
assert.strictEqual(passi.length, 1, 'un solo passo vede i segreti VOCE5_*');
assert.ok(/\n {8}if: steps\.dati\.outputs\.voce5 == 'true'/.test(passi[0]), 'il passo parte solo con il metodo 5');
console.log('ambiente voce-5: solo con il metodo 5');
