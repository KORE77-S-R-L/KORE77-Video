#!/bin/bash
# versione reel
read -r id dur seme <<< "$(grep "^$2 " prova/elenco.txt)"
t0=$(date +%s); o=out/$2-$1
SEME=$seme timeout 900 node prova/$1/suono.js nero-$dur.mp4 prova/$2.json $o.mp4 > $o.txt 2>&1
echo "$2 $1 esito $? in $(( $(date +%s) - t0 )) s" >> $o.txt
