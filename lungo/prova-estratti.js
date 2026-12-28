/** Prova delle frasi vere nel mix con voci e riprese FINTE (armoniche a sillabe, nessuna persona): node lungo/prova-estratti.js, dalla radice (bash, python3, ffmpeg). */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), crypto = require('crypto');
const { spawnSync, execFileSync } = require('child_process');
const E = require('./estratti.js'), radice = path.join(__dirname, '..'), base = fs.mkdtempSync(path.join(os.tmpdir(), 'estr-')), SR = 48000, sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const ff = a => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y'].concat(a)), jl = f => JSON.parse(fs.readFileSync(f, 'utf8'));
/** Voce finta: armoniche con intonazione e sillabe diverse per ogni seme, cosi due frasi non si somigliano. fondo: rumore di stanza in dB. */
function finta(f, s, seme, vol, fondo) {
  let r = seme * 7919 + 1; const caso = () => (r = (r * 16807) % 2147483647) / 2147483647, n = Math.round(s * SR), b = Buffer.alloc(44 + n * 2), sill = []; let t = 0.03; while (t < s - 0.08) { const d = 0.12 + caso() * 0.16; sill.push([t, Math.min(s - 0.03, t + d), 110 + caso() * 90, 0.6 + caso() * 0.4]); t += d + 0.03 + caso() * 0.05; }
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  let k = 0, fase = 0; const rum = fondo ? Math.pow(10, fondo / 20) * 1.7 : 0;
  for (let i = 0; i < n; i++) { const x = i / SR; while (k < sill.length - 1 && x > sill[k][1]) k++; const q = sill[k]; let v = 0; if (q && x >= q[0] && x <= q[1]) { const p = (x - q[0]) / (q[1] - q[0]); fase += 2 * Math.PI * (q[2] + 25 * Math.sin(5 * x + seme)) / SR; const a = Math.sin(Math.PI * p) ** 0.7 * q[3]; for (let h = 1; h <= 8; h++) v += Math.sin(h * fase) / h; v *= a * vol; } v += rum * (caso() * 2 - 1); b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2); }
  fs.writeFileSync(f, b);
}
const ripresa = (nome, s, seme, vol, fondo) => { const w = path.join(base, 't.wav'), f = path.join(base, nome); finta(w, s, seme, vol, fondo); ff(['-f', 'lavfi', '-i', `testsrc2=s=960x1080:r=25:d=${s}`, '-i', w, '-ac', '2', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-c:a', 'aac', '-b:a', '256k', '-t', String(s), f]); return f; };
const FONTE = 'Nome Cognome, intervista di prova', cop0 = veri => ({ musica: ['finta'], scene: [{ tipo: 'titolo', frasi: ['Uno.'] }, { tipo: 'capitolo' }, Object.assign({ tipo: 'elenco', frasi: ['Due.', 'Tre.', 'Quattro.', 'Cinque.'] }, veri ? { veri } : {}), { tipo: 'finale', frasi: ['Sei.'] }] });
const v1 = { frase: 1, id: 'collaudo-1', testo: 'parole vere di prova', fonte: FONTE, durata: 3 }, v2 = { frase: 3, id: 'collaudo-2', testo: 'altre parole vere,', fonte: FONTE, durata: 2.4 };
const pul = path.join(base, 'mus'); fs.mkdirSync(pul); fs.writeFileSync(path.join(pul, 'finta.json'), JSON.stringify({ bpm: 120, da: 0 }));
ff(['-f', 'lavfi', '-i', "aevalsrc='0.12*(sin(2*PI*220*t)+0.7*sin(2*PI*277.2*t)+0.5*sin(2*PI*329.6*t))':s=48000:d=90", '-c:a', 'libmp3lame', path.join(pul, 'finta.mp3')]);
const F1 = ripresa('collaudo-1.mp4', 3, 31, 0.08), F2 = ripresa('E2.mp4', 2.4, 47, 0.3), RUMORE = ripresa('rumore.mp4', 2.4, 47, 0.3, -34);
let n = 0;
/** Lavoro audio in piccolo: frasi finte, mix con la voce (audio.py vero), poi il passo degli estratti. */
function giro(veri, file) {
  const d = path.join(base, 'g' + ++n), a = x => path.join(d, x); fs.mkdirSync(a('frasi'), { recursive: true }); fs.mkdirSync(a('veri')); for (const k of Object.keys(file || {})) fs.copyFileSync(file[k], a('veri/' + k + '.mp4'));
  ['lungo', 'tutorial', 'video'].forEach(x => fs.symlinkSync(path.join(radice, x), a(x), 'dir')); fs.writeFileSync(a('copione.json'), JSON.stringify(cop0(veri))); [2, 2.6, 2.2, 2.8, 2.1, 1.9].forEach((s, i) => finta(a(`frasi/f-${i}.wav`), s, i + 1, 0.22));
  const env = Object.assign({}, process.env, { SENZA_WHISPER: '1', MUSICA_DIR: pul, VERI_DIR: a('veri') }), sh = c => spawnSync('bash', ['-c', c], { cwd: d, env, encoding: 'utf8' });
  let r = sh('python3 tutorial/audio.py copione.json frasi "$MUSICA_DIR" mix'); assert.strictEqual(r.status, 0, r.stderr); const prima = ['audio.wav', 'tempi.json', 'voce-sola.wav'].map(f => sha(a('mix/' + f)));
  r = sh('bash tutorial/metti_estratti.sh copione.json ""'); assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.deepStrictEqual(['audio.wav', 'tempi.json', 'voce-sola.wav'].map(f => sha(a('mix/' + f))), prima, 'il mix con la voce non cambia mai'); assert.ok(!fs.existsSync(a('mix-veri')) && !fs.existsSync(a('frasi-veri')), 'niente cartelle di lavoro lasciate');
  assert.ok(!/\.mp4$/m.test(sh('find mix -type f').stdout), 'mai una ripresa nel pacchetto del mix');
  return { d, a, sh, log: r.stdout + r.stderr, T: fs.existsSync(a('mix/veri/tempi.json')) ? jl(a('mix/veri/tempi.json')) : null, no: fs.existsSync(a('mix/veri-no.json')) ? jl(a('mix/veri-no.json')) : null };
}
const prove = [
  ['nessun estratto chiesto: niente di nuovo', () => { const g = giro(null); assert.strictEqual(g.T, null); assert.strictEqual(g.no, null); }],
  ['due estratti buoni: durata, volume entro 1 dB, tempi con numero, id e impronta, parole vere, sincronia sul video finito', () => {
    const g = giro([v1, v2], { 'collaudo-1': F1, 'collaudo-2': F2 }); assert.ok(g.T, g.log); assert.deepStrictEqual(g.T.veri, [{ n: 3, id: 'collaudo-1', sha256: sha(F1) }, { n: 5, id: 'collaudo-2', sha256: sha(F2) }]); assert.deepStrictEqual(g.no, {});
    assert.ok(Math.abs(g.T.frasi[2].dur - 3) < 0.05 && Math.abs(g.T.frasi[4].dur - 2.4) < 0.05, JSON.stringify(g.T.frasi));
    fs.writeFileSync(g.a('c.json'), JSON.stringify(cop0([v1, v2]))); assert.strictEqual(g.sh('node lungo/estratti.js copione c.json mix/veri/tempi.json').status, 0); assert.deepStrictEqual(jl(g.a('c.json')).scene[2].frasi, ['Due.', 'Parole vere di prova.', 'Quattro.', 'Altre parole vere.']);
    // video finito: audio del mix in AAC; poi lo stesso spostato di 100 ms, avanti e indietro
    ff(['-f', 'lavfi', '-i', `color=c=black:s=320x180:r=30:d=${g.T.dur}`, '-i', g.a('mix/veri/audio.wav'), '-c:a', 'aac', '-b:a', '192k', '-shortest', g.a('v.mp4')]); const vid = f => g.sh(`node lungo/estratti.js video ${f} mix/veri/frasi mix/veri/tempi.json`); let r = vid('v.mp4'); assert.strictEqual(r.status, 0, r.stdout);
    ff(['-i', g.a('v.mp4'), '-af', 'adelay=100:all=1', '-c:v', 'copy', '-c:a', 'aac', g.a('dopo.mp4')]); r = vid('dopo.mp4'); assert.strictEqual(r.status, 1); assert.ok(/fuori di (9\d|1[01]\d) ms/.test(r.stdout), r.stdout);
    ff(['-i', g.a('v.mp4'), '-af', 'atrim=start=0.1,asetpts=PTS-STARTPTS', '-c:v', 'copy', '-c:a', 'aac', g.a('prima.mp4')]); r = vid('prima.mp4'); assert.strictEqual(r.status, 1); assert.ok(/fuori di -(9\d|1[01]\d) ms/.test(r.stdout), r.stdout);
    // volto: tutte le riprese giuste o nessuna
    const t = dove => { const x = g.sh(`node lungo/veri.js tutte copione.json mix/veri/tempi.json ${dove} scelta.json`); return [x.status, jl(g.a('scelta.json'))]; }; assert.deepStrictEqual(t('veri'), [0, { veri: true, no: {} }]);
    fs.copyFileSync(ripresa('altra.mp4', 2.4, 47, 0.31), g.a('veri/collaudo-2.mp4')); let x = t('veri'); assert.strictEqual(x[0], 1); assert.ok(x[1].veri === false && /diversa da quella dell audio/.test(x[1].no['collaudo-2']) && /tutte o nessuna/.test(x[1].no['collaudo-1']), JSON.stringify(x)); fs.rmSync(g.a('veri/collaudo-2.mp4')); x = t('veri'); assert.ok(x[0] === 1 && /assente/.test(x[1].no['collaudo-2']));
    // nota per K-Hub
    const nota = s => { fs.writeFileSync(g.a('mis.json'), '{"esito":"PASSA"}'); fs.writeFileSync(g.a('scelta.json'), JSON.stringify(s)); assert.strictEqual(g.sh('node lungo/estratti.js nota mis.json copione.json mix/veri/tempi.json mix/veri-no.json scelta.json').status, 0); return jl(g.a('mis.json')).veri; };
    assert.deepStrictEqual(nota({ veri: true }), { messi: ['collaudo-1', 'collaudo-2'], motivi: [] }); assert.deepStrictEqual(nota({ veri: false, no: { 'collaudo-1': 'assente' } }), { messi: [], motivi: ['collaudo-1: assente', 'collaudo-2: ripresa non arrivata'] });
  }],
  ['uno con il fondo rumoroso esce, l altro resta', () => { const g = giro([v1, v2], { 'collaudo-1': F1, 'collaudo-2': RUMORE }); assert.ok(g.T, g.log); assert.deepStrictEqual(g.T.veri.map(x => x.id), ['collaudo-1']); assert.ok(/fondo a/.test(g.no['collaudo-2']), JSON.stringify(g.no)); }],
  ['ripresa che manca, di durata diversa o dati sbagliati: resta la voce, con il motivo', () => {
    let g = giro([v1], {}); assert.ok(!g.T && /assente/.test(g.no['collaudo-1'])); g = giro([Object.assign({}, v1, { durata: 3.4 })], { 'collaudo-1': F1 }); assert.ok(!g.T && /in elenco 3.4/.test(g.no['collaudo-1'])); g = giro([Object.assign({}, v1, { frase: 9 })], { 'collaudo-1': F1 }); assert.ok(!g.T && /non validi/.test(g.no['collaudo-1']));
  }],
  ['labbra: ripresa con l immagine spostata di 100 ms nel video, in avanti e indietro, si ferma; a posto passa, anche con l audio giusto', () => {
    const d = path.join(base, 'imm'); fs.mkdirSync(d); const Q = require('./veri.js').CERCHIO, t = 1.37, dai = x => path.join(d, x);
    // il riquadro si muove come un volto: un disegno che scorre, poi video a 30 al secondo con la ripresa a 25 nel suo posto
    ff(['-f', 'lavfi', '-i', 'testsrc2=s=1000x1100:r=25:d=3', '-vf', 'boxblur=6,crop=800:900:100+60*sin(3*t):100+40*cos(2*t)', '-pix_fmt', 'yuv420p', dai('r.mp4')]);
    const video = (nome, sposta) => { ff(['-f', 'lavfi', '-i', 'color=c=navy:s=1920x1080:r=30:d=6', '-itsoffset', String(t + sposta), '-i', dai('r.mp4'), '-filter_complex', `[1]crop=${Q.lato}:${Q.lato}:${Q.dx}:${Q.dy},scale=${Q.d}:${Q.d}[c];[0][c]overlay=${Q.x}:${Q.y}:eof_action=pass`, '-pix_fmt', 'yuv420p', '-crf', '20', dai(nome)]); return E.immagine(dai(nome), dai('r.mp4'), t, 3); };
    assert.strictEqual(video('ok.mp4', 0), ''); assert.ok(/fuori di -(80|100|120) ms/.test(video('dopo.mp4', 0.1)), 'dopo'); assert.ok(/fuori di (80|100|120) ms/.test(video('prima.mp4', -0.1)), 'prima');
    ff(['-f', 'lavfi', '-i', 'testsrc=s=800x900:r=25:d=3', '-pix_fmt', 'yuv420p', dai('altra.mp4')]); assert.ok(/non c e la ripresa/.test(E.immagine(dai('ok.mp4'), dai('altra.mp4'), t, 3)));
  }],
  ['fonte finta con un id vero: resta la voce', () => { const g = giro([Object.assign({}, v1, { id: 'E9' })], { E9: F1 }); assert.ok(!g.T && /fonte senza il nome/.test(g.no.E9), JSON.stringify(g.no)); }],
  ['pezzo di audio diverso: non riconosciuto', () => { finta(path.join(base, 'a.wav'), 2, 3, 0.3); finta(path.join(base, 'b.wav'), 4, 8, 0.3); assert.ok(/non riconosciuto/.test(E.sincronia(path.join(base, 'a.wav'), path.join(base, 'b.wav'), 1))); assert.strictEqual(E.sincronia(path.join(base, 'a.wav'), path.join(base, 'a.wav'), 0), ''); }]
];
let ko = 0;
for (const [nome, f] of prove) { try { f(); console.log('ok  ' + nome); } catch (e) { ko++; console.log('KO  ' + nome + ': ' + String(e.message).slice(0, 1200)); } }
fs.rmSync(base, { recursive: true, force: true }); console.log(`${prove.length - ko}/${prove.length}`); process.exit(ko ? 1 : 0);
