/**
 * La regia dentro il workflow (28/12): dati, provini e comandi veri di video-lungo.yml, senza rete e senza voce.   node lungo/prova-regia.js
 * Senza il campo regia tutto deve restare com era: stessi file da prepara.js e nessun comando in piu che lavora.
 */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto'), assert = require('assert');
const { spawn, spawnSync } = require('child_process');
const P = require('./prova-privata.js'), { prepara } = require('./prepara.js'), { SCENE_3D } = require('./pezzi.js'), { sonda, misura } = require('./riprese.js');
const W = fs.mkdtempSync(path.join(os.tmpdir(), 'regia-')), RADICE = path.join(__dirname, '..');
const yml = fs.readFileSync(path.join(RADICE, '.github', 'workflows', 'video-lungo.yml'), 'utf8').replace(/\r/g, ''), lavoro = n => yml.split(`\n  ${n}:\n`)[1].split(/\n  [a-z]+:\n/)[0];

function dati() {
  const cop = JSON.parse(fs.readFileSync(path.join(__dirname, 'esempio.json'), 'utf8')), d = x => Object.assign({ id: 'esempio-regia', copione: JSON.parse(JSON.stringify(cop)) }, x);
  const pezzo = (n, f, x) => ({ n: 'R' + n, tipo: 'ripresa', da: [f], fino: [f], clip: Object.assign({ id: String(100 + n), url: `https://cdn.pixabay.com/v/${n}.mp4`, pagina: 'https://pixabay.com/videos/id-1/', autore: 'x', visto: [1, 8] }, x) });
  const regia = { v: 1, regole: { quota: 0.45, scheda: 10, riprese: 5 }, pezzi: [1, 2, 3, 4, 5].map(i => pezzo(i, i * 2)) };
  const gira = (nome, x) => { const dir = path.join(W, nome), ev = path.join(W, nome + '.json'); fs.writeFileSync(ev, JSON.stringify({ inputs: { dati: JSON.stringify(x) } })); const r = spawnSync(process.execPath, [path.join(__dirname, 'prepara.js'), ev, dir], { encoding: 'utf8' }); return { dir, r }; };
  const leggi = dir => Object.fromEntries(fs.readdirSync(dir).map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
  const senza = gira('senza', d()), con = gira('con', d({ regia })); assert.strictEqual(senza.r.status, 0, senza.r.stdout); assert.strictEqual(con.r.status, 0, con.r.stdout);
  const a = leggi(senza.dir), b = leggi(con.dir); assert.ok(!a['regia.json']); assert.deepStrictEqual(JSON.parse(b['regia.json']), regia); delete b['regia.json'];
  // 31/12: con la regia il copione prende solo il cartello corto e la coda della chiusura; frasi e tempi della voce identici, e un copione con i suoi valori li tiene
  const cb = JSON.parse(b['copione.json']), fi = cb.scene[cb.scene.length - 1]; assert.deepStrictEqual([cb.cartello, fi.coda], [1.8, 2]); delete cb.cartello; delete fi.coda; assert.deepStrictEqual(cb, JSON.parse(a['copione.json'])); delete a['copione.json']; delete b['copione.json']; assert.deepStrictEqual(a, b, 'gli altri file non cambiano');
  { const y = JSON.parse(JSON.stringify(cop)); y.cartello = 2.4; y.scene[y.scene.length - 1].coda = 0; const q = prepara({ id: 'esempio-regia', copione: y, regia }).copione; assert.deepStrictEqual([q.cartello, q.scene[q.scene.length - 1].coda], [2.4, 0]); }
  // sbagliate di proposito
  const male = (x, re) => { const r = gira('male', d({ regia: x })); assert.strictEqual(r.r.status, 3); const m = JSON.parse(fs.readFileSync(path.join(r.dir, 'misura.json'), 'utf8')); assert.ok(m.esito === 'NON PASSA' && m.non_passa.some(y => re.test(y)), m.non_passa.join()); };
  male({ v: 1, pezzi: [pezzo(1, 1, { url: 'https://evil.example/x.mp4' })] }, /clip non valida/); male({ v: 1, pezzi: [Object.assign(pezzo(1, 1), { tipo: '3d' })] }, /clip non valida/); male({ v: 1, pezzi: [Object.assign(pezzo(1, 1), { tipo: 'estratto' })] }, /non ancora costruito/); male('x', /regia non valida/);
  assert.ok(prepara(d({ regia: null })).copione);
  // Coverr: l indirizzo firmato arriva cifrato e non finisce ne in lavoro (artefatto pubblico) ne nel log; in chiaro si ferma
  const SP = 'https://storage.coverr.co/videos/x?token=SPIACOVERR', mista = JSON.parse(JSON.stringify(regia)); mista.pezzi[1].clip = { id: 'cv-abcd1', pagina: '', autore: '', visto: [1, 8] };
  const cv = gira('coverr', d({ regia: mista, consegna: P.busta(P.ID), coverr: { v: 1, blocchi: P.cifra(JSON.stringify({ l: P.L, c: { 'cv-abcd1': SP } })) } })); assert.strictEqual(cv.r.status, 0, cv.r.stdout);
  assert.ok(!/SPIACOVERR|storage\.coverr/.test(cv.r.stdout + cv.r.stderr + JSON.stringify(leggi(cv.dir)))); male({ v: 1, pezzi: [pezzo(1, 1, { id: 'cv-abcd1', url: SP })] }, /clip non valida/);
  // passo vero dello scarico: curl finto che riceve l indirizzo aperto; registro con la fonte, niente indirizzi su disco o nel log
  {
    const w = path.join(W, 'cv'), ev = path.join(W, 'coverr.json'), rj = path.join(cv.dir, 'regia.json'), uno = Object.assign({}, mista, { pezzi: [mista.pezzi[1]] }), rg = path.join(w, 'reg.json'); fs.mkdirSync(w, { recursive: true }); fs.writeFileSync(rj, JSON.stringify(uno)); fs.writeFileSync(rg, '{"fonte":"Pixabay","media":[]}');
    fs.writeFileSync(path.join(w, 'finto.js'), `const c=require('child_process'),v=c.spawnSync;c.spawnSync=(b,a,o)=>{if(b!=='curl')return v(b,a,o);const u=a[a.length-1];if(u!=='${SP}')return{status:22,stdout:''};v('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=s=1920x1080:r=12:d=9','-preset','ultrafast','-f','mp4',a[a.indexOf('-o')+1]]);return{status:0,stdout:u}};`);
    const giro = chiave => spawnSync(process.execPath, ['--require', path.join(w, 'finto.js'), path.join(__dirname, 'riprese.js'), 'scarica', rj, path.join(w, 'm'), rg], { cwd: w, encoding: 'utf8', env: Object.assign({}, process.env, { CHIAVE: chiave, GITHUB_EVENT_PATH: ev, GITHUB_ACTIONS: '' }) });
    let g = giro(''); assert.strictEqual(g.status, 1); assert.ok(/ripresa del pezzo R2 mancante/.test(g.stdout) && !/SPIACOVERR/.test(g.stdout + g.stderr)); assert.deepStrictEqual(JSON.parse(fs.readFileSync(rg, 'utf8')).media, []);
    g = giro(P.privateKey); assert.strictEqual(g.status, 0, g.stdout + g.stderr); const reg = JSON.parse(fs.readFileSync(rg, 'utf8')); assert.deepStrictEqual(reg.media, [{ pezzo: 'R2', tipo: 'video', id: 'cv-abcd1', autore: '', pagina: '', fonte: 'Coverr' }]); assert.ok(/^Pixabay; Coverr .*Videos by Coverr/.test(reg.fonte));
    assert.ok(!/SPIACOVERR/.test(g.stdout + g.stderr + fs.readFileSync(rg, 'utf8') + fs.readFileSync(rj, 'utf8'))); assert.deepStrictEqual(fs.readdirSync(path.join(w, 'm')), ['R2.mp4']);
  }
  // scena 3D nostra: dati e passo vero senza rete, tutte le scene dell elenco con la loro impronta; un file cambiato si ferma e K-Hub ne legge il pezzo
  {
    const tre = (id, x) => ({ n: 'R2', tipo: '3d', da: [4], fino: [4], clip: Object.assign({ id, visto: [0.5, 6.5] }, x) }), con3 = JSON.parse(JSON.stringify(regia)); con3.pezzi[1] = tre(SCENE_3D[0].id);
    const g3 = gira('tre', d({ regia: con3 })); assert.strictEqual(g3.r.status, 0, g3.r.stdout); male({ v: 1, pezzi: [tre('k3d-inventata')] }, /clip non valida/); male({ v: 1, pezzi: [tre(SCENE_3D[0].id, { url: 'https://cdn.pixabay.com/a.mp4' })] }, /clip non valida/);
    SCENE_3D.forEach(s => { const f = path.join(__dirname, 'scene-3d', s.file), v = sonda(f); assert.strictEqual(crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'), s.sha256, s.id); assert.ok(v.w === 1920 && v.h === 1080 && Math.abs(v.d - s.durata) < 0.05, s.id + ': misure'); assert.ok(misura(f, 0, s.durata).luce > 30 && misura(f, 0, s.durata).tagli === 0, s.id + ': scura o con un taglio'); });
    assert.deepStrictEqual(fs.readdirSync(path.join(__dirname, 'scene-3d')).filter(x => /\.mp4$/.test(x)).sort(), SCENE_3D.map(s => s.file).sort(), 'nessun file fuori elenco');
    const w = path.join(W, 'tre-passo'), rj = path.join(w, 'r.json'), rg = path.join(w, 'reg.json'); fs.mkdirSync(path.join(w, 'false'), { recursive: true }); fs.writeFileSync(rj, JSON.stringify({ v: 1, pezzi: [tre(SCENE_3D[0].id)] })); fs.writeFileSync(rg, '{"fonte":"Pixabay","media":[]}');
    const giro = x => spawnSync(process.execPath, [path.join(__dirname, 'riprese.js'), 'scarica', rj, path.join(w, 'm'), rg], { cwd: w, encoding: 'utf8', env: Object.assign({}, process.env, x) });
    let g = giro({}); assert.strictEqual(g.status, 0, g.stdout + g.stderr); assert.deepStrictEqual(JSON.parse(fs.readFileSync(rg, 'utf8')), { fonte: 'Pixabay', media: [], scene3d: [SCENE_3D[0].id] }); assert.ok(Math.abs(sonda(path.join(w, 'm', 'R2.mp4')).d - 6) < 0.05);
    fs.writeFileSync(path.join(w, 'false', SCENE_3D[0].file), 'x'); g = giro({ SCENE_3D_DIR: path.join(w, 'false') }); assert.strictEqual(g.status, 1); assert.strictEqual(fs.readFileSync(path.join(w, 'ko', 'prepara.txt'), 'utf8'), 'ripresa del pezzo R2 mancante\n'); assert.deepStrictEqual(fs.readdirSync(path.join(w, 'm')), []);
  }
  // una clip che non arriva: il motivo che legge K-Hub, e nessun credito scritto
  const rf = path.join(W, 'r.json'), reg = path.join(W, 'reg.json'); fs.writeFileSync(rf, JSON.stringify({ v: 1, pezzi: [pezzo(3, 1, { url: 'https://evil.example/x.mp4' })] })); fs.writeFileSync(reg, '{"media":[]}');
  const r = spawnSync(process.execPath, [path.join(__dirname, 'riprese.js'), 'scarica', rf, path.join(W, 'm'), reg], { cwd: W, encoding: 'utf8' });
  assert.strictEqual(r.status, 1); assert.strictEqual(fs.readFileSync(path.join(W, 'ko', 'prepara.txt'), 'utf8'), 'ripresa del pezzo R3 mancante\n'); assert.strictEqual(fs.readFileSync(reg, 'utf8'), '{"media":[]}');
}

function comandi() {
  const righe = lavoro('montaggio').split('\n').map(x => x.trim()), pos = s => { const i = righe.map((x, j) => (x.includes(s) ? j : -1)).filter(j => j >= 0); assert.strictEqual(i.length, 1, s + ': ' + i.length); assert.ok(!/\|\| (true|echo)/.test(righe[i[0]]), s + ' solo un avviso'); return i[0]; };
  const resa = pos('render prog -o'), so = pos('node lungo/sopra.js monta'), bo = pos('node lungo/bordi.js controlla'), sc = pos('node lungo/scritta.js controlla'), pa = pos('node lungo/palco.js controlla');
  assert.ok(resa < so && so < bo && bo < sc && sc < pa, 'ordine: resa, riprese, bordi, scritta, tratti fermi');
  [so, bo].forEach(i => assert.ok(righe[i].startsWith('if [ -f lavoro/regia.json ]; then ') && / fi$/.test(righe[i]), 'solo con la regia'));
  assert.ok(righe[pos('node lungo/scritta.js metti')].startsWith('if [ ! -f lavoro/regia.json ]; then '));
  assert.ok(lavoro('prepara').indexOf('node lungo/riprese.js scarica') < lavoro('prepara').indexOf('name: Cifra i media'), 'clip cifrate con i media');
  // con i provini parte solo il loro lavoro
  ['prepara', 'esito'].forEach(n => assert.ok(/\n? {4}if: .*fromJSON\(inputs\.dati\)\.provini == null/.test(lavoro(n)), n)); assert.ok(/ {4}if: .*fromJSON\(inputs\.dati\)\.provini != null/.test(lavoro('provini')));
  assert.ok(!/VOCE_|MUSICA_/.test(lavoro('provini')), 'nessuna chiave della voce nei provini');
}

async function provini() {
  const dir = path.join(W, 'p'), sh = path.join(__dirname, 'provini.sh'), presi = {};
  const srv = http.createServer((q, r) => { const p = []; q.on('data', x => p.push(x)); q.on('end', () => { presi[new URL(q.url, 'http://x').searchParams.get('upload_id')] = Buffer.concat(p); r.writeHead(200).end('{}'); }); }); await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  fs.writeFileSync(path.join(W, 'finto.js'), `const f=globalThis.fetch;globalThis.fetch=(u,o)=>f('http://127.0.0.1:${srv.address().port}/'+new URL(u).search,o);`);
  const giro = async (chiave, x) => {
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir); Object.keys(presi).forEach(k => delete presi[k]); const ev = path.join(W, 'evp.json'), out = path.join(W, 'out.txt'); fs.rmSync(out, { force: true });
    fs.writeFileSync(ev, JSON.stringify({ inputs: { dati: JSON.stringify(Object.assign({ id: 'pv-esempio', provini: { v: 1, clip: [{ n: 1, id: '11', url: 'https://evil.example/a.mp4', da: 1, a: 5 }] }, consegna: P.busta({ 'resto.zip': P.ID['resto.zip'] }) }, x)) } }));
    let log = ''; const codice = await new Promise(ok => { const p = spawn('bash', [sh], { cwd: dir, env: Object.assign({}, process.env, { CHIAVE: chiave, GITHUB_EVENT_PATH: ev, GITHUB_OUTPUT: out, GITHUB_ACTIONS: '', NODE_OPTIONS: '--require ' + path.join(W, 'finto.js').replace(/\\/g, '/') }) }); p.stdout.on('data', y => { log += y; }); p.stderr.on('data', y => { log += y; }); p.on('close', ok); });
    assert.ok(!/RRRR/.test(log), 'indirizzo nel log'); return { codice, log, id: fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '', f: JSON.parse(fs.readFileSync(path.join(dir, 'foglio', 'foglietto.json'), 'utf8')), resto: fs.readdirSync(path.join(dir, 'foglio')) };
  };
  try {
    // indirizzo fuori da pixabay: si ferma prima di scaricare. Con un indirizzo giusto ma senza rete la clip vale NO e l elenco arriva lo stesso
    let g = await giro(P.privateKey); assert.ok(g.codice !== 0 && g.f.esito === 'ko' && !Object.keys(presi).length, g.log); assert.deepStrictEqual(g.resto, ['foglietto.json']);
    const buone = { v: 1, clip: [{ n: 1, id: '11', url: 'https://nessuno.invalid.pixabay.com/a.mp4', da: 1, a: 5 }] };
    g = await giro(P.privateKey, { provini: buone });
    assert.strictEqual(g.codice, 0, g.log); assert.strictEqual(g.f.esito, 'ok'); assert.deepStrictEqual(Object.keys(g.f.file), ['resto.zip']); assert.strictEqual(g.id, 'id=pv-esempio\n'); assert.deepStrictEqual(g.resto, ['foglietto.json']);
    const z = presi[P.ID['resto.zip']]; assert.strictEqual(crypto.createHash('sha256').update(z).digest('hex'), g.f.file['resto.zip'].sha256); assert.ok(z.toString('latin1').includes('provini.json'));
    g = await giro('', { provini: buone }); assert.ok(g.codice !== 0 && /chiave/.test(g.f.motivo) && !Object.keys(presi).length);
  } finally { srv.closeAllConnections(); srv.close(); }
}

(async () => {
  try { dati(); comandi(); await provini(); } finally { fs.rmSync(W, { recursive: true, force: true }); P.pulisci(); }
  console.log('prova della regia nel workflow: ok');
})().catch(e => { console.error(e); process.exit(1); });
