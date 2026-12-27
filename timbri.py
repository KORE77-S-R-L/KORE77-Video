"""Timbro della frase singola contro la voce scelta, con il controllo contrario su voci di altre persone. Stessa ECAPA delle altre misure. Nel log solo numeri."""
import glob, json, os, subprocess, sys, numpy as np, librosa, torch
sys.path.insert(0, 'video'); import voce as V
from speechbrain.inference.speaker import EncoderClassifier
ec = EncoderClassifier.from_hparams(source='/tmp/ecapa-src', savedir='/tmp/ecapa', run_opts={'device': 'cpu'}); u = lambda a: a / np.linalg.norm(a)
emb = lambda x: u(ec.encode_batch(torch.tensor(x).unsqueeze(0)).squeeze().detach().numpy()); w16 = lambda f: librosa.load(f, sr=16000, mono=True)[0]
U = u(np.mean([emb(w16(f'/tmp/mat/{q}.ogg')) for q in ('u1', 'u2', 'u3')], axis=0)); W = emb(w16('/tmp/mat/w1.ogg')[:161600])
subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', '/tmp/mat/tenuto.ogg', '-ar', '48000', '-ac', '1', '/tmp/ten48.flac'], check=True); somi = V.prepara_somiglianza('/tmp/ten48.flac')
def mis(f, x): return dict(s=round(len(x) / 16000, 2), rif=round(float(emb(x) @ U), 3), rif4=round(float(emb(x) @ W), 3), t5=[round(float(emb(x[i:i + 80000]) @ U), 3) for i in range(0, max(1, len(x) - 79999), 40000)], vera=somi(f) if f else None)
import soundfile as sf
R = {}
for f in sorted(glob.glob('/tmp/altre/*.wav')):   # per ogni lettore un pezzo da 11 s e tre tratti lunghi come una frase, rifiniti come le nostre prese
    n = os.path.basename(f)[:-4]; V.rifinisci(f, '/tmp/y.wav'); x = w16('/tmp/y.wav')
    for nome, a, b in (('pezzo', 0, 11), ('f1', 11, 14), ('f2', 14, 18.5), ('f3', 18.5, 23.5)):
        y = x[int(a * 16000):int(b * 16000)]; sf.write('/tmp/y2.wav', y, 16000); R[f'altra{n}-{nome}'] = mis('/tmp/y2.wav', y)
        if nome == 'pezzo': h = librosa.yin(y, fmin=70, fmax=300, sr=16000); R[f'altra{n}-pezzo']['f0'] = round(float(np.median(h)))
for f in sorted(glob.glob('/tmp/mat/old_*.ogg')): subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', f, '-ar', '48000', '-ac', '1', '/tmp/y.wav'], check=True); R[os.path.basename(f)[:-4]] = mis('/tmp/y.wav', w16('/tmp/y.wav'))
for f in sorted(glob.glob('/tmp/r/gen/*.wav')): R[os.path.basename(f)[:-4]] = mis(f, w16(f))
json.dump(R, open('/tmp/fin/timbri.json', 'w')); print('TIMBRI', len(R), flush=True)
for k, v in R.items():
    if k.startswith('altra'): print(k, json.dumps(v), flush=True)
