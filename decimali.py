"""Tratto peggiore senza arrotondamento, sugli stessi file gia misurati (pezzo 44-46). Stessa rete e stesso centro di timbri.py. Nel log solo numeri."""
import glob, numpy as np, librosa, torch, json
from speechbrain.inference.speaker import EncoderClassifier
ec = EncoderClassifier.from_hparams(source='/tmp/ecapa-src', savedir='/tmp/ecapa', run_opts={'device': 'cpu'}); u = lambda a: a / np.linalg.norm(a)
emb = lambda x: u(ec.encode_batch(torch.tensor(x).unsqueeze(0)).squeeze().detach().numpy()); w16 = lambda f: librosa.load(f, sr=16000, mono=True)[0]
U = u(np.mean([emb(w16(f'/tmp/mat/{q}.ogg')) for q in ('u1', 'u2', 'u3')], axis=0))
Q = glob.glob('/tmp/q/**/timbri.json', recursive=True); V = json.load(open(Q[0])) if Q else {}
for f in sorted(glob.glob('/tmp/q/**/gen/*.wav', recursive=True)):
    n = f.rsplit('/', 1)[1][:-4]
    if not n.endswith('-513') and not n.endswith('-512') and not n.endswith('-514'): continue
    x = w16(f); t = [float(emb(x[i:i + 80000]) @ U) for i in range(0, max(1, len(x) - 79999), 40000)]
    print('DECIMALI', n, 's', round(len(x) / 16000, 2), 'intero', f'{float(emb(x) @ U):.6f}', 'tratti', ' '.join(f'{v:.6f}' for v in t), 'minimo', f'{min(t):.6f}', 'mediana', f'{np.median(t):.6f}', 'prima', V.get(n, {}).get('t5'), flush=True)
