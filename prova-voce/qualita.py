# Prima misura del criterio 5 (23/12): naturalezza (UTMOS, DNSMOS), somiglianza (ECAPA), giunture. Nel log solo numeri riassuntivi.
import sys, os, glob, json, hashlib, subprocess, itertools
import numpy as np, soundfile as sf, librosa, torch
sys.path.insert(0, 'video'); import voce as V
SR = 16000
def wav16(p): y, _ = librosa.load(p, sr=SR, mono=True); return y
def sha(p): return hashlib.sha256(open(p, 'rb').read()).hexdigest()
# riferimento vero
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', sys.argv[1], '-af', V.PULIZIA, '/tmp/rif.wav'], check=True)
vero = wav16('/tmp/rif.wav')
pezzi, cur = [], []
for a, b in librosa.effects.split(vero, top_db=35):
    cur.append(vero[a:b])
    if sum(len(x) for x in cur) >= 4 * SR: pezzi.append(np.concatenate(cur)); cur = []
if cur and sum(len(x) for x in cur) >= 2 * SR: pezzi.append(np.concatenate(cur))
print(f'campione {len(vero) / SR:.1f}s, pezzi {len(pezzi)} da {[round(len(p) / SR, 1) for p in pezzi]}', flush=True)
# frasi sintetiche come in produzione (genera: 3 tentativi, pulizia, taglio dei silenzi, loudnorm -16)
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
from faster_whisper import WhisperModel
m = ChatterboxMultilingualTTS.from_pretrained(device='cpu'); wm = WhisperModel('medium', device='cpu', compute_type='int8')
frasi = json.load(open('prova-voce/frasi.json'))
clip = []
for n, gruppo in enumerate((frasi[:5], frasi[5:10])):
    clip.append(V.genera(m, wm, gruppo, f'p{n + 1}'))
del m, wm
sint = [wav16(f) for g in clip for f in g]
# 1. naturalezza: UTMOS (SpeechMOS v1.2.0) e DNSMOS P.835 (DNS-Challenge 82f1b17)
utm = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True)
def u(y): return float(utm(torch.tensor(y).unsqueeze(0), SR).item())
for p in glob.glob(os.path.expanduser('~/.cache/torch/hub/checkpoints/*')): print('utmos pesi', os.path.basename(p), sha(p), flush=True)
sys.path.insert(0, '/tmp/dnsmos'); import dnsmos_local as D
cs = D.ComputeScore('/tmp/dnsmos/sig_bak_ovr.onnx', '/tmp/dnsmos/model_v8.onnx')
def d(y): sf.write('/tmp/d.wav', y, SR); r = cs('/tmp/d.wav', SR, False); return float(r['OVRL']), float(r['SIG']), float(r['BAK'])
# 2. somiglianza: ECAPA-TDNN di SpeechBrain
from speechbrain.inference.speaker import EncoderClassifier
ec = EncoderClassifier.from_hparams(source='speechbrain/spkrec-ecapa-voxceleb', savedir='/tmp/ecapa', run_opts={'device': 'cpu'})
for p in sorted(glob.glob('/tmp/ecapa/*')): print('ecapa', os.path.basename(p), sha(os.path.realpath(p)) if os.path.isfile(p) else '', flush=True)
def e(y): v = ec.encode_batch(torch.tensor(y).unsqueeze(0)).squeeze().detach().numpy(); return v / np.linalg.norm(v)
ev = [e(p) for p in pezzi]; etutto = e(vero)
def riass(nome, xs): xs = np.array(xs); print(f'{nome}: media {xs.mean():.3f} dev {xs.std():.3f} min {xs.min():.3f} max {xs.max():.3f} n {len(xs)}', flush=True)
riass('UTMOS vero (pezzi)', [u(p) for p in pezzi]); print(f'UTMOS vero (intero) {u(vero):.3f}')
riass('UTMOS sintetico (frasi)', [u(y) for y in sint])
dv = [d(p) for p in pezzi]; ds = [d(y) for y in sint]
riass('DNSMOS OVRL vero', [x[0] for x in dv]); riass('DNSMOS OVRL sintetico', [x[0] for x in ds])
riass('DNSMOS SIG vero', [x[1] for x in dv]); riass('DNSMOS SIG sintetico', [x[1] for x in ds])
riass('DNSMOS BAK vero', [x[2] for x in dv]); riass('DNSMOS BAK sintetico', [x[2] for x in ds])
vv = [float(np.dot(ev[i], np.mean([ev[j] for j in range(len(ev)) if j != i], axis=0) / np.linalg.norm(np.mean([ev[j] for j in range(len(ev)) if j != i], axis=0)))) for i in range(len(ev))]
riass('somiglianza vero contro resto del vero', vv)
riass('somiglianza vero coppie', [float(np.dot(ev[i], ev[j])) for i, j in itertools.combinations(range(len(ev)), 2)])
riass('somiglianza sintetico contro campione intero', [float(np.dot(e(y), etutto)) for y in sint])
# 3. giunture: traccia della sola voce come mixa (posa con le scene ogni 3 s circa), misure ai bordi
def db(x): return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)
def f0(x):
    f, v, _ = librosa.pyin(x, fmin=60, fmax=300, sr=SR); f = f[~np.isnan(f)]; return float(np.median(f)) if len(f) else None
for n, g in enumerate(clip):
    dur = [V.durata(f) for f in g]
    ini, extra, tempo = V.posa([0.4, 3, 6, 9, 12], dur, 15.8, 0.0) or ([0.4, 3, 6, 9, 12], 0, 1)
    ys = [wav16(f) for f in g]
    for i in range(len(g) - 1):
        a, b = ys[i], ys[i + 1]
        pausa = ini[i + 1] - ini[i] - dur[i]
        dl = db(b[:SR]) - db(a[-SR:])
        fa, fb = f0(a[-int(1.5 * SR):]), f0(b[:int(1.5 * SR)])
        st = 12 * np.log2(fb / fa) if fa and fb else float('nan')
        bordo = max(db(a[-160:]), db(b[:160]))
        print(f'reel {n + 1} giuntura {i + 1}: pausa {pausa:.2f}s volume {dl:+.1f}dB intonazione {st:+.1f}st bordo {bordo:.0f}dB', flush=True)
# giunture vere: frasi consecutive nel campione
seg = librosa.effects.split(vero, top_db=35)
for i in range(len(seg) - 1):
    a, b = vero[seg[i][0]:seg[i][1]], vero[seg[i + 1][0]:seg[i + 1][1]]
    if len(a) < SR or len(b) < SR: continue
    fa, fb = f0(a[-int(1.5 * SR):]), f0(b[:int(1.5 * SR)])
    st = 12 * np.log2(fb / fa) if fa and fb else float('nan')
    print(f'vero giuntura {i + 1}: pausa {(seg[i + 1][0] - seg[i][1]) / SR:.2f}s volume {db(b[:SR]) - db(a[-SR:]):+.1f}dB intonazione {st:+.1f}st', flush=True)
