#!/usr/bin/env bash
# Collaudo di giunte.sh (26/12) con toni sintetici: quattro frasi in una scena, la terza 9 semitoni sopra le altre e 5 dB piu bassa.
#   bash tutorial/prova_giunte.sh [cartella del Python con librosa]
set -euo pipefail
if [ -n "${1:-}" ]; then PATH="$1:$PATH"; fi
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT; mkdir "$D/f"
tono() { ffmpeg -v error -y -f lavfi -i "sine=f=$2:d=2,volume=$3dB" -ar 24000 -ac 1 "$D/f/f-$1.wav"; }
tono 0 150 0; tono 1 150 0; tono 2 252 -5; tono 3 252 0
echo '{"scene": [{"tipo": "testo", "frasi": ["a.", "b.", "c.", "d."]}]}' > "$D/c.json"
P=$(cat "$D"/f/*.wav | sha256sum); bash tutorial/giunte.sh "$D/c.json" "$D/f" "$D/m.txt" > "$D/log"; cat "$D/log"
grep -q 'livella frase 3' "$D/log" || { echo 'giunte: prese non livellate prima della misura'; exit 1; }
grep -qE '^3:1[45][0-9]\.[0-9]:2[45][0-9]\.[0-9]$' "$D/m.txt" || { echo "giunte: mire sbagliate: $(cat "$D/m.txt")"; exit 1; }
python tutorial/giunture.py --matrice "$D/m.txt" "$D/f" | grep -qE '^matrice=\[\{"frase":3,"mira":"3:[0-9.]+:[0-9.]+","durata":"3:2.00","prima":"3:[89]\.[0-9]+"\}\]$' || { echo 'giunte: matrice sbagliata'; exit 1; }
[ "$(cat "$D"/f/*.wav | sha256sum)" = "$P" ] || { echo 'giunte: prese di partenza cambiate'; exit 1; }
# la seconda, accanto alla giuntura, e letta male: si rifa lei e non la terza, che e buona
echo '{"1": 0.8, "2": 1.0}' > "$D/f/voti-0.json"; bash tutorial/giunte.sh "$D/c.json" "$D/f" "$D/m.txt"
grep -qE '^2:1[45][0-9]\.[0-9]:2[45][0-9]\.[0-9]$' "$D/m.txt" || { echo "giunte: frase letta male non preferita: $(cat "$D/m.txt")"; exit 1; }
rm "$D/f/voti-0.json"
echo '{"inizi": [[0, 0, 1]], "scene": []}' > "$D/c.json"; bash tutorial/giunte.sh "$D/c.json" "$D/f" "$D/m.txt"
[ ! -s "$D/m.txt" ] || { echo 'giunte: tempi fissi con prese da rifare'; exit 1; }
[ "$(python tutorial/giunture.py --matrice "$D/m.txt" "$D/f")" = 'matrice=[]' ] || { echo 'giunte: matrice vuota sbagliata'; exit 1; }
echo 'prova della scelta delle giunture: ok (una frase da rifare, letta male al posto della vicina, prese intatte, tempi fissi saltati)'
