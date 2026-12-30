# Misura del prototipo dei video lunghi (23/12): le stesse soglie approvate per la voce dei reel (criterio 5, prova-voce/misura.py
# del ramo prova-montaggio), su tutte le frasi del video: click, bordi, code, fondo, somiglianza con Dino, naturalezza, giunture,
# voce sopra la musica, rilettura di Whisper sul mix finale, volume. Nel log e in misura.json solo numeri ed esito, mai i testi.
#   python tutorial/misura_tutorial.py tutorial/copione.json frasi/ mix/ video.mp4
import sys, os, json, re, subprocess
import numpy as np, soundfile as sf, librosa, torch
sys.path.insert(0, 'video'); import voce as V
import giunture as G   # intonazione delle giunture: la stessa misura del job audio e della voce (24/12)
cop_f, frasi_d, mix_d, video = sys.argv[1:5]
SR = 16000
ko, att, righe = [], [], []
def L(*a): print(*a, flush=True)
def wav16(p): y, _ = librosa.load(p, sr=SR, mono=True); return y
def db(x): return 20 * np.log10(np.sqrt(np.mean(np.square(x))) + 1e-9)
def soglia(c, m):
    if not c: ko.append(m)
T = json.load(open(os.path.join(mix_d, 'tempi.json')))
N = len(T['frasi'])
# frasi vere di Dino (27/12, lungo/estratti.js): registrate, non create. Le misure nate per la voce ricreata qui segnalano e basta, e non entrano nelle medie;
# parole con la musica, voce presente, scatti del mix e volume del video restano bloccanti anche per loro
VERI = {x['n'] - 1 for x in T.get('veri', [])}
def soglia_v(i, c, m):
    if i in VERI: c or att.append(m + ' (frase vera di Dino)')
    else: soglia(c, m)
def sue(x): return [v for i, v in enumerate(x) if i not in VERI] or list(x)   # solo la voce ricreata
import completa as CO   # 26/12 (Orchestratore): mai un video con la voce assente o incompleta
cop = json.load(open(cop_f, encoding='utf-8')); CO.ferma_se_diverse(CO.frasi_del_copione(cop), N)   # subito: con frasi in piu la misura cadrebbe senza dire il motivo
clip = [os.path.join(frasi_d, f'f-{i}.wav') for i in range(N)]
sint = [wav16(f) for f in clip]
voti = {}
for f in sorted(os.listdir(frasi_d)):   # voti-r* (frasi riparate nel job audio, 24/12) dopo quelli del job della voce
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
for f in sue(clip)[:6]:   # negativo: la stessa voce resa robotica deve stare molto sotto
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
    f0i, f0f = G.bordi(librosa.resample(x, orig_sr=48000, target_sr=SR))   # intonazione di inizio e fine frase, per le giunture fra frasi vicine
    return dict(click=float(r[j]), t=j * w / 48000, bordo=float(bordo), vol=float(np.percentile(bl, 90)), coda=coda(x), sec=len(x) / 48000,
                f0i=f0i, f0f=f0f)
# 25/12 (audit): frasi con il click per frase sopra CLICK_ASCOLTO nell elenco da ascoltare, solo elenco (nessun KO, nessuna soglia):
# nel lungo 51741906126 erano 8 fra 30 e 36,4 dB con le registrazioni vere a 26,8; spesso sono rilasci di occlusive dopo la chiusura
# (la 56 a 5,22 s: la doppia t di conflitto), quindi si ascoltano di proposito, non si fermano
from ascolto import da_ascoltare_click   # soglia CLICK_ASCOLTO e asserzioni in ascolto.py
CLICK_VERO = max(misure(f'/tmp/t{i}.wav')['click'] for i in range(len(ten)))
L(f'click: massimo delle registrazioni vere {CLICK_VERO:.1f} dB')
Mi = [misure(f) for f in clip]
for i in range(N):
    m = Mi[i]; fo = fondo(sint[i])
    righe.append(dict(n=i + 1, sec=round(m['sec'], 2), voto=voti.get(i), som=round(som[i], 3), utmos=round(ut[i], 2), fondo=round(fo, 1),
                      bordo=round(m['bordo'], 1), coda=round(m['coda'], 1), click=round(m['click'], 1)))
    L(f'frase {i + 1} ({m["sec"]:.1f}s): Whisper {voti.get(i, 0):.2f} somiglianza {som[i]:.3f} UTMOS {ut[i]:.2f} fondo {fo:.1f} bordo {m["bordo"]:.1f} coda {m["coda"]:.1f} click {m["click"]:.1f}dB a {m["t"]:.2f}s')
    soglia_v(i, voti.get(i, 0) >= V.SOGLIA, f'frase {i + 1} pronuncia: Whisper {voti.get(i, 0):.2f} < 0,90')
    soglia_v(i, som[i] >= 0.48, f'frase {i + 1} somiglianza {som[i]:.3f} < 0,48')
    if som[i] < 0.547: att.append(f'frase {i + 1} meno somigliante ({som[i]:.3f})')
    att.extend(da_ascoltare_click(i + 1, m.get('click'), m.get('t')))
    soglia_v(i, ut[i] >= max(rob) + 0.5, f'frase {i + 1} UTMOS {ut[i]:.2f} < robotico max + 0,5 ({max(rob) + 0.5:.2f})')
    soglia_v(i, np.isnan(fo) or fo <= -42, f'frase {i + 1} fondo {fo:.1f} > -42 dBFS')
    soglia_v(i, m['bordo'] <= -23, f'frase {i + 1} bordo {m["bordo"]:.1f} > -23 dBFS')
    # coda: solo informativa (23/12, audit e contenuti-qualita): coda() non e validata, anche le registrazioni vere di Dino stanno a -31
    sc, _ = V.scatto(clip[i])   # scatto di produzione (voce.py), bloccante come nei reel (audit, 23/12: mai un video con scatti a Dino)
    soglia_v(i, sc <= V.SCATTO_MAX, f'frase {i + 1} scatto {sc:.1f} dB > {V.SCATTO_MAX:.0f}')
    # 24/12: niente piu 'possibile scatto' con la prima misura (contro la mediana di 50 ms): segnava le sibilanti (27 frasi su 58 nel
    # video lungo 51514281416, tutte con lo scatto di voce.py sotto il tetto). Gli scatti veri: qui sopra, controllo_mix.py e scatti_mix.py
# giunture: frasi consecutive della stessa scena (fra due scene c e il cambio di quadro e spesso la scheda del capitolo)
scena_di, n = [], 0
for k, s in enumerate(json.load(open(cop_f, encoding='utf-8'))['scene']):
    for _ in s.get('frasi', []): scena_di.append(k)
gi = []
for i in range(N - 1):
    if scena_di[i] != scena_di[i + 1] or i in VERI or i + 1 in VERI: continue   # con una frase vera cambia anche il quadro, come fra due scene
    vo = Mi[i + 1]['vol'] - Mi[i]['vol']
    st = G.salto(Mi[i]['f0f'], Mi[i + 1]['f0i'])
    gi.append((vo, st)); soglia(abs(vo) <= 3.5, f'giuntura {i + 1}-{i + 2} volume {vo:+.1f} dB oltre 3,5')
    soglia(np.isnan(st) or abs(st) <= G.TETTO_ST, f'giuntura {i + 1}-{i + 2} intonazione {st:+.1f} st oltre 4')
L(f'giunture: {len(gi)}, volume max {max(abs(g[0]) for g in gi):.1f} dB, intonazione max {np.nanmax([abs(g[1]) for g in gi]):.1f} st')
tr = wav16(os.path.join(mix_d, 'voce-sola.wav')); fondo_tr = fondo(tr)
bak = [dn(x)[2] for x in sint]; bak_tr = float(np.mean(sue(bak)))
L(f'media: somiglianza {np.mean(som):.3f} (min {min(som):.3f}) UTMOS {np.mean(ut):.2f} (min {min(ut):.2f}); robotico UTMOS max {max(rob):.2f}')
L(f'traccia della voce: fondo {fondo_tr:.1f} dBFS, BAK medio {bak_tr:.2f}')
soglia(np.mean(sue(som)) >= 0.547, f'somiglianza media {np.mean(sue(som)):.3f} < 0,547')
soglia(np.mean(sue(ut)) >= 2.81 - 0.3, f'UTMOS medio {np.mean(sue(ut)):.2f} < 2,51')
soglia(np.isnan(fondo_tr) or fondo_tr <= -46.6, f'fondo della traccia {fondo_tr:.1f} > -46,6 dBFS')
soglia(bak_tr >= 3.5, f'BAK medio {bak_tr:.2f} < 3,5')
# voce sopra la musica, frase per frase, sui due rami del mix prima del volume finale (come nei reel)
vv, mm = leggi48(os.path.join(mix_d, 'voce-sola.wav')), leggi48(os.path.join(mix_d, 'musica.wav')) if os.path.exists(os.path.join(mix_d, 'musica.wav')) else None
# 26/12: nessuna frase muta, bloccante; prima una frase muta usciva dal minimo qui sotto
passo = 4800
voce_s = [sum(db(vv[k:k + passo]) > CO.VOCE_DB for k in range(int(f['start'] * 48000), int((f['start'] + f['dur']) * 48000) - passo + 1, passo)) / 10 for f in T['frasi']]
L(CO.minimo(voce_s))
for x in CO.problemi(CO.frasi_del_copione(cop), N, voce_s): soglia(False, x)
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
import senso as SE   # 26/12 (audit): parole che cambiano il senso
import sotto_musica as SM   # taglio della frase riletta: lo stesso del job audio e della voce (24/12)
wm = WhisperModel('medium', device='cpu', compute_type='int8')
testi = [x for s in cop['scene'] for x in s.get('frasi', [])]
V.dati_voce({'diz': cop.get('diz', []), 'dino': cop.get('dino', [])})   # 24/12: il dizionario del copione sostituisce quello di voce.py (scelte di Dino escluse), come nei reel
vm = []
def rileggi(j, f, sorgente, prima=SM.TAGLIO_PRIMA, dopo=SM.TAGLIO_DOPO):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{max(0, f["start"] - prima):.3f}', '-t', f'{f["dur"] + min(prima, f["start"]) + dopo:.3f}', '-i', sorgente, '-vn', '-ac', '1', '-ar', '16000', '/tmp/w.wav'], check=True)
    s_, _ = wm.transcribe('/tmp/w.wav', language='it', beam_size=5); return SM.lettura(cop, j + 1, ' '.join(s.text for s in s_))
cambiate = set(); rilette = 0
for j, f in enumerate(T['frasi']):
    sentito = rileggi(j, f, video); vm.append(V.voto(testi[j], sentito))
    if vm[-1] < 0.9:
        L(f'frase {j + 1}: parole diverse con la musica: {V.diverse(testi[j], sentito) or "nessuna"}')   # 26/12 (audit): numero e parole
        # 30/12: due riletture con altri tagli prima di bocciare (sotto_musica.confermata), stessa soglia; la frase resta da ascoltare
        vsola = V.voto(testi[j], rileggi(j, f, os.path.join(mix_d, 'voce-sola.wav'))); sp_ = float(sopra[j]) if sopra else float('nan')
        rifa = vsola >= SM.SOGLIA and sp_ >= SM.MARGINE_SOPRA and rilette < SM.CONFERME_MAX; rilette += rifa
        lette_ = [rileggi(j, f, video, a, b) for a, b in SM.tagli_conferma(T['frasi'], j)] if rifa else []
        altre_ = [V.voto(testi[j], x) for x in lette_]; gravi_ = [(SE.vere if j in VERI else SE.gravi)(testi[j], x) for x in lette_]
        L(f'frase {j + 1}: voce sola {vsola:.2f}, sopra la musica {sp_:.1f} dB, riletture {", ".join(f"{x:.2f}" for x in altre_) or "nessuna"}' + (', con parole che cambiano il senso' if any(gravi_) else ''))
        if SM.confermata(vsola, sp_, altre_, gravi_):
            att.append(f'frase {j + 1} a {SE.minuto(f["start"])}: con la musica {vm[-1]:.2f} alla prima lettura, poi {" e ".join(f"{x:.2f}" for x in altre_)}')
            vm[-1] = float(np.median([vm[-1]] + altre_))
    righe[j]['mix'] = round(vm[-1], 3)
    k_, a_ = SE.frase(j + 1, f["start"], testi[j], sentito, lambda: rileggi(j, f, os.path.join(mix_d, 'voce-sola.wav'))); att.extend(a_)
    for x in k_: soglia(False, x); cambiate.add(j)
    soglia(vm[-1] >= 0.9, f'frase {j + 1} con la musica sotto riletta a {vm[-1]:.2f} < 0,90')
L('Whisper sul video con la musica: min ' + f'{min(vm):.2f}, media {np.mean(vm):.2f}, sotto 0,90: {sum(1 for x in vm if x < 0.9)}')
e = subprocess.run(['ffmpeg', '-nostats', '-i', video, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
lu, tp = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', e)[-1]), float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', e)[-1])
L(f'video: {lu:.1f} LUFS, true peak {tp:.1f} dBFS')
soglia(abs(lu + 14) <= 0.5 and tp <= -1.0, f'volume {lu:.1f} LUFS o picco {tp:.1f} fuori (-14 +-0,5, picco <= -1)')
if cop.get('metodo') == 5:   # voce nuova (29/12), generata a pezzi in lavori diversi: tono e ritmo delle frasi unite, solo da ascoltare
    coe = None
    try: import voce5_lungo; coe, strane = voce5_lungo.coerenza(clip, testi, VERI); L(coe); att.extend(strane)
    except Exception as e: L(f'coerenza: non misurata ({type(e).__name__}: {str(e)[:120]})')   # serve solo a segnalare: mai perdere per lei un video montato
for a in att: L('da ascoltare: ' + a)
for k in ko: L('NON PASSA: ' + k)
# scatti nati nel mix o nella codifica, su tutto il video finito, giunture comprese (24/12, Orchestratore): bloccanti
import scatti_mix
try:
    for x in scatti_mix.controlla(mix_d, video): soglia(False, x)
except Exception as e:   # mai un video che passa senza questa misura
    soglia(False, f'scatti del video: non misurati ({type(e).__name__})')
L('ESITO: ' + ('PASSA' if not ko else f'NON PASSA ({len(ko)})'))
for x in ko[:30]: L('KO: ' + x)
# 25/12 (audit e yt-lunghi): frasi riparate nel job audio, con l esito vero sul video finito
try: import riparate; rip = riparate.finale(mix_d, [0.0 if j in cambiate else v for j, v in enumerate(vm)], 'ko')
except Exception as e: rip = []; L(f'frasi riparate: elenco saltato ({type(e).__name__})')
_m = json.dumps(dict(  # default=float: i numeri di numpy (float32) non sono serializzabili (errore del 23/12 dopo l ESITO)
          esito='PASSA' if not ko else 'NON PASSA', non_passa=ko, da_ascoltare=att, click_vero=round(CLICK_VERO, 1),
               somiglianza_media=round(float(np.mean(som)), 3), utmos_medio=round(float(np.mean(ut)), 2), robotico_max=round(max(rob), 2),
               fondo_traccia=round(fondo_tr, 1), bak_medio=round(bak_tr, 2), voce_sopra_musica_min=round(float(np.nanmin(sopra)), 1) if sopra else None,
               whisper_mix_min=round(min(vm), 3), lufs=lu, true_peak=tp, frasi=righe, **({'frasi_riparate': rip} if rip else {}), **({'metodo': 5, 'coerenza': coe} if cop.get('metodo') == 5 else {}), **({'cadenza': True} if cop.get('cadenza') else {})), default=float)
# 23/12 sera: NaN (fondo non misurabile in una frase senza pause) non e JSON valido e K-Hub non lo legge: diventa null
json.dump(json.loads(_m, parse_constant=lambda c: None), open('misura.json', 'w'), indent=1, allow_nan=False)
