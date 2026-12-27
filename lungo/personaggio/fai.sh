#!/usr/bin/env bash
# Personaggio disegnato (27/12): dai file del mix gia aperti ai filmati muti, tutto nello stesso job. Niente voce, volto o parole nel log.
#   PERSONAGGIO_VOLTO=<gzip e base64 della pagina> bash lungo/personaggio/fai.sh prepara    strumenti e modello, con la rete
#   bash lungo/personaggio/fai.sh gira <copione.json> <tempi.json> <cartella frasi> <uscita>   allineamento senza rete, poi i filmati
# Allineatore: Montreal Forced Aligner 3.4.5 (MIT), Kaldi (Apache 2.0), modello e dizionario italian_cv 2.0.0 (CC0). Misura del 27/12 su tre frasi
# segnate a mano: errore medio 16 ms, 90 per cento entro 35. Un errore qui toglie il personaggio, mai il video.
set -euo pipefail
QUI="$(cd "$(dirname "$0")" && pwd)"; M="${MODELLO_DIR:-/tmp/allinea}"; V=3.4.5
SHA_MODELLO=ccc441c9d431f573e0f1a6c2a16faa538d5b4c668d3e4f53df2eb6a19aef48e6
SHA_DIZIONARIO=d15d957f1163545282e03a6773fd101ca7e9d8ccb65de34fbdf69a025be19e5d
case "${1:-}" in
prepara)
  "$CONDA/bin/conda" create -y -q -n mfa -c conda-forge --override-channels "montreal-forced-aligner=$V" > /tmp/conda.log 2>&1 || { tail -2 /tmp/conda.log; exit 1; }
  mkdir -p "$M"; B=https://github.com/MontrealCorpusTools/mfa-models/releases/download
  curl -fsSL --retry 3 -o "$M/m.zip" "$B/acoustic-italian_cv-v2.0.0/italian_cv.zip"; curl -fsSL --retry 3 -o "$M/d.dict" "$B/dictionary-italian_cv-v2.0.0/italian_cv.dict"
  printf '%s  %s\n' "$SHA_MODELLO" "$M/m.zip" "$SHA_DIZIONARIO" "$M/d.dict" | sha256sum -c --quiet; echo "allineatore $V pronto" ;;
gira)
  COP="$2"; T="$3"; VOCE="$4"; ESCE="$5"; W="$(mktemp -d)"; chmod 700 "$W"; trap 'sudo rm -rf "$W"' EXIT
  Q="$(node "$QUI/frasi.js" "$COP" "$VOCE" "$W/mat")"; [ -n "$Q" ] || { echo "nessuna frase con il personaggio"; exit 1; }
  node "$QUI/pronunce.js" "$M/d.dict" "$W/mat" "$W/d.dict"; E="$CONDA/envs/mfa"; mkdir "$W/mfa"
  # rete spenta: la voce non puo uscire dal programma che la legge
  sudo env "PATH=$E/bin:$PATH" MFA_ROOT_DIR="$W/mfa" HOME="$W/mfa" timeout 300 unshare -n sh -c 'ip link set lo up; if curl -s -m 4 -o /dev/null https://github.com; then exit 9; fi; exec mfa align --clean --output_format json -j 2 "$1" "$2" "$3" "$4"' _ "$W/mat" "$W/d.dict" "$M/m.zip" "$W/out" > "$W/mfa.log" 2>&1 || { echo "allineamento non riuscito: $(grep -oE '[A-Za-z]+(Error|Exception)' "$W/mfa.log" | sort -u | head -3 | paste -sd' ' -)"; exit 1; }
  sudo chown -R "$(id -u)" "$W/out"; rm -rf "$W/mat"
  node "$QUI/suoni.js" "$W/out" "$T" "$Q" "$W/suoni.json"
  [ -n "${PERSONAGGIO_VOLTO:-}" ] || { echo "manca il segreto del volto"; exit 1; }
  (umask 077; printf %s "$PERSONAGGIO_VOLTO" > "$W/volto.b64"); unset PERSONAGGIO_VOLTO
  timeout 1200 node "$QUI/gira.js" "$W/volto.b64" "$COP" "$T" "$W/suoni.json" "$ESCE"
  node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1]+"/personaggio.json","utf8"));console.log(`personaggio: ${r.fatti.length} filmati, ${r.no.length} tratti senza`);process.exit(r.fatti.length?0:1)' "$ESCE" ;;
*) echo "uso: fai.sh prepara | gira copione tempi frasi uscita"; exit 2 ;;
esac
