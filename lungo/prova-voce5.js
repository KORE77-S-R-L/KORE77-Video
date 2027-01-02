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
// adattamento della voce nuova (30/12): solo un numero di parti, solo con il metodo 5, mai dal copione; assente = dati identici
const n5 = JSON.stringify(prepara(dati({ consegna, voce: { metodo: 5 } })));
[{ cadenza: null }, {}].forEach(x => assert.strictEqual(JSON.stringify(prepara(dati({ consegna, voce: Object.assign({ metodo: 5 }, x) }))), n5));
const pc = prepara(dati({ consegna, voce: { metodo: 5, cadenza: 2 } })); assert.ok(pc.cadenza === 2 && pc.copione.cadenza === 2); delete pc.cadenza; delete pc.copione.cadenza; assert.strictEqual(JSON.stringify(pc), n5, 'solo il suo campo');
{ const pf = prepara(dati({ consegna, voce: { metodo: 5, cadenza: 2, forza: 0.8 } })); assert.ok(!pf.ko && pf.cadenza === 2, 'forza della cadenza scelta da K-Hub (2/1/2027): la legge video/adattamento.js dai dati del lancio'); }
[{ metodo: 5, cadenza: '2' }, { metodo: 5, cadenza: 9 }, { cadenza: 2 }, { metodo: 5, cadenza: 2, forza: 3 }, { metodo: 5, forza: 0.8 }].forEach(v => assert.deepStrictEqual(prepara(dati({ consegna, voce: v })).ko, ['adattamento della voce non valido']));
{ const q = cop(); q.cadenza = 2; assert.ok(!('cadenza' in prepara(dati({ consegna, copione: q, voce: { metodo: 5 } })).copione)); }
// un brano solo, sempre (30/12): senza il campo il lavoro audio cadeva dopo un quarto d ora, ora si ferma qui con il suo motivo
[undefined, null, [], 'x', [cop().musica[0], cop().musica[0]]].forEach(m => { const q = cop(); if (m === undefined) delete q.musica; else q.musica = m; assert.deepStrictEqual(prepara(dati({ copione: q })).ko, ['serve un brano solo nella musica'], JSON.stringify(m)); });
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
// l adattamento si ritira dopo il riferimento e prima della voce, con la sola chiave della consegna; se manca il lavoro si ferma
['voce5'].forEach(n => { const q = lavoro(n).split(/\n(?= {6}- )/), i = q.findIndex(x => /name: Voce nuova, adattamento\n/.test(x)), a = q[i]; assert.ok(/name: Voce nuova, riferimento\n/.test(q[i - 1]) && /name: (Voce|Frasi, musica e mix.*)\n/.test(q[i + 1]), n);
  assert.ok(/\n {8}if: needs\.prepara\.outputs\.cadenza == 'true'\n/.test(a) && !/continue-on-error/.test(a) && /node video\/adattamento\.js prendi/.test(a)); assert.deepStrictEqual(a.match(/secrets\.\w+/g), ['secrets.CONSEGNA_CHIAVE']); });
assert.strictEqual((y.match(/adattamento\.js prendi/g) || []).length, 1);
// nel lavoro audio lo ritira ripara.sh, solo quando c e una frase da rifare: la chiave arriva solo se i dati lo chiedono e se ne va subito
{ const q = lavoro('audio'), cc = /\n {10}CC: \$\{\{ (.*?) \}\}/.exec(q)[1], val = c => new Function('needs', 'secrets', 'return ' + cc)({ prepara: { outputs: { cadenza: c } } }, { CONSEGNA_CHIAVE: 'segreto' }); assert.deepStrictEqual([val('true'), val(''), val(undefined)], ['segreto', '', '']);
  assert.ok(!/Voce nuova, adattamento/.test(q) && (q.match(/tutorial\/ripara\.sh "\$M"/g) || []).length === 1 && /rm -rf \/tmp\/voce5 \/tmp\/v5-\* \/tmp\/kc\n/.test(q)); }
require('./prova-ripara.js'); assert.ok(/\n {6}cadenza: \$\{\{ steps\.\w+\.outputs\.cadenza \}\}\n/.test(lavoro('prepara')));
['voce5', 'audio'].forEach(n => assert.ok(/name: Via il riferimento\n {8}if: always\(\)\n {8}run: rm -rf \/tmp\/voce5 /.test(lavoro(n)), n + ': riferimento cancellato sempre'));
const v5 = lavoro('voce5').split(/\n(?= {6}- )/).filter(p => /^ {6}- name: Voce\n/.test(p))[0]; assert.ok(!/secrets\./.test(v5) && /test -s \/tmp\/voce5\/rif\.flac/.test(v5));
// gli altri passi di voce5 sono quelli di voce, parola per parola
const nomi = n => lavoro(n).split(/\n(?= {6}- )/).slice(1).map(p => p.replace(/\n {6}#.*$/, '').trim()), A = nomi('voce'), B = nomi('voce5');
assert.deepStrictEqual(A.filter(p => !/^- name: Voce\n/.test(p)), B.filter(p => !/^- name: (Voce|Voce nuova, riferimento|Voce nuova, adattamento|Adattamento non riuscito, (motivo|a K-Hub)|Via il riferimento)\n/.test(p)).map(p => p.replace(/run: mkdir -p nc; cp .*/, 'run: mkdir -p nc && cp /tmp/frasi/non-capite-*.json nc/ 2>/dev/null; ls nc')), 'passi comuni diversi fra voce e voce5');
// esito vero: il tempo finito arriva a K-Hub come motivo, mai fra frasi_non_capite (che riscrive); senza file di tempo l esito resta quello di sempre
assert.ok(/tempo-\*\.json nc\//.test(lavoro('voce5')) && !/tempo-/.test(lavoro('voce')));
const os = require('os'), { spawnSync } = require('child_process'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'esito-')), cmd = lavoro('esito').split('\n').map(r => r.trim()).filter(r => /^python3 -c "import json, os; r = dict/.test(r));
assert.strictEqual(cmd.length, 1); ['nc', 'esito'].forEach(d => fs.mkdirSync(path.join(dir, d)));
const esito = () => { const r = spawnSync('bash', ['-c', cmd[0]], { cwd: dir, env: Object.assign({}, process.env, { R: 'prepara=success voce=failure audio=skipped montaggio=skipped finale=skipped' }), encoding: 'utf8' }); if (r.status !== 0) { if (process.env.CI) throw new Error('esito: ' + r.stderr); return null; } return JSON.parse(fs.readFileSync(path.join(dir, 'esito', 'misura.json'), 'utf8')); };
const vuoto = esito();   // null: sul PC manca python3, la prova vera gira su GitHub
if (vuoto) {
  assert.deepStrictEqual(vuoto.non_passa, ['passo voce: failure']);
  fs.writeFileSync(path.join(dir, 'nc', 'tempo-3.json'), '[21, 22]'); const t = esito(); assert.ok(!('frasi_non_capite' in t)); assert.deepStrictEqual(t.non_passa.slice(1), [21, 22].map(n => `frase ${n} mai provata, tempo della voce finito: il testo va bene, basta rimontare`));
  fs.writeFileSync(path.join(dir, 'nc', 'non-capite-1.json'), JSON.stringify([{ frase: 9, motivo: 'ritmo: fuori misura', parole: [] }])); const n = esito(); assert.deepStrictEqual(n.frasi_non_capite.map(x => x.frase), [9]); assert.strictEqual(n.non_passa.length, 4);
} else console.log('esito vero: non provato qui, manca python3');
fs.rmSync(dir, { recursive: true, force: true });
console.log('voce nuova nei video lunghi: ok (spenta dati e lavori di sempre, segreti solo a riferimento.py)');
