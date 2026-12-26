// Test di video/tempo-suono.js: node video/prova-tempo-suono.js (suoni generati da suono.js, senza ffmpeg)
'use strict';
const assert = require('assert'), S = require('./suono.js'), M = require('./tempo-suono.js');
const DUR = 24.2, J = { dur: DUR, tagli: [3.82, 8.11, 12.4, 16.69, 20.03], cuore: [21.46, 22.42], titolo: 0.25, eventi: [[0.367, 'errore'], [2.3, 'battuta'], [4.7, 'conferma'], [5.667, 'errore'], [9, 'messaggio'], [9.733, 'messaggio'], [13.667, 'conferma'], [14.8, 'comparsa'], [17.433, 'conferma']].map(([t, tipo]) => ({ t, tipo })) };
const T = S.leggi(J, DUR), [l, r] = S.mescola(S.componi(T, 'x'), 0.8, 0.5, DUR), x = new Float32Array(Math.floor(l.length / 3));
for (let i = 0; i < x.length; i++) for (let k = 0; k < 3; k++) x[i] += (l[3 * i + k] + r[3 * i + k]) / 6;
const o = M.salite(x), sposta = ms => o.map((v, i) => o[i - Math.round(ms / 5)] || 0), piano = (n, ms) => Object.assign({}, T, { eventi: T.eventi.map((e, i) => i === n ? { t: e.t + ms / 1000, tipo: e.tipo } : e) });
const GUASTI = [60, 100, 200, -60, -100, -200];
const prove = {
  'suono a tempo: nessun avviso, tutti i suoni soli letti': () => { const q = M.controlla(o, T); assert.deepStrictEqual(q.avvisi, []); assert.ok(q.controllati === q.soli && q.controllati >= 9, JSON.stringify(q)); },
  'tutto l audio spostato: avviso da 60 ms, in anticipo e in ritardo': () => GUASTI.forEach(g => assert.ok(M.controlla(sposta(g), T).avvisi.length, g + ' ms')),
  'un suono solo spostato: avviso da 60 ms, con il tipo e i millesimi': () => GUASTI.forEach(g => { const a = M.controlla(o, piano(4, g)).avvisi; assert.ok(a.length === 1 && /^messaggio a .* ms$/.test(a[0]) && (g > 0) === /-\d+ ms/.test(a[0]), g + ' ' + a); }),
  'sotto la soglia: un fotogramma di scarto non avvisa': () => [30, -30].forEach(g => assert.deepStrictEqual(M.controlla(sposta(g), T).avvisi, [], g + ' ms')),
  'audio muto o pochi suoni: lo dice, non passa per buono': () => { assert.ok(/non ritrovati/.test(M.controlla(o.map(() => 0), T).avvisi[0])); assert.ok(/non controllabile/.test(M.controlla(o, Object.assign({}, T, { eventi: [], cuore: [] })).avvisi[0])); },
  'suoni saltati: scritti uno per uno, con tipo e secondo': () => { const q = M.controlla(o, Object.assign({}, T, { eventi: T.eventi.concat({ t: 9.1, tipo: 'errore' }) })); assert.ok(q.quali.length === q.saltati && q.quali.includes('errore 9.10') && q.quali.includes('messaggio 9.00'), JSON.stringify(q.quali)); },
  'soglia fissata prima della prova: 45 ms': () => assert.strictEqual(M.SOGLIA, 0.045)
};
let ko = 0; Object.keys(prove).forEach(n => { try { prove[n](); console.log('  ok  ' + n); } catch (e) { ko++; console.log('  KO  ' + n + '\n      ' + e.message); } });
console.log(ko ? ko + ' falliti' : 'tutti superati'); process.exit(ko ? 1 : 0);
