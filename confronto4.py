"""Prova del commit della voce 4. 1) genera() vecchia e nuova con strumenti finti: stessi file. 2) su prese vere gia misurate: montaggio, ritmo, enfasi, timbro
uguali alla ricetta. 3) pacchetto del riferimento. 4) se GENERA=1 un reel vero di 5 frasi con pezzi() e i 18 minuti di oggi. Nel log solo numeri."""
import glob, hashlib, importlib.util, json, os, re, shutil, subprocess, sys, time, zipfile
sys.path.insert(0, 'video'); import numpy as np, torch, voce as V, voce4 as V4
O = '/tmp/r/gen'; os.makedirs(O, exist_ok=True); os.makedirs('/tmp/fin', exist_ok=True); esito = {}
sp = importlib.util.spec_from_file_location('voce_prima', 'voce_prima.py'); P = importlib.util.module_from_spec(sp); sp.loader.exec_module(P)
class FM:
    sr = 24000
    def __init__(s): s.n = 0
    def generate(s, t, **k): s.n += 1; g = torch.Generator().manual_seed(s.n); a = torch.arange(48000) / 24000; return (torch.sin(2 * np.pi * (120 + s.n) * a) * .3 + torch.randn(48000, generator=g) * 1e-3).unsqueeze(0)
class FW:
    def __init__(s, T): s.T = T; s.i = 0
    def transcribe(s, f, **k):
        from types import SimpleNamespace as N
        t = s.T[0]; return iter([N(text=t, words=[N(word=w, start=.1 + .1 * i, end=.19 + .1 * i, probability=1) for i, w in enumerate(t.split())])]), None
def giro(M):
    sha = []; M.REEL[0] = True; M.AVVIO[0] = time.monotonic(); M.SIM['f'] = lambda f: .6
    for j, t in enumerate(['Una frase di prova.', 'Altra frase, un poco diversa.']):
        for c in M.genera(FM(), FW([t]), [t], 'reel' if j == 0 else 'tt'): sha.append(hashlib.sha256(open(c, 'rb').read()).hexdigest())
    return sha, json.dumps(M.FRASI, sort_keys=True)
a, b = giro(P), giro(V); assert a == b and V.VOCE4 == [None], 'spenta non e uguale a prima'; print('SPENTA: genera vecchia e nuova, stessi', len(a[0]), 'file e stesso esito', flush=True); V.SIM['f'] = None; V.FRASI.clear(); V.REEL[0] = False
# centro del timbro e pacchetto
from speechbrain.inference.speaker import EncoderClassifier
import librosa; ec = EncoderClassifier.from_hparams(source='/tmp/ecapa-src', savedir='/tmp/ecapa', run_opts={'device': 'cpu'}); u = lambda a: a / np.linalg.norm(a)
emb = lambda x: u(ec.encode_batch(torch.tensor(x).unsqueeze(0)).squeeze().detach().numpy()); w16 = lambda f: librosa.load(f, sr=16000, mono=True)[0]
U = u(np.mean([emb(w16(f'/tmp/mat/{q}.ogg')) for q in ('u1', 'u2', 'u3')], axis=0)); D = '/tmp/voce4'; os.makedirs(D, exist_ok=True); json.dump([round(float(v), 7) for v in U], open(D + '/centro.json', 'w'))
subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', '/tmp/mat/w1w.wav', '-c:a', 'flac', D + '/rif.flac'], check=True)
x1, x2 = V4._leggi('/tmp/mat/w1w.wav', 24000), V4._leggi(D + '/rif.flac', 24000); assert np.array_equal(x1, x2), 'riferimento cambiato'
with zipfile.ZipFile('/tmp/fin/voce4.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for n in ('rif.flac', 'centro.json'): z.write(D + '/' + n, n)
print('PACCHETTO', os.path.getsize('/tmp/fin/voce4.zip'), 'byte, riferimento identico', flush=True)
# ricetta: prese vere, montaggio di prima (node) e nuovo (python)
v = V4.Voce4(V, D + '/rif.flac', D + '/centro.json'); from faster_whisper import WhisperModel; wm = WhisperModel('medium', device='cpu', compute_type='int8')
subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', '/tmp/mat/tenuto.ogg', '-ar', '48000', '-ac', '1', '/tmp/ten48.flac'], check=True); V.SIM['f'] = V.prepara_somiglianza('/tmp/ten48.flac')
MIS = {(r['cond'], r['pezzo'], r['presa']): r for r in json.load(open('/tmp/q/fin/misure.json')) if 'cond' in r}; R = []
for k in [(1, 1, 1), (1, 1, 2), (1, 3, 1), (1, 4, 2)]:
    f = '/tmp/q/r/gen/%d-%d-%d.wav' % k; q = MIS[k]; V.rifinisci(f, '/tmp/ra.wav'); W, _ = v.leggi(wm, '/tmp/ra.wav'); s = V4.ritmo(W); vel = min(1.12, max(.9, 7.2 / s))
    json.dump({'0': [f]}, open('/tmp/qq.json', 'w')); subprocess.run(['node', 'm42/monta-fin.js', '/tmp/qq.json', '/tmp/mj', 'lento', f'{vel:.3f}'], check=True, stdout=subprocess.DEVNULL); V4.monta_pezzo(V, f, '/tmp/mp.wav', vel)
    A, B = V4._leggi('/tmp/mj/p01.wav'), V4._leggi('/tmp/mp.wav'); n = min(len(A), len(B)); r = dict(k=k, ritmo=round(s, 2), ritmo_prima=q['sillabe_s'], enf=V4.enfasi(w16('/tmp/ra.wav'), W), enf_prima=q['spicco_st'], durata=(round(len(A) / 48000, 3), round(len(B) / 48000, 3)),
        uguali=round(float(np.corrcoef(A[:n], B[:n])[0, 1]), 5), timbro=[[round(t, 3) for t in v.timbri(w16(g))] for g in ('/tmp/mj/p01.wav', '/tmp/mp.wav')], vera=[round(V.SIM['f'](g), 3) for g in ('/tmp/mj/p01.wav', '/tmp/mp.wav')])
    R.append(r); print('RICETTA', json.dumps(r), flush=True)
esito['ricetta'] = R
if os.environ.get('GENERA') == '1':
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS; F = json.load(open('m42/frasi.json')); T = [F[str(z)] for z in range(51, 56)]; torch.set_num_threads(os.cpu_count())
    m = ChatterboxMultilingualTTS.from_pretrained(device='cpu'); V4.dividi = lambda t: [[0, 1, 2], [3, 4]]; V.REEL[0] = True; V.VOCE4[0] = v; V.AVVIO[0] = time.monotonic()
    try: c = V.genera(m, wm, T, 'reel'); [shutil.copyfile(f, f'{O}/reel-{i}.wav') for i, f in enumerate(c)]; print('REEL durate', [round(V.durata(f), 2) for f in c], flush=True)
    except V.Paracadute as e: print('REEL paracadute:', e, flush=True)
    esito['reel'] = {n: [[{k: x for k, x in r.items()} for r in p] for p in t['prese']] for n, t in v.tenute.items()}; esito['pezzi'] = v.pezzi_fatti
    for f in glob.glob('/tmp/v4-reel-*.wav'): shutil.copyfile(f, O + '/' + os.path.basename(f))
json.dump(esito, open('/tmp/fin/esito4.json', 'w'), default=str)
