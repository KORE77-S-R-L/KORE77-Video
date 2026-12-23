"""
Somiglianza con la voce vera di Dino (23/12), calcolata come in misura_tutorial.py: ECAPA (speechbrain) sulle registrazioni
tenute da parte (/tmp/tenuto.flac, aperto prima di pip e mai usato come riferimento della voce), coppie di frasi rifinite come le
sintetiche, media normalizzata; la somiglianza di una presa e il coseno con quella media. Serve a scegliere, fra piu prese della
stessa frase, quella che somiglia di piu (soglia per frase 0,48 come nei reel).
"""
import os, sys
import numpy as np, soundfile as sf, librosa, torch
sys.path.insert(0, 'video'); import voce as V
SR = 16000
_M, _ec = None, None


def wav16(p): y, _ = librosa.load(p, sr=SR, mono=True); return y


def _modello():
    global _M, _ec
    if _M is not None: return
    assert os.path.exists('/tmp/tenuto.flac'), 'campione tenuto non aperto'
    from speechbrain.inference.speaker import EncoderClassifier
    _ec = EncoderClassifier.from_hparams(source='/tmp/ecapa-src', savedir='/tmp/ecapa', run_opts={'device': 'cpu'})
    y = wav16('/tmp/tenuto.flac'); seg = []
    for a, b in librosa.effects.split(y, top_db=35):
        if seg and (a - seg[-1][1]) / SR < 0.6: seg[-1][1] = b
        else: seg.append([a, b])
    ten = []
    for i, (a, b) in enumerate([s for s in seg if (s[1] - s[0]) / SR >= 0.8]):
        sf.write('/tmp/st.wav', y[a:b], SR); V.rifinisci('/tmp/st.wav', f'/tmp/st{i}.wav'); ten.append(wav16(f'/tmp/st{i}.wav')); os.remove(f'/tmp/st{i}.wav')
    os.remove('/tmp/st.wav')
    coppie = [np.concatenate([ten[i], np.zeros(int(0.15 * SR), np.float32), ten[i + 1]]) for i in range(0, len(ten) - 1, 2)]
    _M = np.mean([_emb(p) for p in coppie], axis=0); _M /= np.linalg.norm(_M)
    os.remove('/tmp/tenuto.flac')   # il campione vero in chiaro non serve piu: via appena la media e calcolata (audit, 23/12)


def _emb(x):
    v = _ec.encode_batch(torch.tensor(x).unsqueeze(0)).squeeze().detach().numpy(); return v / np.linalg.norm(v)


def somiglianza(f):
    _modello(); return float(np.dot(_emb(wav16(f)), _M))
