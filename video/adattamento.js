/**
 * Adattamento della voce nuova (30/12): il file dell addestramento, circa 23 MB, che il lavoro fonde nel modello di serie prima di parlare
 * (video/cadenza.py). Si usa solo se i dati hanno voce { metodo: 5, cadenza: N }, dove N e il numero di parti da ritirare (1-4).
 *
 * Il file non sta nel repository e nessuno lo vede in chiaro: sul PC, una volta sola, si divide in parti sotto i 20 MB (il limite del sito) e ogni
 * parte si chiude in KE1 con la chiave PUBBLICA della consegna. K-Hub mette nella busta gettone e impronta di ogni parte, con id cadenza-1 ...
 * cadenza-N, come per le riprese (lungo/prendi-estratti.js). Dentro, prima dei byte, c e una riga con byte, impronta del file intero e misure
 * dell adattamento: una parte vecchia, mancante o scambiata si vede subito.
 *
 * Il ritiro e paziente (30/12): otto tentativi in circa sei minuti, con attese che crescono e uno scarto a caso, cosi un sito fermo per qualche minuto non
 * perde la voce e i lavori non bussano insieme. Una risposta che non cambia aspettando (404) si prova quattro volte, in un minuto circa.
 * Se non arriva o non torna ci si ferma: uscita 1 e il motivo in /tmp/cadenza-ko.txt. Mai la voce di sempre di nascosto. Nel log solo numeri.
 *   node video/adattamento.js prepara <lora.pt> <chiave-pubblica.pem> <cartella nuova> rango=16 alfa=32 forza=1 ss=no     sul PC
 *   node video/adattamento.js prendi          nel lavoro: CHIAVE nell ambiente, scrive /tmp/voce5/cadenza.pt e cadenza.json
 *   node video/adattamento.js --prova         senza rete, con un sito finto
 * ss=si se l addestramento ha letto i testi con la grafia ss di voce5.py, no se li ha letti come sono scritti.
 * Forza scelta da K-Hub (2/1/2027): voce { metodo: 5, cadenza: N, forza: 0.8 } usa la stessa cadenza con quella forza al posto di quella scritta nelle parti
 * (fra 0 e 2). Senza il campo tutto resta com e. Serve per il mix: mezza e nuova dell ascolto del 2/1 erano la stessa cadenza a forza 0,6 e 1,0.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const PE = require('../lungo/prendi-estratti.js'), { datiEvento } = require('./consegna.js');
const CASA = '/tmp/voce5', KO = '/tmp/cadenza-ko.txt', PARTI = 4, PEZZO = 12 * 1024 * 1024, TESTA = 400;
const ATTESE = [5, 15, 30, 45, 60, 75, 90];   // secondi prima dei tentativi dal secondo all ottavo, fino a 1,4 volte
const RITIRO = Object.assign({}, PE.OPZ, { tentativi: ATTESE.length + 1, pausa: t => Math.round(ATTESE[t - 2] * 1000 * (1 + 0.4 * Math.random())), fermi: 4, tutte: true, tutto: 540000 });
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
class No extends Error {}

/** Numero di parti chieste dai dati: 0 se il campo non c e, NaN se non vale. Solo con il metodo 5. */
function parti(voce) {
  const v = voce && typeof voce === 'object' ? voce : {};
  const senza = v.forza === undefined || v.forza === null;   // forza: solo insieme alla cadenza, mai da sola
  if (v.cadenza === undefined || v.cadenza === null) return senza ? 0 : NaN;
  return v.metodo === 5 && Number.isInteger(v.cadenza) && v.cadenza >= 1 && v.cadenza <= PARTI && (senza || forzaOk(v.forza)) ? v.cadenza : NaN;
}
const intero = (x, a, b) => Number.isInteger(x) && x >= a && x <= b, forzaOk = f => typeof f === 'number' && f > 0 && f <= 2;
function valido(m) {
  return !!m && m.v === 1 && intero(m.rango, 1, 128) && typeof m.alfa === 'number' && m.alfa > 0 && m.alfa <= 512 && forzaOk(m.forza) &&
    typeof m.ss === 'boolean' && intero(m.byte, 1, PARTI * PEZZO) && /^[0-9a-f]{64}$/.test(String(m.sha256));
}
function dividi(b, misure) {
  const m = Object.assign({ v: 1 }, misure, { byte: b.length, sha256: sha(b) });
  if (!valido(m)) throw new No('misure dell adattamento non valide');
  const t = Buffer.concat([Buffer.from(JSON.stringify(m) + '\n'), b]), out = [];
  for (let i = 0; i < t.length; i += PEZZO) out.push(t.subarray(i, i + PEZZO));
  if (out.length > PARTI) throw new No('file troppo grande');
  return out;
}
function unisci(pezzi) {
  const t = Buffer.concat(pezzi), a = t.subarray(0, TESTA).indexOf(10); let m = null;
  try { m = JSON.parse(t.subarray(0, a).toString('utf8')); } catch (e) { /* testata illeggibile */ }
  if (a < 1 || !valido(m)) throw new No('misure non leggibili');
  const b = t.subarray(a + 1);
  if (b.length !== m.byte || sha(b) !== m.sha256) throw new No('impronta del file intero diversa');
  return { m, b };
}
async function prendi(casa, ko, dati, chiave, opz) {
  const rit = path.join(casa, 'ritiro');
  try {
    const n = parti(dati && dati.voce); if (!n) throw new No('richiesta non valida');
    const ids = Array.from({ length: n }, (x, i) => 'cadenza-' + (i + 1)), motivi = [];
    fs.mkdirSync(casa, { recursive: true, mode: 0o700 }); fs.rmSync(rit, { recursive: true, force: true });
    await PE.prendi(rit, dati, chiave, Object.assign({}, opz, { coda: 'la voce si ferma', motivi }), id => ids.includes(id));
    const manca = ids.filter(id => !fs.existsSync(path.join(rit, id + '.mp4')));
    if (manca.length) throw new No(`parti arrivate ${n - manca.length} su ${n}` + (motivi.length ? ' (' + [...new Set(motivi)].join(', ') + ')' : ''));
    const { m, b } = unisci(ids.map(id => fs.readFileSync(path.join(rit, id + '.mp4')))), scrivi = (f, x) => fs.writeFileSync(path.join(casa, f), x, { mode: 0o600 });
    const forza = forzaOk(dati.voce.forza) ? dati.voce.forza : m.forza;   // quella chiesta da K-Hub, se c e (gia controllata da parti)
    scrivi('cadenza.pt', b); scrivi('cadenza.json', JSON.stringify({ rango: m.rango, alfa: m.alfa, forza, ss: m.ss }));
    console.log(`adattamento della voce: ${n} parti, ${b.length} byte, rango ${m.rango}, forza ${forza}` + (forza !== m.forza ? ' al posto di ' + m.forza : '')); return true;
  } catch (e) {
    const t = 'adattamento della voce: ' + (e instanceof No ? e.message : 'errore imprevisto'); ['cadenza.pt', 'cadenza.json'].forEach(f => fs.rmSync(path.join(casa, f), { force: true }));
    fs.writeFileSync(ko, t + '\n'); console.log(t); return false;
  } finally { fs.rmSync(rit, { recursive: true, force: true }); }
}
/** Chiave pubblica anche su una riga sola, come la tiene K-Hub. Una chiave privata non si accetta: sul PC non deve esserci. */
function pubblica(t) {
  const m = /^\s*-----BEGIN PUBLIC KEY-----([A-Za-z0-9+/=\s]+)-----END PUBLIC KEY-----\s*$/.exec(t); if (!m) throw new No('serve la chiave PUBBLICA della consegna (BEGIN PUBLIC KEY)');
  const k = crypto.createPublicKey({ key: Buffer.from(m[1].replace(/\s+/g, ''), 'base64'), format: 'der', type: 'spki' });
  if (k.asymmetricKeyType !== 'rsa' || k.asymmetricKeyDetails.modulusLength !== 2048) throw new No('la chiave deve essere RSA a 2048 bit');
  return k.export({ type: 'spki', format: 'pem' });
}
function prepara(f, pem, dir, opzioni) {
  const o = Object.fromEntries((opzioni || []).map(x => x.split('='))), num = k => /^\d+(\.\d+)?$/.test(o[k] || '') ? Number(o[k]) : NaN;
  if (!['si', 'no'].includes(o.ss)) throw new No('manca ss=si oppure ss=no');
  if (fs.existsSync(dir)) throw new No('la cartella esiste gia: scegline una nuova');
  const k = pubblica(fs.readFileSync(pem, 'utf8')), pezzi = dividi(fs.readFileSync(f), { rango: num('rango'), alfa: num('alfa'), forza: num('forza'), ss: o.ss === 'si' });
  fs.mkdirSync(dir, { recursive: true });
  return pezzi.map((p, i) => { const id = 'cadenza-' + (i + 1), b = PE.cifra(p, id, k); fs.writeFileSync(path.join(dir, id + '.ke1'), b); return { id, byte: b.length, sha256: sha(b) }; });
}

async function prova() {
  const assert = require('assert'), http = require('http'), W = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ad-'));
  const coppia = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const K = coppia(), pesi = crypto.randomBytes(PEZZO + 5000), f = path.join(W, 'x.pt'), pem = path.join(W, 'k.pem'), MIS = ['rango=16', 'alfa=32', 'forza=0.6', 'ss=no'], OAEP = { padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' };
  fs.writeFileSync(f, pesi); fs.writeFileSync(pem, K.publicKey.replace(/\s+/g, ' '));   // su una riga, come in K-Hub
  let serve = {}, chiamate = 0, piano = [];
  const srv = http.createServer((q, r) => { let c = ''; q.on('data', d => { c += d; }); q.on('end', () => { chiamate++; const b = serve[JSON.parse(c).file], p = piano.shift(); if (p) r.writeHead(p).end(); else if (b) r.end(b); else r.writeHead(404).end(); }); });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const opz = { sito: `http://127.0.0.1:${srv.address().port}/`, pausa: 1, tempo: 20000, tutto: 60000 }, vero = console.log;
  try {
    const R = prepara(f, pem, path.join(W, 'enc'), MIS); assert.deepStrictEqual(R.map(x => x.id), ['cadenza-1', 'cadenza-2']); assert.ok(R.every(x => x.byte < 20 * 1024 * 1024));
    const enc = R.map(x => fs.readFileSync(path.join(W, 'enc', x.id + '.ke1'))); R.forEach((x, i) => assert.strictEqual(sha(enc[i]), x.sha256));
    const busta = (voce, e) => { const l = 'a'.repeat(32), t = Buffer.from(JSON.stringify({ l, u: { 'video.mp4': 'U'.repeat(60) }, e })), blocchi = []; for (let i = 0; i < t.length; i += 190) blocchi.push(crypto.publicEncrypt({ key: K.publicKey, ...OAEP }, t.subarray(i, i + 190)).toString('base64')); return { voce, consegna: { v: 1, lancio: l, blocchi } }; };
    const nome = i => String(i).repeat(33), e = (i, o) => Object.assign({ id: 'cadenza-' + (i + 1), file: nome(i), gettone: 'c'.repeat(64), scadenza: Date.now() + 3600000, sha256: sha(serve[nome(i)] || enc[i]) }, o), ripresa = { id: 'E1', file: 'z'.repeat(33), gettone: 'd'.repeat(64), scadenza: Date.now() + 3600000, sha256: 'e'.repeat(64) };
    let righe = []; const casa = path.join(W, 'casa'), ko = path.join(W, 'ko.txt');
    const caso = async (voce, el, chiave) => { chiamate = 0; righe = []; fs.rmSync(casa, { recursive: true, force: true }); fs.rmSync(ko, { force: true }); console.log = s => righe.push(String(s)); let ok; try { ok = await prendi(casa, ko, busta(voce, el), chiave === undefined ? K.privateKey : chiave, opz); } finally { console.log = vero; }
      return { ok, f: fs.existsSync(casa) ? fs.readdirSync(casa).sort() : [], ko: fs.existsSync(ko) ? fs.readFileSync(ko, 'utf8').trim() : '' }; };
    serve = { [nome(0)]: enc[0], [nome(1)]: enc[1] }; const due = { metodo: 5, cadenza: 2 };
    let g = await caso(due, [ripresa, e(1), e(0)]); assert.ok(g.ok && !g.ko && chiamate === 2, 'solo le sue parti, in qualunque ordine'); assert.deepStrictEqual(g.f, ['cadenza.json', 'cadenza.pt']);
    assert.ok(fs.readFileSync(path.join(casa, 'cadenza.pt')).equals(pesi)); assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(casa, 'cadenza.json'), 'utf8')), { rango: 16, alfa: 32, forza: 0.6, ss: false });
    // forza scelta da K-Hub: stessi pesi, cambia solo quel numero; se non vale ci si ferma, mai la forza di prima di nascosto
    g = await caso({ metodo: 5, cadenza: 2, forza: 0.8 }, [e(0), e(1)]); assert.ok(g.ok && fs.readFileSync(path.join(casa, 'cadenza.pt')).equals(pesi) && /forza 0\.8 al posto di 0\.6$/.test(righe.join('\n'))); assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(casa, 'cadenza.json'), 'utf8')), { rango: 16, alfa: 32, forza: 0.8, ss: false });
    g = await caso({ metodo: 5, cadenza: 2, forza: null }, [e(0), e(1)]); assert.ok(g.ok && JSON.parse(fs.readFileSync(path.join(casa, 'cadenza.json'), 'utf8')).forza === 0.6 && !/al posto/.test(righe.join()));
    const male = async (perche, ...x) => { const r = await caso(...x); assert.ok(!r.ok && perche.test(r.ko) && !r.f.length, r.ko + ' ' + r.f); assert.ok(!/c{64}|0{33}|1{33}|resta la voce/.test(righe.filter(s => !/^::add-mask::/.test(s)).join())); };
    await male(/^adattamento della voce: parti arrivate 1 su 2$/, due, [e(0)]);
    await male(/parti arrivate 1 su 2 \(scaduto\)/, due, [e(0), e(1, { scadenza: Date.now() - 1 })]);
    await male(/impronta diversa/, due, [e(0), e(1, { sha256: 'b'.repeat(64) })]);
    await male(/richiesta non valida/, { metodo: 5 }, [e(0), e(1)]); await male(/richiesta non valida/, { cadenza: 2 }, [e(0), e(1)]);
    for (const f of ['0.8', 0, 2.5, -1, true, NaN]) await male(/richiesta non valida/, { metodo: 5, cadenza: 2, forza: f }, [e(0), e(1)]);
    await male(/parti arrivate 0 su 2/, due, [e(0), e(1)], coppia().privateKey); await male(/parti arrivate 0 su 2/, due, [e(0), e(1)], '');
    serve[nome(1)] = null; await male(/HTTP 404/, due, [e(0), e(1)]);
    // ritiro paziente: le misure vere con le attese accorciate. Sito fermo per sette tentativi = la voce c e lo stesso; un 404 non si ripete all infinito
    const somme = Array.from({ length: 200 }, () => ATTESE.reduce((s, x, i) => { const p = RITIRO.pausa(i + 2); assert.ok(p >= x * 1000 && p <= x * 1400); return s + p; }, 0)); assert.ok(RITIRO.tentativi === 8 && Math.min(...somme) >= 320000 && Math.max(...somme) <= 448000 && new Set(somme).size > 100, 'circa sei minuti, mai uguali');
    assert.ok(ATTESE.every((x, i) => !i || x > ATTESE[i - 1]) && RITIRO.tutto > 448000 + 60000);
    Object.assign(opz, RITIRO, { sito: opz.sito, pausa: t => { assert.ok(t >= 2 && t <= 8); return 1; }, tutto: 60000 }); serve = { [nome(0)]: enc[0], [nome(1)]: enc[1] };
    piano = Array(7).fill(503); g = await caso(due, [e(0), e(1)]); assert.ok(g.ok && chiamate === 9, 'arrivato all ottavo tentativo');
    piano = [404, 503, 404, 429, 404]; g = await caso(due, [e(0), e(1)]); assert.ok(g.ok && chiamate === 7, 'tre 404 non bastano a smettere');
    piano = Array(20).fill(503); await male(/parti arrivate 0 su 2 \(HTTP 503\)/, due, [e(0), e(1)]); assert.strictEqual(chiamate, 8, 'senza la prima la seconda non serve');
    piano = Array(20).fill(404); await male(/HTTP 404/, due, [e(0), e(1)]); assert.strictEqual(chiamate, 4); piano = [];
    serve = { [nome(0)]: enc[1] }; await male(/non si apre/, due, [e(0), e(1)]);   // una parte al posto dell altra: l id e legato alla cifratura
    // due preparazioni mescolate: ogni parte si apre, il file intero no
    fs.writeFileSync(f, crypto.randomBytes(PEZZO + 5000)); prepara(f, pem, path.join(W, 'enc2'), MIS); serve = { [nome(0)]: enc[0], [nome(1)]: fs.readFileSync(path.join(W, 'enc2', 'cadenza-2.ke1')) };
    await male(/impronta del file intero diversa/, due, [e(0), e(1)]);
    const solo = PE.cifra(Buffer.from('non una testata'), 'cadenza-1', K.publicKey); serve = { [nome(0)]: solo }; await male(/misure non leggibili/, { metodo: 5, cadenza: 1 }, [e(0)]);
    for (const [v, n] of [[null, 0], [{}, 0], [{ metodo: 5 }, 0], [{ metodo: 5, cadenza: null }, 0], [{ metodo: 5, cadenza: 1 }, 1], [{ metodo: 5, cadenza: 4 }, 4], [{ metodo: 5, cadenza: 1, forza: 0.8 }, 1], [{ metodo: 5, cadenza: 1, forza: 2 }, 1], [{ metodo: 5, cadenza: 1, forza: null }, 1]]) assert.strictEqual(parti(v), n);
    for (const v of [{ metodo: 5, cadenza: 0 }, { metodo: 5, cadenza: 5 }, { metodo: 5, cadenza: '2' }, { metodo: 5, cadenza: true }, { metodo: 5, cadenza: 1.5 }, { cadenza: 1 }, { metodo: 4, cadenza: 1 }, { metodo: 5, forza: 0.8 }, { forza: 0.8 }, { metodo: 5, cadenza: 1, forza: '0.8' }, { metodo: 5, cadenza: 1, forza: 0 }, { metodo: 5, cadenza: 1, forza: 2.1 }]) assert.ok(Number.isNaN(parti(v)), JSON.stringify(v));
    const no = (perche, ...x) => assert.throws(() => prepara(...x), er => perche.test(er.message)); fs.writeFileSync(path.join(W, 'priv.pem'), K.privateKey);
    no(/PUBBLICA/, f, path.join(W, 'priv.pem'), path.join(W, 'n'), MIS); no(/ss=si/, f, pem, path.join(W, 'n'), MIS.slice(0, 3)); no(/misure/, f, pem, path.join(W, 'n'), ['ss=no', 'rango=16', 'alfa=32']); no(/esiste/, f, pem, path.join(W, 'enc'), MIS); assert.ok(!fs.existsSync(path.join(W, 'n')));
    // le riprese non si prendono l adattamento: resta fuori dalla scelta di serie
    serve = { [nome(0)]: enc[0], [nome(1)]: enc[1] }; chiamate = 0; console.log = () => {}; try { assert.strictEqual(await PE.prendi(path.join(W, 'veri'), busta(due, [e(0), e(1)]), K.privateKey, opz), 0); } finally { console.log = vero; } assert.strictEqual(chiamate, 0);
  } finally { console.log = vero; srv.closeAllConnections(); srv.close(); fs.rmSync(W, { recursive: true, force: true }); }
  console.log('adattamento.js: prova ok');
}
if (require.main === module) {
  const [c, ...a] = process.argv.slice(2);
  if (c === '--prova') prova().catch(e => { console.error(e); process.exit(1); });
  else if (c === 'prepara' && a.length > 3) {
    try { const r = prepara(a[0], a[1], a[2], a.slice(3)); console.log(`parti: ${r.length}`); r.forEach((x, i) => console.log(`${i + 1}  ${x.id}.ke1  ${x.byte} byte  sha256 ${x.sha256}`)); }
    catch (e) { console.log('non preparato: ' + (e instanceof No ? e.message : e.code || 'errore')); process.exit(1); }
  } else if (c === 'prendi') {
    const chiave = process.env.CHIAVE || ''; delete process.env.CHIAVE; let d = null; try { d = datiEvento(); } catch (e) { /* richiesta non valida */ }
    fs.rmSync(KO, { force: true }); prendi(CASA, KO, d, chiave, RITIRO).then(ok => process.exit(ok ? 0 : 1));
  } else { console.log('uso: prepara | prendi | --prova'); process.exit(2); }
}
module.exports = { parti, unisci };
