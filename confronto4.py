"""Le 13 prese grezze del giro vero 52109577787 rivalutate con le parole decise sul pezzo finito. Nel log solo numeri."""
import glob, json, os, re, subprocess, sys, time
sys.path.insert(0, 'video'); import numpy as np, torch, voce as V, voce4 as V4
O = '/tmp/r/gen'; os.makedirs(O, exist_ok=True); os.makedirs('/tmp/fin', exist_ok=True)
# centro del timbro e pacchetto
from speechbrain.inference.speaker import EncoderClassifier
import librosa; ec = EncoderClassifier.from_hparams(source='/tmp/ecapa-src', savedir='/tmp/ecapa', run_opts={'device': 'cpu'}); u = lambda a: a / np.linalg.norm(a)
emb = lambda x: u(ec.encode_batch(torch.tensor(x).unsqueeze(0)).squeeze().detach().numpy()); w16 = lambda f: librosa.load(f, sr=16000, mono=True)[0]
U = u(np.mean([emb(w16(f'/tmp/mat/{q}.ogg')) for q in ('u1', 'u2', 'u3')], axis=0)); D = '/tmp/voce4'; os.makedirs(D, exist_ok=True); json.dump([round(float(v), 7) for v in U], open(D + '/centro.json', 'w'))
subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', '/tmp/mat/w1w.wav', '-c:a', 'flac', D + '/rif.flac'], check=True)
x1, x2 = V4._leggi('/tmp/mat/w1w.wav', 24000), V4._leggi(D + '/rif.flac', 24000); assert np.array_equal(x1, x2), 'riferimento cambiato'
# ricetta: prese vere, montaggio di prima (node) e nuovo (python)
v = V4.Voce4(V, D + '/rif.flac', D + '/centro.json'); from faster_whisper import WhisperModel; wm = WhisperModel('medium', device='cpu', compute_type='int8')
subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', '/tmp/mat/tenuto.ogg', '-ar', '48000', '-ac', '1', '/tmp/ten48.flac'], check=True); V.SIM['f'] = V.prepara_somiglianza('/tmp/ten48.flac')
F = json.load(open('m42/frasi.json')); G = [[F[str(z)] for z in g] for g in ((51, 52, 53), (54, 55))]; out = []
for g in sorted(glob.glob('/tmp/q/r/gen/v4-reel-*-g.wav'), key=lambda f: int(re.findall(r'\d+', os.path.basename(f))[1])):
    k = int(re.findall(r'\d+', os.path.basename(g))[1]); a = time.monotonic(); r = v.valuta(wm, G[(k - 1) % 2], g, f'{O}/v{k}'); r.update(presa=k, pezzo=(k - 1) % 2 + 1, secondi=round(time.monotonic() - a)); out.append(r)
    print('VALUTATA', json.dumps({n: round(x, 3) if isinstance(x, float) else x for n, x in r.items() if n not in ('file', 'frasi', 'vera_min', 'scatto_max')}), flush=True)
json.dump(out, open('/tmp/fin/valutate.json', 'w'), default=str)
