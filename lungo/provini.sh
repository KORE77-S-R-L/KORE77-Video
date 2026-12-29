#!/bin/bash
# Provini delle riprese (28/12): legge i dati del lancio, scarica e fotografa (lungo/provini.js) e consegna le immagini nel Drive privato di K-Hub.
# In foglio/, e quindi su GitHub, resta solo foglietto.json. CHIAVE la usano solo video/consegna.js e lungo/coverr.js.   bash lungo/provini.sh
set -euo pipefail
QUI=$(cd "$(dirname "$0")" && pwd); rm -rf foglio pv; mkdir -p foglio pv
C="${CHIAVE:-}"; unset CHIAVE
node -e "
const fs = require('fs'), d = JSON.parse(JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')).inputs.dati), id = String(d.id || '');
if (!/^[a-z0-9][a-z0-9-]{2,59}\$/.test(id)) { console.error('id non valido'); process.exit(3); }
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'id=' + id + '\n');
fs.writeFileSync('provini-chiesti.json', JSON.stringify(d.provini));"
CHIAVE="$C" node "$QUI/../video/consegna.js" controlla foglio   # chiave e indirizzi prima di scaricare qualcosa: il foglietto dice gia perche
CHIAVE="$C" node "$QUI/provini.js" provini-chiesti.json pv   # la chiave apre solo gli indirizzi firmati di Coverr (lungo/coverr.js)
(cd pv && find . -maxdepth 1 -type f -print0 | sort -z | xargs -0 zip -q -j ../foglio/resto.zip)
CHIAVE="$C" node "$QUI/../video/consegna.js" invia foglio || echo 'consegna dei provini non riuscita, il motivo e nel foglietto'
rm -rf pv provini-chiesti.json foglio/resto.zip
[ "$(ls -A foglio)" = foglietto.json ]
