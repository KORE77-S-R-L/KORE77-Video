#!/bin/bash
# Consegna privata del video lungo (27/12, audit): video.mp4 e tutto il resto vanno nel Drive privato di K-Hub agli indirizzi cifrati dentro i dati del
# lancio (video/consegna.js); nella cartella, e quindi su GitHub, resta solo foglietto.json con esito, byte e sha256. Se la consegna non riesce il
# foglietto dice perche e K-Hub avvisa: mai il file in chiaro.   CHIAVE=... bash lungo/privata.sh <cartella>   bash lungo/privata.sh --prova
set -euo pipefail
QUI=$(cd "$(dirname "$0")" && pwd)
if [ "${1:-}" = --prova ]; then exec node "$QUI/prova-privata.js"; fi
cd "$1"; test -s video.mp4; rm -f foglietto.json resto.zip
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 video.mp4 2>/dev/null || true)   # K-Hub la confronta con il file ricevuto da YouTube
D="$D" node -e "const fs=require('fs'),b=fs.readFileSync('video.mp4');fs.writeFileSync('parti.json',JSON.stringify({n:0,durataMs:Math.round(Number(process.env.D)*1000)||undefined,byte:b.length,sha256:require('crypto').createHash('sha256').update(b).digest('hex')}))"
find . -maxdepth 1 -type f ! -name video.mp4 ! -name resto.zip -print0 | sort -z | xargs -0 zip -q -j resto.zip
node "$QUI/../video/consegna.js" invia . || echo 'consegna privata non riuscita, il motivo e nel foglietto'
test -s foglietto.json
find . -mindepth 1 -maxdepth 1 ! -name foglietto.json -exec rm -rf {} +
[ "$(ls -A)" = foglietto.json ]
