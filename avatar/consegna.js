/** Chiude la clip scelta (formato KE1 delle riprese, lungo/prendi-estratti.js) e la manda nel Drive privato: node avatar/consegna.js <cartella>. CHIAVE nell'ambiente. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawnSync } = require('child_process');
const { Fermo } = require('./esiti.js'), { out, esci } = require('./uscita.js');
esci(async () => {
  const chiave = process.env.CHIAVE || '', dir = process.argv[2], sf = path.join(dir, 'scelta.json'), s = fs.existsSync(sf) ? JSON.parse(fs.readFileSync(sf, 'utf8')) : null;
  if (!s) throw new Fermo('errore', 'I controlli non sono finiti.');
  if (!s.scelta) throw new Fermo('bocciata', s.motivi.join('; ').slice(0, 220) + '.');
  const d = require('./dati.js').controlla(require('../video/consegna.js').datiEvento()), f = path.join(dir, 'avatar.mp4');
  const b = require('../lungo/prendi-estratti.js').cifra(fs.readFileSync(f), d.clip, crypto.createPublicKey(chiave).export({ type: 'spki', format: 'pem' }));
  fs.rmSync(f); const U = path.join(dir, 'invio'); fs.mkdirSync(U, { recursive: true }); fs.writeFileSync(path.join(U, 'avatar.ke1'), b);
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'video', 'consegna.js'), 'invia', U], { stdio: ['ignore', 'inherit', 'inherit'], env: process.env });
  const g = path.join(U, 'foglietto.json'); if (r.status !== 0 || !fs.existsSync(g) || JSON.parse(fs.readFileSync(g, 'utf8')).esito !== 'ok') throw new Fermo('consegna');
  const fo = JSON.stringify(JSON.parse(fs.readFileSync(g, 'utf8'))); fs.rmSync(U, { recursive: true, force: true });
  out({ consegnata: true, misure: JSON.stringify(s.misure), foglietto: fo });
});
