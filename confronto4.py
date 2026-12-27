"""Diagnosi del giro vero 52109577787: le 13 prese grezze rilette con medium e large-v3. Nel log solo le parole diverse."""
import difflib, glob, json, os, re, sys
sys.path.insert(0, 'video'); import voce as V, voce4 as V4
from faster_whisper import WhisperModel
os.makedirs('/tmp/r/gen', exist_ok=True); os.makedirs('/tmp/fin', exist_ok=True)
F = json.load(open('m42/frasi.json')); G = [' '.join(F[str(z)] for z in g) for g in ((51, 52, 53), (54, 55))]
fs = sorted(glob.glob('/tmp/q/r/gen/v4-reel-*-a.wav'), key=lambda f: int(re.findall(r'\d+', os.path.basename(f))[1])); print('prese', len(fs), flush=True); out = []
M = {n: WhisperModel(n, device='cpu', compute_type='int8') for n in ('medium', 'large-v3')}
for i, f in enumerate(fs):
    t = G[i % 2]; r = {'presa': i + 1, 'pezzo': i % 2 + 1}
    for n, m in M.items():
        s = ' '.join(x.text.strip() for x in m.transcribe(f, language='it', beam_size=5)[0]); a, b = V4._pulito(t).split(), V4._pulito(s).split()
        r[n] = {'ok': V4.uguale(V, t, s), 'voto': round(V.voto(t, s), 3), 'diverse': [(' '.join(a[p:q]), ' '.join(b[u:v])) for k, p, q, u, v in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if k != 'equal']}
    out.append(r); print('LETTA', json.dumps(r, ensure_ascii=False), flush=True)
json.dump(out, open('/tmp/fin/letture.json', 'w'))
