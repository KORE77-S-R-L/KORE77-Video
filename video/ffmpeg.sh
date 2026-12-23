#!/usr/bin/env bash
# ffmpeg (e font) per i workflow dei video e della taratura (2026-12-23). Prima apt, come sempre: stesso ffmpeg 6.1 e stessi font di
# Ubuntu, zero differenze nei video. Se apt non risponde (mirror appesi l 11/12 e il 22/12), riserva: ffmpeg statico fissato per
# versione e sha256 (BtbN n8.1.4, stesso fotogramma e -14 LUFS di apt nella prova del 23/12), dalla cache di actions/cache o da
# GitHub, e i font del repository (video/font, gli stessi file dei pacchetti fonts-montserrat 7.222-2 e fonts-inter 4.0+ds-1).
#   bash video/ffmpeg.sh prepara          riempie la cache della riserva se manca (non ferma mai il job)
#   bash video/ffmpeg.sh installa [font]  apt, poi la riserva; esce con errore solo se mancano tutte e due
#   bash video/ffmpeg.sh riserva [font]   solo la riserva (prove)
set -u
FF_URL=https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-12-22-12-44/ffmpeg-n8.1.4-43-gfc652537fd-linux64-gpl-8.1.tar.xz
FF_SHA=60021d65d7633b1912f05c88b17705116999c89999aa33d8ca7198b043548741
# sha256 dei binari estratti: controllati sempre, anche quando arrivano dalla cache (revisione del 23/12); si aggiornano solo insieme a FF_URL e FF_SHA
FF_BIN_SHA="23c46c29f56463a1178fa63d808bd9bece34f53e7f2822bbe0cc333d796e9de9  bin/ffmpeg
b9036f2c5cd174e49d7d01d922b79fb9f0355b40eb3ed43470cec6c819675b33  bin/ffprobe"
FF_DIR="$HOME/ffmpeg-statico"
QUI="$(cd "$(dirname "$0")" && pwd)"

binari_ok() {
  [ -x "$FF_DIR/bin/ffmpeg" ] && [ -x "$FF_DIR/bin/ffprobe" ] && (cd "$FF_DIR" && echo "$FF_BIN_SHA" | sha256sum -c --quiet > /dev/null 2>&1)
}

statico() {
  if ! binari_ok; then
    [ -e "$FF_DIR" ] && echo "riserva: binari in cache diversi o incompleti, li riscarico"
    rm -rf "$FF_DIR" /tmp/ff.tar.xz
    curl -fsSL --retry 3 --max-time 180 -o /tmp/ff.tar.xz "$FF_URL" || { echo "riserva: download non riuscito"; return 1; }
    echo "$FF_SHA  /tmp/ff.tar.xz" | sha256sum -c --quiet || { echo "riserva: sha256 diverso"; rm -f /tmp/ff.tar.xz; return 1; }
    mkdir -p "$FF_DIR" && tar -xf /tmp/ff.tar.xz -C "$FF_DIR" --strip-components=1; rm -f /tmp/ff.tar.xz
  fi
  binari_ok || { echo "riserva: sha256 dei binari diverso"; rm -rf "$FF_DIR"; return 1; }
  "$FF_DIR/bin/ffmpeg" -version > /dev/null
}

riserva() {
  statico || { echo "ne apt ne la riserva: ffmpeg non disponibile"; exit 1; }
  [ -n "${GITHUB_PATH:-}" ] && echo "$FF_DIR/bin" >> "$GITHUB_PATH"
  export PATH="$FF_DIR/bin:$PATH"
  if [ "${1:-}" = font ]; then
    command -v fc-cache > /dev/null || { echo "riserva: fontconfig mancante"; exit 1; }
    mkdir -p "$HOME/.local/share/fonts" && cp "$QUI"/font/*.otf "$HOME/.local/share/fonts/" && fc-cache -f > /dev/null
  fi
  echo "ffmpeg di riserva: $(ffmpeg -version | head -1 | cut -c1-40)"
}

case "${1:-}" in
  prepara) statico || echo "riserva non pronta (il job continua con apt)"; exit 0 ;;
  riserva) riserva "${2:-}" ;;
  installa)
    P="ffmpeg"; [ "${2:-}" = font ] && P="ffmpeg fonts-montserrat fonts-inter fontconfig"
    APT="-o Acquire::Retries=2 -o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20"
    sudo rm -f /etc/apt/sources.list.d/microsoft-prod.list /etc/apt/sources.list.d/microsoft-prod.sources   # il 2026-12-11 un 403 ha fermato apt
    for i in 1 2; do
      if timeout 60 sudo apt-get update -qq $APT && timeout 120 sudo apt-get install -y -qq --no-install-recommends $APT $P > /dev/null; then
        echo "ffmpeg da apt: $(ffmpeg -version | head -1 | cut -c1-40)"; exit 0
      fi
      echo "apt non ha risposto (tentativo $i)"; sleep 5
    done
    riserva "${2:-}" ;;
  *) echo "uso: ffmpeg.sh prepara | installa [font] | riserva [font]"; exit 2 ;;
esac
