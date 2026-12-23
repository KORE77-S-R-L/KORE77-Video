# Misura del prototipo dei video lunghi (23/12): le stesse soglie approvate per la voce dei reel (criterio 5, prova-voce/misura.py
# del ramo prova-montaggio), su tutte le frasi del video: click, bordi, code, fondo, somiglianza con Dino, naturalezza, giunture,
# voce sopra la musica, rilettura di Whisper sul mix finale, volume. Nel log e in misura.json solo numeri ed esito, mai i testi.
#   python tutorial/misura_tutorial.py tutorial/copione.json frasi/ mix/ video.mp4
import sys, os, json, re, subprocess
import numpy as np, soundfile as sf, librosa, torch
sys.path.insert(0, 'video'); import voce as V
cop_f, frasi_d, mix_d, video = sys.argv[1:5]
SR = 16000
ko, att, righe = [], [], []
def L(*a): print(*a, flush=True)
def wav16(p): y, _ = librosa.load(p, sr=SR, mono=True); return y
def db(x): return 20 * np.log10(np.sqrt(np.mean(np.square(x))) + 1e-9)
def soglia(c, m):
    if not c: ko.append(m)
T = json.load(open(os.path.join(mix_d, 'tempi.json')))
N = len(T['frasi']); clip = [os.path.join(frasi_d, f'f-{i}.wav') for i in range(N)]
sint = [wav16(f) for f in clip]
voti = {}
for f in sorted(os.listdir(frasi_d)):   # in ordine: i voti delle frasi rifatte dopo quelli del run base
    if f.startswith('voti-'): voti.update({int(k): v for k, v in json.load(open(os.path.join(frasi_d, f))).items()})
# registrazioni vere tenute da parte (mai usate come riferimento della voce), trattate come le frasi sintetiche
assert os.path.exists('/tmp/tenuto.flac'), 'campione tenuto non aperto'   # aperto nel passo prima, senza librerie pip
y = wav16('/tmp/tenuto.flac'); seg = []
for a, b in librosa.effects.split(y, top_db=35):
    if seg and (a - seg[-1][1]) / SR < 0.6: seg[-1][1] = b
    else: seg.append([a, b])
ten = []
for i, (a, b) in enumerate([s for s in seg if (s[1] - s[0]) / SR >= 0.8]):
    sf.write('/tmp/t.wav', y[a:b], SR); V.rifinisci('/tmp/t.wav', f'/tmp/t{i}.wav'); ten.append(wav16(f'/tmp/t{i}.wav'))
ten_p = [np.concatenate([ten[i], np.zeros(int(0.15 * SR), np.float32), ten[i + 1]]) for i in range(0, len(ten) - 1, 2)]
from speechbrain.inference.speaker import EncoderClassifier
ec = EncoderClassifier.from_hparams(source='/tmp/ecapa-src', savedir='/tmp/ecapa', run_opts={'device': 'cpu'})
def emb(x): v = ec.encode_batch(torch.tensor(x).unsqueeze(0)).squeeze().detach().numpy(); return v / np.linalg.norm(v)
M = np.mean([emb(p) for p in ten_p], axis=0); M /= np.linalg.norm(M)
som = [float(np.dot(emb(x), M)) for x in sint]
utm = torch.hub.load('tarepan/SpeechMOS:v1.2.0', 'utmos22_strong', trust_repo=True, skip_validation=True)
def u(x): return float(utm(torch.tensor(x).unsqueeze(0), SR).item())
ut = [u(x) for x in sint]
rob = []
for f in clip[:6]:   # negativo: la stessa voce resa robotica deve stare molto sotto
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f, '-af', "atempo=1.3,afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75,loudnorm=I=-16:TP=-1.5", '/tmp/rob.wav'], check=True)
    rob.append(u(wav16('/tmp/rob.wav')))
sys.path.insert(0, '/tmp/dnsmos'); import dnsmos_local as D
cs = D.ComputeScore('/tmp/dnsmos/sig_bak_ovr.onnx', '/tmp/dnsmos/model_v8.onnx')
def dn(x): sf.write('/tmp/d.wav', x, SR); r = cs('/tmp/d.wav', SR, False); return float(r['OVRL']), float(r['SIG']), float(r['BAK'])
def fondo(x):
    m = np.zeros(len(x), bool)
    for a, b in librosa.effects.split(x, top_db=30, frame_length=512, hop_length=160): m[max(0, a - 320):b + 320] = True
    z = x[~m]; z = z[np.abs(z) > 1e-7]
    return db(z) if len(z) >= int(0.06 * SR) else float('nan')
from scipy.signal import butter, sosfilt
from scipy.ndimage import median_filter
def leggi48(p):
    x, sr = sf.read(p, dtype='float32')
    if x.ndim > 1: x = x.mean(axis=1)
    return x if sr == 48000 else librosa.resample(x, orig_sr=sr, target_sr=48000)
def coda(x):
    z = x[-int(0.3 * 48000):]; b = [db(z[i:i + 960]) for i in range(0, len(z) - 959, 960) if np.abs(z[i:i + 960]).max() > 1e-7]
    return float(np.percentile(b, 10)) if b else float('nan')
def misure(p):
    x = leggi48(p); h = np.abs(sosfilt(butter(4, 6000, 'hp', fs=48000, output='sos'), x)); w = 96
    n = len(h) // w; P = h[:n * w].reshape(n, w).max(axis=1); Q = np.sqrt((h[:n * w].reshape(n, w) ** 2).mean(axis=1))
    loc = median_filter(Q, size=25, mode='nearest'); a = Q > 1e-4; a[:30] = False; a[-30:] = False
    r = np.where(a, 20 * np.log10((P + 1e-9) / (loc + 1e-9)), -99.0); j = int(np.argmax(r))
    bordo = 20 * np.log10(max(np.abs(x[:48]).max(), np.abs(x[-48:]).max()) + 1e-9)
    bl = [db(x[i:i + 19200]) for i in range(0, max(1, len(x) - 19200), 4800)]
    f, _, _ = librosa.pyin(librosa.resample(x, orig_sr=48000, target_sr=SR), fmin=60, fmax=300, sr=SR); f = f[~np.isnan(f)]
    # intonazione di inizio e fine frase (primo e ultimo secondo con voce), per le giunture fra frasi vicine
    return dict(click=float(r[j]), t=j * w / 48000, bordo=float(bordo), vol=float(np.percentile(bl, 90)), coda=coda(x), sec=len(x) / 48000,
                f0i=float(np.median(f[:60])) if len(f) else None, f0f=float(np.median(f[-60:])) if len(f) else None)
CLICK_VERO = max(misure(f'/tmp/t{i}.wav')['click'] for i in range(len(ten)))
L(f'click: massimo delle registrazioni vere {CLICK_VERO:.1f} dB')
Mi = [misure(f) for f in clip]
for i in range(N):
    m = Mi[i]; fo = fondo(sint[i])
    righe.append(dict(n=i + 1, sec=round(m['sec'], 2), voto=voti.get(i), som=round(som[i], 3), utmos=round(ut[i], 2), fondo=round(fo, 1),
                      bordo=round(m['bordo'], 1), coda=round(m['coda'], 1), click=round(m['click'], 1)))
    L(f'frase {i + 1} ({m["sec"]:.1f}s): Whisper {voti.get(i, 0):.2f} somiglianza {som[i]:.3f} UTMOS {ut[i]:.2f} fondo {fo:.1f} bordo {m["bordo"]:.1f} coda {m["coda"]:.1f} click {m["click"]:.1f}dB a {m["t"]:.2f}s')
    soglia(voti.get(i, 0) >= V.SOGLIA, f'frase {i + 1} pronuncia: Whisper {voti.get(i, 0):.2f} < 0,90')
    soglia(som[i] >= 0.48, f'frase {i + 1} somiglianza {som[i]:.3f} < 0,48')
    if som[i] < 0.547: att.append(f'frase {i + 1} meno somigliante ({som[i]:.3f})')
    soglia(ut[i] >= max(rob) + 0.5, f'frase {i + 1} UTMOS {ut[i]:.2f} < robotico max + 0,5 ({max(rob) + 0.5:.2f})')
    soglia(np.isnan(fo) or fo <= -42, f'frase {i + 1} fondo {fo:.1f} > -42 dBFS')
    soglia(m['bordo'] <= -23, f'frase {i + 1} bordo {m["bordo"]:.1f} > -23 dBFS')
    # coda: solo informativa (23/12, audit e contenuti-qualita): coda() non e validata, anche le registrazioni vere di Dino stanno a -31
    sc, _ = V.scatto(clip[i])   # scatto di produzione (voce.py), bloccante come nei reel (audit, 23/12: mai un video con scatti a Dino)
    soglia(sc <= V.SCATTO_MAX, f'frase {i + 1} scatto {sc:.1f} dB > {V.SCATTO_MAX:.0f}')
    if m['click'] > CLICK_VERO: att.append(f'frase {i + 1} possibile scatto ({m["click"]:.1f} dB a {m["t"]:.2f}s)')
# giunture: frasi consecutive della stessa scena (fra due scene c e il cambio di quadro e spesso la scheda del capitolo)
scena_di, n = [], 0
for k, s in enumerate(json.load(open(cop_f, encoding='utf-8'))['scene']):
    for _ in s.get('frasi', []): scena_di.append(k)
gi = []
for i in range(N - 1):
    if scena_di[i] != scena_di[i + 1]: continue
    vo = Mi[i + 1]['vol'] - Mi[i]['vol']
    st = 12 * np.log2(Mi[i + 1]['f0i'] / Mi[i]['f0f']) if Mi[i]['f0f'] and Mi[i + 1]['f0i'] else float('nan')
    gi.append((vo, st)); soglia(abs(vo) <= 3.5, f'giuntura {i + 1}-{i + 2} volume {vo:+.1f} dB oltre 3,5')
    soglia(np.isnan(st) or abs(st) <= 4, f'giuntura {i + 1}-{i + 2} intonazione {st:+.1f} st oltre 4')
L(f'giunture: {len(gi)}, volume max {max(abs(g[0]) for g in gi):.1f} dB, intonazione max {np.nanmax([abs(g[1]) for g in gi]):.1f} st')
tr = wav16(os.path.join(mix_d, 'voce-sola.wav')); fondo_tr = fondo(tr)
bak = [dn(x)[2] for x in sint]; bak_tr = float(np.mean(bak))
L(f'media: somiglianza {np.mean(som):.3f} (min {min(som):.3f}) UTMOS {np.mean(ut):.2f} (min {min(ut):.2f}); robotico UTMOS max {max(rob):.2f}')
L(f'traccia della voce: fondo {fondo_tr:.1f} dBFS, BAK medio {bak_tr:.2f}')
soglia(np.mean(som) >= 0.547, f'somiglianza media {np.mean(som):.3f} < 0,547')
soglia(np.mean(ut) >= 2.81 - 0.3, f'UTMOS medio {np.mean(ut):.2f} < 2,51')
soglia(np.isnan(fondo_tr) or fondo_tr <= -46.6, f'fondo della traccia {fondo_tr:.1f} > -46,6 dBFS')
soglia(bak_tr >= 3.5, f'BAK medio {bak_tr:.2f} < 3,5')
# voce sopra la musica, frase per frase, sui due rami del mix prima del volume finale (come nei reel)
vv, mm = leggi48(os.path.join(mix_d, 'voce-sola.wav')), leggi48(os.path.join(mix_d, 'musica.wav')) if os.path.exists(os.path.join(mix_d, 'musica.wav')) else None
sopra = []
if mm is not None:
    for f in T['frasi']:
        a, b = int(f['start'] * 48000), int((f['start'] + f['dur']) * 48000); vb, mb = [], []
        for k in range(a, b - 4799, 4800):
            if db(vv[k:k + 4800]) > -40: vb.append(np.mean(vv[k:k + 4800] ** 2)); mb.append(np.mean(mm[k:k + 4800] ** 2))
        sopra.append(10 * np.log10(np.mean(vb) / (np.mean(mb) + 1e-12)) if vb else float('nan'))
    L(f'voce sopra la musica: minimo {np.nanmin(sopra):.1f} dB, media {np.nanmean(sopra):.1f} dB')
    soglia(np.nanmin(sopra) >= 12, f'voce sopra la musica {np.nanmin(sopra):.1f} dB < 12')
# Whisper sul video finito, frase per frase, con la musica sotto
from faster_whisper import WhisperModel
wm = WhisperModel('medium', device='cpu', compute_type='int8')
cop = json.load(open(cop_f, encoding='utf-8')); testi = [x for s in cop['scene'] for x in s.get('frasi', [])]
for a, b in cop.get('diz', []):
    if a.lower() not in dict(V.DIZ): V.DIZ.append((a.lower(), b))
vm = []
for j, f in enumerate(T['frasi']):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{max(0, f["start"] - 0.05):.3f}', '-t', f'{f["dur"] + 0.2:.3f}', '-i', video, '-vn', '-ac', '1', '-ar', '16000', '/tmp/w.wav'], check=True)
    s_, _ = wm.transcribe('/tmp/w.wav', language='it', beam_size=5); sentito = ' '.join(s.text for s in s_); vm.append(V.voto(testi[j], sentito))
    if vm[-1] < 0.9:   # solo le parole del copione (pubblico) non capite, mai il resto del testo
        try: L(f'frase {j + 1} con la musica: parole non capite {V.sbagliate(testi[j], sentito)}'); L(f'frase {j + 1} con la musica, letto da Whisper: {sentito.strip()}')   # testo del copione (pubblico), mai la voce
        except Exception: pass
    righe[j]['mix'] = round(vm[-1], 3)
    soglia(vm[-1] >= 0.9, f'frase {j + 1} con la musica sotto riletta a {vm[-1]:.2f} < 0,90')
L('Whisper sul video con la musica: min ' + f'{min(vm):.2f}, media {np.mean(vm):.2f}, sotto 0,90: {sum(1 for x in vm if x < 0.9)}')
e = subprocess.run(['ffmpeg', '-nostats', '-i', video, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
lu, tp = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', e)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', e)[-1])
L(f'video: {lu:.1f} LUFS, true peak {tp:.1f} dBFS')
soglia(abs(lu + 14) <= 0.5 and tp <= -1.0, f'volume {lu:.1f} LUFS o picco {tp:.1f} fuori (-14 +-0,5, picco <= -1)')
for a in att: L('da ascoltare: ' + a)
for k in ko: L('NON PASSA: ' + k)
# 23/12 sera, dopo l ascolto di Dino. 1) click dentro le frasi: blocchi di 0,5 ms sopra 6 kHz contro la mediana dei 41 vicini, fuori
# dai primi 60 ms dall attacco e dagli ultimi 30 ms; le registrazioni vere arrivano a 39,2 dB, oltre 45,2 la frase non passa.
from scipy.ndimage import median_filter as _mf
def _click_int(x):
    h = np.abs(sosfilt(butter(4, 6000, 'hp', fs=48000, output='sos'), x)); w = 24; n = len(h) // w
    if n < 200: return 0.0, 0.0
    P = h[:n * w].reshape(n, w).max(axis=1); Q = np.sqrt((h[:n * w].reshape(n, w) ** 2).mean(axis=1))
    r = np.where(Q > 1e-4, 20 * np.log10((P + 1e-9) / np.maximum(_mf(Q, size=41, mode='nearest'), 10 ** (-70 / 20))), -99.0)
    nz = np.nonzero(np.abs(x) > 10 ** (-50 / 20))[0]; k0 = int(nz[0] / w) if len(nz) else 0
    da, z = k0 + int(0.06 * 48000 / w), n - int(0.03 * 48000 / w)
    if z <= da: return 0.0, 0.0
    j = da + int(np.argmax(r[da:z])); return float(r[j]), j * w / 48000
CLICK_INT = 45.2
for i in range(len(T['frasi'])):
    v, t = _click_int(leggi48(os.path.join(frasi_d, f'f-{i}.wav'))); righe[i]['click_interno'] = round(v, 1)
    soglia(v <= CLICK_INT, f'frase {i + 1} click dentro la frase {v:.1f} dB a {t:.2f} s > {CLICK_INT}')
L('click dentro le frasi: massimo ' + f'{max(r_["click_interno"] for r_ in righe):.1f} dB (soglia {CLICK_INT}, registrazioni vere 39,2)')
# stessa regola sulle registrazioni vere di Dino (audit): deve dare 0 tratti oltre la soglia
_y48 = leggi48('/tmp/tenuto.flac'); _rv = [_click_int(_y48[a * 3:b * 3])[0] for a, b in seg if (b - a) / SR >= 0.8]
L(f'click dentro le registrazioni vere: {sum(1 for v in _rv if v > CLICK_INT)} su {len(_rv)} oltre {CLICK_INT} (massimo {max(_rv):.1f} dB)')
soglia(all(v <= CLICK_INT for v in _rv), 'la regola dei click ferma anche le registrazioni vere: soglia sbagliata')
# confronto con la mediana di tutta la frase (Orchestratore, 23/12 notte), solo nel log accanto a quello con i blocchi vicini
def _click_mediana(x):
    h = np.abs(sosfilt(butter(4, 6000, 'hp', fs=48000, output='sos'), x)); w = 24; n = len(h) // w
    if n < 200: return 0.0
    P = h[:n * w].reshape(n, w).max(axis=1); Q = np.sqrt((h[:n * w].reshape(n, w) ** 2).mean(axis=1)); q = Q[Q > 1e-4]
    return float(20 * np.log10((P[60:-60].max() + 1e-9) / (np.median(q) + 1e-9))) if len(q) and n > 120 else 0.0
L('click contro la mediana della frase: ' + ', '.join(f'{i + 1} {_click_mediana(leggi48(os.path.join(frasi_d, f"f-{i}.wav"))):.1f}' for i in range(len(T['frasi']))))
# adeclick (audit, tolleranza dichiarata prima del run del 23/12 notte): la frase ripulita resta solo se la voce non cambia.
# Somiglianza con Dino: differenza al massimo 0,010. Spettro medio in 24 bande da 100 Hz a 12 kHz fuori da 10 ms attorno ai campioni
# cambiati (piu di 0,005): differenza al massimo 0,5 dB in ogni banda. Click dopo adeclick al massimo 45,2 (la soglia sopra).
TOL_SOM, TOL_SPETTRO = 0.010, 0.5
def _bande(x, m):
    import scipy.signal as ss
    if m.sum() < 4800: return None
    f_, P_ = ss.welch(x[m], fs=48000, nperseg=2048); e = np.geomspace(100, 12000, 25)
    return np.array([10 * np.log10(P_[(f_ >= e[k]) & (f_ < e[k + 1])].mean() + 1e-20) for k in range(24)])
for i in range(len(T['frasi'])):
    po = os.path.join(frasi_d, f'orig-{i}.wav')
    if not os.path.exists(po): continue
    xo, xd = leggi48(po), leggi48(os.path.join(frasi_d, f'f-{i}.wav')); n_ = min(len(xo), len(xd)); xo, xd = xo[:n_], xd[:n_]
    cam = np.abs(xo - xd) > 0.005; fuori = ~(np.convolve(cam.astype(float), np.ones(961), 'same') > 0)
    bo, bd = _bande(xo, fuori), _bande(xd, fuori); ds = float(np.max(np.abs(bo - bd))) if bo is not None else float('nan')
    so, sd = (float(np.dot(emb(librosa.resample(z_, orig_sr=48000, target_sr=SR)), M)) for z_ in (xo, xd)); dsom = abs(so - sd)
    L(f'adeclick frase {i + 1}: somiglianza {so:.3f} -> {sd:.3f} (scarto {dsom:.3f}, tolleranza {TOL_SOM}), spettro fuori dai click {ds:.2f} dB (tolleranza {TOL_SPETTRO}), campioni cambiati {cam.mean() * 100:.2f}%')
    soglia(dsom <= TOL_SOM and ds <= TOL_SPETTRO, f'frase {i + 1}: adeclick cambia la voce (somiglianza {dsom:.3f}, spettro {ds:.2f} dB): rifarla')
# 2) pronuncia delle parole del dizionario: fonemi IPA (wav2vec2 espeak, pesi con sha256 in /tmp/fonemi) della parola tagliata con i
# tempi di Whisper; lo scheletro delle consonanti deve essere quello della grafia scelta (es. marketplace -> màrchepleis: m r k p l s),
# con la prima consonante facoltativa (il taglio la puo perdere). Due marketplace del tutorial A erano [a k i b l a: z] e [m ae sh i p l ei z].
if os.path.exists('/tmp/fonemi/pytorch_model.bin'):
    import difflib, unicodedata
    from transformers import Wav2Vec2ForCTC, Wav2Vec2FeatureExtractor
    PM = Wav2Vec2ForCTC.from_pretrained('/tmp/fonemi').eval(); FE = Wav2Vec2FeatureExtractor.from_pretrained('/tmp/fonemi')
    VOC = {v_: k_ for k_, v_ in json.load(open('/tmp/fonemi/vocab.json', encoding='utf-8')).items()}
    def fonemi(x):
        with torch.no_grad(): lg = PM(FE(x, sampling_rate=16000, return_tensors='pt').input_values).logits[0]
        out, prec = [], None
        for k_ in lg.argmax(-1).tolist():
            if k_ != prec and VOC.get(k_, '') not in ('<pad>', '<s>', '</s>', '<unk>', ''): out.append(VOC[k_])
            prec = k_
        return out
    CL = {'p': 'p', 'b': 'b', 't': 't', 'd': 'd', 'k': 'k', 'g': 'g', 'm': 'm', 'n': 'n', 'l': 'l', 'r': 'r', 'ɹ': 'r', 'ɾ': 'r', 's': 's', 'z': 's',
          'ʃ': 'sh', 'tʃ': 'c', 'dʒ': 'j', 'f': 'f', 'v': 'v', 'ts': 'ts', 'dz': 'ts', 'ɲ': 'n', 'ŋ': 'n', 'ʎ': 'l', 'θ': 't', 'ð': 'd'}
    def sch_ipa(ph):
        out = [CL[p_.rstrip('ːˑ')] for p_ in ph if p_.rstrip('ːˑ') in CL]
        return [c_ for j_, c_ in enumerate(out) if j_ == 0 or c_ != out[j_ - 1]]   # doppie come nella grafia
    def sch_grafia(g):
        g = ''.join(c for c in unicodedata.normalize('NFD', g.lower()) if unicodedata.category(c) != 'Mn'); out, i = [], 0
        while i < len(g):
            c, d = g[i], g[i + 1:i + 2]; e = g[i + 2:i + 3]
            if c in 'aeiouyhjw ' or not c.isalpha(): i += 1; continue
            if c == 's' and d == 'c' and e in ('e', 'i'): out.append('sh'); i += 2; continue
            if c in 'cg' and d == 'h': out.append('k' if c == 'c' else 'g'); i += 2; continue
            if c == 'c': out.append('c' if d in ('e', 'i') else 'k')
            elif c == 'g': out.append('j' if d in ('e', 'i') else 'g')
            elif c in 'qx': out += ['k'] if c == 'q' else ['k', 's']
            elif c == 'z': out.append('ts')
            else: out.append(c)
            i += 1
            while i < len(g) and g[i] == c: i += 1   # doppie
        return out
    _norm = lambda q: re.sub(r'[^a-z0-9]', '', q.lower())
    VOCALE_DOPO = {'marketplace': ('l', ('eɪ', 'e', 'eː'))}
    DIZ_T = dict(V.DIZ); DIZ_T.update({a_.lower(): b_ for a_, b_ in cop.get('diz', [])})
    for p_, gr in DIZ_T.items():
        if len(p_) < 3 or not re.search(r'[a-z]', p_): continue
        _p, _fl = V.voce_re(p_)   # stessa regola di pron: ai e api solo in maiuscolo
        occ = [i for i, t in enumerate(testi) if re.search(_p, t, flags=_fl)]
        if not occ: continue
        att_ = sch_grafia(gr)
        for i in occ:
            x16 = librosa.resample(leggi48(os.path.join(frasi_d, f'f-{i}.wav')), orig_sr=48000, target_sr=16000)
            par = [w for s_ in wm.transcribe(x16, language='it', beam_size=5, word_timestamps=True)[0] for w in (s_.words or [])]
            if not par: soglia(False, f'frase {i + 1}: {p_} non trovata nella trascrizione'); continue
            b_ = max(par, key=lambda w: difflib.SequenceMatcher(None, _norm(w.word), _norm(p_)).ratio())
            ph = fonemi(x16[int(max(0, b_.start - 0.05) * 16000):int((b_.end + 0.05) * 16000)]); sk = sch_ipa(ph)
            ok_ = sk == att_ or sk == att_[1:]
            # vocale della seconda sillaba (audit): marketplace -> pleis, eI dopo la l (plais delle frasi 21 e 26 di A non passa)
            if p_ in VOCALE_DOPO:
                c_, v_ = VOCALE_DOPO[p_]; j_ = max((k_ for k_, q_ in enumerate(ph) if q_.rstrip('ːˑ') == c_), default=None)
                ok_ = ok_ and j_ is not None and j_ + 1 < len(ph) and ph[j_ + 1] in v_
            _min = T['frasi'][i]['start']; L(f'pronuncia: {int(_min // 60)}:{_min % 60:04.1f} frase {i + 1} {p_} [{" ".join(ph)}] consonanti {"-".join(sk)} attese {"-".join(att_)}' + ('' if ok_ else ' DIVERSA'))
            soglia(ok_, f'frase {i + 1}: {p_} pronunciata [{" ".join(ph)}], consonanti attese {"-".join(att_)}')
else:
    L('pronuncia: modello dei fonemi assente, controllo saltato'); soglia(False, 'controllo della pronuncia non eseguito')
L('ESITO: ' + ('PASSA' if not ko else f'NON PASSA ({len(ko)})'))
for x in ko[:30]: L('KO: ' + x)
_m = json.dumps(dict(  # default=float: i numeri di numpy (float32) non sono serializzabili (errore del 23/12 dopo l ESITO)
          esito='PASSA' if not ko else 'NON PASSA', non_passa=ko, da_ascoltare=att, click_vero=round(CLICK_VERO, 1),
               somiglianza_media=round(float(np.mean(som)), 3), utmos_medio=round(float(np.mean(ut)), 2), robotico_max=round(max(rob), 2),
               fondo_traccia=round(fondo_tr, 1), bak_medio=round(bak_tr, 2), voce_sopra_musica_min=round(float(np.nanmin(sopra)), 1) if sopra else None,
               whisper_mix_min=round(min(vm), 3), lufs=lu, true_peak=tp, frasi=righe), default=float)
# 23/12 sera: NaN (fondo non misurabile in una frase senza pause) non e JSON valido e K-Hub non lo legge: diventa null
json.dump(json.loads(_m, parse_constant=lambda c: None), open('misura.json', 'w'), indent=1, allow_nan=False)
