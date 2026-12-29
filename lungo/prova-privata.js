/** Prova della consegna privata del video lungo senza rete: chiave finta, consegna.js vero, Drive che non risponde o che risponde.   bash lungo/privata.sh --prova */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), crypto = require('crypto'), assert = require('assert');
const { spawn } = require('child_process');
const L = 'a'.repeat(32), W = fs.mkdtempSync(path.join(os.tmpdir(), 'priv-')), { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
const cifra = testo => { const t = Buffer.from(testo), b = []; for (let i = 0; i < t.length; i += 190) b.push(crypto.publicEncrypt({ key: publicKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, t.subarray(i, i + 190)).toString('base64')); return b; };
const busta = u => ({ v: 1, lancio: L, blocchi: cifra(JSON.stringify({ l: L, u })) });
const ID = { 'video.mp4': 'V'.repeat(60), 'resto.zip': 'R'.repeat(60) };
async function giro(rete, chiave, dati) {   // dati: consegna sbagliata di proposito (lungo/prova-cancelli.js)
  const presi = {}, dir = path.join(W, 'u'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const srv = http.createServer((q, r) => { const p = []; q.on('data', x => p.push(x)); q.on('end', () => { presi[new URL(q.url, 'http://x').searchParams.get('upload_id')] = Buffer.concat(p); r.writeHead(200).end('{}'); }); });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const video = crypto.randomBytes(300000); fs.writeFileSync(path.join(dir, 'video.mp4'), video);
  ['misura.json', 'scena-01.jpg', 'sottotitoli.srt', 'miniatura.png'].forEach(n => fs.writeFileSync(path.join(dir, n), 'contenuto ' + n));
  // solo il sito cambia: tutto il traffico di consegna.js va al server finto
  fs.writeFileSync(path.join(W, 'finto.js'), `const f=globalThis.fetch;globalThis.fetch=(u,o)=>{if(!${rete})return Promise.resolve(new Response('',{status:403}));return f('http://127.0.0.1:${srv.address().port}/'+new URL(u).search,o)};`);
  fs.writeFileSync(path.join(W, 'ev.json'), JSON.stringify({ inputs: { dati: JSON.stringify({ id: 'v', consegna: dati || busta(ID) }) } }));
  let log = ''; const codice = await new Promise(ok => { const p = spawn('bash', [path.join(__dirname, 'privata.sh'), dir], { env: Object.assign({}, process.env, { CHIAVE: chiave, GITHUB_EVENT_PATH: path.join(W, 'ev.json'), GITHUB_ACTIONS: '', NODE_OPTIONS: '--require ' + path.join(W, 'finto.js').replace(/\\/g, '/') }) }); p.stdout.on('data', x => { log += x; }); p.stderr.on('data', x => { log += x; }); p.on('close', ok); });
  srv.closeAllConnections(); srv.close();
  assert.deepStrictEqual(fs.readdirSync(dir), ['foglietto.json'], log); assert.strictEqual(codice, 0, log); assert.ok(!/VVVV|RRRR/.test(log + fs.readFileSync(path.join(dir, 'foglietto.json'), 'utf8')), 'indirizzo in chiaro');
  return { f: JSON.parse(fs.readFileSync(path.join(dir, 'foglietto.json'), 'utf8')), presi, video };
}
module.exports = { giro, busta, cifra, L, ID, privateKey, pulisci: () => fs.rmSync(W, { recursive: true, force: true }) };
if (require.main === module) (async () => {
  try {
    let g = await giro(true, privateKey); const sha = crypto.createHash('sha256').update(g.video).digest('hex');
    assert.strictEqual(g.f.esito, 'ok'); assert.strictEqual(g.f.lancio, L); assert.deepStrictEqual(g.f.file['video.mp4'], { byte: 300000, sha256: sha }); assert.ok(g.presi[ID['video.mp4']].equals(g.video));
    const zip = g.presi[ID['resto.zip']].toString('latin1'); ['misura.json', 'scena-01.jpg', 'sottotitoli.srt', 'miniatura.png', 'parti.json'].forEach(n => assert.ok(zip.includes(n), n)); assert.ok(!zip.includes('video.mp4'));
    g = await giro(false, privateKey); assert.ok(g.f.esito === 'ko' && /HTTP 403/.test(g.f.motivo) && !g.f.file);
    g = await giro(true, ''); assert.ok(g.f.esito === 'ko' && /chiave/.test(g.f.motivo) && !Object.keys(g.presi).length);
  } finally { fs.rmSync(W, { recursive: true, force: true }); }
  console.log('privata.sh: prova ok');
})().catch(e => { console.error(e); process.exit(1); });
