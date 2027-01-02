/** Collaudo del ponte: volto, voce, rete, GitHub, Drive e Kaggle finti. I passi sono quelli veri del workflow.   node avatar/prova.js [parte del nome] */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto'), assert = require('assert'), { spawn, spawnSync, execFileSync } = require('child_process');
const W = fs.mkdtempSync(path.join(os.tmpdir(), 'pav-')), qui = __dirname, PE = require('../lungo/prendi-estratti.js'), { ESITI } = require('./esiti.js'), { esito } = require('./esito.js'), I = require('./ingresso.js');
const K = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } }), OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' };
const TOKEN = 'KGAT_' + 'f'.repeat(32), GH = 'ghs_' + 'g'.repeat(36), LANCIO = 'a'.repeat(32), UP = 'U'.repeat(60), sha = b => crypto.createHash('sha256').update(b).digest('hex'), ff = a => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y'].concat(a));
const ssl = (a, input) => { const r = spawnSync('openssl', a, { input, maxBuffer: 1 << 28, env: Object.assign({}, process.env, { MSYS_NO_PATHCONV: '1' }) }); assert.strictEqual(r.status, 0, String(r.stderr)); return r.stdout; };
// volto e voce finti: un disegno con un segno riconoscibile e un tono
const A = path.join(W, 'a'); fs.mkdirSync(A); ff(['-f', 'lavfi', '-i', 'testsrc2=s=512x512', '-frames:v', '1', path.join(A, 'foto.png')]); fs.writeFileSync(path.join(A, 'testo.txt'), 'SEGNO_DEL_TESTO una persona parla'); fs.writeFileSync(path.join(A, 'riferimenti.json'), JSON.stringify({ volti: [[1, 0]], labbra: { v: 1, pesi: Array(100).fill([0, 0, 0, 0]) } })); ff(['-f', 'lavfi', '-i', 'sine=300:d=6.2', '-ar', '48000', path.join(W, 'voce.wav')]); ff(['-f', 'lavfi', '-i', 'sine=300:d=9.6', path.join(W, 'lunga.wav')]);
const tar = spawnSync('tar', ['-cf', '-', 'foto.png', 'testo.txt', 'riferimenti.json'], { cwd: A }).stdout, FILE = { aspetto: PE.cifra(tar, 'aspetto', K.publicKey), voce: PE.cifra(fs.readFileSync(path.join(W, 'voce.wav')), 'voce', K.publicKey), lunga: PE.cifra(fs.readFileSync(path.join(W, 'lunga.wav')), 'voce', K.publicKey) };
let S;   // stato del mondo finto
const nuovo = o => Object.assign({ usate: 2, giri: 0, inCoda: 2, ds: {}, ke: {}, rel: [], tag: [], drive: null, fatti: [], tolti: [], chiamate: [], lettoreEsterno: 0, sess: null }, o);
function sessione(n) {   // quello che fa avatar/sessione.py, con gli stessi formati
  const k = S.ke[n], cfg = k.cfg; if (S.sess) return; const D = path.join(W, 's' + Math.random()); fs.mkdirSync(D);
  ssl(['req', '-x509', '-newkey', 'rsa:3072', '-nodes', '-keyout', path.join(D, 'p'), '-out', path.join(D, 'c'), '-days', '2', '-subj', '/CN=lavoro']);
  S.sess = { D, log: `[    1s] certificato di questa sessione, sigla ${S.siglaFalsa || cfg.sigla}\n[    1s] CERT ${fs.readFileSync(path.join(D, 'c'), 'utf8').replace(/\r/g, '').replace(/\n/g, '|')}\n` };
}
function consegnaChiave(b64) {
  const s = S.sess, n = Object.keys(S.ke)[0], cfg = S.ke[n].cfg; if (!s || s.fine) return;
  const chiave = ssl(['cms', '-decrypt', '-binary', '-inform', 'DER', '-recip', path.join(s.D, 'c'), '-inkey', path.join(s.D, 'p')], Buffer.from(b64, 'base64')), enc = S.ds[n + '-dati'].file['ingresso.enc']; assert.strictEqual(chiave.length, 64); assert.strictEqual(sha(enc), cfg.impronta);
  fs.writeFileSync(path.join(s.D, 'k'), chiave); const t = ssl(['enc', '-d', '-aes-256-cbc', '-pbkdf2', '-md', 'sha256', '-pass', 'file:' + path.join(s.D, 'k')], enc); fs.mkdirSync(path.join(s.D, 'i')); spawnSync('tar', ['-xf', '-'], { cwd: path.join(s.D, 'i'), input: t });
  assert.deepStrictEqual(fs.readdirSync(path.join(s.D, 'i')).sort(), ['foto.png', 'testo.txt', 'voce.wav'], 'le impronte del volto non vanno su Kaggle'); s.chiave = chiave.toString(); s.fine = true;
  if (S.calcoloKo) { s.log += '[  900s] FINE: calcolo non riuscito, di solito per la memoria\n'; return; }
  const F = path.join(s.D, 'f'); fs.mkdirSync(F); ['v1', 'v2'].forEach(v => ff(['-f', 'lavfi', '-i', `testsrc2=s=512x512:r=25:d=${cfg.fotogrammi / 25}`, '-i', path.join(s.D, 'i', 'voce.wav'), '-shortest', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', path.join(F, v + '.mp4')]));
  const u = crypto.randomBytes(32).toString('hex') + '\n'; fs.writeFileSync(path.join(s.D, 'u'), u); s.enc = ssl(['enc', '-aes-256-cbc', '-pbkdf2', '-md', 'sha256', '-pass', 'file:' + path.join(s.D, 'u')], spawnSync('tar', ['-cf', '-', '.'], { cwd: F, maxBuffer: 1 << 28 }).stdout); s.key = crypto.publicEncrypt({ key: S.ke[n].pubblica, ...OAEP }, Buffer.from(u)); s.log += '[  900s] FINE: riuscito, 2 versioni\n';
}
const slug = x => String(x).replace('conto/', ''), csv = o => 'ref,title,x\n' + o.map(k => `conto/${k},t,0`).join('\n') + '\n';
// come il vero: 20 voci se non si chiede altro, a pagine, e oltre l ultima una scritta
const elenco = (o, r, vuoto) => { const v = k => (r.includes(k) ? Number(r[r.indexOf(k) + 1]) : 0), n = v('--page-size') || 20, p = v('-p') || 1, x = Object.keys(o).slice((p - 1) * n, p * n); return { t: x.length ? csv(x) : vuoto }; };
function kaggle(q) {
  const [c, v, ...r] = q.a; S.chiamate.push(c + ' ' + v); assert.strictEqual(q.token, TOKEN); if (S.muto) return { c: 1, t: 'errore ' + TOKEN };
  if (c === 'config') return { t: '- username: conto\n- path: None\n' };
  if (c === 'quota') return { t: `resource,used,remaining,total,refreshAt\nGPU,${S.usate.toFixed(2)}h,${(30 - S.usate).toFixed(2)}h,30.00h,2027-01-02T00:00:00+00:00\n` };
  const file = Object.fromEntries(Object.keys(q.file).map(k => [k, Buffer.from(q.file[k], 'base64')]));
  if (c === 'datasets') {
    if (v === 'create' || v === 'version') { const n = slug(JSON.parse(file['dataset-metadata.json']).id); delete file['dataset-metadata.json']; if (v === 'version') assert.ok(S.ds[n]); S.ds[n] = { file, pub: !!S.pubblico }; return { t: 'ok' }; }
    if (v === 'list') return elenco(S.ds, r, 'No datasets found\n'); const n = slug(r.find(x => /^conto\//.test(x)));
    if (v === 'delete') { if (S.nonSiToglie) return { c: 1 }; if (S.ds[n]) S.tolti.push(n); delete S.ds[n]; return { t: 'ok' }; } if (!S.ds[n]) return { c: 1, t: '403' };
    if (v === 'status') return { t: 'ready' }; if (v === 'files') return { t: 'name\n' + Object.keys(S.ds[n].file).join('\n') }; if (v === 'metadata') return { file: { 'dataset-metadata.json': Buffer.from(JSON.stringify({ info: { isPrivate: !S.ds[n].pub } })).toString('base64') } };
  }
  if (v === 'push') { if (S.rifiuta) return { c: 1, t: 'Maximum batch GPU session count reached' }; const m = JSON.parse(file['kernel-metadata.json']), t = String(file['lavoro.py']); assert.strictEqual(m.is_private, 'true'); S.ke[slug(m.id)] = { t, cfg: JSON.parse(/r'''(\{.*\})'''/.exec(t)[1]), pubblica: /-----BEGIN PUBLIC KEY-----[^]+?-----END PUBLIC KEY-----\n/.exec(t)[0] }; return { t: 'Kernel version 1 successfully pushed.' }; }
  if (v === 'list') return elenco(S.ke, r, 'Not found\n'); const n = slug(r.find(x => /^conto\//.test(x)));
  if (v === 'delete') { if (S.nonSiToglie) return { c: 1 }; if (S.ke[n]) S.tolti.push(n); delete S.ke[n]; return { t: 'ok' }; } if (!S.ke[n]) return { c: 1, t: 'Permission denied' };
  if (v === 'status') { if (S.giri++ < S.inCoda) return { t: '"KernelWorkerStatus.QUEUED"' }; sessione(n); return { t: `"KernelWorkerStatus.${S.sess.fine ? 'COMPLETE' : 'RUNNING'}"` }; }
  if (v === 'logs') return { t: S.sess ? S.sess.log : '' }; if (v === 'output') return S.sess && S.sess.enc ? { file: { 'uscita.enc': S.sess.enc.toString('base64'), 'uscita.key': S.sess.key.toString('base64') } } : { t: '' };
  return { c: 1 };
}
const srv = http.createServer((q, r) => {
  const pz = []; q.on('data', d => pz.push(d)); q.on('end', () => {
    const b = Buffer.concat(pz), u = q.url, fine = (s, j) => { r.writeHead(s).end(j === undefined ? '' : Buffer.isBuffer(j) ? j : JSON.stringify(j)); };
    try {
      if (u === '/kaggle') return fine(200, kaggle(JSON.parse(b)));
      if (u.startsWith('/www.kaggle.com/')) { const n = u.split('/').pop(), x = S.ds[n] || S.ke[n]; assert.ok(!q.headers.authorization, 'controllo da anonimo'); return fine((x && x.pub) || (S.kernelPubblico && S.ke[n]) ? 200 : 404); }
      if (u.startsWith('/www.kore77.com/')) { const x = JSON.parse(b), f = FILE[x.file.replace(/_+$/, '')]; return f && !S.senzaFile ? fine(200, f) : fine(404); }
      if (u.startsWith('/www.googleapis.com/')) { if (S.driveKo) return fine(404); S.drive = b; return fine(200, {}); }
      const p = u.replace(/^\/(api|uploads)\.github\.com\/repos\/x\/y/, ''), del = q.method === 'DELETE'; assert.ok(p !== u, u); assert.strictEqual(q.headers.authorization, 'Bearer ' + GH);
      if (p.startsWith('/actions/artifacts')) return fine(200, { artifacts: S.fatti.map(n => ({ name: n, expired: false })).filter(x => p.endsWith('name=' + x.name)) });
      if (p.startsWith('/git/matching-refs')) return fine(200, S.tag.map(t => ({ ref: 'refs/tags/' + t })));
      if (del && p.startsWith('/git/refs/tags/')) { if (!S.relResta) S.tag = S.tag.filter(t => !p.endsWith('/' + t)); return fine(204); }
      if (del && p.startsWith('/releases/')) { if (!S.relResta) S.rel = S.rel.filter(x => !p.endsWith('/' + x.id)); return fine(204); }
      if (q.method === 'POST' && p === '/releases') { const x = JSON.parse(b); S.rel.push({ id: 7, tag_name: x.tag_name, nome: x.name + x.body }); S.tag.push(x.tag_name); return fine(201, { id: 7 }); }
      if (q.method === 'POST' && p.startsWith('/releases/7/assets')) { S.pubblicato = String(b); S.rel[0].dl = 0; return fine(201, { id: 9 }); }
      if (p === '/releases/assets/9') { if (!S.nessunaLettura && S.rel[0].dl === 0) { S.rel[0].dl = 1; consegnaChiave(S.pubblicato); } return fine(200, { download_count: S.rel[0].dl }); }
      if (p.startsWith('/releases')) return fine(200, S.rel);
      fine(500);
    } catch (e) { S.guasto = e; fine(500); }
  });
});
const busta = (e, dentro) => { const t = Buffer.from(JSON.stringify({ l: LANCIO, u: { 'avatar.ke1': UP }, e })), bl = []; for (let i = 0; i < t.length; i += 190) bl.push(crypto.publicEncrypt({ key: K.publicKey, ...OAEP }, t.subarray(i, i + 190)).toString('base64')); return { v: 1, lancio: LANCIO, blocchi: bl }; };
const voci = (v = 'voce', ore = 6) => ['aspetto', v].map(n => ({ id: n === 'lunga' ? 'voce' : n, file: n.padEnd(33, '_'), gettone: 'c'.repeat(64), scadenza: Date.now() + ore * 3600000, sha256: sha(FILE[n]) }));
let giro = 0;
/** Un lancio intero con i passi veri, nell'ordine del workflow; torna esito, log e quello che resta. */
async function lancio(o = {}, dati = {}, scelta) {
  S = nuovo(o); const D = path.join(W, 'g' + ++giro), C = path.join(D, 'colab.json'), mondo = () => JSON.parse(fs.readFileSync(C, 'utf8')), ev = path.join(D, 'ev.json'), log = [], needs = {}; fs.mkdirSync(path.join(D, 'mac'), { recursive: true }); fs.writeFileSync(C, JSON.stringify(Object.assign({ dir: path.join(D, 'mac'), mac: [], chiamate: [] }, o.colab)));
  const d = Object.assign({ id: 'prova-1', clip: 'AV1', consegna: busta(voci(o.voce, o.oreGettoni)) }, dati); fs.writeFileSync(ev, JSON.stringify({ inputs: { dati: JSON.stringify(d) } }));
  const base = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR, HOME: process.env.HOME, FINTO: 'http://127.0.0.1:' + srv.address().port, NODE_OPTIONS: '--require ' + JSON.stringify(path.join(qui, 'finto', 'rete.js').replace(/\\/g, '/')), KAGGLE_FINTO: path.join(qui, 'finto', 'kaggle.js'), AVATAR_TEMPO: String(o.tempo || 0.0005), GITHUB_REPOSITORY: 'x/y', GITHUB_RUN_ID: '123456', GITHUB_RUN_ATTEMPT: '1', GITHUB_EVENT_PATH: ev };
  const passo = (job, a, env, ferma) => new Promise(ok => {
    const go = path.join(D, 'out' + log.length); fs.writeFileSync(go, ''); const p = spawn(process.execPath, [path.join(qui, a[0])].concat(a.slice(1)), { cwd: D, env: Object.assign({}, base, env, { GITHUB_OUTPUT: go }) }); let t = ''; p.stdout.on('data', x => { t += x; if (ferma && t.includes(ferma)) p.kill('SIGKILL'); }); p.stderr.on('data', x => { t += x; });
    p.on('close', (c, sig) => { log.push(t); const n = needs[job] = needs[job] || { result: 'success', outputs: {} }; fs.readFileSync(go, 'utf8').split('\n').filter(Boolean).forEach(l => { const i = l.indexOf('='); n.outputs[l.slice(0, i)] = l.slice(i + 1); }); if (c !== 0) n.result = sig || ferma ? 'cancelled' : 'failure'; ok(c === 0); });
  });
  const kt = { KAGGLE_API_TOKEN: o.senzaToken ? '' : TOKEN }, ck = { CHIAVE: K.privateKey }, gt = { GH_TOKEN: GH }, P = needs, uscite = j => (P[j] || { outputs: {} }).outputs;
  const cl = { COLAB_TOKEN: 'RINNOVO-FINTO-SEGRETO', HOME: D, FINTO_STATO: C, COLAB_FINTO: path.join(qui, 'finto', 'colab.js'), AVATAR_TEMPO: '0.01', NODE_OPTIONS: base.NODE_OPTIONS + ' --require ' + JSON.stringify(path.join(qui, 'finto', 'colab-rete.js').replace(/\\/g, '/')) };
  const consegna = async () => { const s = path.join(D, 's'); fs.mkdirSync(s); if (!scelta || scelta.bocciata) fs.copyFileSync(path.join(D, 'v', 'v1.mp4'), path.join(s, 'avatar.mp4')); fs.writeFileSync(path.join(s, 'scelta.json'), JSON.stringify(scelta || { scelta: 'v1', misure: { somiglianza: 0.9 }, motivi: [] })); await passo('ritira', ['consegna.js', s], ck); };
  const colab = async nuovoIngresso => {   // il lavoro ritira quando calcola Colab
    if (nuovoIngresso) await passo('ritira', ['ingresso.js', path.join(D, 'i'), path.join(D, 'niente.wav')], ck); S.kaggleAllora = [Object.keys(S.ke).length, Object.keys(S.ds).length];
    const bene = await passo('ritira', ['colab-prova.js', 'clip', path.join(D, 'i'), path.join(D, 'v')], Object.assign({}, cl, ck), o.fermaColab); uscite('ritira').colab = bene ? 'success' : 'failure'; const r = needs.ritira.result;
    await passo('ritira', ['colab-prova.js', 'ferma'], cl); needs.ritira.result = r; if (bene) await consegna();
  };
  if (await passo('prepara', ['dati.js'], {}) && (d.solo_pulizia || await passo('prepara', ['doppio.js'], Object.assign({ ID_LANCIO: d.id }, gt))) && await passo('prepara', ['ponte.js', 'quota'], Object.assign({ AVATAR_DOVE: o.dove || '', COLAB_C_E: o.colab ? 'true' : 'false' }, kt)) && !d.solo_pulizia) {
    if (uscite('prepara').dove === 'colab') await colab(true); else
    if (await passo('lancia', ['ingresso.js', path.join(D, 'i'), path.join(D, 'niente.wav')], ck) && await passo('lancia', ['ponte.js', 'spedisci', path.join(D, 'i')], Object.assign({ DOVE: uscite('prepara').dove }, kt, ck), o.ferma)) {
      if (uscite('lancia').passa === 'true') await colab(); else {
      await passo('chiave', ['chiave.js', 'metti'], Object.assign({ BUSTA: needs.lancia.outputs.busta }, gt)); await passo('chiave', ['chiave.js', 'togli'], gt);
      if (o.nessunaLettura) S.sess.fine = true, S.sess.log += '[ 1500s] FINE: la chiave non è arrivata\n';
      if (await passo('ritira', ['ponte.js', 'ritira', path.join(D, 'v')], Object.assign({}, kt, ck))) {
        await consegna();
      }
      }
    }
  }
  if (d.solo_pulizia) await passo('chiave', ['chiave.js', 'togli'], gt);
  await passo('pulisci', ['ponte.js', 'pulisci'], kt); const f = needs.pulisci.outputs; delete needs.pulisci; const e = esito(needs, '123456', f), tutto = log.join('\n') + JSON.stringify(e);
  if (S.guasto) throw S.guasto;
  for (const x of [TOKEN, GH, UP, 'c'.repeat(64), 'SEGNO_DEL_TESTO', 'PRIVATE KEY', 'FINTO-SEGRETO', 'CERTIFICATE'].concat(mondo().chiave || []).concat(S.sess && S.sess.chiave ? [S.sess.chiave] : [])) assert.ok(!tutto.replace(/::add-mask::\S+/g, '').includes(x), 'segreto nel log: ' + x.slice(0, 8));
  assert.ok(ESITI[e.codice] && e.motivo && !/undefined|\bnull\b/.test(e.motivo)); return { e, S, D, tutto, C: mondo(), consegnata: uscite('ritira').consegnata, fo: JSON.parse(uscite('ritira').foglietto || 'null') };
}
const vuoto = x => assert.deepStrictEqual([Object.keys(x.S.ds).length, Object.keys(x.S.ke).length, x.S.rel.length, x.S.tag.length, x.e.pulito], [0, 0, 0, 0, true], 'resti');
const prove = [
  ['tutto bene: clip nel Drive, cifrata con il suo id, e niente che resta', async () => {
    const x = await lancio(); assert.deepStrictEqual([x.e.esito, x.e.codice, x.e.riprova, x.e.clip, x.e.ore], ['ok', 'ok', 'mai', 'AV1', 0.25], x.tutto); vuoto(x);
    const c = PE.decifra(x.S.drive, 'AV1', K.privateKey); assert.ok(c.includes('ftyp')); assert.throws(() => PE.decifra(x.S.drive, 'AV2', K.privateKey)); assert.ok(x.S.pubblicato.length > 400 && !x.S.pubblicato.includes(x.S.sess.chiave));
  }],
  ['quota finita, e tetto nostro sotto quello di Kaggle: non parte niente', async () => { for (const [o, d] of [[{ usate: 29 }, { tetto_ore: 30 }], [{ usate: 10.5 }, {}]]) { const x = await lancio(o, d); assert.deepStrictEqual([x.e.codice, x.e.riprova, x.e.rinnovo_ore], ['quota', 'rinnovo', '2027-01-02']); assert.ok(!x.S.chiamate.some(c => /create|push/.test(c))); vuoto(x); } }],
  ['coda lunga: si rinuncia e si toglie tutto', async () => { const x = await lancio({ inCoda: 1e9, tempo: 0.0001 }); assert.deepStrictEqual([x.e.codice, x.e.riprova, x.e.ore], ['coda', 'domani', 0]); assert.strictEqual(x.S.tolti.length, 2); vuoto(x); }],
  ['annullamento mentre è in coda: kernel e dataset tolti, esito annullato', async () => { const x = await lancio({ inCoda: 1e9, ferma: 'stato: in coda' }); assert.deepStrictEqual([x.e.codice, x.e.passo, x.e.ore], ['annullato', 'lancia', null]); assert.strictEqual(x.S.tolti.length, 2); vuoto(x); }],
  ['doppio lancio: la clip già fatta non si rifà', async () => { const x = await lancio({ fatti: ['avatar-fatto-prova-1'] }); assert.strictEqual(x.e.codice, 'doppio'); assert.ok(!x.S.chiamate.some(c => /create|push/.test(c))); const y = await lancio({ fatti: ['avatar-fatto-prova-12'] }); assert.strictEqual(y.e.codice, 'ok'); }],
  ['clip bocciata da guardare: arriva cifrata con il nome -KO, con le misure, ma l esito resta bocciata; Drive giù: solo bocciata', async () => {
    const no = { scelta: null, bocciata: 'v2', misure: { sorriso: 0.95 }, motivi: ['v2: sorriso 0.95'] }, x = await lancio({}, {}, no); assert.deepStrictEqual([x.e.esito, x.e.codice, x.e.riprova, x.e.misure], ['ko', 'bocciata', 'subito', { sorriso: 0.95 }]); assert.ok(!x.consegnata);
    assert.throws(() => PE.decifra(x.S.drive, 'AV1', K.privateKey), 'un montaggio non la può aprire come clip buona'); assert.ok(PE.decifra(x.S.drive, 'AV1-KO', K.privateKey).includes('ftyp')); assert.strictEqual(sha(x.S.drive), x.fo.file['avatar.ke1'].sha256); vuoto(x);
    const y = await lancio({ driveKo: true }, {}, no); assert.deepStrictEqual([y.e.codice, y.fo], ['bocciata', null]); vuoto(y);
  }],
  ['clip bocciata senza niente da mostrare: motivo leggibile, niente nel Drive', async () => { const x = await lancio({}, {}, { scelta: null, misure: null, motivi: ['v1: sorriso 0.95', 'v2: somiglianza 0.60'] }); assert.deepStrictEqual([x.e.codice, x.e.riprova, x.S.drive], ['bocciata', 'subito', null]); assert.ok(/sorriso 0\.95/.test(x.e.motivo)); vuoto(x); }],
  ['dataset pubblico: il file cifrato non parte', async () => { const x = await lancio({ pubblico: true }); assert.strictEqual(x.e.codice, 'privato'); assert.ok(!x.S.chiamate.includes('datasets version') && !x.S.chiamate.includes('kernels push')); vuoto(x); }],
  ['kernel pubblico: ci si ferma prima della chiave', async () => { const x = await lancio({ kernelPubblico: true }); assert.strictEqual(x.e.codice, 'privato'); assert.ok(!x.S.pubblicato); vuoto(x); }],
  ['certificato con un altra sigla: la chiave non esce', async () => { const x = await lancio({ siglaFalsa: '0'.repeat(16), tempo: 0.0001 }); assert.strictEqual(x.e.codice, 'chiave'); assert.ok(!x.S.pubblicato); vuoto(x); }],
  ['chiave mai letta: tolta lo stesso', async () => { const x = await lancio({ nessunaLettura: true }); assert.strictEqual(x.e.codice, 'chiave'); vuoto(x); }],
  ['calcolo fallito: il motivo della sessione arriva a K-Hub', async () => { const x = await lancio({ calcoloKo: true }); assert.strictEqual(x.e.codice, 'calcolo'); assert.ok(/memoria/.test(x.e.motivo)); vuoto(x); }],
  ['Drive che rifiuta', async () => { const x = await lancio({ driveKo: true }); assert.strictEqual(x.e.codice, 'consegna'); vuoto(x); }],
  ['resti di un lancio vecchio tolti all inizio, gli altri lavori del conto no', async () => { const v = { 'avatar-lavoro-99-1': {}, 'altro-lavoro': {} }, x = await lancio({ ke: v, ds: { 'avatar-lavoro-99-1-dati': { file: {} } }, usate: 29 }); assert.deepStrictEqual(Object.keys(x.S.ke), ['altro-lavoro']); assert.strictEqual(Object.keys(x.S.ds).length, 0); }],
  ['solo pulizia: non guarda le ore, legge tutte le pagine, toglie anche le release, e se resta qualcosa non è ok', async () => {
    const altri = Object.fromEntries(Array.from({ length: 230 }, (_, i) => ['altro-' + i, {}])), resto = () => ({ ke: Object.assign({}, altri, { 'avatar-lavoro-99-1': {} }), ds: Object.assign({}, altri, { 'avatar-lavoro-98-1-dati': { file: {} } }), usate: 30, rel: [{ id: 3, tag_name: 'avatar-chiave-99-1' }, { id: 4, tag_name: 'v1' }], tag: ['avatar-chiave-99-1'] }), p = { solo_pulizia: true };
    const x = await lancio(resto(), p); assert.deepStrictEqual([x.e.id, x.e.esito, x.e.codice, x.e.pulito, x.e.ore], ['pulizia', 'ok', 'ok', true, 0], x.tutto); assert.ok(!x.S.chiamate.includes('quota -v')); assert.deepStrictEqual([Object.keys(x.S.ke).length, Object.keys(x.S.ds).length, x.S.rel.map(q => q.id), x.S.tag], [230, 230, [4], []]);
    const y = await lancio(Object.assign(resto(), { nonSiToglie: true }), p); assert.deepStrictEqual([y.e.esito, y.e.codice, y.e.pulito], ['ko', 'kaggle', false]); assert.ok(/Restano lavori vecchi da togliere: 2/.test(y.e.motivo)); const z = await lancio(Object.assign(resto(), { relResta: true }), p); assert.deepStrictEqual([z.e.esito, z.e.codice], ['ko', 'chiave']);
  }],
  ['un lancio con molti altri lavori nel conto: pulito solo se è vero', async () => { const altri = Object.fromEntries(Array.from({ length: 130 }, (_, i) => ['altro-' + i, { file: {} }])), x = await lancio({ ke: altri, ds: Object.assign({}, altri), nonSiToglie: true, inCoda: 1e9, tempo: 0.0001 }); assert.strictEqual(x.e.pulito, false); }],
  ['gettoni che scadono presto: si rinuncia prima di caricare, e in coda ci si ferma 45 minuti prima', async () => {
    const { fineCoda } = require('./ponte.js'), m = q => Math.round((fineCoda(q.map(x => Date.now() + x * 60000)) - Date.now()) / 60000); assert.deepStrictEqual([m([360, 360]), m([360, 200]), m([76])], [300, 155, 31]); assert.throws(() => m([360, 74]), /busta nuova/);
    const x = await lancio({ oreGettoni: 0.75 }); assert.deepStrictEqual([x.e.codice, x.e.riprova, x.e.ore], ['ingresso', 'subito', 0]); assert.ok(/scadono troppo presto/.test(x.e.motivo)); assert.ok(!x.S.chiamate.some(c => /create|push/.test(c))); vuoto(x);
    const y = await lancio({ oreGettoni: 0.75 + 8 / 3600, inCoda: 1e9, tempo: 0.0005 }); assert.strictEqual(y.e.codice, y.S.chiamate.includes('kernels push') ? 'coda' : 'ingresso'); vuoto(y);
  }],
  ['sessione: programmi a impronta fissa installati prima della chiave e di volto e voce', () => { const s = require('./ponte.js').sessione({ sigla: 'x' }, 'P'); assert.ok(!/__[A-Z]+__/.test(s)); assert.ok(/\n    installa\(\); chiave\(\); apri\(\); scarica\(\);/.test(s)); assert.deepStrictEqual(s.split('\n').filter(r => /pip install/.test(r)).map(r => /--no-deps --require-hashes/.test(r)), [true]); }],
  ['qualcosa non si toglie: l esito lo dice', async () => { const x = await lancio({ nonSiToglie: true }); assert.strictEqual(x.e.codice, 'ok'); assert.strictEqual(x.e.pulito, false); }],
  ['release che non si toglie: passo rosso, clip comunque valida', async () => { const x = await lancio({ relResta: true }); assert.ok(/ancora pubblicata/.test(x.tutto)); }],
  ['aspetto senza il confronto fra labbra e voce: fermo prima del calcolo', () => { const d = path.join(W, 'vecchio'), B = n => fs.readFileSync(path.join(A, n)); fs.mkdirSync(d); ['foto.png', 'testo.txt'].forEach(n => fs.writeFileSync(path.join(d, n), B(n))); fs.writeFileSync(path.join(d, 'riferimenti.json'), JSON.stringify({ volti: [[1, 0]] })); const t = path.join(d, 'x.tar'); fs.writeFileSync(t, spawnSync('tar', ['-cf', '-', 'foto.png', 'testo.txt', 'riferimenti.json'], { cwd: d }).stdout); assert.throws(() => I.apriAspetto(t, d), e => e.codice === 'ingresso' && /labbra e voce/.test(e.message)); }],
  ['Kaggle muto, senza token, fotogramma non arrivato, frase troppo lunga', async () => { assert.strictEqual((await lancio({ muto: true })).e.codice, 'configurazione'); assert.strictEqual((await lancio({ senzaToken: true })).e.codice, 'configurazione'); assert.strictEqual((await lancio({ senzaFile: true })).e.codice, 'ingresso'); const x = await lancio({ voce: 'lunga' }); assert.strictEqual(x.e.codice, 'dati'); assert.ok(/9\.6 s/.test(x.e.motivo)); }],
  ['dati sbagliati: il campo, mai il contenuto', async () => { for (const d of [{ clip: 'E1' }, { id: '../x' }, { voce: { run: 'x', frase: 1 } }, { voce: { run: '123456789', frase: 0 } }, { seme: 1.5 }, { tetto_ore: 99 }, { consegna: null }]) { const x = await lancio({}, d), k = Object.keys(d)[0]; assert.strictEqual(x.e.codice, 'dati'); assert.ok(x.e.motivo.endsWith(': ' + k + '.'), x.e.motivo); assert.strictEqual(x.e.id, k === 'id' ? 'senza-id' : 'prova-1'); } }],
  ['fotogrammi: pezzi da 81 con 9 in comune, la voce ci sta sempre', () => { assert.deepStrictEqual([1, 2.6, 5, 8.4, 9].map(I.fotogrammi), [81, 81, 153, 225, 297]); for (let s = 1; s <= 9; s += 0.13) assert.ok(I.fotogrammi(s) / 25 >= s + 0.5); }],
  ['voce di un altro run: chiave giusta, frase giusta, motivi chiari', () => {
    const d = path.join(W, 'fp'); fs.mkdirSync(path.join(d, 'x'), { recursive: true }); fs.copyFileSync(path.join(W, 'voce.wav'), path.join(d, 'x', 'f-2.wav')); fs.writeFileSync(path.join(d, 'k'), 'chiave-finta'); fs.mkdirSync(path.join(d, 'e')); fs.writeFileSync(path.join(d, 'e', 'voce-0.enc'), ssl(['enc', '-aes-256-cbc', '-pbkdf2', '-md', 'sha256', '-pass', 'file:' + path.join(d, 'k')], spawnSync('tar', ['-cf', '-', '.'], { cwd: path.join(d, 'x') }).stdout));
    const g = (cart, n, cv) => { const o = path.join(d, 'o'); fs.writeFileSync(o, ''); const r = spawnSync('bash', ['voce-del-video.sh', cart, String(n), path.join(d, 'v.wav').replace(/\\/g, '/')], { cwd: qui, encoding: 'utf8', env: Object.assign({}, process.env, { CV: cv, GITHUB_OUTPUT: o.replace(/\\/g, '/') }) }); return [r.status, fs.readFileSync(o, 'utf8')]; }, E = path.join(d, 'e').replace(/\\/g, '/');
    assert.strictEqual(g(E, 3, 'chiave-finta')[0], 0); assert.ok(fs.readFileSync(path.join(d, 'v.wav')).equals(fs.readFileSync(path.join(W, 'voce.wav')))); assert.ok(/frase 4 non/.test(g(E, 4, 'chiave-finta')[1])); assert.ok(/non si apre/.test(g(E, 3, 'altra')[1])); assert.ok(/non è più disponibile/.test(g(d + '/niente', 3, 'x')[1]));
  }],
  ['Colab subito: due versioni in fila, Kaggle non si tocca, ore a zero, macchina spenta', async () => {
    const x = await lancio({ dove: 'colab', colab: {}, usate: 29 }); assert.deepStrictEqual([x.e.codice, x.e.dove, x.e.ore, x.e.rinnovo_ore, x.C.mac.length, x.C.cfg.semi, x.C.cfg.in_fila], ['ok', 'colab', 0, '2027-01-02', 0, [511, 522], 8400], x.tutto); vuoto(x); assert.ok(!x.S.chiamate.some(c => /create|push/.test(c)) && !x.C.gettoneVisto && !x.S.pubblicato);
    assert.deepStrictEqual(x.C.dentro, ['foto.png', 'testo.txt', 'voce.wav']); assert.ok(/versioni ritirate: 2/.test(x.tutto) && !fs.existsSync(path.join(x.D, '.config', 'colab-cli'))); assert.ok(PE.decifra(x.S.drive, 'AV1', K.privateKey).includes('ftyp'));
  }],
  ['Kaggle in coda oltre 120 minuti, lavoro rifiutato o ore finite: prima si toglie, poi Colab', async () => { for (const s of [{ inCoda: 1e9, tempo: 0.0005 }, { rifiuta: true }, { usate: 29 }]) { const x = await lancio(Object.assign({ colab: {} }, s)); assert.deepStrictEqual([x.e.codice, x.e.dove, x.e.ore, x.S.kaggleAllora, x.C.mac], ['ok', 'colab', 0, [0, 0], []], x.tutto); assert.strictEqual(x.C.chiamate.filter(c => /^new/.test(c)).length, 1); assert.ok(!x.S.sess); vuoto(x); } const { fineCoda } = require('./ponte.js'), L = require('./limiti.json'); assert.strictEqual(Math.round((fineCoda([Date.now() + 36e6], L.codaRiservaMinuti) - Date.now()) / 60000), 120); }],
  ['Kaggle non tolto con certezza: Colab non parte', async () => { for (const s of [{ inCoda: 1e9 }, { dove: 'colab', ke: { 'avatar-lavoro-99-1': {} } }]) { const x = await lancio(Object.assign({ colab: {}, nonSiToglie: true }, s)); assert.deepStrictEqual([x.e.codice, x.e.pulito, x.C.chiamate.length], ['kaggle', !!s.dove, 0], x.tutto); assert.ok(/Colab non parte/.test(x.e.motivo)); } }],
  ['Kaggle che va: Colab non si tocca', async () => { const x = await lancio({ colab: {} }); assert.deepStrictEqual([x.e.codice, x.e.dove, x.e.ore, x.C.chiamate.length], ['ok', 'kaggle', 0.25, 0]); vuoto(x); }],
  ['Colab che nega, RAM poca o finita, unità di calcolo, altra macchina accesa: motivo chiaro nei primi 120 caratteri, un tentativo solo', async () => {
    for (const [c, k, re, n] of [[{ negata: true }, 'colab', /^Colab ha negato la scheda/, 1], [{ piena: 5 }, 'occupata', /^Colab non dà la T4 gratuita adesso \(HTTP 503, esito 5\)/, 1], [{ macchina: { ram: 8 } }, 'colab', /^RAM insufficiente su Colab/, 1], [{ cade: true, ramLibera: 0.2 }, 'calcolo', /^RAM insufficiente su Colab/, 1], [{ calcoloKo: true }, 'calcolo', /^RAM insufficiente su Colab/, 1], [{ unita: 5 }, 'colab', /saldo di unità di calcolo/, 0], [{ mac: [{ nome: '?', id: 'sua', scheda: 'T4' }] }, 'colab', /già una macchina/, 0]]) { const x = await lancio({ dove: 'colab', colab: c }); assert.deepStrictEqual([x.e.codice, x.e.riprova, x.e.ore, x.S.drive, x.e.pulito, x.C.chiamate.filter(q => /^new/.test(q)).length], [k, 'domani', 0, null, true, n], x.tutto); assert.ok(re.test(x.e.motivo.slice(0, 120)), x.e.motivo); assert.strictEqual(x.C.mac.length, (c.mac || []).length); }
  }],
  ['Colab chiude dopo la prima versione: quella basta', async () => { const x = await lancio({ dove: 'colab', colab: { cadeDopo: true } }); assert.deepStrictEqual([x.e.codice, x.C.mac.length], ['ok', 0], x.tutto); assert.ok(/versioni ritirate: 1/.test(x.tutto)); }],
  ['Colab annullato a metà, o macchina che non si spegne: l esito lo dice', async () => { const x = await lancio({ dove: 'colab', colab: { lento: true }, fermaColab: 'chiave consegnata' }); assert.deepStrictEqual([x.e.codice, x.e.dove, x.e.ore, x.e.pulito, x.C.mac.length], ['annullato', 'colab', 0, true, 0], x.tutto); const y = await lancio({ dove: 'colab', colab: { nonSiSpegne: true } }); assert.deepStrictEqual([y.e.codice, y.e.pulito], ['ok', false]); }],
  ['dove si calcola: senza segreto solo Kaggle, valori sbagliati fermati', async () => { const { dove } = require('./ponte.js'); assert.deepStrictEqual([dove('', false), dove('kaggle-poi-colab', false), dove('', true), dove('kaggle', true), dove('colab', true)], ['kaggle', 'kaggle', 'misto', 'kaggle', 'colab']); for (const v of ['colab', 'altro']) { const x = await lancio({ dove: v }); assert.deepStrictEqual([x.e.codice, x.e.dove], ['configurazione', '']); assert.ok(/AVATAR_DOVE/.test(x.e.motivo)); } }],
  ['workflow: il lavoro che scrive nel repository non ha segreti, i segreti non stanno negli altri passi, gli artefatti hanno solo l esito', () => {
    const y = fs.readFileSync(path.join(qui, '..', '.github', 'workflows', 'avatar.yml'), 'utf8').replace(/\r/g, ''), J = {}; y.split('\njobs:\n')[1].split(/\n(?=  [a-z]+:\n)/).forEach(b => { J[/^\s*([a-z]+):/.exec(b)[1]] = b; });
    assert.deepStrictEqual(Object.keys(J).filter(k => /contents: write/.test(J[k])), ['chiave']); assert.ok(!/secrets\.|pip |environment:/.test(J.chiave)); assert.ok(/always\(\) && github\.event_name == 'workflow_dispatch'/.test(J.pulisci) && /if: always\(\)\n\s+env:[^]*chiave\.js togli/.test(J.chiave));
    const p = y.split(/\n      - /).filter(q => /secrets\./.test(q)); assert.ok(p.length >= 9 && p.every(q => !/pip |modelli\.sh|misura\.py|upload-artifact/.test(q))); assert.ok(p.filter(q => /KAGGLE_TOKEN/.test(q)).every(q => /ponte\.js/.test(q)));
    const pr = f => fs.readFileSync(path.join(qui, f), 'utf8'); assert.ok([...pr('librerie-misura.sh').split('\n'), ...y.split('\n')].filter(q => /pip install/.test(q)).every(q => /--require-hashes/.test(q) && /--no-deps/.test(q))); for (const f of ['dipendenze-misura.txt', 'dipendenze-kaggle.txt']) assert.ok(pr(f).replace(/\r/g, '').replace(/^#.*\n/gm, '').trim().split(/\n(?! )/).every(q => /^[\w.-]+==[\w.]+ \\\n(\s+--hash=sha256:[0-9a-f]{64}( \\\n)?)+$/.test(q)), f);
    assert.deepStrictEqual(y.split('upload-artifact@').slice(1).map(q => /path: (\S+)/.exec(q)[1]), ['esito', 'esito/esito.json']); assert.ok(/id: spegni\n\s+if: always\(\) && steps\.colab\.outcome != 'skipped'/.test(J.ritira) && J.ritira.indexOf('id: spegni') < J.ritira.indexOf('misura.py /tmp') && !/COLAB_TOKEN \}\}/.test(J.lancia)); assert.ok(!/secrets\./.test(J.collaudo) && (y.match(/checkout@/g) || []).length === (y.match(/persist-credentials: false/g) || []).length);
  }]
];
srv.listen(0, '127.0.0.1', async () => {
  let ko = 0; const fil = process.argv[2] || '', q = prove.filter(p => p[0].includes(fil));
  for (const [n, f] of q) { try { await f(); console.log('ok  ' + n); } catch (e) { ko++; console.log('KO  ' + n + ': ' + String(e.message).slice(0, 1500)); } }
  srv.closeAllConnections(); srv.close(); fs.rmSync(W, { recursive: true, force: true }); console.log(`${q.length - ko}/${q.length}`); process.exit(ko ? 1 : 0);
});
