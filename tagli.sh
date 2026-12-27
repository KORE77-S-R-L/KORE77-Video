#!/usr/bin/env bash
# Riferimenti dal materiale: piano.json tagli {nome: [file, da, a]}; via solo il rombo sotto 80 Hz, stesso volume per tutti.
set -euo pipefail; umask 077
python - <<'P' | while IFS=$'\t' read -r n f a b; do ffmpeg -nostdin -v error -y -ss "$a" -to "$b" -i "/tmp/mat/$f.ogg" -af "highpass=f=80,loudnorm=I=-20:TP=-2,afade=t=in:d=0.02" -ac 1 -ar 24000 "/tmp/mat/$n.wav"; echo "riferimento $n $(ffprobe -v error -show_entries format=duration -of csv=p=0 "/tmp/mat/$n.wav") s"; done
import json
for n, (f, a, b) in json.load(open('piano.json'))['tagli'].items(): print(n, f, a, b, sep='\t')
P
