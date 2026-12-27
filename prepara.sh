#!/usr/bin/env bash
# Materiale della prova dai segreti temporanei NV_01.. (tar cifrato con la chiave propria NV_CHIAVE), in /tmp/mat.
set -euo pipefail; umask 077; mkdir -p /tmp/mat; : > /tmp/m.b64
for i in $(seq -w 1 "$NV_N"); do v="NV_$i"; printf '%s' "${!v}" >> /tmp/m.b64; done
base64 -d /tmp/m.b64 > /tmp/m.enc; echo "$NV_SHA  /tmp/m.enc" | sha256sum -c --quiet
printf '%s\r\n' "$NV_CHIAVE" > /tmp/cvk; openssl enc -d -aes-256-cbc -pbkdf2 -md sha256 -pass file:/tmp/cvk -in /tmp/m.enc | tar x -C /tmp/mat; rm -f /tmp/cvk /tmp/m.b64 /tmp/m.enc
ls /tmp/mat | wc -l
