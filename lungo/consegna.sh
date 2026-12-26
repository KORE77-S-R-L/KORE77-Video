#!/bin/bash
# Consegna cifrata del video finito (25/12, Orchestratore): repository pubblico, la voce di Dino non esce mai leggibile.
# Vale solo se c e lungo/consegna.pub (chiave pubblica usa e getta; la privata sta fuori da ogni repository). La cartella data va in un
# tar cifrato con una chiave a caso, e la chiave con quella pubblica. In chiaro resta parti.json: byte e sha256 del video.
#   bash lungo/consegna.sh <cartella con video.mp4> <uscita>        bash lungo/consegna.sh --prova
set -euo pipefail
cifra() {   # cartella, uscita, chiave pubblica
  local k; k=$(mktemp); chmod 600 "$k"; mkdir -p "$2"
  printf '{"cifrato": true, "byte": %s, "sha256": "%s"}\n' "$(stat -c %s "$1/video.mp4")" "$(sha256sum < "$1/video.mp4" | cut -d' ' -f1)" > "$2/parti.json"
  openssl rand -hex 32 > "$k"
  tar -C "$1" -cf - . | openssl enc -aes-256-cbc -pbkdf2 -md sha256 -pass "file:$k" -out "$2/consegna.enc"
  openssl pkeyutl -encrypt -pubin -inkey "$3" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in "$k" -out "$2/chiave.enc"
  rm -f "$k"; rm -rf "$1"
  # nell uscita solo questi tre file, e il tar cifrato non e un archivio leggibile
  test "$(ls "$2" | tr '\n' ' ')" = 'chiave.enc consegna.enc parti.json '
  if tar -tf "$2/consegna.enc" > /dev/null 2>&1; then echo 'consegna leggibile senza chiave'; exit 1; fi
}
if [ "${1:-}" = --prova ]; then
  d=$(mktemp -d); trap 'rm -rf "$d"' EXIT; mkdir "$d/v"; head -c 300000 /dev/urandom > "$d/v/video.mp4"; echo prova > "$d/v/nota.txt"; s=$(sha256sum < "$d/v/video.mp4")
  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$d/k.pem" 2> /dev/null; openssl pkey -in "$d/k.pem" -pubout -out "$d/p.pem"
  cifra "$d/v" "$d/u" "$d/p.pem"; test ! -e "$d/v"
  openssl pkeyutl -decrypt -inkey "$d/k.pem" -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 -in "$d/u/chiave.enc" -out "$d/k"
  mkdir "$d/a"; openssl enc -d -aes-256-cbc -pbkdf2 -md sha256 -pass "file:$d/k" -in "$d/u/consegna.enc" | tar -C "$d/a" -xf -
  test "$(sha256sum < "$d/a/video.mp4")" = "$s"; grep -q "${s%% *}" "$d/u/parti.json"; echo 'prova della consegna cifrata: ok'
else cifra "$1" "$2" "$(dirname "$0")/consegna.pub"; fi
