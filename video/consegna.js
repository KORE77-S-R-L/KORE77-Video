/**
 * Consegna privata dei video (2026-12-26, audit e Orchestratore): repository pubblico, i file finiti vanno direttamente nel Drive privato di
 * K-Hub e su GitHub resta solo foglietto.json (lancio, esito, byte e sha256). K-Hub apre un caricamento per ogni file e manda gli upload_id
 * cifrati (RSA-OAEP, a blocchi) dentro i dati; la chiave privata e il segreto CONSEGNA_CHIAVE, dato solo ai due passi che lo usano.
 * L indirizzo vale come una chiave: si maschera prima di ogni altra cosa, non va mai sulla riga di comando, in un file, in un output o in un
 * messaggio di errore. Il sito e fisso qui dentro (dai dati arriva solo l upload_id), senza rinvii. Se qualcosa non torna non esce niente
 * in chiaro: il foglietto dice perche e K-Hub avvisa.
 *   node video/consegna.js controlla        chiave e indirizzi leggibili, prima del montaggio
 *   node video/consegna.js invia <cartella> carica i file che ci sono e scrive foglietto.json
 *   node video/consegna.js --prova          senza rete, con un Drive finto
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const BASE = 'https://www.googleapis.com/upload/drive/v3/files';
const FOGLIETTO = 'foglietto.json', RESTO = 'resto.zip';
const NOMI = /^(storia|video|(reel|reel-45|reel-tt)(-voce)?|reel-tt-suono)\.mp4$|^resto\.zip$|^avatar\.ke1$|^(stato|cadenza)-[1-4]\.ke1$|^(ascolto|lora)\.cms$/;
const ID_RE = /^[A-Za-z0-9_-]{20,600}$/, LANCIO_RE = /^[0-9a-f]{32}$/, TENTATIVI = 6;

class Fermo extends Error {}
const attesa = ms => new Promise(r => setTimeout(r, ms));

function datiEvento() {
  try { const ev = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH || '', 'utf8')); return JSON.parse(ev.inputs.dati); }
  catch (e) { throw new Fermo('dati del lancio non leggibili'); }
}
/** Testo dei blocchi RSA-OAEP cifrati da K-Hub (anche lungo/coverr.js). */
const decifra = (blocchi, chiave) => Buffer.concat(blocchi.map(b => crypto.privateDecrypt({ key: chiave, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(String(b), 'base64')))).toString('utf8');
/** { lancio, u: { nome: upload_id }, e: [estratti da ritirare, lungo/prendi-estratti.js] } dai dati del lancio. Il lancio e anche dentro la parte cifrata: i due devono essere uguali. */
function apri(dati, chiave) {
  const c = dati && dati.consegna;
  if (!c || c.v !== 1 || !LANCIO_RE.test(String(c.lancio)) || !Array.isArray(c.blocchi) || !c.blocchi.length || c.blocchi.length > 60) throw new Fermo('consegna non valida nei dati');
  if (!chiave) throw new Fermo('chiave della consegna mancante');
  let x;
  try {
    x = JSON.parse(decifra(c.blocchi, chiave));
  } catch (e) { throw new Fermo('indirizzi non leggibili con questa chiave'); }
  const nomi = x && x.u && typeof x.u === 'object' ? Object.keys(x.u) : [];
  const e = x && Array.isArray(x.e) ? x.e : [];
  if (process.env.GITHUB_ACTIONS) nomi.map(n => x.u[n]).concat(e.map(v => v && v.gettone).filter(Boolean)).forEach(v => console.log('::add-mask::' + String(v).replace(/[\r\n]/g, '')));
  if (!nomi.length || x.l !== c.lancio || nomi.some(n => !NOMI.test(n) || !ID_RE.test(String(x.u[n])))) throw new Fermo('indirizzi della consegna non validi');
  return { lancio: c.lancio, u: x.u, e };
}
/** Carica un file riprendendo da dove Drive e arrivato. Gli errori hanno solo il codice, mai la risposta ne l indirizzo. */
async function carica(id, b, opz) {
  const url = opz.base + '?uploadType=resumable&supportsAllDrives=true&upload_id=' + id, tot = b.length;
  const manda = (range, corpo) => fetch(url, { method: 'PUT', redirect: 'manual', headers: { 'Content-Range': range }, body: corpo, signal: AbortSignal.timeout(opz.tempo) });
  let da = 0, ultimo = 'nessuna risposta';
  for (let t = 0; t < TENTATIVI; t++) {
    if (t) {
      await attesa(opz.pausa * t);
      try {   // a che punto e arrivato
        const r = await manda('bytes */' + tot);
        if (r.status === 200 || r.status === 201) return;
        if (r.status === 308) { const m = /^bytes=0-(\d+)$/.exec(r.headers.get('range') || ''); da = m ? Number(m[1]) + 1 : 0; }
        else if (r.status < 500 && r.status !== 429) throw new Fermo('indirizzo scaduto o annullato (HTTP ' + r.status + ')');
        else { ultimo = 'HTTP ' + r.status; continue; }
      } catch (e) { if (e instanceof Fermo) throw e; ultimo = 'rete'; continue; }
    }
    try {
      const r = await manda('bytes ' + da + '-' + (tot - 1) + '/' + tot, b.subarray(da));
      if (r.status === 200 || r.status === 201) return;
      if (r.status !== 308 && r.status < 500 && r.status !== 429) throw new Fermo('caricamento rifiutato (HTTP ' + r.status + ')');
      ultimo = 'HTTP ' + r.status;
    } catch (e) { if (e instanceof Fermo) throw e; ultimo = 'rete'; }
  }
  throw new Fermo('caricamento non riuscito dopo ' + TENTATIVI + ' tentativi (' + ultimo + ')');
}
const foglietto = (dir, x) => fs.writeFileSync(path.join(dir, FOGLIETTO), JSON.stringify(Object.assign({ v: 1 }, x)));
async function invia(dir, dati, chiave, opz) {
  const c = apri(dati, chiave), file = {};
  for (const n of Object.keys(c.u)) {
    const f = path.join(dir, n);
    if (!fs.existsSync(f)) continue;   // non montato: K-Hub vede dal foglietto che manca
    const b = fs.readFileSync(f);
    if (!b.length) throw new Fermo(n + ' vuoto');
    try { await carica(c.u[n], b, opz); } catch (e) { throw new Fermo(n + ': ' + (e instanceof Fermo ? e.message : 'errore')); }
    file[n] = { byte: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') };
    console.log('consegnato ' + n + ', ' + b.length + ' byte');
  }
  const soloResto = Object.keys(c.u).join() === RESTO && file[RESTO];   // provini dei video lunghi: K-Hub ha aperto solo resto.zip (28/12)
  if (!soloResto && !Object.keys(file).some(n => n !== RESTO)) throw new Fermo('nessun video da consegnare');
  foglietto(dir, { lancio: c.lancio, esito: 'ok', file });
}
async function esegui(cosa, dir, dati, chiave, opz) {
  const lancio = String(((dati || {}).consegna || {}).lancio || ''), l = LANCIO_RE.test(lancio) ? lancio : '';
  try {
    if (cosa === 'controlla') { apri(dati, chiave); foglietto(dir, { lancio: l, esito: 'ko', motivo: 'montaggio non finito' }); console.log('consegna privata: chiave e indirizzi leggibili'); }
    else await invia(dir, dati, chiave, opz);
    return true;
  } catch (e) {
    const m = e instanceof Fermo ? e.message : 'errore imprevisto';
    foglietto(dir, { lancio: l, esito: 'ko', motivo: m }); console.log('consegna privata non riuscita: ' + m);
    return false;
  }
}

async function prova() {
  const assert = require('assert'), http = require('http'), os = require('os'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-'));
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const altra = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } }).privateKey;
  const lancio = 'a'.repeat(32), idDi = n => 'SEGRETO_' + n.replace(/\W/g, '_') + '_' + 'x'.repeat(150);
  const cifra = (nomi, opz) => { const o = opz || {}, t = Buffer.from(JSON.stringify({ l: o.dentro || lancio, u: Object.fromEntries(nomi.map(n => [n, o.id || idDi(n)])) })), blocchi = []; for (let i = 0; i < t.length; i += 190) blocchi.push(crypto.publicEncrypt({ key: publicKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, t.subarray(i, i + 190)).toString('base64')); return { id: 'x', consegna: { v: 1, lancio, blocchi } }; };
  // Drive finto: guasto per upload_id (taglia = si interrompe a meta, 503 = la prima volta, 404 = scaduto, rinvio = 302 verso un altro sito)
  let stato = {}, guasto = {}, fuori = 0;
  const srv = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), id = u.searchParams.get('upload_id'), s = stato[id] = stato[id] || { b: Buffer.alloc(0), n: 0 }, cr = q.headers['content-range'] || '';
    if (u.pathname !== '/d') { fuori++; r.writeHead(200).end(); return; }
    const pezzi = []; let presi = 0; s.n++;
    const g = guasto[id];
    if (g === 404 || g === 400) { q.resume(); q.on('end', () => r.writeHead(g).end('upload_id=' + id)); return; }
    if (g === 'rinvio') { q.resume(); q.on('end', () => r.writeHead(302, { Location: '/altrove' }).end()); return; }
    if (g === 'giu' || (g === 503 && s.n === 1)) { q.resume(); q.on('end', () => r.writeHead(503).end()); return; }
    if (/^bytes \*\//.test(cr)) { r.writeHead(s.fine ? 200 : 308, s.b.length && !s.fine ? { Range: 'bytes=0-' + (s.b.length - 1) } : {}).end(); return; }
    const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(cr); if (!m || Number(m[1]) !== s.b.length) { r.writeHead(400).end(); return; }
    q.on('data', x => { pezzi.push(x); presi += x.length; if (g === 'taglia' && s.n === 1 && presi > 100000) { s.b = Buffer.concat(pezzi).subarray(0, 100000); g && delete guasto[id]; q.destroy(); } });
    q.on('error', () => {});
    q.on('end', () => { s.b = Buffer.concat([s.b].concat(pezzi)); s.fine = s.b.length === Number(m[3]); r.writeHead(s.fine ? 200 : 308).end(JSON.stringify({ id: 'file' })); });
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const opz = { base: 'http://127.0.0.1:' + srv.address().port + '/d', pausa: 5, tempo: 20000 };
  const righe = [], vero = console.log; console.log = x => righe.push(String(x));
  const leggi = () => JSON.parse(fs.readFileSync(path.join(dir, FOGLIETTO), 'utf8')), sha = b => crypto.createHash('sha256').update(b).digest('hex');
  const caso = async (nomi, g, chiave, dati) => { stato = {}; guasto = g || {}; const ok = await esegui('invia', dir, dati || cifra(nomi), chiave === undefined ? privateKey : chiave, opz); return Object.assign({ ok }, leggi()); };
  try {
    const video = crypto.randomBytes(600000), voce = crypto.randomBytes(400000);
    fs.writeFileSync(path.join(dir, 'reel.mp4'), video); fs.writeFileSync(path.join(dir, 'reel-voce.mp4'), voce); fs.writeFileSync(path.join(dir, RESTO), 'zip');
    const N = ['reel.mp4', 'reel-voce.mp4', 'storia.mp4', RESTO];
    let f = await caso(N);
    assert.ok(f.ok && f.esito === 'ok' && f.lancio === lancio); assert.deepStrictEqual(Object.keys(f.file).sort(), ['reel-voce.mp4', 'reel.mp4', RESTO]);   // storia non montata: non c e
    assert.deepStrictEqual(f.file['reel.mp4'], { byte: 600000, sha256: sha(video) }); assert.ok(stato[idDi('reel.mp4')].b.equals(video) && stato[idDi('reel-voce.mp4')].b.equals(voce));
    f = await caso(N, { [idDi('reel.mp4')]: 'taglia', [idDi('reel-voce.mp4')]: 503 });
    assert.ok(f.ok && stato[idDi('reel.mp4')].b.equals(video) && stato[idDi('reel-voce.mp4')].b.equals(voce), 'interrotto e ripreso');
    assert.ok(stato[idDi('reel.mp4')].n >= 3);
    f = await caso(N, { [idDi('reel-voce.mp4')]: 404 }); assert.ok(!f.ok && f.esito === 'ko' && /reel-voce\.mp4: caricamento rifiutato \(HTTP 404\)/.test(f.motivo) && !f.file);
    f = await caso(N, { [idDi('reel.mp4')]: 'giu' }); assert.ok(!f.ok && /dopo 6 tentativi \(HTTP 503\)/.test(f.motivo));
    f = await caso(N, { [idDi('reel.mp4')]: 'rinvio' }); assert.ok(!f.ok && fuori === 0, 'nessun rinvio seguito');
    f = await caso(N, {}, ''); assert.ok(!f.ok && f.motivo === 'chiave della consegna mancante' && !Object.keys(stato).length);
    f = await caso(N, {}, altra); assert.ok(!f.ok && f.motivo === 'indirizzi non leggibili con questa chiave' && !Object.keys(stato).length);
    f = await caso(N, {}, undefined, cifra(N, { dentro: 'b'.repeat(32) })); assert.ok(!f.ok && /non validi/.test(f.motivo), 'blocchi di un altro lancio');
    f = await caso(N, {}, undefined, cifra(['../fuori.mp4'])); assert.ok(!f.ok && /non validi/.test(f.motivo));
    f = await caso(N, {}, undefined, cifra(['reel.mp4'], { id: 'https://altrove.test/x?upload_id=' + 'x'.repeat(30) })); assert.ok(!f.ok && /non validi/.test(f.motivo));
    for (const c of [undefined, null, 1, {}, { v: 1, lancio, blocchi: [] }, { v: 2, lancio, blocchi: ['x'] }]) { f = await caso(N, {}, undefined, { consegna: c }); assert.ok(!f.ok && f.motivo === 'consegna non valida nei dati'); }
    fs.unlinkSync(path.join(dir, 'reel.mp4')); fs.unlinkSync(path.join(dir, 'reel-voce.mp4'));
    f = await caso(N); assert.ok(!f.ok && f.motivo === 'nessun video da consegnare');
    f = await caso([RESTO]); assert.ok(f.ok && Object.keys(f.file).join() === RESTO, 'chiesto solo il resto');
    assert.ok(await esegui('controlla', dir, cifra(N), privateKey, opz)); assert.strictEqual(leggi().motivo, 'montaggio non finito');
    // pacchetto da 55 MB in tutto e un file da 52 MB: oltre i limiti di oggi (40 MB lo zip, 50 MB una lettura di K-Hub)
    const grande = Buffer.alloc(52 * 1048576, 7); fs.writeFileSync(path.join(dir, 'reel.mp4'), grande); fs.writeFileSync(path.join(dir, 'reel-voce.mp4'), Buffer.alloc(3 * 1048576, 9));
    f = await caso(N); assert.ok(f.ok && f.file['reel.mp4'].byte === grande.length && stato[idDi('reel.mp4')].b.equals(grande));
    // con GitHub Actions gli upload_id compaiono solo nei comandi che li nascondono, e nascono prima di ogni altra riga
    process.env.GITHUB_ACTIONS = 'true'; righe.length = 0; await caso(N, { [idDi('reel.mp4')]: 404 }); delete process.env.GITHUB_ACTIONS;
    assert.ok(righe.slice(0, N.length).every(x => /^::add-mask::SEGRETO_/.test(x)) && !righe.slice(N.length).some(x => /SEGRETO/.test(x)));
    righe.length = 0; await caso(N, { [idDi('reel.mp4')]: 'taglia' }); await caso(N, { [idDi('reel.mp4')]: 400 });
    assert.ok(!/SEGRETO|upload_id/.test(righe.join('\n') + fs.readFileSync(path.join(dir, FOGLIETTO), 'utf8')), 'indirizzo mai nel log ne nel foglietto');
    // un file nuovo nell artefatto di sempre deve entrare anche qui: o e un video ammesso o sta nella riga di resto.zip
    const yml = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'video.yml'), 'utf8').replace(/\r/g, ''), lista = yml.split('- name: Artefatto\n')[1].split('path: |\n')[1].split('retention-days')[0].trim().split(/\s+/), zip = yml.match(/zip -q resto\.zip \$\(ls ([^)]*?) 2>/)[1].split(' ');
    assert.ok(lista.length > 10); assert.deepStrictEqual(lista.filter(n => !NOMI.test(n) && zip.indexOf(n) < 0), [], 'file che la consegna privata perderebbe');
  } finally { console.log = vero; srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
  console.log('consegna.js: prova ok');
}
if (require.main === module) {
  const cosa = process.argv[2];
  if (cosa === '--prova') prova().catch(e => { console.error(e); process.exit(1); });
  else {
    const chiave = process.env.CHIAVE || ''; delete process.env.CHIAVE;
    let d = null; try { d = datiEvento(); } catch (e) { /* foglietto: consegna non valida */ }
    esegui(cosa === 'invia' ? 'invia' : 'controlla', process.argv[3] || '.', d, chiave, { base: BASE, pausa: 5000, tempo: 600000 }).then(ok => process.exit(ok ? 0 : 1));
  }
}
module.exports = { apri, decifra, NOMI, datiEvento };
