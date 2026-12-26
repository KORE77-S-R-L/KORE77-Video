#!/bin/bash
# reel config freq: suono di prova sui tempi di un reel, con immagine nera
read -r id dur seme <<< "$(grep "^$1 " prova/elenco.txt)"
t0=$(date +%s); o=out/$1-$2; [ "$2" = base ] || export FREQ=$3 Q=0.7
SEME=$seme DIARIO=$o.jsonl timeout 1500 node prova/suono.js nero-$dur.mp4 prova/${1:0:1}.json $o.mp4 > $o.txt 2>&1
echo "$1 $2 esito $? in $(( $(date +%s) - t0 )) s" >> $o.txt
