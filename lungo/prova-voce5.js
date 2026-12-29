/**
 * Voce nuova (metodo 5) nei video lunghi (29/12): si accende solo con voce.metodo = 5 e la consegna privata; spenta, dati e lavori sono quelli di
 * sempre; i suoi segreti li vede solo riferimento.py. Legge le espressioni vere di video-lungo.yml.   node lungo/prova-voce5.js
 */
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const { prepara } = require('./prepara.js'), cop = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'esempio.json'), 'utf8'));
const consegna = { v: 1, lancio: 'a'.repeat(32), blocchi: ['x'] }, dati = o => Object.assign({ id: 'prova-voce5', copione: cop() }, o);
// dati
const base = JSON.stringify(prepara(dati({ consegna })));
[{ voce: null }, { voce: {} }, { voce: { metodo: null } }].forEach(v => assert.strictEqual(JSON.stringify(prepara(dati(Object.assign({ consegna }, v)))), base, 'spenta: dati identici'));
assert.ok(!/metodo/.test(base) && prepara(dati()).ko === undefined);
const p5 = prepara(dati({ consegna, voce: { metodo: 5 } })); assert.ok(p5.voce5 === true && p5.copione.metodo === 5);
delete p5.copione.metodo; p5.voce5 = false; assert.strictEqual(JSON.stringify(p5), base, 'accesa: cambia solo il metodo');
assert.deepStrictEqual(prepara(dati({ voce: { metodo: 5 } })).ko, ['la voce nuova richiede la consegna privata']);
[4, '5', true, 0].forEach(m => assert.deepStrictEqual(prepara(dati({ consegna, voce: { metodo: m } })).ko, ['metodo della voce sconosciuto']));
const c = cop(); c.metodo = 5; assert.ok(!('metodo' in prepara({ id: 'prova-voce5', copione: c }).copione), 'mai acceso dal copione');
// lavori: quali partono
const y = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'video-lungo.yml'), 'utf8').replace(/\r/g, '');
const lavoro = n => { const t = y.split('\n  ' + n + ':\n')[1]; assert.ok(t, n); return t.split(/\n  [a-z0-9]+:\n/)[0]; };
const espr = (n, k) => { const r = new RegExp('\\n {4}' + k + ': (.*)').exec('\n' + lavoro(n))[1].replace(/ +# .*$/, ''); return (/^\$\{\{ (.*) \}\}$/.exec(r) || [0, r])[1]; };
const calcola = (e, x) => new Function('github', 'needs', 'fromJSON', 'inputs', 'cancelled', 'return ' + e)({ event_name: x.evento || 'workflow_dispatch' }, x.needs, JSON.parse, { dati: '{}' }, () => false);
const needs = (v5, da, voce, voce5) => ({ prepara: { result: 'success', outputs: { voce5: v5, frasi_da: da } }, voce: { result: voce }, voce5: { result: voce5 } });
const parte = (n, x) => !!calcola(espr(n, 'if'), x);
for (const [v5, da, voce, voce5, audio] of [['', '', true, false, true], ['true', '', false, true, true], ['', '123456', false, false, true], ['true', '123456', false, false, true]]) {
  const x = { needs: needs(v5, da) }; assert.deepStrictEqual([parte('voce', x), parte('voce5', x)], [voce, voce5], 'lavori della voce ' + v5 + da);
  const r = s => s ? 'success' : 'skipped'; assert.strictEqual(parte('audio', { needs: needs(v5, da, r(voce), r(voce5)) }), audio);
  assert.strictEqual(parte('voce5', { needs: needs(v5, da), evento: 'push' }), false);
  ['voce5', 'audio'].forEach(n => assert.strictEqual(calcola(espr(n, 'environment'), x), v5 ? 'voce-5' : '', 'ambiente di ' + n));
}
[['', 'failure', 'skipped'], ['true', 'skipped', 'failure'], ['true', 'skipped', 'skipped'], ['', 'skipped', 'skipped']].forEach(([v5, a, b]) => assert.strictEqual(parte('audio', { needs: needs(v5, '', a, b) }), false, 'senza frasi niente mix'));
const R = /voce=\$\{\{ (.*?) \}\} audio/.exec(y)[1]; assert.strictEqual(calcola(R, { needs: needs('true', '', 'skipped', 'failure') }), 'failure'); assert.strictEqual(calcola(R, { needs: needs('', '', 'failure', 'skipped') }), 'failure'); assert.strictEqual(calcola(R, { needs: needs('', '123456', 'skipped', 'skipped') }), 'success');
assert.strictEqual((y.match(/\n {4}environment:/g) || []).length, 2, 'ambiente solo in voce5 e audio');
// segreti: due passi, tutti e due fanno girare solo riferimento.py, e chi installa o genera non li vede
const passi = y.split(/\n(?= {6}- )/), segreti = passi.filter(p => /secrets\.VOCE5_/.test(p)); assert.strictEqual(segreti.length, 2);
segreti.forEach(p => { assert.ok(/\n {8}if: needs\.prepara\.outputs\.voce5 == 'true'\n/.test(p)); assert.deepStrictEqual(p.split('\n').filter(r => /^ {8}run:/.test(r)), ['        run: python3 -I -S video/riferimento.py /tmp/voce5']); assert.ok(!/run: \|/.test(p)); });
['voce5', 'audio'].forEach(n => assert.ok(/name: Via il riferimento\n {8}if: always\(\)\n {8}run: rm -rf \/tmp\/voce5 /.test(lavoro(n)), n + ': riferimento cancellato sempre'));
const v5 = lavoro('voce5').split(/\n(?= {6}- )/).filter(p => /^ {6}- name: Voce\n/.test(p))[0]; assert.ok(!/secrets\./.test(v5) && /test -s \/tmp\/voce5\/rif\.flac/.test(v5));
// gli altri passi di voce5 sono quelli di voce, parola per parola
const nomi = n => lavoro(n).split(/\n(?= {6}- )/).slice(1).map(p => p.replace(/\n {6}#.*$/, '').trim()), A = nomi('voce'), B = nomi('voce5');
assert.deepStrictEqual(A.filter(p => !/^- name: Voce\n/.test(p)), B.filter(p => !/^- name: (Voce|Voce nuova, riferimento|Via il riferimento)\n/.test(p)), 'passi comuni diversi fra voce e voce5');
console.log('voce nuova nei video lunghi: ok (spenta dati e lavori di sempre, segreti solo a riferimento.py)');
