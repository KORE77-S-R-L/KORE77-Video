#!/bin/bash
# Frasi vere di Dino nel mix (27/12): gira in coda al lavoro audio, quando il mix con la sola voce (mix/ e frasi/) e finito e controllato.
# Ne prova un secondo in mix-veri/ e frasi-veri/; ogni estratto con un dubbio esce e si rifa senza. Qualunque errore: vale il mix di sempre.
#   VERI_DIR=veri bash tutorial/metti_estratti.sh <copione> "<MUSICA_GIU>"      scrive mix/veri-no.json; mix/veri/ solo se tutto torna
set -uo pipefail
C=$1; G=${2:-}; V=${VERI_DIR:-veri}; W=$(mktemp -d); trap 'rm -rf "$W" mix-veri frasi-veri' EXIT
node -e "const E=require('./lungo/estratti.js');process.exit(E.chiesti(JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'))).length?0:1)" "$C" || exit 0
echo '{}' > "$W/no.json"; bene=
for giro in 1 2 3; do
  rm -rf mix-veri frasi-veri; cp -r frasi frasi-veri || break
  node lungo/estratti.js metti "$C" frasi-veri "$V" "$W/no.json" "$W/si.json" || break
  [ "$(node -p "require('$W/si.json').length")" -gt 0 ] || { echo "estratti: nessuno, resta la voce"; break; }
  MUSICA_GIU="$G" python3 tutorial/audio.py "$W/copione-veri.json" frasi-veri "${MUSICA_DIR:-video/musica}" mix-veri || break
  python3 tutorial/controllo_mix.py mix-veri || { echo "estratti: il mix non passa il controllo, resta la voce"; break; }
  node lungo/estratti.js verifica mix-veri frasi-veri "$W/si.json" "$W/no.json" || { echo "estratti: giro $giro, si riprova senza quelli segnati"; continue; }
  if [ "${SENZA_WHISPER:-}" != 1 ]; then
    # parole vere rilette nel mix: un estratto che non si capisce esce; una frase della voce che prima passava e adesso no fa cadere tutti
    MUSICA_GIU="$G" python tutorial/sotto_musica.py "$W/copione-veri.json" mix-veri || break
    male=$(cat mix-veri/giu.txt mix-veri/voce.txt | tr ',\n' '  ')
    if [ -n "${male// /}" ]; then
      node -e "const fs=require('fs'),[si,no,...m]=process.argv.slice(1),s=JSON.parse(fs.readFileSync(si)),n=JSON.parse(fs.readFileSync(no)),b=new Set(m.join(' ').split(/ +/).filter(Boolean).map(Number)),x=s.filter(e=>b.has(e.n));(x.length?x:s).forEach(e=>{n[e.id]=x.length?'parole non chiare con la musica':'una frase vicina non passa piu'});fs.writeFileSync(no,JSON.stringify(n))" "$W/si.json" "$W/no.json" "$male" || break
      echo "estratti: giro $giro, frasi non chiare $male"; continue
    fi
  fi
  bene=1; break
done
cp "$W/no.json" mix/veri-no.json
[ "$bene" = 1 ] || exit 0
rm -f mix-veri/letto.wav mix-veri/brano.wav mix-veri/giu.txt mix-veri/voce.txt mix-veri/lette.json mix-veri/sopra.txt
mkdir -p mix-veri/frasi && cp frasi-veri/f-*.wav mix-veri/frasi/ && rm -rf mix/veri && mv mix-veri mix/veri
echo "estratti nel mix: $(node -p "require('./mix/veri/tempi.json').veri.map(x=>x.id+' alla frase '+x.n).join(', ')")"
