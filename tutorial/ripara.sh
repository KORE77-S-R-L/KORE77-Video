#!/usr/bin/env bash
# Riparazione delle frasi nel job audio dei video lunghi (24/12, Orchestratore e video-tutorial): prese nuove delle frasi da rifare
# dalla voce o per una giuntura, con le stesse librerie del job della voce. In un processo a parte con set -e: qualunque errore
# (chiave, campione, librerie, voce) ferma solo la riparazione, mai il job audio, che tiene le prese di prima. Scrive USCITA/f-<n>.wav
# e USCITA/voti-r0.json solo se tutto e andato bene.
#   bash tutorial/ripara.sh MIRE TONO CARTELLA-PRESE-DI-PRIMA USCITA      (chiavi gia in /tmp/k e /tmp/kt, e /tmp/kc con l adattamento)
set -euo pipefail
M="$1"; TONO="$2"; F0="$3"; OUT="$4"
# voce nuova (29/12): stesso riferimento e stesse regole del suo lavoro (voce5_lungo.py), mai una frase rifatta con la voce di sempre
V5=$(python3 -c "import json; print(json.load(open('lavoro/copione.json', encoding='utf-8')).get('metodo') or '')" 2>/dev/null || true); RIF=/tmp/rif.flac
trap 'rm -f /tmp/rif.flac /tmp/rif.wav /tmp/f.wav /tmp/g.wav /tmp/tenuto.flac' EXIT
R=$(echo "$M" | tr , '\n' | cut -d: -f1 | paste -sd, -)
D=$(python tutorial/giunture.py --durate "$F0" "$R")   # durate delle prese di prima: la rifatta resta in tolleranza (audit)
echo "riparazione delle frasi $R (durate $D)"
# prima le chiavi e i campioni (subito, senza installare nulla se manca qualcosa), poi le librerie
/usr/bin/python3 -I -S -c "import sys; sys.path.insert(0, 'video'); import cifra as C; open('/tmp/tenuto.flac', 'wb').write(C.decifra(bytes.fromhex(open('/tmp/kt').read().strip()), open('video/voce/tenuto.flac.enc', 'rb').read()))"
if [ "$V5" = 5 ]; then RIF=/tmp/voce5/rif.flac; test -s "$RIF" || { echo 'riferimento della voce nuova mancante'; exit 1; }
else openssl enc -d -aes-256-cbc -pbkdf2 -md sha256 -pass file:/tmp/k -in video/voce/rif.flac.enc -out /tmp/rif.flac; fi
# adattamento della voce nuova (30/12): si ritira solo adesso, e se non arriva si tengono le prese di prima, mai una frase con un altra voce
if python3 -c "import json, sys; sys.exit(0 if json.load(open('lavoro/copione.json', encoding='utf-8')).get('cadenza') else 1)" 2>/dev/null; then
  CC=$(cat /tmp/kc 2>/dev/null || true); rm -f /tmp/kc
  CHIAVE="$CC" node video/adattamento.js prendi || { echo 'adattamento della voce non arrivato: nessuna frase rifatta'; exit 1; }
  unset CC
fi
bash tutorial/installa_voce.sh
python video/voce.py --prova   # 24/12 (audit): pulizia dei bordi e misura dello scatto con le librerie appena installate, come nel job della voce
RIFAI="$R" MIRE="$M" DURATE="$D" SCEGLI=1 ESPRESSIVITA="$TONO" python tutorial/voce_tutorial.py lavoro/copione.json 0 1 "$RIF" "$OUT" 2>&1 | { grep -vE "Warning|warn|it/s\]|s/it\]|^\s" || true; }
test -f "$OUT/voti-r0.json"
