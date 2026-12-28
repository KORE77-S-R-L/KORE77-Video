/**
 * Ultimo blocco prima degli artefatti (27/12, audit): repository pubblico, il volto e la voce vera di Dino non escono mai in chiaro, nemmeno in
 * un fotogramma di controllo, e non basta che K-Hub non lo chieda. Un video con frasi vere passa solo con la consegna cifrata (lungo/consegna.pub);
 * o con la consegna privata chiesta da K-Hub (lungo/privata.sh), che ha la sua strada prima dei file in chiaro.
 *   node lungo/blocco.js video scelta.json   uscita 1 se nel video c e Dino, o se non si sa, e i file uscirebbero in chiaro
 *   node lungo/blocco.js ko <cartella>       negli artefatti dei difetti restano solo testi piccoli (.txt e .json)
 *   node lungo/blocco.js --prova
 */
'use strict';
const fs = require('fs'), path = require('path');
const MAX_KO = 200 * 1024;
/** Consegna privata chiesta nei dati del lancio, nella forma giusta: qualunque dubbio vale no. */
const consegnaOk = c => !!c && c.v === 1 && /^[0-9a-f]{32}$/.test(String(c.lancio)) && Array.isArray(c.blocchi) && c.blocchi.length > 0;
function privata(f) { try { return consegnaOk(JSON.parse(JSON.parse(fs.readFileSync(f || '', 'utf8')).inputs.dati).consegna); } catch (e) { return false; } }
const cifrata = () => fs.existsSync(path.join(__dirname, 'consegna.pub')) || privata(process.env.GITHUB_EVENT_PATH);
/** true solo se si sa per certo che nel video non c e nessuna ripresa vera: un file che manca o illeggibile ferma il lavoro. */
function senzaDino(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')).veri === false; } catch (e) { return false; } }
function pulisciKo(dir) {
  let via = 0; if (!fs.existsSync(dir)) return via;
  for (const x of fs.readdirSync(dir)) { const f = path.join(dir, x), s = fs.lstatSync(f); if (s.isFile() && /\.(txt|json)$/.test(x) && s.size <= MAX_KO) continue; fs.rmSync(f, { recursive: true, force: true }); via++; }
  return via;
}
function prova() {
  const assert = require('assert'), W = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bl-')), f = path.join(W, 's.json'), scrivi = t => { fs.writeFileSync(f, t); return senzaDino(f); };
  try {
    assert.strictEqual(scrivi('{"veri": false}'), true); assert.strictEqual(scrivi('{"veri":false,"no":{"E1":"assente"}}'), true);
    ['{"veri":true,"no":{}}', '{}', 'null', '', '{"veri":"false"}', '{"veri":0}'].forEach(t => assert.strictEqual(scrivi(t), false, t)); assert.strictEqual(senzaDino(path.join(W, 'manca.json')), false);
    const ev = c => { fs.writeFileSync(f, JSON.stringify({ inputs: { dati: JSON.stringify({ id: 'x', consegna: c }) } })); return privata(f); }, L = 'a'.repeat(32);
    assert.strictEqual(ev({ v: 1, lancio: L, blocchi: ['x'] }), true); [undefined, null, true, {}, { v: 2, lancio: L, blocchi: ['x'] }, { v: 1, lancio: 'x', blocchi: ['x'] }, { v: 1, lancio: L, blocchi: [] }, { v: 1, lancio: L }].forEach(c => assert.strictEqual(ev(c), false)); assert.strictEqual(privata(undefined), false); assert.strictEqual(privata(path.join(W, 'manca.json')), false);
    const k = path.join(W, 'ko'); assert.strictEqual(pulisciKo(k), 0); fs.mkdirSync(path.join(k, 'dentro.txt'), { recursive: true });
    ['finale.txt', 'riparate-finale.json', 'verifica-1.jpg', 'video.mp4', 'pezzo.wav', 'x.txt.png'].forEach(x => fs.writeFileSync(path.join(k, x), 'x')); fs.writeFileSync(path.join(k, 'grosso.txt'), Buffer.alloc(MAX_KO + 1));
    assert.strictEqual(pulisciKo(k), 6); assert.deepStrictEqual(fs.readdirSync(k).sort(), ['finale.txt', 'riparate-finale.json']);
  } finally { fs.rmSync(W, { recursive: true, force: true }); }
  console.log('blocco.js: prova ok');
}
module.exports = { senzaDino, pulisciKo, privata, consegnaOk };
if (require.main === module) {
  const [c, a] = process.argv.slice(2);
  if (c === '--prova') prova();
  else if (c === 'ko' && a) { const n = pulisciKo(a); if (n) console.log(`artefatto dei difetti: tolti ${n} file che non sono testi`); }
  else if (c === 'video' && a) {
    if (!cifrata() && !senzaDino(a)) {
      fs.mkdirSync('ko', { recursive: true }); fs.writeFileSync(path.join('ko', 'finale.txt'), 'frase vera di Dino senza consegna privata: il video si ferma\n');
      console.log('FERMO: nel video ci sono riprese vere di Dino, o non si sa, e senza consegna cifrata uscirebbero in chiaro'); process.exit(1);
    }
  } else { console.log('uso: video <scelta.json> | ko <cartella> | --prova'); process.exit(2); }
}
