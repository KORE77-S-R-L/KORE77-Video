#!/usr/bin/env bash
# Collaudo di unisci_riparate.sh (26/12) con file finti e una chiave finta: presa buona messa al suo posto con i voti col nome della
# frase, artefatto rotto, chiave sbagliata e presa senza voto lasciano la presa di prima. Nessuna voce.
set -euo pipefail
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT; mkdir -p "$D/f" "$D/e"; printf chiave > "$D/k"; printf altra > "$D/k2"
for i in 0 1 2 3 11; do echo "prima $i" > "$D/f/f-$i.wav"; done; echo '{"11": 0.95}' > "$D/f/voti-3.json"; echo orig > "$D/f/orig-11.wav"
echo '{"11": 0.80, "7": 0.95}' > "$D/f/voti-r0.json"; echo '{"12": [["x"]], "8": [["y"]]}' > "$D/f/cadute-r0.json"   # prese di un altro run gia riparate
fai() {   # frase, file della chiave, con il voto (1 o 0)
  rm -rf "$D/t"; mkdir "$D/t"; echo "nuova $1" > "$D/t/f-$(($1 - 1)).wav"; echo '{}' > "$D/t/cadute-g$1.json"
  if [ "$3" = 1 ]; then echo "{\"$(($1 - 1))\": 1.0}" > "$D/t/voti-g$1.json"; fi
  tar -C "$D/t" -cf - . | openssl enc -aes-256-cbc -pbkdf2 -md sha256 -pass "file:$2" -out "$D/e/riparata-$1.enc"
}
fai 12 "$D/k" 1; fai 2 "$D/k" 1; fai 3 "$D/k2" 1; fai 4 "$D/k" 0; echo rotto > "$D/e/riparata-1.enc"; echo x > "$D/e/riparata-x.enc"
R=$(bash tutorial/unisci_riparate.sh "$D/e" "$D/k" "$D/f"); U=$(echo "$R" | tail -1)
[ "$U" = 'riparate: 12:-:-,2:-:-' ] || { echo "unione sbagliata: $R"; exit 1; }
[ "$(cat "$D/f/f-11.wav")" = 'nuova 12' ] || { echo 'presa 12 non messa'; exit 1; }
for i in 0 2 3; do [ "$(cat "$D/f/f-$i.wav")" = "prima $i" ] || { echo "presa $((i + 1)) cambiata"; exit 1; }; done
[ -f "$D/f/voti-g12.json" ] || { echo 'voti-g12 manca'; exit 1; }
[ ! -e "$D/f/voti-g3.json" ] || { echo 'voti di una presa non leggibile'; exit 1; }
[ ! -e "$D/f/orig-11.wav" ] || { echo 'orig della presa vecchia rimasto'; exit 1; }
# il voto della 12 e quello nuovo, letto come nella finale; la 8 riparata nell altro run tiene il suo
python3 - "$D/f" <<'PY' || { echo 'voti dopo l unione sbagliati'; exit 1; }
import sys, glob, json
leggi = lambda nome: {k: v for f in sorted(glob.glob(sys.argv[1] + '/' + nome)) for k, v in json.load(open(f)).items()}
v, c = leggi('voti-*.json'), leggi('cadute-*.json'); assert v == {'11': 1.0, '1': 1.0, '7': 0.95} and c == {'8': [['y']]}, (v, c)
PY
[ "$(bash tutorial/unisci_riparate.sh "$D/niente" "$D/k" "$D/f")" = 'riparate: ' ] || { echo 'senza prese rifatte'; exit 1; }
echo 'prova delle prese rifatte: ok (2 unite, 4 scartate, prese di prima intatte)'
