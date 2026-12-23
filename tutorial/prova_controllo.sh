#!/bin/bash
# Collaudo del controllo del mix (23/12), senza voce vera e senza musica vera: frasi sintetiche (toni), brano sintetico in loop.
# Il mix pulito deve passare; tre negativi devono fermarsi: rumore dopo una frase, scatto, salto nella musica.
#   bash tutorial/prova_controllo.sh
set -uo pipefail
W=/tmp/pc; rm -rf $W; mkdir -p $W/frasi $W/musica
N=$(python3 -c "import json; c=json.load(open('tutorial/copione.json', encoding='utf-8')); print(sum(len(s.get('frasi', [])) for s in c['scene']))")
frase() { ffmpeg -v error -y -f lavfi -i "sine=f=$((180 + $2 % 7 * 15)):d=3,volume='0.4*(0.6+0.4*sin(2*PI*4*t))':eval=frame,afade=t=in:d=0.05,afade=t=out:st=2.9:d=0.1" -ar 24000 -ac 1 "$1"; }
for i in $(seq 0 $((N - 1))); do frase $W/frasi/f-$i.wav $i; done
brano() { ffmpeg -v error -y -f lavfi -i "sine=f=110:d=70" -f lavfi -i "sine=f=165:d=70" -f lavfi -i "sine=f=220:d=70" -filter_complex "amix=inputs=3,volume='$2':eval=frame" -ac 2 -ar 48000 -b:a 192k "$1"; }
brano $W/musica/minimal-ambient-tech.mp3 0.5
echo '{"da": 2, "bpm": 108}' > $W/musica/minimal-ambient-tech.json
esito=0
prova() {   # nome, atteso (0 passa, 1 si ferma)
  rm -rf $W/mix; python3 tutorial/audio.py tutorial/copione.json $W/frasi $W/musica $W/mix > $W/a.log 2>&1 || { cat $W/a.log; echo "PROVA $1: audio.py fallito"; esito=1; return; }
  [ -n "${GUASTA:-}" ] && guasta
  python3 tutorial/controllo_mix.py $W/mix > $W/c.log 2>&1; r=$?
  grep -E "^(voce|mix|musica|DIFETTO|controllo)" $W/c.log | head -6 | sed "s/^/  $1: /"
  [ "$r" = "$2" ] && echo "PROVA $1: OK (uscita $r)" || { echo "PROVA $1: SBAGLIATA (uscita $r, attesa $2)"; esito=1; }
}
guasta() {   # cucitura sbagliata: alla prima cucitura del loop un click e 300 ms di silenzio nel letto
  C=$(python3 -c "import json; print(json.load(open('$W/mix/tempi.json'))['cuciture'][0] + 0.5)")
  ffmpeg -v error -y -i $W/mix/letto.wav -f lavfi -i "aevalsrc='if(between(t,$C,$C+0.0005),0.9,0)|if(between(t,$C,$C+0.0005),0.9,0)':s=48000:d=1" \
    -filter_complex "[0]volume=enable='between(t,$C,$C+0.3)':volume=0[a];[a][1]amix=inputs=2:normalize=0:duration=first" -c:a pcm_s16le $W/l2.wav && mv $W/l2.wav $W/mix/letto.wav
}
prova pulito 0
python3 -c "import json; t=json.load(open('$W/mix/tempi.json')); print('  collaudo: cuciture del loop', t['cuciture'])"
GUASTA=1 prova cucitura 1
cp $W/frasi/f-10.wav $W/f10.wav
ffmpeg -v error -y -i $W/f10.wav -f lavfi -i "anoisesrc=c=white:d=1:a=0.25" -filter_complex "[1]aresample=24000[n];[0][n]concat=n=2:v=0:a=1" -ac 1 $W/frasi/f-10.wav
prova rumore 1
cp $W/f10.wav $W/frasi/f-10.wav; cp $W/frasi/f-20.wav $W/f20.wav
ffmpeg -v error -y -f lavfi -i "aevalsrc='if(between(t,0.300,0.3004),0.95,0)':d=0.6:s=24000" -i $W/f20.wav -filter_complex "[0][1]concat=n=2:v=0:a=1" -ac 1 $W/frasi/f-20.wav
prova scatto 1
cp $W/f20.wav $W/frasi/f-20.wav
brano $W/musica/minimal-ambient-tech.mp3 "if(gt(t,30),1.6,0.5)"
prova salto 1
exit $esito
