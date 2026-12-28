#!/bin/bash
# Le frasi vere di Dino chieste da K-Hub (id, parole, durata) non stanno mai in chiaro in un artefatto: repository pubblico (28/12, revisione).
# prepara.js le scrive a parte in lavoro/veri.json; qui si cifrano prima di caricare lavoro e tornano nel copione solo nei lavori che le usano.
#   bash lungo/veri-chiusi.sh chiudi|apri <lavoro> <file della chiave>      senza frasi vere non fa niente; un errore ferma il passo
set -euo pipefail
QUI=$(cd "$(dirname "$0")" && pwd); D=$2; K=$3; O='-aes-256-cbc -pbkdf2 -md sha256'
if [ "$1" = chiudi ]; then
  [ -f "$D/veri.json" ] || exit 0
  test -s "$K"; openssl enc $O -pass "file:$K" -in "$D/veri.json" -out "$D/veri.enc"; rm -f "$D/veri.json"
elif [ "$1" = apri ]; then
  [ -f "$D/veri.enc" ] || exit 0
  openssl enc -d $O -pass "file:$K" -in "$D/veri.enc" -out "$D/veri.json"; node "$QUI/veri.js" rimetti "$D"; rm -f "$D/veri.enc" "$D/veri.json"
else echo 'uso: chiudi | apri'; exit 2; fi
