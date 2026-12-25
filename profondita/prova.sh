#!/usr/bin/env bash
# Per ogni foto di foto.json: piani, fotogrammi, video singoli, confronto con le scritte e confronto cieco (lato a caso, chiave a parte).
set -euo pipefail
. /tmp/v/bin/activate
QUI=$(cd "$(dirname "$0")" && pwd); mkdir -p fuori
COLORE='eq=contrast=1.04:saturation=0.93,colorbalance=rs=-0.035:gs=-0.01:bs=0.045:rm=0.025:gm=0.008:bm=-0.025'   # come video/hf-reel.js
FONT=$QUI/../video/font/Montserrat-Bold.otf
X264=(-c:v libx264 -preset slow -crf 15 -pix_fmt yuv420p -movflags +faststart)
jq -c '.[]' "$1" | while read -r F; do
  n=$(jq -r .nome <<< "$F"); D=/tmp/d/$n; O=/tmp/o/$n; mkdir -p "$D" "$O"
  echo "=== $n"
  curl -fsSL --retry 3 -A 'Mozilla/5.0' -o "$D/orig" "$(jq -r .url <<< "$F")"
  echo "$(jq -r .sha256 <<< "$F")  $D/orig" | sha256sum -c - || { sha256sum "$D/orig"; [ "$(jq -r .sha256 <<< "$F")" = "" ]; }
  ffmpeg -nostdin -y -v error -i "$D/orig" -vf "$(jq -r 'if .taglio then "crop=" + .taglio + "," else "" end' <<< "$F")$COLORE" -frames:v 1 "$D/foto-colore.png"
  T0=$(date +%s); python "$QUI/piani.py" "$D/foto-colore.png" "$D" "$(jq -r '.soglia // 0.14' <<< "$F")" "$(jq -c .mossa <<< "$F")"; echo "TEMPO piani $(( $(date +%s) - T0 )) s"
  node "$QUI/resa.js" "$D" "$O" 936 "$(jq -r .secondi <<< "$F")" "$(jq -c .mossa <<< "$F")"
  for t in oggi nuova; do ffmpeg -nostdin -y -v error -framerate 30 -i "$O/$t/%04d.png" -vf "scale=936:-2:flags=lanczos,format=yuv420p" "${X264[@]}" "fuori/$n-$t.mp4"; done
  lato() { ffmpeg -nostdin -y -v error -i "$1" -i "$2" -filter_complex "[0]pad=iw+24:ih:0:0:0x0F172A[a];[a][1]hstack,pad=iw+48:ih+120:24:96:0x0F172A,drawtext=fontfile=$FONT:text='$3':fontsize=34:fontcolor=0xC9A962:x=24+468-tw/2:y=32,drawtext=fontfile=$FONT:text='$4':fontsize=34:fontcolor=0xC9A962:x=24+960+468-tw/2:y=32" "${X264[@]}" "$5"; }
  lato "fuori/$n-oggi.mp4" "fuori/$n-nuova.mp4" 'Zoom di oggi' 'Con profondità' "fuori/$n-confronto.mp4"
  if (( RANDOM % 2 )); then lato "fuori/$n-oggi.mp4" "fuori/$n-nuova.mp4" A B "fuori/$n-cieco.mp4"; echo "$n: A oggi, B nuova" >> fuori/chiave.txt
  else lato "fuori/$n-nuova.mp4" "fuori/$n-oggi.mp4" A B "fuori/$n-cieco.mp4"; echo "$n: A nuova, B oggi" >> fuori/chiave.txt; fi
  # foto, piani e mappe restano sulla macchina: con la licenza Pixabay una foto da sola non si distribuisce
  [ "$(jq -r '.fogli // false' <<< "$F")" = true ] || continue
  N=$(ls "$O/nuova" | wc -l); mkdir -p "fuori/$n"
  for i in 0 $((N/2)) $((N-1)); do k=$(printf %04d "$i"); cp "$O/nuova/$k.png" "fuori/$n/nuova-$k.png"; done
  cp "$D/profondita.png" "$D/dietro.png" "$D/foto.png" "fuori/$n/"
done
