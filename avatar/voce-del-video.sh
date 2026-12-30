#!/bin/bash
# Una frase della voce di un video, dalle prese cifrate di un altro run (artefatto frasi-pronte di video-lungo.yml). Chiave in CV, mai sulla riga di comando.
#   CV=... bash avatar/voce-del-video.sh <cartella dell artefatto> <frase, da 1> <uscita.wav>
set -euo pipefail
no() { printf 'codice=ingresso\nmotivo=%s\n' "$1" >> "${GITHUB_OUTPUT:-/dev/null}"; echo "FERMO: $1"; exit 1; }
[[ "$2" =~ ^[1-9][0-9]{0,2}$ ]] || no 'Numero di frase non valido.'
ls "$1"/voce-*.enc > /dev/null 2>&1 || no 'La voce di quel video non è più disponibile: va rifatta.'
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; (umask 077; printf '%s' "$CV" > "$W/k"); unset CV; mkdir "$W/f"
A=$(cd "$1" && pwd); cd "$W"; for f in "$A"/voce-*.enc; do openssl enc -d -aes-256-cbc -pbkdf2 -md sha256 -pass file:k -in "$f" 2> /dev/null | tar -C "$W/f" -xf - 2> /dev/null || no 'La voce di quel video non si apre.'; done
cd "$OLDPWD"; F=$(find "$W/f" -name "f-$(($2 - 1)).wav" -type f | head -1); [ -s "$F" ] || no "In quel video la frase $2 non c'è."
cp "$F" "$3"; echo "voce del video: frase $2 aperta"
