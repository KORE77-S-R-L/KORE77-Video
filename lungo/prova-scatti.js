/**
 * Scatto della voce nel mix (30/12): il passo audio VERO di video-lungo.yml con chiavi, prese e musica finte (toni). Whisper e la voce
 * nuova sono sostituiti in una copia del repository; mix, controllo, giunture e ordine dei comandi sono quelli di produzione.
 *   node lungo/prova-scatti.js                  tutti i casi        node lungo/prova-scatti.js impronta <cartella>    mix pulito e casi rotti di un altro albero
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { execFileSync, spawnSync } = require('child_process');
const { passo } = require('./passo.js');
const altro = process.argv[2] === 'impronta', RADICE = path.resolve(altro ? process.argv[3] : path.join(__dirname, '..'));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'scatti-')), P = path.join(D, 'prese'), R = path.join(D, 'repo'); fs.mkdirSync(P); fs.mkdirSync(R);
const ff = a => execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-y', ...a]), cifra = (da, a) => execFileSync('openssl', ['enc', '-aes-256-cbc', '-pbkdf2', '-md', 'sha256', '-pass', 'pass:finta', '-in', da, '-out', a]);
for (const d of ['tutorial', 'lungo', 'video', '.github']) fs.cpSync(path.join(RADICE, d), path.join(R, d), { recursive: true, filter: x => !x.includes('node_modules') });
const c = require('./esempio.json'), F = c.scene.find(s => (s.frasi || []).length >= 2).frasi[0];
const cop = { ...c, scene: [{ ...c.scene.find(s => (s.frasi || []).length), frasi: Array(4).fill(F) }, { ...c.scene[c.scene.length - 1], frasi: [F, F] }] }, N = 6;
// una presa: tono con una pausa a meta e la coda che si spegne; click = secondo di uno scatto di un campione o due, sopra il silenzio
const DUR = 3, tono = click => `0.4*sin(2*PI*200*t)*min(1\\,t/0.05)*min(1\\,max(0\\,(2.85-t)/0.1))*max(min(1\\,abs(t-1.5)/0.05-2)\\,0)+0.0005*(random(0)-0.5)` + (click ? `+0.1*between(t\\,${click}\\,${click + 0.00003})` : '');
const presa = (f, click, attacco) => ff(['-f', 'lavfi', '-i', `aevalsrc='${tono(click)}${attacco || ''}':s=48000:d=${DUR}`, '-c:a', 'pcm_s16le', f]);
const PULITA = path.join(D, 'pulita.wav'), BORDO = path.join(D, 'bordo.wav'), META = path.join(D, 'meta.wav'); presa(PULITA); presa(BORDO, DUR - 0.04); presa(META, 1.5);
// 31/12 (video lungo 52947471774): attacco con un fruscio forte come una S (nessun clic), con un salto di campione sul taglio a 40 ms e con uno a 20 ms
const salta = t => `+0.06*(random(1)-0.5)*lt(t\\,0.1)+0.45*gte(t\\,${t})*exp((${t}-t)/0.002)`;
const ESSE = path.join(D, 'esse.wav'), SALTO = path.join(D, 'salto.wav'), SALTO20 = path.join(D, 'salto20.wav'); presa(ESSE, 0, '+0.45*(random(1)-0.5)*between(t\\,0.03\\,0.13)*min(1\\,(t-0.03)/0.01)'); presa(SALTO, 0, salta(0.04)); presa(SALTO20, 0, salta(0.02));
fs.writeFileSync(path.join(R, 'tutorial', 'sotto_musica.py'), 'import sys, os\nif len(sys.argv) > 2 and not sys.argv[1].startswith("--"):\n    [open(os.path.join(sys.argv[2], n), "w").write(t) for n, t in (("giu.txt", ""), ("voce.txt", ""), ("sopra.txt", ""), ("lette.json", "{\\"2\\": [[\\"prova\\"]]}"))]\n');
fs.writeFileSync(path.join(R, 'tutorial', 'ripara.sh'), 'set -e; echo "$1" >> "$CHIAMATE"; test "$NUOVA" != errore; mkdir -p "$4"; for n in $(echo "$1" | tr , "\\n" | cut -d: -f1); do cp "$NUOVA" "$4/f-$((n - 1)).wav"; done; echo "{}" > "$4/voti-r0.json"\n');
const M = cop.musica[0], mu = path.join(R, 'video', 'musica');
ff(['-f', 'lavfi', '-i', "aevalsrc='0.12*(sin(2*PI*220*t)+0.7*sin(2*PI*277.2*t)+0.5*sin(2*PI*329.6*t))':s=48000:d=120", '-c:a', 'libmp3lame', path.join(D, 'm.mp3')]);
cifra(path.join(D, 'm.mp3'), path.join(mu, M + '.mp3.enc')); fs.writeFileSync(path.join(mu, M + '.json'), '{"bpm": 120, "da": 0}');
const leggiPasso = altro ? eval('(' + passo.toString().replace("__dirname, '..'", 'RADICE') + ')') : passo;
fs.writeFileSync(path.join(D, 'passo.sh'), leggiPasso('audio', 'Frasi, musica e mix', { 'needs.prepara.outputs.tono': '0.45,0.4', 'needs.prepara.outputs.tieni_frasi': '' }));

function caso(rotte, nuova, inizi) {   // rotte: { frase da 1: presa }; nuova: la presa che esce dalla riparazione
  for (const x of ['frasi', 'mix', 'ko', 'lavoro', 'mix.enc', 'tempi.json']) fs.rmSync(path.join(R, x), { recursive: true, force: true });
  for (let i = 0; i < N; i++) fs.copyFileSync(rotte[i + 1] || PULITA, path.join(P, `f-${i}.wav`));
  fs.writeFileSync(path.join(P, 'voti-0.json'), '{}'); fs.mkdirSync(path.join(R, 'lavoro'));
  fs.writeFileSync(path.join(R, 'lavoro', 'copione.json'), JSON.stringify(inizi ? { ...cop, inizi: Array.from({ length: N }, (_, i) => [i * 3.5, 0.03, 2.94]) } : cop));
  execFileSync('tar', ['-C', P, '-cf', path.join(D, 'v.tar'), '.']); cifra(path.join(D, 'v.tar'), path.join(R, 'voce-0.enc'));
  const chiamate = path.join(D, 'chiamate'); fs.writeFileSync(chiamate, ''); const t0 = Date.now();
  const r = spawnSync('bash', ['-e', path.join(D, 'passo.sh')], { cwd: R, encoding: 'utf8', env: { ...process.env, CV: 'finta', CM: 'finta', TK: '00', CHIAMATE: chiamate, NUOVA: nuova || 'errore' } });
  const ko = path.join(R, 'ko', 'audio.txt'), o = { esce: r.status, log: r.stdout + r.stderr, elenco: fs.existsSync(path.join(R, 'ko', 'riparate-audio.json')) && JSON.parse(fs.readFileSync(path.join(R, 'ko', 'riparate-audio.json'), 'utf8')), riparate: fs.readFileSync(chiamate, 'utf8').trim().split('\n').filter(Boolean), ko: fs.existsSync(ko) ? fs.readFileSync(ko, 'utf8') : '', mix: fs.existsSync(path.join(R, 'mix.enc')), s: (Date.now() - t0) / 1000 };
  o.giri = (o.log.match(/^controllo del mix:/gm) || []).length;
  if (o.mix) { const m = path.join(D, 'fuori'); fs.rmSync(m, { recursive: true, force: true }); fs.mkdirSync(m); execFileSync('bash', ['-c', `openssl enc -d -aes-256-cbc -pbkdf2 -md sha256 -pass pass:finta -in "${R}/mix.enc" | tar -C "${m}" -xf -`]); o.file = m; }
  return o;
}
const impronta = m => { const h = crypto.createHash('sha256'), giro = d => fs.readdirSync(d).sort().forEach(x => { const f = path.join(d, x); if (fs.statSync(f).isDirectory()) giro(f); else h.update(path.relative(m, f)).update(fs.readFileSync(f)); }); giro(m); return h.digest('hex'); };
let male = 0; const esito = (n, ok, o) => { console.log(`${ok ? 'ok ' : 'NO '} ${n}: uscita ${o.esce}, mix ${o.giri}, riparate [${o.riparate.map(x => x.replace(/:[^,]*/g, '')).join(' ')}], ${o.s.toFixed(0)} s`); if (!ok) { male++; console.log(o.log.slice(-2500), o.ko); } };

const a = caso({}); console.log('impronta del mix pulito', a.mix ? impronta(a.file) : 'nessuna');
esito('voce pulita: un mix solo, nessuna riparazione', a.esce === 0 && a.giri === 1 && !a.riparate.length && a.mix, a);
if (altro) { for (const [n, r] of [['bordo', { 3: BORDO }], ['a meta', { 3: META }]]) { const o = caso(r, PULITA); console.log(`scatto ${n}: uscita ${o.esce}, riparate ${o.riparate.length}, ${o.ko.trim()}`); } process.exit(male ? 1 : 0); }
const b = caso({ 3: BORDO }); esito('scatto a 40 ms dalla fine: ricucito, senza prese nuove', b.esce === 0 && b.giri === 2 && !b.riparate.length && b.mix && !b.ko, b);
const d = caso({ 2: META, 5: META }, PULITA); esito('scatto a meta: la frase entra nella riparazione', d.esce === 0 && d.giri === 2 && d.riparate.length === 1 && /^2:[^,]*,5:/.test(d.riparate[0]) && d.mix && !d.ko, d);
const i1 = caso({ 3: ESSE }); esito('S forte all attacco: suono della voce, un mix solo', i1.esce === 0 && i1.giri === 1 && !i1.riparate.length && i1.mix && /suono della voce/.test(i1.log), i1);
const i2 = caso({ 3: SALTO }); esito('salto di campione sul taglio a 40 ms: ricucito, senza prese nuove', i2.esce === 0 && i2.giri === 2 && !i2.riparate.length && i2.mix && !i2.ko && /DIFETTO: salto di campione all attacco della frase 3 /.test(i2.log), i2);
const i3 = caso({ 2: SALTO20 }, PULITA); esito('salto di campione a 20 ms: la frase entra nella riparazione', i3.esce === 0 && i3.giri === 2 && i3.riparate.length === 1 && /^2:/.test(i3.riparate[0]) && i3.mix && !i3.ko && /DIFETTO: salto di campione all attacco della frase 2 /.test(i3.log), i3);
const e = caso({ 2: META }, META); esito('scatto anche nella presa nuova: fermo dopo un giro solo', e.esce === 1 && e.giri === 2 && e.riparate.length === 1 && !e.mix && /^mix: scatto nella voce/.test(e.ko) && /^frase 2: da rifare dalla voce$/m.test(e.ko) && e.elenco && e.elenco.length === 1 && e.elenco[0].frase === 2, e);
const f = caso({ 2: META }, 'errore'); esito('riparazione non riuscita: fermo', f.esce === 1 && f.riparate.length === 1 && !f.mix && /scatto nella voce/.test(f.ko) && /^frase 2: da rifare dalla voce$/m.test(f.ko), f);
const g = caso({ 1: META, 2: META, 3: META, 4: META, 5: META }, PULITA); esito('cinque frasi, oltre il tetto di 4: fermo', g.esce === 1 && !g.riparate.length && !g.mix && /scatto nella voce/.test(g.ko) && (g.ko.match(/: da rifare dalla voce$/gm) || []).length === 5 && g.elenco === false, g);
const h = caso({ 2: META }, PULITA, true); esito('tempi fissi: prese approvate, fermo subito', h.esce === 1 && h.giri === 1 && !h.riparate.length && !h.mix, h);
// la misura alla scelta delle prese e quella del mix: stesso numero, senza livella
const mis = JSON.parse(execFileSync('python3', ['-c', `import sys, json; sys.path.insert(0, 'tutorial'); import controllo_mix as C; print(json.dumps(C.scatti_presa('${META}')))`], { cwd: R, encoding: 'utf8' })), nel = Number((/scatto nella voce a \S+: ([\d.]+) dB/.exec(e.log) || [])[1]);
if (!(nel > 30 && mis.corpo[0] >= nel - 0.1 && mis.corpo[0] - nel < 6)) { male++; console.log('NO '); } console.log(`misura della presa ${mis.corpo[0].toFixed(1)} dB (la peggiore delle due posizioni), nel mix ${nel} dB`);
fs.rmSync(D, { recursive: true, force: true }); if (male) { console.log(`prova degli scatti: ${male} casi sbagliati`); process.exit(1); } console.log('prova degli scatti nel mix: ok');
