#!/usr/bin/env bash
# Librerie della voce dei video lunghi (24/12): le stesse nel job della voce e nella riparazione del job audio (frasi da rifare e
# giunture), cosi le due prese escono dallo stesso modello. Prima era scritto nel solo job della voce: copiato qui senza cambiare nulla.
# Serve il campione tenuto da parte gia aperto in /tmp/tenuto.flac (lo cancella se un controllo non passa).
set -e
L=$(df --output=avail -BG / | tail -1 | tr -dc 0-9); if [ "$L" -lt 15 ]; then sudo rm -rf /usr/share/dotnet /usr/local/lib/android; fi
pip install -q --no-cache-dir torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cpu
pip install -q --no-cache-dir chatterbox-tts==0.1.7 faster-whisper==1.1.1 av==18.1.1
# somiglianza (23/12, schema di prova-montaggio): speechbrain senza dipendenze nuove, ECAPA a revisione e sha256 fissati
pip install -q --no-cache-dir --no-deps speechbrain==1.0.3 hyperpyyaml==1.2.2 ruamel.yaml==0.18.6 ruamel.yaml.clib==0.2.12 sentencepiece==0.2.0
mkdir -p /tmp/ecapa-src; cd /tmp/ecapa-src; H=https://huggingface.co/speechbrain/spkrec-ecapa-voxceleb/resolve/0f99f2d0ebe89ac095bcc5903c4dd8f72b367286
for f in hyperparams.yaml embedding_model.ckpt mean_var_norm_emb.ckpt classifier.ckpt label_encoder.txt; do curl -fsSL --retry 2 -o $f $H/$f; done
echo "6f78854fa04ba59e761437b76a2575d3aba5e5016de3e9b69f0c9a5077fb1a41  hyperparams.yaml
0575cb64845e6b9a10db9bcb74d5ac32b326b8dc90352671d345e2ee3d0126a2  embedding_model.ckpt
cd70225b05b37be64fc5a95e24395d804231d43f74b2e1e5a513db7b69b34c33  mean_var_norm_emb.ckpt
fd9e3634fe68bd0a427c95e354c0c677374f62b3f434e45b78599950d860d535  classifier.ckpt
e13c3a167bb4112685670ee896d20e2b565af16b3a4ceeaa8689fa4d22adb8b9  label_encoder.txt" | sed 's/^ *//' | sha256sum -c --quiet || { rm -rf /tmp/ecapa-src /tmp/tenuto.flac; exit 1; }
sed -i 's#^pretrained_path: .*#pretrained_path: /tmp/ecapa-src#' hyperparams.yaml
python -c "import speechbrain.inference.speaker" || { rm -rf /tmp/ecapa-src /tmp/tenuto.flac; exit 1; }
# versioni nel log (24/12, chieste da audit: pip -q le nasconde)
python -c "import importlib.metadata as m; v = lambda p: m.version(p) if p in {d.metadata['Name'].lower() for d in m.distributions()} else 'assente'; print('librerie della voce:', ', '.join(p + ' ' + v(p) for p in ('numpy', 'librosa', 'torch', 'torchaudio', 'chatterbox-tts', 'faster-whisper', 'ctranslate2', 'speechbrain', 'transformers')))"
