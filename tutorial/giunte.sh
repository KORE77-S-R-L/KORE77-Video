#!/usr/bin/env bash
# Scelta delle frasi da rifare per una giuntura, prima del mix (26/12, job giunte dei video lunghi): la stessa misura del job audio
# (giunture.py) sulle prese gia livellate, su una copia. Le frasi gia sotto 0,90 nei voti contano come da rifare: senza, si rifarebbe la
# vicina buona mirando a quella letta male, e poi anche lei. Scrive in USCITA le mire ('12:182.5:-,33:-:170.1'), vuote se non c e nulla da rifare.
# Con i tempi fissi (copione.inizi) le prese sono quelle ascoltate e approvate: mai rifatte.
#   bash tutorial/giunte.sh copione.json cartella-frasi uscita.txt
set -euo pipefail
C="$1"; F="$2"; U="$3"; : > "$U"
if python -c "import json, sys; sys.exit(0 if json.load(open(sys.argv[1], encoding='utf-8')).get('inizi') else 1)" "$C"; then echo "giunte: tempi fissi, nessuna presa rifatta"; exit 0; fi
L=$(mktemp -d); trap 'rm -rf "$L"' EXIT
cp -r "$F" "$L/frasi"; python tutorial/audio.py --livella "$C" "$L/frasi"
python tutorial/giunture.py "$C" "$L/frasi" "$U" "$(python tutorial/giunture.py --sotto "$F")"
