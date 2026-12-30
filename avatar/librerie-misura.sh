#!/bin/bash
# Librerie (/tmp/mis) e modelli (/tmp/modelli) dei controlli, tutto a versione e impronta fisse, indirette comprese. Senza segreti.
set -euo pipefail
cd "$(dirname "$0")"
sudo apt-get -qq update && sudo apt-get -qq install -y libgl1 libegl1 libgles2 > /dev/null
python -m venv /tmp/mis; /tmp/mis/bin/pip install -q --no-cache-dir --require-hashes --no-deps --only-binary=:all: -r dipendenze-misura.txt
bash modelli.sh /tmp/modelli
