/**
 * Guardare una clip dell'avatar già in Drive, buona o bocciata, senza montare un video. La clip non lascia mai il PC: a GitHub va solo la sua chiave, i 256 byte in testa
 * al file KE1 che apre soltanto il segreto CONSEGNA_CHIAVE. Il lavoro la riapre e la richiude per questo PC (avatar/pc.pem, chiave pubblica fissa qui dentro: nessun dato del
 * lancio può cambiarla), quindi chi lancia o scarica l'artefatto non ci fa niente.
 *   node avatar/guarda.js chiedi <clip.ke1>                                             sul PC: il comando per lanciare guarda-clip.yml
 *   node avatar/guarda.js riapri <uscita>                                               su GitHub, con CHIAVE e DA_APRIRE nell'ambiente
 *   node avatar/guarda.js apri <clip.ke1> <chiave.bin> <chiave privata del PC> <uscita.mp4>  sul PC. Il nome del file dice l'id della clip: non va cambiato
 *   node avatar/guarda.js --prova                                                       con chiavi e file finti
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SEGNO = 'KE1\n', RSA = 256, IV = 12, TAG = 16, OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' };
class No extends Error {}
function busta(f) { const b = fs.readFileSync(f); if (b.length <= 4 + RSA + IV + TAG || b.toString('latin1', 0, 4) !== SEGNO) throw new No('non è un file KE1'); return b; }
/** avk-<codice>-<n>.ke1 è la clip AV<codice><n>; con "bocciata" nel nome si apre con -KO. */
function idDi(f) { const m = /^avk-([0-9a-f]{12})-([0-9])( bocciata)?\.ke1$/.exec(path.basename(f)); if (!m) throw new No('il nome del file deve essere quello che ha in Drive'); return 'AV' + m[1] + m[2] + (m[3] ? '-KO' : ''); }
function chiedi(f) { idDi(f); return busta(f).subarray(4, 4 + RSA).toString('base64'); }
function riapri(testo, segreto, pc) {
  if (!/^[A-Za-z0-9+/]{342}==$/.test(testo || '')) throw new No('la chiave della clip non è valida'); let k;
  try { k = crypto.privateDecrypt({ key: segreto, ...OAEP }, Buffer.from(testo, 'base64')); } catch (e) { throw new No('la chiave della clip non si apre'); }
  if (k.length !== 32) throw new No('non è la chiave di una clip'); return crypto.publicEncrypt({ key: pc, ...OAEP }, k);   // la busta di un lancio, che ha dentro gli indirizzi, non passa
}
function apri(f, chiusa, privata) {
  const b = busta(f), id = idDi(f), t = 4 + RSA; let k; try { k = crypto.privateDecrypt({ key: privata, ...OAEP }, chiusa); } catch (e) { throw new No('la chiave non è per questo PC'); }
  try { const d = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(t, t + IV)); d.setAAD(Buffer.from('KE1|' + id)); d.setAuthTag(b.subarray(b.length - TAG)); return Buffer.concat([d.update(b.subarray(t + IV, b.length - TAG)), d.final()]); }
  catch (e) { throw new No('la chiave è di un\'altra clip, o il file è rovinato'); }
}
function prova() {
  const assert = require('assert'), os = require('os'), PE = require('../lungo/prendi-estratti.js'), W = fs.mkdtempSync(path.join(os.tmpdir(), 'guarda-')), coppia = n => crypto.generateKeyPairSync('rsa', { modulusLength: n, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const G = coppia(2048), PC = coppia(3072), x = crypto.randomBytes(50000), h = 'a1b2c3d4e5f6', mette = (nome, id) => { const f = path.join(W, nome); fs.writeFileSync(f, PE.cifra(x, id, G.publicKey)); return f; };
  try {
    for (const [nome, id] of [[`avk-${h}-0.ke1`, `AV${h}0`], [`avk-${h}-1 bocciata.ke1`, `AV${h}1-KO`]]) { const f = mette(nome, id), c = riapri(chiedi(f), G.privateKey, PC.publicKey); assert.ok(apri(f, c, PC.privateKey).equals(x)); assert.throws(() => apri(f, c, coppia(3072).privateKey), /questo PC/); }
    const f = path.join(W, `avk-${h}-0.ke1`), altra = mette(`avk-${h}-2.ke1`, `AV${h}2`), finta = mette(`avk-${h}-3.ke1`, `AV${h}3-KO`), c = f2 => riapri(chiedi(f2), G.privateKey, PC.publicKey);
    assert.throws(() => apri(f, c(altra), PC.privateKey), /altra clip/); assert.throws(() => apri(finta, c(finta), PC.privateKey), /altra clip/, 'una bocciata senza il suo nome');
    fs.writeFileSync(path.join(W, 'x.ke1'), 'x'); assert.throws(() => chiedi(path.join(W, 'x.ke1')), /nome/); assert.throws(() => busta(path.join(W, 'x.ke1')), /KE1/);
    const chiuso = n => crypto.publicEncrypt({ key: G.publicKey, ...OAEP }, crypto.randomBytes(n)).toString('base64'); for (const v of ['', 'x', undefined, chiuso(32) + '\n', chiuso(190), crypto.randomBytes(256).toString('base64')]) assert.throws(() => riapri(v, G.privateKey, PC.publicKey), No);
    const k = crypto.createPublicKey(fs.readFileSync(path.join(__dirname, 'pc.pem'))); assert.ok(k.type === 'public' && k.asymmetricKeyDetails.modulusLength === 3072 && riapri(chiedi(f), G.privateKey, k).length === 384);
    // il lavoro: solo a mano, solo da main, segreto in un passo solo, niente di terzi, destinatario mai dai dati, fuori dai gruppi degli altri lavori
    const y = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'guarda-clip.yml'), 'utf8').replace(/\r/g, '').replace(/^ *#.*\n/gm, '');
    assert.ok(/\non:\n  workflow_dispatch:\n/.test(y) && !/\n  (push|pull_request|schedule|workflow_run)/.test(y) && /environment: avatar\n/.test(y) && /timeout-minutes: 5\n/.test(y) && !/concurrency|pip |npm |cache@/.test(y));
    assert.strictEqual(y.split('secrets.').length, 2); assert.strictEqual(y.split('inputs.').length, 2); assert.ok(/DA_APRIRE: \$\{\{ inputs\.chiave \}\}/.test(y) && /contents: read\n/.test(y) && /retention-days: 1\n/.test(y) && y.split('uses: ').slice(1).every(u => /^actions\/[\w-]+@[0-9a-f]{40}/.test(u)));
  } finally { fs.rmSync(W, { recursive: true, force: true }); }
  console.log('guarda.js: prova ok');
}
if (require.main === module) {
  const [c, ...a] = process.argv.slice(2), segreto = process.env.CHIAVE || ''; delete process.env.CHIAVE;
  try {
    if (c === '--prova') prova();
    else if (c === 'chiedi' && a.length === 1) console.log(`gh workflow run guarda-clip.yml -R KORE77-S-R-L/KORE77-Video --ref main -f chiave=${chiedi(a[0])}`);
    else if (c === 'riapri' && a.length === 1) { fs.writeFileSync(a[0], riapri(process.env.DA_APRIRE, segreto, fs.readFileSync(path.join(__dirname, 'pc.pem')))); console.log('chiave richiusa per il PC'); }
    else if (c === 'apri' && a.length === 4) { const x = apri(a[0], fs.readFileSync(a[1]), fs.readFileSync(a[2])); fs.writeFileSync(a[3], x, { flag: 'wx' }); console.log('clip aperta: dopo averla guardata va cancellata'); }
    else throw new No('uso: chiedi <clip.ke1> | riapri <uscita> | apri <clip.ke1> <chiave.bin> <chiave privata> <uscita.mp4>');
  } catch (e) { if (c === '--prova') throw e; console.log('FERMO: ' + (e instanceof No ? e.message : 'errore ' + (e.code || ''))); process.exitCode = 1; }
}
