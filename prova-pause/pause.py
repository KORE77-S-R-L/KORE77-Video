# Misura di pause, respiri e code della voce (23/12, richiesta di audit-dicembre): stessa logica della validazione dei click.
# Misura il parlato vero di Dino (riferimento rif e registrazioni tenute da parte) e le prese sintetiche pulite (le 47 frasi del
# prototipo del video lungo, con le impostazioni di produzione di voce.py), poi quattro negativi costruiti in automatico che la misura
# deve cogliere. Propone le soglie col margine sul vero e conta quante prese buone verrebbero bocciate. Nel log solo numeri.
#   python prova-pause/pause.py /tmp/rif.flac /tmp/tenuto.flac frasi/ mix/
import sys, os, json
import numpy as np, soundfile as sf, librosa

SR = 48000
F = 480   # blocchi da 10 ms
RIF, TEN, FRASI, MIX = sys.argv[1:5]


def L(*a): print(*a, flush=True)


def leggi(p):
    x, sr = sf.read(p, dtype='float32')
    if x.ndim > 1: x = x.mean(axis=1)
    return x if sr == SR else librosa.resample(x, orig_sr=sr, target_sr=SR)


def db(x): return 20 * np.log10(np.sqrt(np.mean(np.square(x))) + 1e-9)


def blocchi(x):
    n = len(x) // F
    b = x[:n * F].reshape(n, F)
    e = 20 * np.log10(np.sqrt((b ** 2).mean(axis=1)) + 1e-9)
    # piattezza spettrale: il respiro e un fruscio (piatto), la voce ha armoniche (non piatta)
    S = np.abs(np.fft.rfft(b * np.hanning(F), axis=1)) + 1e-9
    fl = np.exp(np.mean(np.log(S), axis=1)) / np.mean(S, axis=1)
    return e, fl


def analizza(x):
    """Parlato: blocchi entro 30 dB dal livello del parlato (95 percentile). Pause: tratti sotto quella soglia fra due parti parlate,
    di almeno 60 ms. Respiro: dentro una pausa, il tratto piu forte di almeno 80 ms con fruscio (piattezza >= 0,25) sopra il fondo.
    Coda: livello massimo (blocchi da 10 ms) dopo l ultima parola, escluse dissolvenza e ultimi 20 ms."""
    e, fl = blocchi(x)
    liv = np.percentile(e, 95); voce = e > liv - 30
    idx = np.where(voce)[0]
    if len(idx) == 0: return None
    a, b = idx[0], idx[-1]
    pause, resp = [], []
    i = a
    while i <= b:
        if not voce[i]:
            j = i
            while j <= b and not voce[j]: j += 1
            if j - i >= 6:
                pause.append((j - i) * 10)
                seg_e, seg_f = e[i:j], fl[i:j]
                br = [k for k in range(len(seg_e)) if seg_f[k] >= 0.25 and seg_e[k] > liv - 50]
                if len(br) >= 8: resp.append(float(np.max(seg_e[br]) - liv))
            i = j
        else: i += 1
    dopo = e[b + 1: max(b + 1, len(e) - 2)]
    coda = float(np.max(dopo) - liv) if len(dopo) else float('nan')
    return dict(pause=pause, resp=resp, coda=coda, coda_ms=len(dopo) * 10, liv=float(liv), sec=len(x) / SR)


def gap_mix(v, tempi):
    """Silenzio vero fra la fine del parlato di una frase e l inizio della successiva nel montaggio (voce sola)."""
    e, _ = blocchi(v); liv = np.percentile(e, 95); voce = e > liv - 30; g = []
    fr = tempi['frasi']
    for i in range(len(fr) - 1):
        a = int((fr[i]['start'] + fr[i]['dur'] * 0.5) * 100); b = int((fr[i + 1]['start'] + fr[i + 1]['dur'] * 0.5) * 100)
        z = voce[a:b]; k = np.where(z)[0]
        if not len(k): continue
        # ultimo blocco parlato della frase i e primo della i+1: il silenzio piu lungo nel tratto fra le due meta
        best, run = 0, 0
        for s in z:
            run = 0 if s else run + 1; best = max(best, run)
        g.append(best * 10)
    return g


# ---- vero: rif (parlato continuo) e tenuto (registrazioni brevi con 1 s di pausa messa a mano fra l una e l altra)
rif = leggi(RIF); ten = leggi(TEN)
A_rif = analizza(rif)
# il tenuto si divide nelle sue registrazioni (silenzi lunghi messi a mano), ognuna si misura da sola come una presa
iv = librosa.effects.split(ten, top_db=35); seg = []
for a, b in iv:
    if seg and (a - seg[-1][1]) / SR < 0.6: seg[-1][1] = b
    else: seg.append([a, b])
reg = [ten[max(0, a - 2400):b + 9600] for a, b in seg if (b - a) / SR >= 0.8]   # 50 ms prima, 200 ms dopo
A_ten = [analizza(r) for r in reg]
vp = A_rif['pause'] + sum((a['pause'] for a in A_ten if a), [])
vr = A_rif['resp'] + sum((a['resp'] for a in A_ten if a), [])
L(f'vero: rif {A_rif["sec"]:.1f}s, {len(A_rif["pause"])} pause (ms) {sorted(A_rif["pause"])}')
L(f'vero: tenuto {len(reg)} registrazioni, pause interne {sorted(sum((a["pause"] for a in A_ten if a), []))}')
L(f'vero: respiri (dB sotto il parlato) {sorted(round(r, 1) for r in vr)}')
L(f'vero: code del tenuto (dB sotto il parlato, max dopo l ultima parola) min {min(a["coda"] for a in A_ten):.1f} max {max(a["coda"] for a in A_ten):.1f}')

# ---- sintetico: le 47 prese pulite del prototipo (rifinite come in produzione)
n = len([f for f in os.listdir(FRASI) if f.startswith('f-') and f.endswith('.wav')])
S = [analizza(leggi(os.path.join(FRASI, f'f-{i}.wav'))) for i in range(n)]
sp = sum((s['pause'] for s in S), []); sr_ = sum((s['resp'] for s in S), [])
L(f'sintetico: {n} prese, {len(sp)} pause interne, durate ms min {min(sp) if sp else 0} p50 {int(np.median(sp)) if sp else 0} max {max(sp) if sp else 0}')
L(f'sintetico: respiri {len(sr_)}, livello max {max(sr_) if sr_ else float("nan"):.1f} dB sotto il parlato')
L(f'sintetico: code min {min(s["coda"] for s in S):.1f} p90 {np.percentile([s["coda"] for s in S], 90):.1f} max {max(s["coda"] for s in S):.1f} dB')
tempi = json.load(open(os.path.join(MIX, 'tempi.json')))
gm = gap_mix(leggi(os.path.join(MIX, 'voce-sola.wav')), tempi)
L(f'montaggio: {len(gm)} giunture, silenzio fra le frasi ms min {min(gm)} p10 {int(np.percentile(gm, 10))} p50 {int(np.median(gm))} max {max(gm)}')

# ---- soglie dal vero con margine
P_MIN = 150                                            # sotto, due frasi suonano attaccate (giunture del montaggio)
P_MAX = int(max(vp) * 1.5) if vp else 1500             # pause interne: oltre una volta e mezza la piu lunga vera
P_MAX = max(P_MAX, 900)
R_MAX = (max(vr) + 6) if vr else -24.0                 # respiro: al massimo 6 dB piu forte del piu forte vero
CODA_MAX = max(a['coda'] for a in A_ten) + 6           # coda: al massimo 6 dB sopra la coda vera piu forte
L(f'soglie proposte: giuntura >= {P_MIN} ms; pausa interna <= {P_MAX} ms; respiro <= {R_MAX:.1f} dB sotto il parlato; coda <= {CODA_MAX:.1f} dB sotto il parlato')


def boccia(a, gap=None):
    m = []
    if gap is not None and gap < P_MIN: m.append(f'giuntura {gap} ms')
    if gap is not None and gap > 2000: m.append(f'giuntura lunga {gap} ms')
    if a['pause'] and max(a['pause']) > P_MAX: m.append(f'pausa {max(a["pause"])} ms')
    if a['resp'] and max(a['resp']) > R_MAX: m.append(f'respiro {max(a["resp"]):.1f} dB')
    if not np.isnan(a['coda']) and a['coda'] > CODA_MAX: m.append(f'coda {a["coda"]:.1f} dB')
    return m


bs = [i for i, s in enumerate(S) if boccia(s)]
L(f'prese buone bocciate: {len(bs)} su {n} ({100 * len(bs) / n:.0f}%): ' + '; '.join(f'{i + 1}: ' + ', '.join(boccia(S[i])) for i in bs))
L(f'giunture bocciate: {sum(1 for g in gm if g < P_MIN or g > 2000)} su {len(gm)}')
vb = [i for i, a in enumerate(A_ten) if a and boccia(a)]
L(f'registrazioni vere bocciate: {len(vb)} su {len(A_ten)}; rif: ' + (', '.join(boccia(A_rif)) or 'passa'))

# ---- negativi costruiti in automatico: ognuno deve essere colto
x0, x1 = leggi(os.path.join(FRASI, 'f-0.wav')), leggi(os.path.join(FRASI, 'f-1.wav'))
def unisci(a, b, ms): return np.concatenate([a, np.zeros(int(ms * SR / 1000), np.float32), b])
def gap_di(y):
    e, _ = blocchi(y); liv = np.percentile(e, 95); v = e > liv - 30; m = len(x0) // F
    best, run = 0, 0
    for s in v[max(0, m - 60):m + 260]:
        run = 0 if s else run + 1; best = max(best, run)
    return best * 10
ok = []
g_c = gap_di(unisci(x0, x1, 20)); ok.append(('frasi attaccate (20 ms)', g_c < P_MIN, f'{g_c} ms'))
g_b = gap_di(unisci(x0, x1, 450)); ok.append(('giuntura normale (450 ms) non bocciata', P_MIN <= g_b <= 2000, f'{g_b} ms'))
lunga = analizza(np.concatenate([x0[:len(x0) // 2], np.zeros(int(2.2 * SR), np.float32), x0[len(x0) // 2:]]))
ok.append(('pausa troppo lunga (2,2 s in mezzo)', bool(lunga['pause']) and max(lunga['pause']) > P_MAX, f'{max(lunga["pause"]) if lunga["pause"] else 0} ms'))
rng = np.random.default_rng(7)
br = rng.standard_normal(int(0.35 * SR)).astype(np.float32); br = np.convolve(br, np.ones(6) / 6, 'same')
br *= np.hanning(len(br)); br *= 10 ** ((A_rif['liv'] - 12) / 20) / (np.sqrt(np.mean(br ** 2)) + 1e-9)   # 12 dB sotto il parlato
y = unisci(x0, x1, 700); c = len(x0) + int(0.18 * SR); y[c:c + len(br)] += br
rr = analizza(y); ok.append(('respiro finto forte (12 dB sotto il parlato)', bool(rr['resp']) and max(rr['resp']) > R_MAX, f'{max(rr["resp"]) if rr["resp"] else float("nan"):.1f} dB'))
t = np.arange(int(0.25 * SR)) / SR; hum = (np.sin(2 * np.pi * 180 * t) + 0.5 * rng.standard_normal(len(t))).astype(np.float32)
hum *= 10 ** ((analizza(x0)['liv'] - 25) / 20) / (np.sqrt(np.mean(hum ** 2)) + 1e-9)   # 25 dB sotto il parlato
cc = analizza(np.concatenate([x0, hum, np.zeros(int(0.05 * SR), np.float32)]))
ok.append(('coda con un suono residuo (25 dB sotto il parlato)', cc['coda'] > CODA_MAX, f'{cc["coda"]:.1f} dB'))
for nome, preso, val in ok: L(f'negativo {nome}: {val}, ' + ('COLTO' if preso else 'NON COLTO'))
L('ESITO: ' + ('la misura coglie tutti i negativi' if all(p for _, p, _ in ok) else 'la misura NON coglie tutti i negativi') +
  f'; prese buone bocciate {len(bs)}/{n}')
