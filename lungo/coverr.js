/**
 * Clip di Coverr per la regia dei video lunghi. Gli indirizzi sono firmati (token) e questo repository e pubblico: K-Hub li manda solo cifrati, nel
 * campo coverr dei dati, con la stessa chiave della consegna privata (video/consegna.js). In regia e provini una clip di Coverr ha l id con il
 * prefisso cv- e mai l indirizzo, che qui si apre in memoria e si nasconde nel log prima di usarlo: non va in un file, in un artefatto o in un messaggio.
 *   coverr: { v: 1, blocchi: [base64] }     dentro: { l: lancio della consegna, c: { 'cv-<id>': indirizzo } }
 *   node lungo/coverr.js --prova
 * Host ammessi: solo storage.coverr.co e cdn.coverr.co, senza altri sottodomini. La filigrana, se c e, non si toglie, non si copre e non si ritaglia: solo clip 16:9.
 */
'use strict';
const { decifra, datiEvento } = require('../video/consegna.js');
const COVERR = /^https:\/\/(?:storage|cdn)\.coverr\.co\/(?:(?!["'<>\\])[\x21-\x7e])*$/, ID = /^cv-[A-Za-z0-9_-]{4,40}$/;
const MAX = 160, CREDITO = 'Videos by Coverr (https://coverr.co)';
const diCoverr = id => ID.test(String(id));
/** true se il fotogramma e 16:9: portarlo a 1920x1080 non ne taglia nemmeno un bordo. */
const intera = (w, h) => Math.abs(w / h - 16 / 9) < 0.01;

/** Indirizzi delle clip dai dati del lancio: { id: indirizzo }. Gli errori non dicono mai quale indirizzo. */
function apri(dati, chiave) {
  const c = dati && dati.coverr, lancio = String(((dati || {}).consegna || {}).lancio || '');
  if (!c || c.v !== 1 || !Array.isArray(c.blocchi) || !c.blocchi.length || c.blocchi.length > 400) throw new Error('indirizzi di Coverr mancanti nei dati');
  if (!chiave) throw new Error('chiave della consegna mancante');
  let x; try { x = JSON.parse(decifra(c.blocchi, chiave)); } catch (e) { throw new Error('indirizzi di Coverr non leggibili'); }
  const u = x && x.c && typeof x.c === 'object' ? x.c : {}, ids = Object.keys(u);
  if (process.env.GITHUB_ACTIONS) ids.forEach(k => { const s = String(u[k]).replace(/[\r\n]/g, ''), t = (/[?&]token=([^&#]+)/.exec(s) || [])[1]; [s, t].filter(Boolean).forEach(v => console.log('::add-mask::' + v)); });
  if (!lancio || x.l !== lancio || !ids.length || ids.length > MAX || ids.some(k => !ID.test(k) || !COVERR.test(String(u[k])))) throw new Error('indirizzi di Coverr non validi');
  return u;
}
/** Clip della regia o dei provini con l indirizzo di Coverr messo in memoria. Senza clip di Coverr non legge niente. La chiave sparisce dall ambiente: ffmpeg e curl non la vedono. */
function riempi(clip, dati, chiave) {
  const k = chiave === undefined ? process.env.CHIAVE || '' : chiave; delete process.env.CHIAVE;
  if (!clip.some(c => diCoverr(c.id))) return clip;
  const u = apri(dati || datiEvento(), k);
  return clip.map(c => { if (!diCoverr(c.id)) return c; if (!Object.prototype.hasOwnProperty.call(u, c.id)) throw new Error('clip di Coverr senza indirizzo'); return Object.assign({}, c, { url: u[c.id] }); });
}
module.exports = { COVERR, CREDITO, diCoverr, intera, apri, riempi };

function prova() {
  const as = require('assert'), P = require('./prova-privata.js'), L = 'a'.repeat(32), U = 'https://storage.coverr.co/videos/abcDEF?token=SEGRETO.123-x_y';
  for (const x of [U, U.replace('storage', 'cdn'), 'https://storage.coverr.co/videos/a/download?token=b&filename=c']) as.ok(COVERR.test(x), x);
  for (const x of ['http://storage.coverr.co/a', 'http://cdn.coverr.co/a', 'https://xcdn.coverr.co/a', 'https://cdn.coverr.co.evil.com/a', 'https://coverr.co/a', 'https://storage.coverr.co', 'https://storage.coverr.co.evil.com/a', 'https://evil.com/storage.coverr.co/a', 'https://evil.com/?https://storage.coverr.co/a', 'https://xstorage.coverr.co/a', 'https://a.storage.coverr.co/a', 'https://coverr.co/a',
    'https://storage.coverr.co@evil.com/a', 'https://u:p@storage.coverr.co/a', 'https://storage.coverr.co:8443/a', 'https://storage-coverr.co/a', 'https://storage.coverr.co\\@evil.com/a', 'https://storage.coverr.co/a b', 'https://storage.coverr.co/a\n', ' https://storage.coverr.co/a', '']) as.ok(!COVERR.test(x), x);
  as.ok(diCoverr('cv-S1YbPl1NfI')); for (const x of ['123', 'S1YbPl1NfI', 'cv-', 'cv-../../x', 'cv-a b c d', null]) as.ok(!diCoverr(x), String(x));
  as.ok(intera(1920, 1080) && intera(3840, 2160) && !intera(4096, 2160) && !intera(1080, 1920));
  const dati = (c, l) => ({ consegna: { lancio: L }, coverr: { v: 1, blocchi: P.cifra(JSON.stringify({ l: l || L, c })) } }), K = P.privateKey, clip = [{ n: 1, id: '11', url: 'p' }, { n: 2, id: 'cv-abcd1' }];
  as.deepStrictEqual(riempi(clip, dati({ 'cv-abcd1': U }), K), [clip[0], { n: 2, id: 'cv-abcd1', url: U }]); as.ok(!clip[1].url, 'l originale resta senza indirizzo');
  as.deepStrictEqual(riempi([clip[0]], null, ''), [clip[0]], 'senza Coverr nessuna chiave');
  const no = (d, k, re) => as.throws(() => riempi(clip, d, k), e => re.test(e.message) && !/SEGRETO|token/.test(e.message));
  no({}, K, /mancanti/); no(dati({ 'cv-abcd1': U }), '', /chiave/); no(dati({ 'cv-abcd1': U }, 'b'.repeat(32)), K, /non validi/); no(dati({ 'cv-altra': U }), K, /senza indirizzo/);
  no(dati({ 'cv-abcd1': 'https://storage.coverr.co.evil.com/x?token=SEGRETO' }), K, /non validi/); no(Object.assign(dati({ 'cv-abcd1': U }), { coverr: { v: 1, blocchi: ['x'] } }), K, /non leggibili/);
  // su GitHub l indirizzo e il token compaiono solo nei comandi che li nascondono
  const righe = [], vero = console.log; console.log = x => righe.push(String(x)); process.env.GITHUB_ACTIONS = 'true';
  try { riempi(clip, dati({ 'cv-abcd1': U }), K); } finally { console.log = vero; delete process.env.GITHUB_ACTIONS; }
  as.deepStrictEqual(righe, ['::add-mask::' + U, '::add-mask::SEGRETO.123-x_y']);
  P.pulisci(); console.log('prova di Coverr: ok');
}
if (require.main === module) { if (process.argv[2] === '--prova') prova(); else { console.error('uso: coverr.js --prova'); process.exit(2); } }
