"""Rilettura dell audio finito: tutto il film con medium e large-v3, piu il blocco 18-20. Nel log solo le parole diverse."""
import difflib, json, re
from concurrent.futures import ThreadPoolExecutor
F = json.load(open('/tmp/sl/frasi.json')); NUM = 'zero uno due tre quattro cinque sei sette otto nove dieci'.split()
def pul(s):
    s = re.sub(r'\b(10|\d)\b', lambda m: NUM[int(m[0])], s.lower().replace('’', "'")); return re.sub(r"[^a-zàèéìòù0-9]+", ' ', s).split()
A = [(w, f['n']) for f in F for w in pul(f['testo'])]
from faster_whisper import WhisperModel, decode_audio
X = decode_audio('/tmp/sl/mix.ogg', sampling_rate=16000); B = [f for f in F if 18 <= f['n'] <= 20]; XB = X[int((B[0]['a'] - .3) * 16000):int((B[-1]['b'] + .3) * 16000)]; print('secondi', round(len(X) / 16000, 1), round(len(XB) / 16000, 1), flush=True)
def dif(a, s, dove):
    b = pul(s); return [{'frase': (dove[min(p, len(dove) - 1)]), 'testo': ' '.join(a[p:q]), 'letto': ' '.join(b[u:v])} for k, p, q, u, v in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes() if k != 'equal']
def giro(n):
    m = WhisperModel(n, device='cpu', compute_type='int8', cpu_threads=2); r = {}
    for nome, f, P in (('blocco', XB, [x for x in A if 18 <= x[1] <= 20]), ('film', X, A)):
        s = ' '.join(x.text.strip() for x in m.transcribe(f, language='it', beam_size=5, condition_on_previous_text=False)[0]); d = dif([x[0] for x in P], s, [x[1] for x in P])
        print('LETTURA', n, nome, 'parole', len(P), 'diverse', len(d), json.dumps(d, ensure_ascii=False), flush=True)
with ThreadPoolExecutor(2) as e: list(e.map(giro, ('medium', 'large-v3')))
