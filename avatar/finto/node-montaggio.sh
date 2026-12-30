#!/bin/bash
# Solo per le prove: "node" del passo Montaggio. Vero per -p, -e e "nel-video.js togli"; il resto segna la chiamata e fallisce dove dice GUASTO.
case "$1 $2" in -p*|-e*) exec "$VERO" "$@";; *"nel-video.js togli") shift; exec "$VERO" "$NELVIDEO" "$@";; esac
A=$("$VERO" -p "(require('./tempi.json').avatar||[]).length"); echo "$(basename "$1") $2 avatar=$A" >> chiamate.txt
case "$1" in *montaggio.js) mkdir -p "${@: -1}" prog; touch prog/capitoli.json prog/capitoli.txt prog/sottotitoli.srt;; esac
case "$GUASTO:$A:$1 $2" in labbra:1:*"nel-video.js immagini") exit 1;; resa:1:*palco.js*|sempre:*palco.js*) mkdir -p ko; echo fermo > ko/montaggio.txt; exit 1;; esac
exit 0
