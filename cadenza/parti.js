/**
 * Un file grande diviso in parti sotto i 20 MB (il limite del sito), ognuna cifrata in KE1 con la chiave PUBBLICA della consegna e legata al suo nome.
 * Nella prima, prima dei byte, una riga dice quante parti sono e byte e impronta del file intero: una parte vecchia, mancante o scambiata si vede subito.
 * I dati dell'addestramento (dati-1 ... dati-6) si preparano una volta sola sul PC; il lavoro a metà (stato-1 ... stato-4) lo prepara il lancio.
 *   node cadenza/parti.js prepara <chiave-pubblica.pem> <cartella nuova> <origine> [<origine> ...]
 *        origini, file o cartelle con questi nomi: pezzi (.flac), rif (N.wav, frasi.json, trascrizioni.json), fono, fonti.json, uscita.pem
 *   node cadenza/parti.js controlla <cartella>      rilegge le parti e confronta byte e impronte con elenco.json; vale anche su una copia scaricata da Drive
 * Nel terminale solo numeri e impronte delle copie cifrate, mai nomi di pezzi o contenuti. In chiaro non si scrive niente.
 */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawnSync } = require('child_process'), PE = require('../lungo/prendi-estratti.js');
const PEZZO = 19 * 1024 * 1024, TESTA = 200, MAX = { dati: 6, stato: 4 }, sha = b => crypto.createHash('sha256').update(b).digest('hex');
class No extends Error {}
function chiudi(b, nome, pem, pezzo) {
  const t = quante => Buffer.concat([Buffer.from(JSON.stringify({ v: 1, parti: quante, byte: b.length, sha256: sha(b) }) + '\n'), b]), P = pezzo || PEZZO, n = Math.ceil(t(1).length / P), x = t(n);
  if (n > MAX[nome]) throw new No('troppo grande: ' + n + ' parti, al massimo ' + MAX[nome]);
  return Array.from({ length: n }, (_, i) => { const id = nome + '-' + (i + 1); return { id, b: PE.cifra(x.subarray(i * P, (i + 1) * P), id, pem) }; });
}
/** Parti già decifrate, in ordine. */
function unisci(pp) {
  const t = Buffer.concat(pp), a = t.subarray(0, TESTA).indexOf(10); let m; try { m = JSON.parse(t.subarray(0, a).toString()); } catch (e) { throw new No('prima parte non valida'); }
  if (m.v !== 1 || m.parti !== pp.length) throw new No('le parti sono ' + pp.length + ' e non ' + m.parti); const b = t.subarray(a + 1); if (b.length !== m.byte || sha(b) !== m.sha256) throw new No('il file intero non torna'); return b;
}
/** Solo la chiave pubblica: una privata qui non deve passare. */
function pubblica(t) {
  const m = /^\s*-----BEGIN PUBLIC KEY-----([A-Za-z0-9+/=\s]+)-----END PUBLIC KEY-----\s*$/.exec(t); if (!m) throw new No('serve la chiave PUBBLICA della consegna (BEGIN PUBLIC KEY)');
  const k = crypto.createPublicKey({ key: Buffer.from(m[1].replace(/\s+/g, ''), 'base64'), format: 'der', type: 'spki' }); if (k.asymmetricKeyType !== 'rsa' || k.asymmetricKeyDetails.modulusLength !== 2048) throw new No('la chiave deve essere RSA a 2048 bit'); return k.export({ type: 'spki', format: 'pem' });
}
const leggi = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
/** Prima di cifrare: tutto quello che la sessione userà c'è e si legge. Meglio qui che dopo un'ora di scheda. */
function guarda(oo) {
  const d = {}; for (const o of oo) { const n = path.basename(o); if (d[n] || !['pezzi', 'rif', 'fono', 'fonti.json', 'uscita.pem'].includes(n) || !fs.existsSync(o)) throw new No('origine non prevista, doppia o assente: numero ' + (oo.indexOf(o) + 1)); d[n] = path.resolve(o); }
  for (const n of ['pezzi', 'rif', 'fono', 'fonti.json', 'uscita.pem']) if (!d[n]) throw new No('manca ' + n);
  const R = leggi(path.join(d.rif, 'trascrizioni.json')), F = leggi(path.join(d.rif, 'frasi.json')), S = leggi(d['fonti.json']), testo = x => typeof x === 'string' && x.trim();
  if (!Array.isArray(R) || !R.length || R.some(q => !q || !/^[\w-]+$/.test(q.n) || !testo(q.g) || !testo(q.t) || !(q.s > 0) || !fs.existsSync(path.join(d.pezzi, q.n + '.flac')))) throw new No('trascrizioni.json non torna con i pezzi');
  if (!F || !['sviluppo', 'esame'].every(k => Array.isArray(F[k]) && F[k].length && F[k].every(x => Array.isArray(x) && x.length === 2 && x.every(testo)))) throw new No('frasi.json non valido');
  const ce = f => R.some(q => q.n.split('-')[0] === f); if (!S || !Array.isArray(S.fuori) || !Array.isArray(S.vere) || !S.vere.length || !S.vere.every(x => ce(x[0]) && x[1] > 0) || !Array.isArray(S.centro) || !S.centro.length || !S.centro.every(ce)) throw new No('fonti.json non valido');
  if (!fs.existsSync(path.join(d.rif, 'N.wav')) || !['anass.py', 'voce5.py'].every(f => fs.existsSync(path.join(d.fono, f)))) throw new No('manca la voce di riferimento o un modulo di fono');
  try { new crypto.X509Certificate(fs.readFileSync(d['uscita.pem'])); } catch (e) { throw new No('uscita.pem non è un certificato'); } if (/PRIVATE/.test(fs.readFileSync(d['uscita.pem'], 'utf8'))) throw new No('uscita.pem contiene una chiave privata'); return d;
}
function prepara(pem, dir, oo) {
  if (fs.existsSync(dir)) throw new No('la cartella esiste già: scegline una nuova'); const k = pubblica(fs.readFileSync(pem, 'utf8')), d = guarda(oo);
  // relativi e con le barre dritte: il tar di Windows e quello di Git leggono i due punti in modo diverso
  const a = ['-cf', '-', '--exclude=__pycache__']; let qui = process.cwd(); for (const n of Object.keys(d)) { const p = path.dirname(d[n]); a.push('-C', path.relative(qui, p).replace(/\\/g, '/') || '.', n); qui = p; }
  const t = spawnSync('tar', a, { maxBuffer: 1 << 28 }); if (t.status !== 0 || !t.stdout.length) throw new No('l\'archivio non si crea');
  const pp = chiudi(t.stdout, 'dati', k); fs.mkdirSync(dir, { recursive: true }); const e = { v: 1, parti: pp.map(x => ({ nome: x.id + '.ke1', byte: x.b.length, sha256: sha(x.b) })) };
  pp.forEach(x => fs.writeFileSync(path.join(dir, x.id + '.ke1'), x.b)); fs.writeFileSync(path.join(dir, 'elenco.json'), JSON.stringify(e, null, 1) + '\n'); return e;
}
function controlla(dir) {
  const e = leggi(path.join(dir, 'elenco.json')); if (!e || e.v !== 1 || !Array.isArray(e.parti) || !e.parti.length) throw new No('elenco.json non valido');
  for (const p of e.parti) { const f = path.join(dir, String(p.nome)); if (!/^dati-[1-6]\.ke1$/.test(p.nome) || !fs.existsSync(f)) throw new No('manca ' + p.nome); const b = fs.readFileSync(f); if (b.length !== p.byte || sha(b) !== p.sha256) throw new No(p.nome + ' è diverso dall\'originale'); }
  const altri = fs.readdirSync(dir).filter(f => /^dati-/.test(f) && !e.parti.some(p => p.nome === f)); if (altri.length) throw new No('parti in più, di un\'altra preparazione'); return e;
}
module.exports = { chiudi, unisci, pubblica, prepara, controlla, No, sha };
if (require.main === module) {
  const [c, ...a] = process.argv.slice(2);
  try {
    if (!(c === 'prepara' && a.length > 2) && !(c === 'controlla' && a.length === 1)) throw new No('uso: prepara <chiave-pubblica.pem> <cartella nuova> <origini> | controlla <cartella>');
    const e = c === 'prepara' ? (prepara(a[0], a[1], a.slice(2)), controlla(a[1])) : controlla(a[0]); e.parti.forEach(p => console.log(`${p.nome}  ${p.byte} byte  sha256 ${p.sha256}`)); console.log(`${e.parti.length} parti, tutte a posto`);
  } catch (e) { console.log('FERMO: ' + (e instanceof No ? e.message : 'errore ' + (e.code || e.name))); process.exit(1); }
}
