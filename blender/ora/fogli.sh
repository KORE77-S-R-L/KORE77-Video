#!/bin/bash
# Tavole e anteprime mute dell'ora grande, nei due formati. Uso: fogli.sh cartella-con-pronto2 uscita
set -euo pipefail
P=$(realpath "$1"); mkdir -p "$2"; U=$(realpath "$2"); cd "$(dirname "$0")"; cp -r ../../video/font .
foto() { google-chrome --headless=new --no-sandbox --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size="$3,$4" --virtual-time-budget=4000 --screenshot="$2" "file://$PWD/$1" 2>/dev/null; [ -s "$2" ]; }
for F in 9x16 4x5; do
  A=$([ $F = 9x16 ] && echo 1920 || echo 1350); a=$((A * 3 / 10))
  node ora.js t.html 0.6,1.5,3.6,4.5,6.2,6.6,7.2,8.1,8.35,9.5,10.3,11.2 6 .3 $F; foto t.html "$U/tavola-$F.png" 1974 $((a * 2 + 6))
  node ora.js t.html 5.9,5.9667,6.0,6.0667,6.1333,9.9,9.9667,10.0,10.0667,10.1333,10.2,10.3 6 .3 $F; foto t.html "$U/passaggi-$F.png" 1974 $((a * 2 + 6))
  node ora.js t.html 0,0.0667,0.1333,0.2,0.2667,0.3333,0.4,0.4667,0.6 9 .3 $F nudo; foto t.html st.png 2916 $a
  ffmpeg -v error -y -i "$P/q0101.png" -i st.png -filter_complex "[0]crop=1080:$A:0:0,scale=324:$a[p];[p][1]hstack" "$U/stacco-$F.png"
  rm -rf q; mkdir q
  for k in $(seq 0 194); do node ora.js t.html "$(node -p "($k/15).toFixed(5)")" 1 1 $F nudo; foto t.html "q/$(printf %04d "$k").png" 1080 $A; done
  [ "$(ls q | wc -l)" = 195 ]
  ffmpeg -v error -y -framerate 15 -i q/%04d.png -vf scale=540:-2 -c:v libx264 -crf 19 -pix_fmt yuv420p "$U/anteprima-muta-$F.mp4"
  cp q/0068.png "$U/intero-4,5s-$F.png"
done
