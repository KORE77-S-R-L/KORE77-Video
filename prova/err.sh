#!/bin/bash
read -r id dur seme <<< "$(grep "^f " prova/elenco.txt)"
v=$1; [ "$v" = oggi ] && v=''
VAR=$v SEME=$seme timeout 900 node prova/errore/suono.js nero-$dur.mp4 prova/f.json out/err-$1.mp4 > out/err-$1.txt 2>&1
echo "$1 esito $?" >> out/err-$1.txt
