#!/bin/bash
# Collaudo del controllo del mix (23/12), senza voce vera e senza musica vera: frasi sintetiche (toni), brano sintetico in loop.
# Il mix pulito deve passare; tre negativi devono fermarsi: rumore dopo una frase, scatto, salto nella musica.
#   bash tutorial/prova_controllo.sh [copione] [tutto | 1 | 2 | materiale]   (su main: lungo/esempio.json, 24/12)
# 31/12: 1 e 2 sono le due metà delle prove, per farle girare insieme; materiale prepara solo le frasi e il brano che restano alla fine e che
# servono alle prove della voce: la seconda metà controlla che siano proprio quelli (PROVA stato)
set -uo pipefail
C=${1:-tutorial/copione.json}; PARTE=${2:-tutto}
case $PARTE in tutto|1|2|materiale) ;; *) echo "parte non prevista: $PARTE"; exit 2;; esac
fa() { [ $PARTE = tutto ] || [ $PARTE = "$1" ]; }
W=/tmp/pc; rm -rf $W; mkdir -p $W/frasi $W/musica
M=$(python3 -c "import json; print(json.load(open('$C', encoding='utf-8'))['musica'][0])")   # il brano del copione, qualunque sia
N=$(python3 -c "import json; c=json.load(open('$C', encoding='utf-8')); print(sum(len(s.get('frasi', [])) for s in c['scene']))")
frase() { ffmpeg -v error -y -f lavfi -i "sine=f=$((180 + $2 % 7 * 15)):d=3,volume='0.4*(0.6+0.4*sin(2*PI*4*t))':eval=frame,afade=t=in:d=0.05,afade=t=out:st=2.9:d=0.1" -ar 24000 -ac 1 "$1"; }
for i in $(seq 0 $((N - 1))); do frase $W/frasi/f-$i.wav $i; done
# brano sintetico con un ritmo acuto (colpi di rumore filtrato sopra 4 kHz a ogni battuta, come i piatti di minimal-ambient-tech):
# senza, il brano non ha nulla sopra 4 kHz e la misura delle cuciture si confronterebbe con il silenzio (23/12 sera)
brano() { ffmpeg -v error -y -f lavfi -i "sine=f=110:d=70" -f lavfi -i "sine=f=165:d=70" -f lavfi -i "sine=f=220:d=70" \
    -f lavfi -i "anoisesrc=c=white:d=70:a=0.5:seed=${SEME:-7},highpass=f=5000,volume='0.6*lt(mod(t,0.5556),0.04)':eval=frame" \
    -filter_complex "amix=inputs=4:normalize=0,volume='$2*0.5':eval=frame" -ac 2 -ar 48000 -b:a 192k "$1"; }
echo '{"da": 2, "bpm": 108}' > $W/musica/$M.json
if [ $PARTE = materiale ]; then brano $W/musica/$M.mp3 "if(gt(t,30),1.6,0.5)" || exit 1; echo "materiale: $N frasi e il brano"; exit 0; fi
brano $W/musica/$M.mp3 0.5
# 24/12 (audit, collaudo 51661883467 rosso e 51638995303 verde sullo stesso codice: scatto del mix a 30,1 e 29,3 dB in punti diversi):
# il rumore dei colpi era senza seme, quindi un brano diverso a ogni giro. Seme fisso, e lo stesso brano rifatto deve tornare identico
brano $W/b2.mp3 0.5
cmp -s <(ffmpeg -v error -i $W/musica/$M.mp3 -f s16le -) <(ffmpeg -v error -i $W/b2.mp3 -f s16le -) || { echo "PROVA brano: due giri uguali danno brani diversi"; exit 1; }
rm -f $W/b2.mp3; echo "PROVA brano: due giri uguali, stesso brano"
esito=0
if fa 1; then python3 tutorial/controllo_mix.py --prova || esito=1; fi   # salto di campione all attacco: una S forte passa, un clic vero no (31/12)
prova() {   # nome, atteso (0 passa, 1 si ferma), origine attesa del salto massimo della musica (facoltativa: brano, cucitura, rampa)
  # 25/12 (audit): audio.py livella le frasi nel posto (rumore: frase 12 +5 dB, poi frase 11 +3,5 nelle prove dopo). Lavora su una copia,
  # cosi ogni prova parte dalle frasi sintetiche e i passi dopo questo script le trovano come sono state fatte
  rm -rf $W/mix $W/fu; cp -r $W/frasi $W/fu; python3 tutorial/audio.py "$C" $W/fu $W/musica $W/mix > $W/a.log 2>&1 || { cat $W/a.log; echo "PROVA $1: audio.py fallito"; esito=1; return; }
  grep "^audio: frase" $W/a.log | sed "s/^/  $1: /"
  [ -n "${GUASTA:-}" ] && guasta
  python3 tutorial/controllo_mix.py $W/mix > $W/c.log 2>&1; r=$?
  grep -E "^(voce|mix|musica|DIFETTO|controllo)" $W/c.log | head -8 | sed "s/^/  $1: /"
  # un negativo vale solo se il controllo arriva al suo verdetto: un errore di Python esce anche lui con 1 (23/12 sera, scarti_blocchi)
  grep -q "^controllo del mix: " $W/c.log || { tail -3 $W/c.log; echo "PROVA $1: SBAGLIATA (il controllo non e arrivato al verdetto)"; esito=1; return; }
  [ "$r" = "$2" ] && echo "PROVA $1: OK (uscita $r)" || { echo "PROVA $1: SBAGLIATA (uscita $r, attesa $2)"; esito=1; }
  # 25/12 (audit): da dove viene il salto massimo della musica, nei casi in cui lo sappiamo (rampa, cucitura guasta, gradino nel brano)
  if [ -n "${3:-}" ]; then
    grep -qE "^musica: salto massimo .* s \(.*: $3" $W/c.log && echo "PROVA $1: salto della musica attribuito a $3" || { echo "PROVA $1: SBAGLIATA (salto della musica non attribuito a $3)"; esito=1; }
  fi
}
guasta() {   # cucitura sbagliata, scritta nei campioni del letto (Python di sistema, modulo wave): 300 ms di silenzio da 0,5 s dopo la
  # prima cucitura e un click di 1 ms a 0,9 a 1,2 s dopo (la prima versione generava il click in un segnale di 1 s e non arrivava mai)
  python3 - "$W/mix" "$GUASTA" <<'PY'
import json, sys, wave, array
d, tipo = sys.argv[1], sys.argv[2]; c = json.load(open(d + '/tempi.json'))['cuciture'][0]
w = wave.open(d + '/letto.wav', 'rb'); p = w.getparams(); a = array.array('h', w.readframes(p.nframes)); w.close()
sr, ch = p.framerate, p.nchannels
if tipo == 'buco':
    for i in range(int((c + 0.5) * sr) * ch, int((c + 0.8) * sr) * ch): a[i] = 0
if tipo == 'gradino':   # 25/12: 5 s a -12 dB nel letto 20 s prima della prima cucitura, dove il brano da solo non ha salti
    for i in range(int((c - 20) * sr) * ch, int((c - 15) * sr) * ch): a[i] = int(a[i] / 4)
if tipo == 'vicino':   # 25/12 (audit): nostro gradino di 10 dB che finisce 200 ms prima del gradino vero del brano (a 28 s del primo giro,
    # 30 s del file meno da 2): il letto scende di 10 dB in 3 s (rampa, sotto la soglia), resta giu e risale di colpo a 27,8 s. La
    # tolleranza di +-2 finestre (43 ms) sul confronto con il brano non deve coprirlo
    tb = 28.0
    for k in range(int((tb - 4.2) * sr), int((tb - 0.2) * sr)):
        gn = 10 ** (-0.5 * min(1.0, (k / sr - (tb - 4.2)) / 3.0))
        for q in range(ch): a[k * ch + q] = int(a[k * ch + q] * gn)
if tipo == 'tolleranza':   # 25/12 (audit): misura la larghezza della tolleranza. Brano con il gradino di 10 dB a 28,40 s (30,4 del file);
    # nostro gradino di 5,3 dB sul confine delle finestre del letto a 27,48 s (28 x 46 x 1024 campioni), 0,92 s prima, dove il brano allo
    # stesso punto sale di circa 2 dB (+-43 ms: circa 3). Con +-2 finestre il salto (circa 7,3) resta DIFETTO; con +-20 (430 ms) la
    # tolleranza arriva vicino al gradino del brano (circa 7,5) e lo copre: il rosso deve cadere qui. Prima del confine il letto scende in 3 s
    L, X = 28 * 46 * 1024 / sr, 5.3
    for k in range(int((L - 4.5) * sr), int(L * sr)):
        gn = 10 ** (-X / 20 * min(1.0, (k / sr - (L - 4.5)) / 3.0))
        for q in range(ch): a[k * ch + q] = int(a[k * ch + q] * gn)
if tipo == 'senza_brano':   # 25/12: il brano da solo non si puo misurare, il salto del brano torna difetto
    import os; os.remove(d + '/brano.wav')
if tipo == 'click':
    for i in range(int((c + 1.2) * sr) * ch, int((c + 1.201) * sr) * ch): a[i] = 29490
w = wave.open(d + '/letto.wav', 'wb'); w.setparams(p); w.writeframes(a.tobytes()); w.close()
print(f'  guasto {tipo}: ' + (f'silenzio a {c + 0.5:.2f}-{c + 0.8:.2f} s' if tipo == 'buco' else f'gradino a {c - 20:.2f}-{c - 15:.2f} s' if tipo == 'gradino' else 'nostro gradino di 10 dB finito a 27,80 s, 200 ms prima di quello del brano' if tipo == 'vicino' else 'nostro gradino di 5,3 dB a 27,48 s, 0,92 s prima di quello del brano' if tipo == 'tolleranza' else 'brano.wav tolto' if tipo == 'senza_brano' else f'click a {c + 1.2:.2f} s'))
PY
}
if fa 1; then   # prima metà
prova pulito 0
# musica piu bassa sotto una frase (24/12, Orchestratore): circa GIU_DB sotto la frase 3, e ancora udibile (sopra -50 dBFS)
cp $W/mix/musica.wav $W/mu0.wav
export MUSICA_GIU=3; prova giu 0 rampa; unset MUSICA_GIU
python3 - "$W" <<'PY' || esito=1
import json, math, sys, wave, array
d = sys.argv[1]; f = json.load(open(d + '/mix/tempi.json'))['frasi'][2]
def rms(p):
    w = wave.open(p, 'rb'); r = w.getframerate(); c = w.getnchannels(); w.setpos(int((f['start'] + 0.2) * r))
    a = array.array('h', w.readframes(int((f['dur'] - 0.4) * r))); w.close()
    return 20 * math.log10(math.sqrt(sum(v * v for v in a) / len(a)) / 32768 + 1e-12)
a, b = rms(d + '/mu0.wav'), rms(d + '/mix/musica.wav')
ok = -5.0 <= b - a <= -3.0 and b > -50
print(f'PROVA giu: musica sotto la frase 3 da {a:.1f} a {b:.1f} dBFS ({b - a:+.1f} dB): ' + ('OK' if ok else 'SBAGLIATA'))
sys.exit(0 if ok else 1)
PY
python3 -c "import json; t=json.load(open('$W/mix/tempi.json')); print('  collaudo: cuciture del loop', t['cuciture'])"
GUASTA=buco prova buco 1
GUASTA=click prova cucitura 1 cucitura
# salto nel letto che il brano da solo non ha (25/12, audit): resta difetto
GUASTA=gradino prova gradino 1
grep -q '^DIFETTO: salto nella musica' $W/c.log && echo "PROVA gradino: salto non nel brano fermato" || { echo "PROVA gradino: SBAGLIATA (nessun DIFETTO salto nella musica)"; esito=1; }
fi
fa 2 || exit $esito   # da qui la seconda metà
cp $W/frasi/f-10.wav $W/f10.wav
ffmpeg -v error -y -i $W/f10.wav -f lavfi -i "anoisesrc=c=white:d=1:a=0.25" -filter_complex "[1]aresample=24000[n];[0][n]concat=n=2:v=0:a=1" -ac 1 $W/frasi/f-10.wav
prova rumore 1
cp $W/f10.wav $W/frasi/f-10.wav; cp $W/frasi/f-20.wav $W/f20.wav
ffmpeg -v error -y -f lavfi -i "aevalsrc='if(between(t,0.300,0.3004),0.95,0)':d=0.6:s=24000" -i $W/f20.wav -filter_complex "[0][1]concat=n=2:v=0:a=1" -ac 1 $W/frasi/f-20.wav
prova scatto 1
# click messo apposta 20 ms dopo l inizio della frase 20, dentro la finestra dell attacco: il controllo leggero lo deve fermare
ffmpeg -v error -y -i $W/f20.wav -f lavfi -i "aevalsrc='if(between(t,0.020,0.0204),0.95,0)':d=3:s=24000" -filter_complex "[0][1]amix=inputs=2:normalize=0:duration=first" -ac 1 $W/frasi/f-20.wav
prova attacco 1
cp $W/f20.wav $W/frasi/f-20.wav
brano $W/musica/$M.mp3 "if(gt(t,30),1.6,0.5)"
# gradino nel brano stesso (25/12, audit): non e un difetto, il log lo dice; senza il brano da solo da misurare torna difetto
prova salto 0 brano
grep -q '^musica: salto del brano, non difetto: ' $W/c.log && echo "PROVA salto: salto del brano non difetto" || { echo "PROVA salto: SBAGLIATA (manca la riga del salto del brano)"; esito=1; }
GUASTA=vicino prova vicino 1
grep -q '^DIFETTO: salto nella musica' $W/c.log && echo "PROVA vicino: nostro gradino vicino al salto del brano fermato" || { echo "PROVA vicino: SBAGLIATA (gradino nostro coperto dal salto del brano)"; esito=1; }
GUASTA=senza_brano prova senza_brano 1
grep -q '^DIFETTO: salto nella musica' $W/c.log && echo "PROVA senza_brano: salto fermato senza il brano da solo" || { echo "PROVA senza_brano: SBAGLIATA (salto passato senza misura del brano)"; esito=1; }
# 25/12 (audit): la tolleranza sull allineamento deve restare stretta; con il gradino del brano a 28,40 s un nostro gradino 0,92 s prima resta difetto
brano $W/musica/$M.mp3 "if(gt(t,30.4),1.6,0.5)"
GUASTA=tolleranza prova tolleranza 1
grep -E "^(DIFETTO: salto nella musica|musica: salto del brano, non difetto)" $W/c.log | head -3 | sed "s/^/  tolleranza: /"
grep -q '^DIFETTO: salto nella musica' $W/c.log && echo "PROVA tolleranza: gradino nostro a 0,92 s dal brano fermato" || { echo "PROVA tolleranza: SBAGLIATA (tolleranza troppo larga, gradino coperto)"; esito=1; }
brano $W/musica/$M.mp3 "if(gt(t,30),1.6,0.5)"   # il brano di prima: i collaudi dopo questo script (gradini, rampa) lo usano
# 25/12 (Orchestratore, audit): livella di audio.py idempotente. Si chiama solo livella() (niente mix: secondi, non minuti) su una copia
# delle frasi con la frase 6 abbassata di 12 dB: sale al tetto (LIVELLA_MAX) e le altre della scena scendono di 4 dB; con le prese
# livellate la mediana della scena si sposta, quindi un secondo livello di tutta la cartella alzerebbe ancora la 6
liv() { python3 -c "import sys, json; sys.path.insert(0, 'tutorial'); import audio as A; [print('  ' + sys.argv[3] + ': ' + r) for r in A.livella(json.load(open(sys.argv[1], encoding='utf-8')), sys.argv[2])]" "$C" "$1" "$2"; }
impr() { (cd $1 && md5sum f-*.wav | sort -k2 | md5sum | cut -c1-12); }
rm -rf $W/fd; cp -r $W/frasi $W/fd; ffmpeg -v error -y -i $W/frasi/f-5.wav -af volume=-12dB $W/fd/f-5.wav
liv $W/fd doppio || { echo "PROVA doppio: livella fallita"; esito=1; }; cp -r $W/fd $W/fd1
echo "  doppio: prese dopo il primo giro $(impr $W/fd)"
liv $W/fd doppio || { echo "PROVA doppio: livella fallita"; esito=1; }
diff -rq $W/fd1 $W/fd -x .livellate.json > /dev/null && echo "PROVA doppio: due giri sulle stesse prese, prese identiche" || { echo "PROVA doppio: SBAGLIATA (il secondo giro cambia le prese)"; esito=1; }
# una presa sostituita dopo il primo giro (la 8, di nuovo quella sintetica, 4 dB sopra le altre livellate): al secondo solo lei riceve
# il guadagno; la 6 (al tetto) e tutte le altre restano identiche al primo giro
cp $W/frasi/f-7.wav $W/fd/f-7.wav; cp $W/fd/f-7.wav $W/f5q.wav
liv $W/fd sostituita || { echo "PROVA sostituita: livella fallita"; esito=1; }
alt=0; for i in $(seq 0 $((N - 1))); do [ $i = 7 ] && continue; cmp -s $W/fd1/f-$i.wav $W/fd/f-$i.wav || { alt=1; echo "  sostituita: frase $((i + 1)) cambiata"; }; done
if [ $alt = 0 ] && ! cmp -s $W/f5q.wav $W/fd/f-7.wav; then echo "PROVA sostituita: livellata solo la presa nuova, le altre identiche al primo giro"; else echo "PROVA sostituita: SBAGLIATA (prese gia livellate toccate o presa nuova senza livello)"; esito=1; fi
rm -rf $W/fd $W/fd1 $W/f5q.wav
# 25/12 (audit): i passi dopo leggono /tmp/pc/frasi e /tmp/pc/musica; quello che resta deve essere identico a quello atteso, rifatto da capo
mkdir -p $W/atteso; for i in $(seq 0 $((N - 1))); do frase $W/atteso/f-$i.wav $i; done; brano $W/atteso/b.mp3 "if(gt(t,30),1.6,0.5)"
for i in $(seq 0 $((N - 1))); do cmp -s $W/atteso/f-$i.wav $W/frasi/f-$i.wav || { echo "PROVA stato: stato lasciato diverso (frase $i)"; esito=1; }; done
cmp -s <(ffmpeg -v error -i $W/atteso/b.mp3 -f s16le -) <(ffmpeg -v error -i $W/musica/$M.mp3 -f s16le -) || { echo "PROVA stato: stato lasciato diverso (brano)"; esito=1; }
rm -rf $W/atteso $W/fu; [ "$esito" = 0 ] && echo "PROVA stato: frasi e brano lasciati come li aspettano i passi dopo"
exit $esito
