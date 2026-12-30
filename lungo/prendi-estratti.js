/**
 * Ritiro delle frasi vere di Dino per il montaggio (27/12, disegno e regole di audit). Repository pubblico: qui non passa mai un file in chiaro.
 *
 * Ogni ripresa e cifrata sul PC una volta sola, con una chiave AES casuale chiusa a sua volta con la chiave pubblica della consegna: la apre solo il
 * segreto CONSEGNA_CHIAVE, quindi ne K-Hub ne il sito possono vederla. Al montaggio K-Hub mette dentro la busta cifrata dei dati, per ogni ripresa,
 * { id, file, gettone, scadenza, sha256 }; il sito consegna i byte cifrati solo a chi ha il gettone, fino alla scadenza.
 * Il gettone si copre nel log appena aperta la busta e non compare mai in un messaggio, in un file o sulla riga di comando.
 *
 * Un estratto che non arriva non ferma il video: tre tentativi a venti secondi, poi quella frase resta alla voce e il log dice quale e perche.
 *   node lungo/prendi-estratti.js <cartella>                          scrive <cartella>/<id>.mp4, solo nel lavoro
 *   node lungo/prendi-estratti.js <cartella> avatar                   solo le clip dell avatar (id AV...)
 *   node lungo/prendi-estratti.js cifra <ripresa> <id> <chiave.pem> <uscita>   sul PC, con la chiave PUBBLICA; stampa byte e impronta
 *   node lungo/prendi-estratti.js --prova                             senza rete, con un sito finto
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { apri, datiEvento } = require('../video/consegna.js');
const SITO = 'https://www.kore77.com/api/estratto', TENTATIVI = 3, PAUSA = 20000, TEMPO = 60000, TUTTO = 330000, MAX = 20 * 1024 * 1024, QUANTI = 5;
const SEGNO = Buffer.from('KE1\n'), RSA = 256, IV = 12, TAG = 16;
const OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, ESA = /^[0-9a-f]{64}$/;
const sha = b => crypto.createHash('sha256').update(b).digest('hex'), attesa = ms => new Promise(r => setTimeout(r, ms));
const DI_ALTRI = /^(AV.*|aspetto|voce|cadenza-\d+)$/, OPZ = { sito: SITO, pausa: PAUSA, tempo: TEMPO, tutto: TUTTO };
class No extends Error {}

/** KE1, chiave AES chiusa con RSA, iv, dati, firma. L id e legato al contenuto: una ripresa non puo prendere il posto di un altra. */
function cifra(b, id, pubblica) {
  const k = crypto.randomBytes(32), iv = crypto.randomBytes(IV), c = crypto.createCipheriv('aes-256-gcm', k, iv);
  c.setAAD(Buffer.from('KE1|' + id));
  const d = Buffer.concat([c.update(b), c.final()]);
  return Buffer.concat([SEGNO, crypto.publicEncrypt({ key: pubblica, ...OAEP }, k), iv, d, c.getAuthTag()]);
}
function decifra(b, id, privata) {
  const t = SEGNO.length + RSA + IV;
  if (b.length <= t + TAG || !b.subarray(0, SEGNO.length).equals(SEGNO)) throw new No('file cifrato non valido');
  try {
    const k = crypto.privateDecrypt({ key: privata, ...OAEP }, b.subarray(SEGNO.length, SEGNO.length + RSA)), d = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(t - IV, t));
    d.setAAD(Buffer.from('KE1|' + id)); d.setAuthTag(b.subarray(b.length - TAG));
    return Buffer.concat([d.update(b.subarray(t, b.length - TAG)), d.final()]);
  } catch (e) { throw new No('non si apre con questa chiave'); }
}
/** I byte cifrati dal sito. Nel motivo solo il codice: mai la risposta ne la richiesta. */
async function scarica(x, opz) {
  let r;
  try {
    r = await fetch(opz.sito, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gettone: x.gettone, file: x.file, scadenza: x.scadenza }), signal: AbortSignal.timeout(opz.tempo) });
    if (r.status !== 200) { if (r.body) await r.body.cancel(); throw new No('HTTP ' + r.status); }
    const pezzi = []; let n = 0;
    for await (const p of r.body) { n += p.length; if (n > MAX) throw new No('oltre 20 MB'); pezzi.push(p); }
    const b = Buffer.concat(pezzi);
    if (sha(b) !== x.sha256) throw new No('impronta diversa');
    return b;
  } catch (e) { throw e instanceof No ? e : new No('rete'); }
}
/** scegli: quali id ritirare. Senza, tutti tranne le clip dell avatar (AV..., aspetto, voce) e l adattamento della voce (cadenza-N), che hanno la loro
 * strada (avatar/, video/adattamento.js, 30/12). opz.coda: che cosa succede se non arriva; opz.motivi: elenco dove finiscono i perche.
 * Per chi ha piu pazienza: opz.tentativi, opz.pausa come funzione del tentativo, opz.fermi = dopo quante risposte che non cambiano aspettando (404 e simili,
 * impronta diversa) si smette, opz.tutte = al primo che manca gli altri non servono. Senza, tutto come sempre. */
async function prendi(dir, dati, chiave, opz, scegli) {
  let e, messi = 0; const coda = opz.coda || 'resta la voce', tentativi = opz.tentativi || TENTATIVI;
  try { e = apri(dati, chiave).e; } catch (err) { console.log('estratti: busta non aperta, ' + coda); return 0; }
  e = e.filter(x => (scegli || (id => !DI_ALTRI.test(id)))(String(x && x.id)));
  if (!e.length) { console.log('estratti: nessuno da ritirare'); return 0; }
  fs.mkdirSync(dir, { recursive: true });
  const visti = {}, fine = Date.now() + opz.tutto;   // il passo del workflow dura 6 minuti: ci si ferma prima, cosi il log dice chi manca
  for (const x of e.slice(0, QUANTI)) {
    const id = x && typeof x.id === 'string' && /^[A-Za-z0-9_-]{1,20}$/.test(x.id) ? x.id : '';
    if (!id || visti[id] || !/^[A-Za-z0-9_-]{20,100}$/.test(String(x.file)) || !ESA.test(String(x.gettone)) || !ESA.test(String(x.sha256)) || !Number.isSafeInteger(x.scadenza)) { console.log(`estratto ${id || '?'}: dati non validi, ${coda}`); continue; }
    visti[id] = true;
    let motivo = '', fermi = 0;
    for (let t = 1; t <= tentativi; t++) {
      const pausa = t < 2 ? 0 : typeof opz.pausa === 'function' ? opz.pausa(t) : opz.pausa;
      if (Date.now() + pausa >= fine) { motivo = (motivo ? motivo + ', ' : '') + 'tempo del ritiro finito'; break; }
      if (t > 1) await attesa(pausa);
      if (Date.now() >= x.scadenza) { motivo = 'scaduto'; break; }
      try {
        const b = decifra(await scarica(x, Object.assign({}, opz, { tempo: Math.max(1, Math.min(opz.tempo, fine - Date.now())) })), id, chiave), f = path.join(dir, id + '.mp4');
        fs.writeFileSync(f + '.tmp', b); fs.renameSync(f + '.tmp', f);
        console.log(`estratto ${id}: arrivato al tentativo ${t}, ${b.length} byte`); messi++; motivo = ''; break;
      } catch (err) { motivo = err instanceof No ? err.message : 'errore'; if (/chiave|non valido/.test(motivo) || (/HTTP 4(?!08|29)|impronta/.test(motivo) && opz.fermi && ++fermi >= opz.fermi)) break; }
    }
    if (motivo) { console.log(`estratto ${id}: non arrivato (${motivo}), ${coda}`); if (opz.motivi) opz.motivi.push(motivo); if (opz.tutte) break; }
  }
  return messi;
}

async function prova() {
  const assert = require('assert'), http = require('http'), os = require('os'), W = fs.mkdtempSync(path.join(os.tmpdir(), 'pe-'));
  const coppia = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const K = coppia(), altra = coppia(), lancio = 'a'.repeat(32), chiaro = crypto.randomBytes(300000), enc = cifra(chiaro, 'E1', K.publicKey), idF = 'F'.repeat(33), gett = 'c'.repeat(64);
  const busta = e => { const t = Buffer.from(JSON.stringify({ l: lancio, u: { 'video.mp4': 'U'.repeat(60) }, e })), blocchi = []; for (let i = 0; i < t.length; i += 190) blocchi.push(crypto.publicEncrypt({ key: K.publicKey, ...OAEP }, t.subarray(i, i + 190)).toString('base64')); return { consegna: { v: 1, lancio, blocchi } }; };
  const x = o => Object.assign({ id: 'E1', file: idF, gettone: gett, scadenza: Date.now() + 3600000, sha256: sha(enc) }, o);
  let piano = [], chiamate = [], fuori = 0;
  const srv = http.createServer((q, r) => {
    if (q.url !== '/e') { fuori++; r.end(enc); return; }
    let c = ''; q.on('data', d => { c += d; }); q.on('end', () => { chiamate.push({ m: q.method, u: q.url, c: JSON.parse(c) }); const p = piano.shift(); if (p === 'taglia') { r.writeHead(200, { 'Content-Length': enc.length }); r.write(enc.subarray(0, 1000)); setTimeout(() => q.socket.destroy(), 20); } else if (p === 302) r.writeHead(302, { Location: '/altrove' }).end(); else if (typeof p === 'number') r.writeHead(p).end('gettone ' + gett); else r.writeHead(200).end(p || enc); });
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const opz = { sito: `http://127.0.0.1:${srv.address().port}/e`, pausa: 5, tempo: 5000, tutto: 60000 }, vero = console.log; let righe = [], giro = 0;
  const caso = async (e, p, chiave, dati) => { piano = p || []; chiamate = []; righe = []; const dir = path.join(W, 'g' + (++giro)); console.log = s => righe.push(String(s)); let n; try { n = await prendi(dir, dati || busta(e), chiave || K.privateKey, opz); } finally { console.log = vero; } return { n, dir, c: chiamate.length, log: righe.join('\n'), f: fs.existsSync(dir) ? fs.readdirSync(dir) : [] }; };
  try {
    let g = await caso([x()]);
    assert.ok(g.n === 1 && g.c === 1 && fs.readFileSync(path.join(g.dir, 'E1.mp4')).equals(chiaro)); assert.deepStrictEqual(g.f, ['E1.mp4']);
    assert.deepStrictEqual([chiamate[0].m, chiamate[0].u, Object.keys(chiamate[0].c).sort().join(), typeof chiamate[0].c.scadenza], ['POST', '/e', 'file,gettone,scadenza', 'number']);
    g = await caso([x()], [404, 503]); assert.ok(g.n === 1 && g.c === 3 && /tentativo 3/.test(g.log));
    g = await caso([x()], [404, 'taglia']); assert.ok(g.n === 1 && g.c === 3, 'risposta interrotta');
    g = await caso([x()], [404, 404, 404, 404]); assert.ok(g.n === 0 && g.c === 3 && !g.f.length && /non arrivato \(HTTP 404\), resta la voce/.test(g.log));
    g = await caso([x()], [302, 302, 302]); assert.ok(g.n === 0 && fuori === 0, 'nessun rinvio seguito');
    g = await caso([x({ scadenza: Date.now() - 1 })]); assert.ok(g.n === 0 && g.c === 0 && /scaduto/.test(g.log));
    g = await caso([x({ sha256: 'b'.repeat(64) })]); assert.ok(g.n === 0 && g.c === 3 && /impronta diversa/.test(g.log));
    const alt = cifra(chiaro, 'E2', K.publicKey); g = await caso([x({ sha256: sha(alt) })], [alt]); assert.ok(g.n === 0 && g.c === 1 && !g.f.length, 'ripresa di un altro id');
    const ch = cifra(chiaro, 'E1', altra.publicKey); g = await caso([x({ sha256: sha(ch) })], [ch]); assert.ok(g.n === 0 && /non si apre/.test(g.log));
    const rotto = Buffer.from(enc); rotto[1000] ^= 1; g = await caso([x({ sha256: sha(rotto) })], [rotto]); assert.ok(g.n === 0 && !g.f.length);
    const grosso = Buffer.alloc(MAX + 1); g = await caso([x({ sha256: sha(grosso) })], [grosso, grosso, grosso]); assert.ok(g.n === 0 && /oltre 20 MB/.test(g.log));
    for (const o of [{ id: '../x' }, { id: 5 }, { file: 'a/b' }, { gettone: 'x' }, { scadenza: String(Date.now() + 1e6) }, { sha256: '' }]) { g = await caso([x(o)]); assert.ok(g.n === 0 && g.c === 0 && !g.f.length, JSON.stringify(o)); }
    g = await caso([null, x(), x()]); assert.ok(g.n === 1 && g.c === 1, 'il doppio non si richiede');
    const e2 = cifra(chiaro, 'E2', K.publicKey); g = await caso([x(), x({ id: 'E2', sha256: sha(e2) })], [404, 404, 404, e2]); assert.ok(g.n === 1 && g.f.join() === 'E2.mp4', 'uno manca, l altro arriva');
    opz.tutto = 0; g = await caso([x(), x({ id: 'E2', sha256: sha(e2) })]); assert.ok(g.n === 0 && g.c === 0 && (g.log.match(/tempo del ritiro finito\), resta la voce/g) || []).length === 2, 'tempo finito: ogni estratto nel log');
    opz.tutto = 200; opz.pausa = 1000; g = await caso([x()], [404]); assert.ok(g.c === 1 && /HTTP 404, tempo del ritiro finito/.test(g.log), g.log); opz.tutto = 60000; opz.pausa = 5;
    g = await caso([], []); assert.ok(g.n === 0 && g.c === 0); g = await caso(null, [], altra.privateKey, busta([x()])); assert.ok(g.n === 0 && g.c === 0 && /busta non aperta/.test(g.log));
    g = await caso(null, [], undefined, { }); assert.ok(g.n === 0 && g.c === 0);
    // con GitHub Actions il gettone compare solo nel comando che lo copre, e prima di ogni altra riga
    process.env.GITHUB_ACTIONS = 'true'; g = await caso([x()], [404, 404, 404]); delete process.env.GITHUB_ACTIONS;
    const l = g.log.split('\n'); assert.ok(l.filter(s => s.includes(gett)).every(s => s === '::add-mask::' + gett) && l.slice(0, 2).every(s => /^::add-mask::/.test(s)) && !/c{64}/.test(l.slice(2).join('')));
  } finally { console.log = vero; srv.closeAllConnections(); srv.close(); fs.rmSync(W, { recursive: true, force: true }); }
  console.log('prendi-estratti.js: prova ok');
}
if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] === '--prova') prova().catch(e => { console.error(e); process.exit(1); });
  else if (a[0] === 'cifra') {
    const [, f, id, pem, out] = a; if (!/^[A-Za-z0-9_-]{1,20}$/.test(id || '') || !out) { console.log('uso: cifra <ripresa> <id> <chiave.pem> <uscita>'); process.exit(2); }
    const b = cifra(fs.readFileSync(f), id, fs.readFileSync(pem, 'utf8')); if (b.length > MAX) { console.log('oltre 20 MB'); process.exit(1); }
    fs.writeFileSync(out, b); console.log(`${id}: ${b.length} byte, sha256 ${sha(b)}`);
  } else {
    const chiave = process.env.CHIAVE || ''; delete process.env.CHIAVE;
    let d = null; try { d = datiEvento(); } catch (e) { /* busta non aperta */ }
    prendi(a[0] || 'veri', d, chiave, OPZ, a[1] === 'avatar' ? id => /^AV/.test(id) : null).catch(() => console.log('estratti: errore, resta la voce'));
  }
}
module.exports = { cifra, decifra, prendi, OPZ };
