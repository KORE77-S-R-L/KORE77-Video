#!/bin/bash
# Audio del video finito (24/12, Orchestratore): codifica AAC del mix sul video muto, con il picco del mix e del video nel log.
# Prova 51499449676: video a +1,6 dBFS con un colpo stereo di 18 ms a 3,06 s, dove voce e musica erano uguali al run prima (-1,8):
# con buona probabilita un difetto della codifica. Se il video supera -1,0 e il mix no (<= -1,5), una seconda codifica sola
# (twoloop, 256k), tenuta solo se il picco scende. Se il colpo e gia nel mix, la misura finale lo ferma come prima.
#   bash tutorial/codifica.sh muto.mp4 audio.wav video.mp4      bash tutorial/codifica.sh --prova
set -e
picco() { ffmpeg -nostats -i "$1" -map 0:a -af ebur128=peak=true -f null - 2>&1 | awk '/Peak:/{p=$2} END{print p}'; }
ricodifica() { awk -v v="$1" -v m="$2" 'BEGIN{exit !(v > -1.0 && m <= -1.5)}'; }
meglio() { awk -v a="$1" -v b="$2" 'BEGIN{exit !(a < b)}'; }
codifica() {
  ffmpeg -v error -y -i "$1" -i "$2" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -ar 48000 -movflags +faststart "$3"
  pm=$(picco "$2"); pv=$(picco "$3")
  echo "codifica: picco del mix $pm dBFS, del video $pv dBFS"
  if ricodifica "$pv" "$pm"; then
    ffmpeg -v error -y -i "$1" -i "$2" -map 0:v -map 1:a -c:v copy -c:a aac -aac_coder twoloop -b:a 256k -ar 48000 -movflags +faststart "$3.2.mp4"
    p2=$(picco "$3.2.mp4"); echo "codifica: seconda codifica (twoloop, 256k) picco $p2 dBFS"
    if meglio "$p2" "$pv"; then mv "$3.2.mp4" "$3"; echo "codifica: tenuta la seconda"; else rm -f "$3.2.mp4"; echo "codifica: tenuta la prima"; fi
  fi
}
if [ "$1" = "--prova" ]; then
  ricodifica 1.6 -1.8 && ! ricodifica -1.8 -1.8 && ! ricodifica 1.6 -0.5 && ! ricodifica -1.0 -2.0 && meglio -1.9 1.6 && ! meglio 1.6 1.6 || { echo "prova di codifica: SBAGLIATA"; exit 1; }
  d=$(mktemp -d)
  ffmpeg -v error -y -f lavfi -i color=c=black:s=320x180:d=3 -c:v libx264 -pix_fmt yuv420p "$d/muto.mp4"
  ffmpeg -v error -y -f lavfi -i "aevalsrc=0.6*sin(2*PI*440*t):d=3" -ac 2 -ar 48000 -c:a pcm_s16le "$d/a.wav"
  codifica "$d/muto.mp4" "$d/a.wav" "$d/v.mp4" | tee "$d/log"
  grep -q "picco del mix -7" "$d/log" && ! grep -q seconda "$d/log" && [ -s "$d/v.mp4" ] || { echo "prova di codifica: SBAGLIATA"; exit 1; }
  rm -rf "$d"; echo "prova di codifica: ok"; exit 0
fi
codifica "$1" "$2" "$3"
