# Misura del criterio 5 (23/12, seconda versione): naturalezza, somiglianza (campione tenuto da parte), negativi, giunture sul mix.
# Nel log solo numeri riassuntivi: niente testi, embedding, spettri o F0 frame per frame.
import sys, os, io, json, hashlib, subprocess, itertools
import numpy as np, soundfile as sf, librosa, torch
sys.path.insert(0, 'video'); import voce as V, cifra as C
SR = 16000
def L(*a): print(*a, flush=True)
def sez(nome, f):
    try: return f()
    except Exception as e: L(f'{nome}: errore {type(e).__name__}'); return None
def wav16(p): y, _ = librosa.load(p, sr=SR, mono=True); return y
def pulisci(src, dst, norm=True):
    af = V.RIFINITURA if norm else V.PULIZIA + ',' + V.TAGLIO + ',areverse,' + V.TAGLIO + ',areverse'   # come le frasi sintetiche (dissolvenze del 23/12)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', af, '-ar', '48000', dst], check=True)
def riass(nome, xs):
    xs = np.array([x for x in xs if x is not None and not np.isnan(x)])
    if not len(xs): L(f'{nome}: nessun valore'); return
    L(f'{nome}: media {xs.mean():.3f} dev {xs.std():.3f} min {xs.min():.3f} p5 {np.percentile(xs, 5):.3f} max {xs.max():.3f} n {len(xs)}')
def clip_da_silenzi(y, gap=0.6, minimo=0.8):
    iv = librosa.effects.split(y, top_db=35); out = []
    for a, b in iv:
        if out and (a - out[-1][1]) / SR < gap: out[-1][1] = b
        else: out.append([a, b])
    return [y[a:b] for a, b in out if (b - a) / SR >= minimo]
def a_coppie(cl):
    return [np.concatenate([cl[i], np.zeros(int(0.15 * SR), np.float32), cl[i + 1]]) for i in range(0, len(cl) - 1, 2)]
def pezzi(y, lung=3.0):
    cl = clip_da_silenzi(y, gap=0.25, minimo=0.3); out, cur = [], []
    for c in cl:
        cur.append(c)
        if sum(len(x) for x in cur) >= lung * SR: out.append(np.concatenate(cur)); cur = []
    if cur and sum(len(x) for x in cur) >= 2 * SR: out.append(np.concatenate(cur))
    return out

# --- materiale vero
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/rif.flac', '-af', V.PULIZIA, '/tmp/rif.wav'], check=True)
rif_grezzo = wav16('/tmp/rif.flac'); rif = wav16('/tmp/rif.wav')
open('/tmp/tenuto.flac', 'wb').write(C.decifra(bytes.fromhex(os.environ['VOCE_TENUTO_CHIAVE'].strip()), open('video/voce/tenuto.flac.enc', 'rb').read()))
ten_grezzo = clip_da_silenzi(wav16('/tmp/tenuto.flac'))
ten = []
for i, c in enumerate(ten_grezzo):   # stesso trattamento delle frasi sintetiche: pulizia, taglio dei silenzi, loudnorm -16
    sf.write('/tmp/t.wav', c, SR); pulisci('/tmp/t.wav', f'/tmp/t{i}.wav'); ten.append(wav16(f'/tmp/t{i}.wav'))
ten_p = a_coppie(ten)
L(f'rif {len(rif) / SR:.1f}s; tenuto {len(ten)} registrazioni da {np.mean([len(c) for c in ten]) / SR:.1f}s, {len(ten_p)} pezzi da {np.mean([len(p) for p in ten_p]) / SR:.1f}s')
# sovrapposizione tenuto / rif: correlazione normalizzata massima sulla forma d onda grezza
from scipy.signal import fftconvolve
def ncc(a, b):
    a = (a - a.mean()) / (np.linalg.norm(a - a.mean()) + 1e-9)
    num = fftconvolve(b, a[::-1], mode='valid'); en = np.sqrt(np.maximum(fftconvolve(b ** 2, np.ones(len(a)), mode='valid'), 1e-12))
    return float(np.max(np.abs(num / en)))
riass('sovrapposizione tenuto-rif (ncc)', [ncc(c, rif_grezzo) for c in ten_grezzo if len(c) < len(rif_grezzo)])
L(f'controllo ncc: rif con un suo pezzo {ncc(rif_grezzo[SR * 3:SR * 5], rif_grezzo):.3f}')

# --- frasi sintetiche come in produzione
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
from faster_whisper import WhisperModel
m = ChatterboxMultilingualTTS.from_pretrained(device='cpu'); wm = WhisperModel('medium', device='cpu', compute_type='int8')
frasi = json.load(open('prova-voce/frasi.json'))
clip = []
for n, g in enumerate((frasi[:5], frasi[5:10])):
    r = sez(f'sintesi reel {n + 1}', lambda: V.genera(m, wm, g, f'p{n + 1}'))
    if r: clip.append(r)
del wm
sint = [wav16(f) for g in clip for f in g]
L(f'frasi sintetiche {len(sint)}')

# --- negativi: parlanti maschili italiani di MLS (CC BY 4.0), veri e clonati con le stesse impostazioni
import pyarrow.parquet as pq
from speechbrain.inference.speaker import EncoderClassifier
ec = EncoderClassifier.from_hparams(source='/tmp/ecapa-src', savedir='/tmp/ecapa', run_opts={'device': 'cpu'})
def emb(y): v = ec.encode_batch(torch.tensor(y).unsqueeze(0)).squeeze().detach().numpy(); return v / np.linalg.norm(v)
def media(es): v = np.mean(es, axis=0); return v / np.linalg.norm(v)
E_ten = [emb(p) for p in ten_p]; M_ten = media(E_ten)
def f0med(y):
    f, _, _ = librosa.pyin(y[:SR * 8], fmin=60, fmax=300, sr=SR); f = f[~np.isnan(f)]; return float(np.median(f)) if len(f) else 999
t = pq.read_table('/tmp/mls.parquet').to_pandas()
parl = {}
for _, r in t.iterrows():
    try: y, sr = sf.read(io.BytesIO(r['audio']['bytes']), dtype='float32')
    except Exception: continue
    if y.ndim > 1: y = y.mean(axis=1)
    parl.setdefault(r['speaker_id'], []).append(librosa.resample(y, orig_sr=sr, target_sr=SR) if sr != SR else y)
cand = []
for s, ys in parl.items():
    y = np.concatenate(ys)
    if len(y) < 25 * SR: continue
    f0 = f0med(y)
    if f0 < 150: cand.append((float(np.dot(emb(y[:SR * 6]), M_ten)), s, y, f0))
cand.sort(key=lambda x: -x[0]); scelti = cand[:4]
L(f'MLS: parlanti {len(parl)}, maschili con 25s {len(cand)}, scelti i 4 piu vicini a Dino: cos {[round(c[0], 3) for c in scelti]} f0 {[round(c[3]) for c in scelti]}')
L(f'f0 mediana Dino tenuto {f0med(np.concatenate(ten)):.0f} Hz')
neg_veri, neg_clonati = [], []
for k, (_, s, y, _) in enumerate(scelti):
    pz = pezzi(y[SR * 15:SR * 45], 3.0)
    neg_veri += [float(np.dot(emb(p), M_ten)) for p in pz]
    sf.write('/tmp/nref.wav', y[:SR * 15], SR)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/nref.wav', '-af', V.PULIZIA, '/tmp/nrif.wav'], check=True)
    for j, testo in enumerate(frasi[:3]):
        def g():
            import torchaudio as ta
            w = m.generate(V.pron(testo), language_id='it', audio_prompt_path='/tmp/nrif.wav', exaggeration=0.45, cfg_weight=0.4, temperature=0.6)
            ta.save('/tmp/ng.wav', w, m.sr); pulisci('/tmp/ng.wav', '/tmp/ngp.wav'); return float(np.dot(emb(wav16('/tmp/ngp.wav')), M_ten))
        v = sez(f'clone MLS {k + 1}.{j + 1}', g)
        if v is not None: neg_clonati.append(v)
del m

# --- 1 e 2: naturalezza e somiglianza
utm = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True, skip_validation=True)
def u(y): return float(utm(torch.tensor(y).unsqueeze(0), SR).item())
sys.path.insert(0, '/tmp/dnsmos'); import dnsmos_local as D
cs = D.ComputeScore('/tmp/dnsmos/sig_bak_ovr.onnx', '/tmp/dnsmos/model_v8.onnx')
def d(y): sf.write('/tmp/d.wav', y, SR); r = cs('/tmp/d.wav', SR, False); return float(r['OVRL']), float(r['SIG']), float(r['BAK'])
gruppi = {'tenuto (pezzi 3-4s)': ten_p, 'tenuto (registrazioni 2s)': ten, 'rif (pezzi 3s)': pezzi(rif), 'sintetico': sint}
rob = []
for g in clip:
    for f in g:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, '-af', "atempo=1.3,afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75,loudnorm=I=-16:TP=-1.5", '/tmp/rob.wav'], check=True)
        rob.append(wav16('/tmp/rob.wav'))
gruppi['robotico (negativo)'] = rob
for nome, ys in gruppi.items():
    if not ys: L(f'{nome}: vuoto'); continue
    sez(nome, lambda: (riass(f'UTMOS {nome}', [u(y) for y in ys]),))
    ds = [d(y) for y in ys]
    riass(f'DNSMOS OVRL {nome}', [x[0] for x in ds]); riass(f'DNSMOS SIG {nome}', [x[1] for x in ds]); riass(f'DNSMOS BAK {nome}', [x[2] for x in ds])
    if nome != 'tenuto (pezzi 3-4s)': riass(f'somiglianza a tenuto {nome}', [float(np.dot(emb(y), M_ten)) for y in ys])
# confronto alla pari (revisione 23/12): registrazione vera da 2 s contro la media dei pezzi che NON la contengono, sintetico contro la media di tutti
E_reg = [emb(c) for c in ten]
riass('somiglianza vero 2s contro media senza il suo pezzo (alla pari)', [float(np.dot(E_reg[i], media([E_ten[j] for j in range(len(E_ten)) if j != i // 2]))) for i in range(len(ten))])
for i, y in enumerate(sint): L(f'somiglianza frase sintetica {i + 1} ({len(y) / SR:.1f}s): {float(np.dot(emb(y), M_ten)):.3f}')
riass('somiglianza tenuto: ogni pezzo contro la media degli altri', [float(np.dot(E_ten[i], media([E_ten[j] for j in range(len(E_ten)) if j != i]))) for i in range(len(E_ten))])
riass('somiglianza negativo MLS veri', neg_veri); riass('somiglianza negativo MLS clonati', neg_clonati)
riass('somiglianza sintetico contro rif (solo informativa, gonfiata)', [float(np.dot(emb(y), media([emb(p) for p in pezzi(rif)]))) for y in sint])

# --- 3: giunture sul mix finale (voce + musica), con i tempi della regia
def db(x): return 20 * np.log10(np.sqrt(np.mean(np.square(x))) + 1e-9)
def rumore(y):   # livello delle pause dentro la frase: 10 percentile dei blocchi da 20 ms rispetto al parlato
    b = [db(y[i:i + 320]) for i in range(0, len(y) - 320, 320)]; return float(np.percentile(b, 10) - np.percentile(b, 90))
def f0bordo(y, fine):
    s = y[-int(1.2 * SR):] if fine else y[:int(1.2 * SR)]
    f, _, _ = librosa.pyin(s, fmin=60, fmax=300, sr=SR); f = f[~np.isnan(f)]
    if not len(f): return None
    f = f[-10:] if fine else f[:10]; return float(np.median(f))
def fondo(y):   # livello assoluto (dBFS) dei tratti senza parlato da almeno 60 ms, 20 ms lontano dalle parole, zeri digitali esclusi
    iv = librosa.effects.split(y, top_db=30, frame_length=512, hop_length=160); m = np.zeros(len(y), bool)
    for a, b in iv: m[max(0, a - 320):b + 320] = True
    x = y[~m]; x = x[np.abs(x) > 1e-7]
    return db(x) if len(x) >= int(0.06 * SR) else float('nan')
from scipy.signal import butter, sosfilt
def leggi48(p):
    y, sr = sf.read(p, dtype='float32')
    if y.ndim > 1: y = y.mean(axis=1)
    return y if sr == 48000 else librosa.resample(y, orig_sr=sr, target_sr=48000)
def misure(p):
    """click: picco in 2 ms dell alta frequenza (>6 kHz) rispetto alla mediana dei 50 ms intorno; bordo: picco del primo e dell ultimo
    millisecondo (dBFS, entrata e uscita della voce dal silenzio); volume: 90 percentile dei blocchi da 400 ms; f0: mediana."""
    y = leggi48(p); h = np.abs(sosfilt(butter(4, 6000, 'hp', fs=48000, output='sos'), y)); w = 96
    n = len(h) // w; P = h[:n * w].reshape(n, w).max(axis=1); Q = np.sqrt((h[:n * w].reshape(n, w) ** 2).mean(axis=1))
    from scipy.ndimage import median_filter
    loc = median_filter(Q, size=25, mode='nearest'); att = Q > 1e-4
    r = np.where(att, 20 * np.log10((P + 1e-9) / (loc + 1e-9)), -99.0); j = int(np.argmax(r)); click = float(r[j]) if att.any() else 0.0
    # dove e com e il picco: tempo, centroide spettrale in 5 ms e durata (blocchi da 2 ms sopra meta del picco): un click dura 2-4 ms,
    # una sibilante decine di ms
    c0 = j * w; seg = y[max(0, c0 - 120):c0 + 120]; S = np.abs(np.fft.rfft(seg * np.hanning(len(seg)))); fr = np.fft.rfftfreq(len(seg), 1 / 48000)
    cen = float((S * fr).sum() / (S.sum() + 1e-9)); k = j
    while k + 1 < n and Q[k + 1] > Q[j] / 2: k += 1
    i0 = j
    while i0 > 0 and Q[i0 - 1] > Q[j] / 2: i0 -= 1
    PK.append((c0 / 48000, cen, (k - i0 + 1) * 2))
    bordo = 20 * np.log10(max(np.abs(y[:48]).max(), np.abs(y[-48:]).max()) + 1e-9)
    bl = [db(y[i:i + 19200]) for i in range(0, max(1, len(y) - 19200), 4800)]; vol = float(np.percentile(bl, 90))
    f, _, _ = librosa.pyin(librosa.resample(y, orig_sr=48000, target_sr=SR), fmin=60, fmax=300, sr=SR); f = f[~np.isnan(f)]
    return click, float(bordo), vol, (float(np.median(f)) if len(f) else None)
PK = []
MT = [misure(f'/tmp/t{i}.wav') for i in range(len(ten))]
riass('vero tenuto: durata del picco di click (ms)', [p[2] for p in PK]); riass('vero tenuto: centroide del picco (Hz)', [p[1] for p in PK])
riass('vero tenuto: click (dB)', [m[0] for m in MT]); riass('vero tenuto: bordo (dBFS)', [m[1] for m in MT])
riass('vero tenuto: |salto volume| fra registrazioni (dB)', [abs(MT[i + 1][2] - MT[i][2]) for i in range(len(MT) - 1)])
riass('vero tenuto: |salto f0| fra registrazioni (st)', [abs(12 * np.log2(MT[i + 1][3] / MT[i][3])) for i in range(len(MT) - 1) if MT[i][3] and MT[i + 1][3]])
tempi = {'tagli': [5.0, 10.0, 15.0, 17.0, 20.0, 26.0], 'dur': 26.0}   # come i reel veri da 26 s
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=black:s=270x480:d=26:r=30', '-i', '/tmp/musica.mp3', '-t', '26', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', '/tmp/reel.mp4'], check=True)
def giunture(nome, g):
    start = V.inizi(tempi); durs = [V.durata(f) for f in g]
    p = V.posa(start, durs, 26.0, 0.0)
    if not p: L(f'{nome}: voce oltre il reel'); return
    ini, extra, tempo = p
    V.mixa('/tmp/reel.mp4', tempi, g, '/tmp/rv.mp4')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/rv.mp4', '-vn', '-ac', '1', '-ar', '48000', '/tmp/rv.wav'], check=True)
    x, sr = sf.read('/tmp/rv.wav', dtype='float32')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/reel.mp4', '-vn', '-ac', '1', '-ar', '48000', '/tmp/mu.wav'], check=True)
    mu = sf.read('/tmp/mu.wav', dtype='float32')[0]
    PK.clear(); M = [misure(f) for f in g]
    for i in range(len(g)):
        y48 = leggi48(g[i]); fine = ini[i] + durs[i] / tempo; a, b = int(fine * sr), int((fine + 0.3) * sr)
        c, bo, vo, f0 = M[i]
        L(f'{nome} frase {i + 1}: click {c:.1f}dB a {PK[i][0]:.2f}s centroide {PK[i][1]:.0f}Hz durata {PK[i][2]}ms bordo {bo:.1f}dBFS fondo {fondo(wav16(g[i])):.1f}dBFS coda dopo il parlato {db(y48[-int(0.04 * 48000):]):.1f}dBFS')
        if i < len(g) - 1:
            pausa = ini[i + 1] - ini[i] - durs[i] / tempo
            st = 12 * np.log2(M[i + 1][3] / M[i][3]) if M[i][3] and M[i + 1][3] else float('nan')
            L(f'{nome} giuntura {i + 1}: pausa {pausa:.2f}s volume {M[i + 1][2] - M[i][2]:+.1f}dB intonazione {st:+.1f}st')
for n, g in enumerate(clip): sez(f'giunture reel {n + 1}', lambda: giunture(f'reel {n + 1}', g))
# negativi delle giunture: click inserito, taglio dentro una parola, +8 dB, frase trasposta di 5 semitoni
if clip:
    g = list(clip[0]); y, sr = sf.read(g[1], dtype='float32'); y = y.copy(); y[int(0.3 * sr)] = 0.95; y[int(len(y) / 2)] = -0.9; sf.write('/tmp/n1.wav', y, sr)
    y, sr = sf.read(g[2], dtype='float32'); h = len(y) // 2; sf.write('/tmp/n2.wav', np.concatenate([y[:h], y[h + int(0.15 * sr):]]), sr)
    y, sr = sf.read(g[3], dtype='float32'); sf.write('/tmp/n3.wav', np.clip(y * 2.5, -1, 1), sr)
    y, sr = sf.read(g[4], dtype='float32'); sf.write('/tmp/n4.wav', librosa.effects.pitch_shift(y, sr=sr, n_steps=5), sr)
    sez('giunture negativo', lambda: giunture('negativo', [g[0], '/tmp/n1.wav', '/tmp/n2.wav', '/tmp/n3.wav', '/tmp/n4.wav']))
# giunture vere nel rif (frasi consecutive della lettura)
seg = clip_da_silenzi(rif, gap=0.35, minimo=0.8); iv = []
for i in range(len(seg) - 1):
    fa, fb = f0bordo(seg[i], True), f0bordo(seg[i + 1], False)
    if fa and fb: iv.append(12 * np.log2(fb / fa))
riass('intonazione giunture vere rif (st)', iv)
iv2 = []
for i in range(len(ten) - 1):
    fa, fb = f0bordo(ten[i], True), f0bordo(ten[i + 1], False)
    if fa and fb: iv2.append(abs(12 * np.log2(fb / fa)))
riass('intonazione |salto| fra registrazioni tenuto consecutive (st)', iv2)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/rif.flac', '-af', V.PULIZIA + ',loudnorm=I=-16:TP=-1.5', '-ar', '48000', '/tmp/rifn.wav'], check=True)
L(f'fondo assoluto: rif {fondo(wav16("/tmp/rifn.wav")):.1f} dBFS')
riass('fondo assoluto tenuto (dBFS)', [fondo(c) for c in ten]); riass('fondo assoluto sintetico (dBFS)', [fondo(y) for y in sint])
for n, g in enumerate(clip):
    tr = np.concatenate([wav16(f) for f in g]); L(f'fondo assoluto traccia voce reel {n + 1}: {fondo(tr):.1f} dBFS, BAK {d(tr)[2]:.2f}')
L(f'rumore pause: rif {rumore(rif):+.0f}dB, tenuto media {np.mean([rumore(c) for c in ten]):+.0f}dB, sintetico media {np.mean([rumore(y) for y in sint]):+.0f}dB')
