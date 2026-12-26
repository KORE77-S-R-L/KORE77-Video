#!/usr/bin/env bash
# Prese rifatte dal job ripara (26/12) al posto di quelle di prima, nel job audio e prima del primo mix. Ogni riparata-<n>.enc si apre in
# una cartella a parte: se non si apre, o manca la presa o il suo voto, resta la presa di prima. Voti e parole cadute hanno il nome della
# frase (voti-g<n>.json: dopo i voti del job della voce e prima di voti-r0.json della riparazione nel job audio).
#   bash tutorial/unisci_riparate.sh cartella-degli-enc file-della-chiave cartella-frasi      (nel log solo numeri di frase)
#   riga finale 'riparate: 12:-:-,33:-:-' (o 'riparate: '), per riparate.py
set -uo pipefail
E="$1"; K="$2"; F="$3"; M=""
for e in "$E"/riparata-*.enc; do
  [ -f "$e" ] || continue
  n=$(basename "$e" .enc); n=${n#riparata-}
  case "$n" in ''|*[!0-9]*) echo "presa rifatta con un nome non valido, saltata"; continue;; esac
  T=$(mktemp -d); i=$((n - 1))
  if openssl enc -d -aes-256-cbc -pbkdf2 -md sha256 -pass "file:$K" -in "$e" 2>/dev/null | tar -C "$T" -xf - 2>/dev/null \
     && [ -s "$T/f-$i.wav" ] && [ -s "$T/voti-g$n.json" ] && [ -f "$F/f-$i.wav" ]; then
    # prese di un altro run (frasi_da): i loro voti-r* e cadute-r* si leggono dopo voti-g<n>, la frase rifatta va tolta da li (chiavi: voti da 0, cadute da 1)
    python3 - "$F" "$n" <<'PY' || { echo "frase $n: voti di prima non leggibili, tenuta la presa di prima"; rm -rf "$T"; continue; }
import sys, glob, json, os
d, n = sys.argv[1], int(sys.argv[2]); nuovi = {}
for nome, k in (('voti-r*.json', str(n - 1)), ('cadute-r*.json', str(n))):
    for f in glob.glob(os.path.join(d, nome)):
        v = json.load(open(f, encoding='utf-8'))
        if k in v: del v[k]; nuovi[f] = v
for f, v in nuovi.items(): json.dump(v, open(f, 'w', encoding='utf-8'), ensure_ascii=False)
PY
    rm -f "$F/cadute-g$n.json"; cp "$T/f-$i.wav" "$T/voti-g$n.json" "$F/"; [ -f "$T/cadute-g$n.json" ] && cp "$T/cadute-g$n.json" "$F/"
    rm -f "$F/orig-$i.wav"; M="$M${M:+,}$n:-:-"
  else echo "frase $n: presa rifatta non leggibile, tenuta quella di prima"; fi
  rm -rf "$T"
done
echo "riparate: $M"
