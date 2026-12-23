# Diagnosi di un tutorial gia montato (23/12 sera, dopo l ascolto di Dino): click frase per frase con finestre corte e parole
# del dizionario pronunciate in modo diverso da un occorrenza all altra. Legge mix/ (tempi.json, voce-sola.wav, audio.wav,
# frasi/f-*.wav) e il copione; nel log solo numeri, tempi e parole del copione (pubblico), mai l audio.
#   python tutorial/diagnosi.py tutorial/copione.json mix
import sys, os, json, re, difflib
import numpy as np, soundfile as sf, librosa
from scipy.signal import butter, sosfilt
from scipy.ndimage import median_filter
sys.path.insert(0, 'video'); import voce as V

cop_f, mix = sys.argv[1], sys.argv[2]
cop = json.load(open(cop_f, encoding='utf-8')); testi = [x for s in cop['scene'] for x in s.get('frasi', [])]
T = json.load(open(os.path.join(mix, 'tempi.json')))
def mmss(t): return f'{int(t // 60)}:{t % 60:04.1f}'
def leggi(p, sr=48000):
    x, s = sf.read(p, dtype='float32')
    if x.ndim > 1: x = x.mean(axis=1)
    return x if s == sr else librosa.resample(x, orig_sr=s, target_sr=sr)
HP = butter(4, 6000, 'hp', fs=48000, output='sos')
def click(x, w, med):
    """[(secondo, dB)]: picco sopra 6 kHz in blocchi di w campioni contro la mediana dei med blocchi vicini (come la misura)."""
    h = np.abs(sosfilt(HP, x)); n = len(h) // w
    P = h[:n * w].reshape(n, w).max(axis=1); Q = np.sqrt((h[:n * w].reshape(n, w) ** 2).mean(axis=1))
    loc = median_filter(Q, size=med, mode='nearest'); a = Q > 1e-4
    r = np.where(a, 20 * np.log10((P + 1e-9) / (loc + 1e-9)), -99.0)
    return r, w / 48000

# 0. riferimento: le registrazioni vere di Dino (campione tenuto), stessi numeri su attacco (primi 60 ms) e interno
RIF = None
if os.path.exists('/tmp/tenuto.flac'):
    y = leggi('/tmp/tenuto.flac'); att, inn = [], []
    for a_, b_ in librosa.effects.split(y, top_db=35):
        if (b_ - a_) / 48000 < 0.8: continue
        x = y[max(0, a_ - 960):b_ + 960]; r, b = click(x, 24, 41); k0 = int(0.02 / b)
        att.append(float(r[k0:k0 + int(0.06 / b)].max())); inn.append(float(r[k0 + int(0.06 / b):-int(0.03 / b)].max()))
    RIF = (max(att), max(inn))
    print(f'== registrazioni vere: {len(att)} tratti, attacco max {RIF[0]:.1f} dB (mediana {np.median(att):.1f}), interno max {RIF[1]:.1f} dB (mediana {np.median(inn):.1f})')
# 1. click
SOGLIE = [27, 30, 33, 36]
print('== click per frase (misura attuale: blocchi 2 ms, mediana di 25; corta: blocchi 0,5 ms, mediana di 41)')
righe = []
for i, f in enumerate(T['frasi']):
    x = leggi(os.path.join(mix, 'frasi', f'f-{i}.wav'))
    for nome, w, med in (('attuale', 96, 25), ('corta', 24, 41)):
        r, b = click(x, w, med); bordo = int(0.03 / b); r[:bordo] = -99; r[-bordo:] = -99
        j = int(np.argmax(r)); righe.append((nome, i + 1, float(r[j]), f['start'] + j * b, j * b))
for nome in ('attuale', 'corta'):
    rr = [x for x in righe if x[0] == nome]
    print(f'{nome}: ' + ', '.join(f'oltre {s}: {sum(1 for x in rr if x[2] > s)}' for s in SOGLIE))
    for _, n, v, t, tl in sorted(rr, key=lambda x: -x[2])[:15]:
        print(f'  {nome} frase {n}: {v:.1f} dB a {mmss(t)} ({tl:.2f} s nella frase)')
# click sul mix con la musica e sulle giunture (30 ms attorno a ogni inizio e fine di frase)
for nome, p in (('voce-sola', 'voce-sola.wav'), ('mix', 'audio.wav')):
    x = leggi(os.path.join(mix, p)); r, b = click(x, 24, 41)
    g = []
    for f in T['frasi']:
        for t0 in (f['start'], f['start'] + f['dur']):
            a, z = int((t0 - 0.03) / b), int((t0 + 0.03) / b); k = a + int(np.argmax(r[a:z])); g.append((float(r[k]), k * b))
    g.sort(key=lambda y: -y[0])
    print(f'giunture {nome}: piu forti ' + ', '.join(f'{v:.1f} dB a {mmss(t)}' for v, t in g[:8]))
    top = np.argsort(r)[::-1]; vis = []
    for k in top:
        if len(vis) >= 10: break
        if all(abs(k * b - t) > 0.2 for _, t in vis): vis.append((float(r[k]), k * b))
    print(f'click {nome} (blocchi 0,5 ms) piu forti: ' + ', '.join(f'{v:.1f} dB a {mmss(t)}' for v, t in vis))
# attacco e interno di ogni frase, contro le registrazioni vere: oltre il massimo vero + 6 dB e un click da rifare
if RIF:
    for i, f in enumerate(T['frasi']):
        x = leggi(os.path.join(mix, 'frasi', f'f-{i}.wav')); r, b = click(x, 24, 41)
        nz = np.nonzero(np.abs(x) > 10 ** (-50 / 20))[0]; k0 = int(nz[0] / 24) if len(nz) else 0
        va, vi = float(r[k0:k0 + int(0.06 / b)].max()), float(r[k0 + int(0.06 / b):-int(0.03 / b)].max())
        ja = k0 + int(np.argmax(r[k0:k0 + int(0.06 / b)])); ji = k0 + int(0.06 / b) + int(np.argmax(r[k0 + int(0.06 / b):-int(0.03 / b)]))
        # stessa frase dopo adeclick di ffmpeg (rimuove gli impulsi brevi): se basta, il click si toglie senza rifare la frase
        import subprocess
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(mix, 'frasi', f'f-{i}.wav'), '-af', 'adeclick', '/tmp/dc.wav'], check=True)
        r2, _ = click(leggi('/tmp/dc.wav'), 24, 41); vi2 = float(r2[k0 + int(0.06 / b):-int(0.03 / b)].max())
        D_ = float(np.max(np.abs(leggi('/tmp/dc.wav')[:len(x)] - x[:len(leggi('/tmp/dc.wav'))])))
        print(f'  adeclick frase {i + 1}: interno {vi:.1f} -> {vi2:.1f} dB, scarto massimo {D_:.3f}')
        if va > RIF[0] + 6 or vi > RIF[1] + 6:
            print(f'  CLICK frase {i + 1}: ' + (f'attacco {va:.1f} dB a {mmss(f["start"] + ja * b)} ' if va > RIF[0] + 6 else '') + (f'interno {vi:.1f} dB a {mmss(f["start"] + ji * b)}' if vi > RIF[1] + 6 else ''))

# 2. parole del dizionario: stessa pronuncia in ogni occorrenza
from faster_whisper import WhisperModel
wm = WhisperModel('medium', device='cpu', compute_type='int8')
voci = [a for a, _ in V.DIZ] + [a.lower() for a, _ in cop.get('diz', [])]
norm = lambda s: re.sub(r'[^a-z0-9]', '', s.lower())
print('== parole del dizionario, occorrenza per occorrenza')
# fonemi (wav2vec2 espeak, pesi controllati con sha256 nel workflow in /tmp/fonemi): la pronuncia vera di ogni occorrenza
import torch
from transformers import Wav2Vec2ForCTC, Wav2Vec2FeatureExtractor
PM = Wav2Vec2ForCTC.from_pretrained('/tmp/fonemi').eval(); FE = Wav2Vec2FeatureExtractor.from_pretrained('/tmp/fonemi')
VOC = {v: k for k, v in json.load(open('/tmp/fonemi/vocab.json', encoding='utf-8')).items()}
def fonemi(x):
    with torch.no_grad(): lg = PM(FE(x, sampling_rate=16000, return_tensors='pt').input_values).logits[0]
    ids = lg.argmax(-1).tolist(); out, prec = [], None
    for k in ids:
        if k != prec and VOC.get(k, '') not in ('<pad>', '<s>', '</s>', '<unk>', ''): out.append(VOC[k])
        prec = k
    return ' '.join(out)
for p in sorted(set(voci)):
    occ = [(i, m.start()) for i, t in enumerate(testi) for m in re.finditer(r'(?<![\w-])' + re.escape(p) + r'(?![\w-])', t, flags=re.I)]
    if len(occ) < 2: continue
    seg = []
    for i, _ in occ:
        fp = os.path.join(mix, 'frasi', f'f-{i}.wav'); x = leggi(fp, 16000)
        par = [w for s in wm.transcribe(x, language='it', beam_size=5, word_timestamps=True)[0] for w in (s.words or [])]
        if not par: seg.append((i, None, '', 0)); continue
        best = max(par, key=lambda w: difflib.SequenceMatcher(None, norm(w.word), norm(p)).ratio())
        a, z = int(max(0, best.start - 0.05) * 16000), int((best.end + 0.05) * 16000)
        seg.append((i, x[a:z], best.word.strip(), difflib.SequenceMatcher(None, norm(best.word), norm(p)).ratio()))
    M = [librosa.feature.mfcc(y=s[1], sr=16000, n_mfcc=20)[1:] if s[1] is not None and len(s[1]) > 800 else None for s in seg]
    M = [(m - m.mean(axis=1, keepdims=True)) if m is not None else None for m in M]
    n = len(M); D = np.full((n, n), np.nan)
    for a in range(n):
        for b in range(n):
            if a != b and M[a] is not None and M[b] is not None:
                c, wp = librosa.sequence.dtw(X=M[a], Y=M[b], metric='cosine'); D[a, b] = c[-1, -1] / len(wp)
    med = np.nanmedian(D, axis=1); tutti = float(np.nanmedian(med))
    fo = [fonemi(x_) if x_ is not None and len(x_) > 800 else '' for _, x_, _, _ in seg]
    tipo = max(set(fo), key=fo.count)
    for k, (i, _, sentito, sim) in enumerate(seg):
        t0 = T['frasi'][i]['start']
        dd = 1 - difflib.SequenceMatcher(None, fo[k].split(), tipo.split()).ratio()
        print(f'  {p}: frase {i + 1} fonemi [{fo[k]}] diversi dal piu frequente [{tipo}] per {dd:.2f}' + ('  DIVERSA' if dd > 0.25 else ''))
        print(f'  {p}: frase {i + 1} a {mmss(t0)}, distanza dalle altre {med[k]:.3f} (mediana {tutti:.3f}, rapporto {med[k] / tutti:.2f}), Whisper "{sentito}" {sim:.2f}')
