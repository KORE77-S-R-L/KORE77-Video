"""
Voce 4 (scelta di Dino, 27/12): stesso motore di oggi, riferimento nuovo e frasi dette a PEZZI di 2-3, da 8 a 14 secondi, poi tagliate.
Si accende solo con VOCE_RIF=4 (video/voce.py); assente, questo file non viene nemmeno caricato. Lo usano i reel (Voce4.genera) e i video
lunghi (Voce4.pezzo). Nel log solo numeri: mai i testi, mai le parole lette.

Ricetta: riferimento di 10,1 s cosi com e, espressivita 0,55, cfg 0,4, temperatura 0,6. Al montaggio la velocita va verso VEL_BERSAGLIO
sillabe al secondo e le pause interne da PAUSA_MIN in su si allungano; poi la rifinitura di sempre.

Regola delle misure (audit, 27/12): sul PEZZO finito somiglianza alle registrazioni vere almeno V.SOMIGLIANZA_MIN, timbro contro la voce
scelta almeno TIMBRO_PEZZO e mai un tratto da 5 s sotto TIMBRO_TRATTO, enfasi fino a ENFASI_MAX, scatto fino a V.SCATTO_MAX, parole uguali
al testo in due letture (medium e large-v3), per intero e frase per frase dopo il taglio. La frase sola ha solo un freno contro un altra
voce, TIMBRO_FRASE. Le soglie non si abbassano: un pezzo senza presa valida ferma la voce e il motivo dice quale misura e caduta.

Frase per frase (28/12): un pezzo intero deve avere tutto giusto nella stessa presa e succede in circa una su sei. Se dopo PRESE_PRIMA prese
non ne passa nessuna, si uniscono frasi giuste di prese diverse, tagliate nel punto piu quieto delle pause; le combinazioni si montano, si
mettono in fila per timbro misurato e le prime COMPOSTE passano gli STESSI controlli del pezzo intero, piu quello sulle giunture.

Frase sola (28/12, dopo il reel caduto per un "no"): parole in due letture, scatto, timbro, enfasi, fine e "no" isolato si controllano gia
sulla singola frase, con le stesse soglie, e si unisce solo cio che li passa; alla fine si ricontrolla tutto. Se il pezzo ancora manca si
rigenera la sola frase con meno prese buone, non il pezzo.
"""
import difflib, itertools, json, math, os, re, shutil, subprocess, time

TIMBRO_PEZZO, TIMBRO_TRATTO, TIMBRO_FRASE, ENFASI_MAX = 0.813, 0.763, 0.580, 5.5
VEL_BERSAGLIO, VEL_LIMITI = 7.2, (0.90, 1.12)
PAUSA_MIN, PAUSA_MAX, PAUSA_GIRO = 0.25, 0.72, (1.6, 1.25, 1.9, 1.4)
PEZZO_S, PAROLE_S = (8.0, 14.0), 3.3   # durata del pezzo e ritmo medio misurato sulle prime 30 frasi
PAUSA_MAX_NO = 0.50   # con un "no" isolato nel pezzo le pause si allungano fin qui: oltre, il montaggio da solo portava il silenzio prima del "no" fuori da V.NO_PAUSA (600 ms)
FINESTRA_S = 5.0   # durata su cui e tarata TIMBRO_TRATTO: la fine di una frase piu corta si misura solo nel pezzo
GREZZA_MIN = 0.80   # parole della presa grezza: sotto, non si monta nemmeno. Non e una soglia di uscita: quella resta parole uguali, due letture
PRESE_PRIMA = 5   # prese di ogni pezzo prima di scegliere, anche se la prima e gia valida (vince il timbro piu alto)
TETTO_DURATA, GETTONI_S = 1.7, 25   # una presa oltre 1,7 volte la stima e il motore che inventa: si ferma li e non vale (25 gettoni al secondo)
MONTATE, COMPOSTE, COMPONI_S = 24, 4, 240   # combinazioni montate e misurate senza riletture, controllate per intero, secondi tenuti da parte per pezzo
MINUTI, MINUTI_TT, MINUTI_ALTRA, MINUTI_FINE = 40, 8, 5, 50   # dall avvio della voce: reel, frasi di TikTok, cambio di un pezzo, oltre non si comincia piu nulla (il passo si ferma a 58)
# Giunture fra due frasi di prese diverse: salto dalla prima alla seconda dentro la fascia (percentili 2,5 e 97,5) dei 62 passaggi naturali, cioe
# fra frasi vicine della STESSA presa, nelle 60 prese valide misurate il 27/12. tono, giunta: semitoni (tutta la frase, 1,5 s ai lati); vol, volm:
# dB (1,5 s ai lati, tutta la frase); ritmo: sillabe al secondo; fondo: dB del rumore negli ultimi e nei primi 120 ms attorno alla giuntura
GIUNTURE = {'tono': (-1.6403, 2.8002), 'giunta': (-3.0158, 4.3939), 'vol': (-1.6133, 6.4629), 'volm': (-1.7050, 1.5132), 'ritmo': (-1.2944, 1.3385), 'fondo': (-38.1192, 1.9277)}
IMPOSTAZIONI = dict(exaggeration=0.55, cfg_weight=0.4, temperature=0.6)
SR = 48000
NUMERI = 'zero uno due tre quattro cinque sei sette otto nove dieci'.split()


# il modello con cui e stata scelta la voce: la libreria di suo prende sempre l ultima versione pubblicata, che potrebbe cambiare voce
MODELLO, REVISIONE = 'ResembleAI/chatterbox', '5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18'
PESI = {'t3_mtl23ls_v2.safetensors': 'b1237586127ce98e7800a68e49938eb5092846862aabcb6e17b2fda7889a6c75', 's3gen.pt': '9b9ff07e60b20c136e2b1b3d7563a24604e8d2c4c267888d1ee929dd0151d2a3',
        've.pt': '4b16d836bc598509860f6fa068165a8bb5e9ac84f05582dfcf278a5a372879f1', 'conds.pt': '6552d70568833628ba019c6b03459e77fe71ca197d5c560cef9411bee9d87f4e'}


def carica(Modello):
    """Chatterbox alla versione della scelta, con i pesi controllati. Se non torna si ferma tutto: mai un modello diverso."""
    import hashlib
    from huggingface_hub import snapshot_download
    d = snapshot_download(MODELLO, revision=REVISIONE, allow_patterns=[*PESI, 'grapheme_mtl_merged_expanded_v1.json', 'Cangjie5_TC.json'])
    for n, sha in PESI.items():
        with open(os.path.join(d, n), 'rb') as f:
            if hashlib.file_digest(f, 'sha256').hexdigest() != sha: raise ValueError('pesi del modello diversi: ' + n)
    from pathlib import Path
    return Modello.from_local(Path(d), 'cpu')


# ---- testo ----
def _pulito(s):
    s = re.sub(r'\b(10|\d)\b', lambda m: NUMERI[int(m[0])], s.lower().replace('\u2019', "'").replace('`', "'"))
    return re.sub(r'[^a-zàèéìòù0-9]+', ' ', s).strip()


def uguale(V, testo, letto):
    """Stesse parole. Si perdona solo la grafia: elisione scritta intera (com'era, come era), spazi attorno all apostrofo, numeri in cifre
    fino a dieci e le varianti gia ammesse da voce.py (KORE77, trattini). Una parola diversa non passa mai."""
    forma = []
    for w in re.split(r"[^a-zàèéìòù0-9']+", testo.lower().replace('\u2019', "'")):
        p = [re.escape(x) for x in w.split("'") if x]
        if p: forma.append(p[0] + '[aeio]? ?' + p[1] if len(p) == 2 else ' ?'.join(p))
    return re.fullmatch(' '.join(forma), _pulito(letto)) is not None or V.voto(testo, letto) >= 0.9999


def stima(testo): return len(testo.split()) / PAROLE_S


def dividi(testi):
    """Pezzi di 2-3 frasi di seguito, il piu possibile fra 8 e 14 s stimati. Una frase sola resta sola soltanto se il testo ne ha una."""
    n = len(testi)
    if n <= 1: return [list(range(n))] if n else []
    d = [stima(t) for t in testi]; meglio = {0: (0.0, [])}
    for j in range(2, n + 1):
        for k in (2, 3):
            if j - k not in meglio: continue
            s = sum(d[j - k:j]); costo = meglio[j - k][0] + max(0, PEZZO_S[0] - s) + 2 * max(0, s - PEZZO_S[1]) + 0.01 * abs(s - 11)
            if j not in meglio or costo < meglio[j][0]: meglio[j] = (costo, meglio[j - k][1] + [list(range(j - k, j))])
    return meglio[n][1]


# ---- suono: stessi conti della prova scelta da Dino (blocchi di 20 ms ogni 10) ----
def _leggi(f, sr=SR):
    import numpy as np
    r = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '1', '-ar', str(sr), '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).copy()


def _scrivi(x, f, sr=SR):
    import numpy as np
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'pcm_s24le', f], input=np.asarray(x, np.float32).tobytes(), check=True)


def _livelli(x):
    import numpy as np
    c = np.concatenate([[0.0], np.cumsum(np.asarray(x, np.float64) ** 2)]); i = np.arange(0, max(0, len(x) - 959), 480)
    return 10 * np.log10(np.maximum(c[i + 960] - c[i], 0) / 960 + 1e-14)


def _silenzi(d, minimo):
    pk = sorted(d)[int(len(d) * .95)]; S, i = [], 0
    while i < len(d):
        if d[i] >= pk - 30: i += 1; continue
        j = i
        while j < len(d) and d[j] < pk - 30: j += 1
        if j - i >= minimo: S.append((i, j))
        i = j
    return pk, S


def _sfuma(x, inizio=True, fine=True):
    import numpy as np
    r = np.arange(240, dtype=np.float32) / 240
    if inizio: x[:240] *= r
    if fine: x[-240:] *= r[::-1]
    return x


def _riempi(x, p, k):
    """k campioni di fondo vero presi prima di p, avanti e indietro: mai silenzio digitale."""
    import numpy as np
    h = min(1440, p); r = np.arange(k) % (2 * h); return x[p - 1 - np.where(r < h, r, 2 * h - 1 - r)]


def pausa_massima(V, testi): return PAUSA_MAX_NO if any(V.no_isolati(t)[0] for t in testi) else PAUSA_MAX


def monta_pezzo(V, src, out, vel, tmp='/tmp/v4m', pausa_max=PAUSA_MAX):
    """Dalla presa grezza al pezzo finito: bordi, velocita, pause, rifinitura di sempre."""
    import numpy as np
    x = _leggi(src); d = _livelli(x); pk = sorted(d)[int(len(d) * .95)]; su = np.where(d > pk - 32)[0]
    x = _sfuma(x[max(0, su[0] - 3) * 480:min(len(x), (su[-1] + 6) * 480)]); _scrivi(x, tmp + '-t.wav')
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', tmp + '-t.wav', '-af', f'atempo={vel:.3f}', '-c:a', 'pcm_s24le', tmp + '-u.wav'], check=True)
    x = _leggi(tmp + '-u.wav'); d = _livelli(x); pezzi, c, g = [], 0, 0
    for i, j in _silenzi(d, 10)[1]:
        T = (j - i) * .01
        if T < PAUSA_MIN: continue
        n = round((min(pausa_max, T * PAUSA_GIRO[g % 4]) - T) * SR); g += 1
        if n < 480: continue
        b = i + 2 + int(np.argmin(d[i + 2:j - 2])); lo = b * 480 + 480
        pezzi += [x[c:lo], _riempi(x, lo, n)]; c = lo
    _scrivi(np.concatenate(pezzi + [x[c:]]), tmp + '-t.wav'); V.rifinisci(tmp + '-t.wav', out)
    for f in (tmp + '-t.wav', tmp + '-u.wav'): os.remove(f)


def confini(V, testi, parole, x):
    """Per ogni giuntura fra due frasi il silenzio (blocchi da 10 ms) in cui tagliare, o None: il punto lo danno le parole lette."""
    d = _livelli(x); S = _silenzi(d, 8)[1]; T = [V.norm(t) for t in testi]; atteso = [w for t in T for w in t]
    pl = [(n, a, b) for w, a, b in parole for n in V.norm(w)]; dove = {}
    for a, b, k in difflib.SequenceMatcher(None, atteso, [p[0] for p in pl], autojunk=False).get_matching_blocks():
        for q in range(k): dove[a + q] = b + q
    out, k = [], 0
    for t in T[:-1]:
        k += len(t); prima, dopo = dove.get(k - 1), dove.get(k)
        if prima is None and dopo is None: return None
        z = (pl[prima][2] + pl[dopo][1]) / 2 if prima is not None and dopo is not None else pl[prima][2] + .05 if prima is not None else pl[dopo][1] - .05
        vicini = [(a, b) for a, b in S if a > 3 and b < len(d) - 3 and abs((a + b) / 200 - z) < .9]
        if not vicini: return None
        c = max(vicini, key=lambda s: (s[1] - s[0]) * math.exp(-(((s[0] + s[1]) / 200 - z) / .35) ** 2))
        if out and c[0] <= out[-1][1]: return None
        out.append(c)
    return out


def taglia(x, conf):
    """Frasi e pause: ai lati del taglio resta fino a 120 ms di silenzio vero. La pausa e fuori dai bordi dei file (0 = attaccati)."""
    mg = lambda c: min(12, (c[1] - c[0]) >> 1); out, pause, n = [], [], len(conf) + 1
    for i in range(n):
        p, c = conf[i - 1] if i else None, conf[i] if i < n - 1 else None
        a, b = (p[1] - mg(p)) * 480 if p else 0, min(len(x), (c[0] + mg(c) + 1) * 480) if c else len(x)
        out.append(_sfuma(x[a:b].copy(), inizio=bool(p), fine=bool(c)))
        if c: pause.append(round(max(0, (c[1] - mg(c)) - (c[0] + mg(c) + 1)) * .01, 2))
    return out, pause


# ---- ritmo ed enfasi ----
def _sill(w): return len(re.findall('[aeiouàèéìòùáíóú]+', w.lower()))


def ritmo(W):
    """Sillabe al secondo: mediana su finestre di 5 parole senza pause dentro."""
    import numpy as np
    v = [sum(_sill(z[0]) for z in w) / max(w[-1][2] - w[0][1], .1) for w in (W[i:i + 5] for i in range(len(W) - 4)) if max(q[1] - o[2] for o, q in zip(w, w[1:])) < .12]
    return float(np.median(v)) if v else None


def velocita(sil): return min(VEL_LIMITI[1], max(VEL_LIMITI[0], VEL_BERSAGLIO / sil))


def _spicco(x, W):
    import numpy as np, librosa
    f0, v, _ = librosa.pyin(x, fmin=60, fmax=350, sr=16000, frame_length=1024, hop_length=160); t = np.arange(len(f0)) * .01; ok = v & np.isfinite(f0)
    if ok.sum() < 40: return None
    st = 12 * np.log2(f0[ok] / np.median(f0[ok])); tt = t[ok]
    H = [np.percentile(h, 90) for w, a, b in W if _sill(w) >= 2 and b - a >= .1 for h in [st[(tt >= a) & (tt <= b)]] if len(h) > 3]
    return float(max(H) - np.median(H)) if len(H) >= 3 else None


def enfasi(x, W):
    """Quanto la parola piu alta di ogni gruppo di respiro spicca sulle altre, in semitoni, in media sui gruppi (x a 16 kHz)."""
    import numpy as np, librosa
    db = 20 * np.log10(librosa.feature.rms(y=x, frame_length=320, hop_length=160)[0] + 1e-7); pk = np.percentile(db, 95); giu = db < pk - 30; tg, i = [], 0
    while i < len(db):
        if not giu[i]: i += 1; continue
        j = i
        while j < len(db) and giu[j]: j += 1
        if j - i >= 20 and i > 0 and j < len(db): tg.append((i + j) * .005)
        i = j
    G = {}
    for w in W: G.setdefault(sum((w[1] + w[2]) / 2 > z for z in tg), []).append(w)
    r = []
    for g in G.values():
        a, b = max(0, g[0][1] - .05), g[-1][2] + .05; s = _spicco(x[int(a * 16000):int(b * 16000)], [(w, p - a, q - a) for w, p, q in g])
        if s is not None: r.append(s)
    return round(float(np.mean(r)), 2) if r else None


# ---- giunture ----
def _f0(x):
    """Semitoni sopra 100 Hz, blocchi di 40 ms ogni 10 (x a 16 kHz)."""
    import numpy as np
    W, lo, hi, o = 640, 16000 // 300, 16000 // 70, []; k = np.arange(0, W, 2); z = k[None] + np.arange(1, hi + 1)[:, None]
    for i in range(0, len(x) - 2 * W, 160):
        if np.sqrt(np.mean(x[i:i + W] ** 2)) < .01: continue
        q = ((x[i + k][None] - x[i + z]) ** 2).sum(1); d = np.concatenate([[0], q * np.arange(1, hi + 1) / np.maximum(np.cumsum(q), 1e-12)])
        t = next((t for t in range(lo, hi) if d[t] < .15 and d[t] <= d[t + 1]), None)
        if t: o.append(12 * math.log2(160 / t))
    return o


def _volume(x):
    import numpy as np
    E = 10 * np.log10((x[:len(x) // 320 * 320].reshape(-1, 320) ** 2).mean(1) + 1e-12); q = E[E > E.max() - 25]; return float(10 * np.log10(np.mean(10 ** (q / 10)))), len(q) * .02


def _fondo(x, fine):
    """Rumore di fondo nei 120 ms accanto alla giuntura, senza la dissolvenza; nan se li non c e silenzio."""
    import numpy as np
    liv = lambda y: np.array([10 * np.log10(np.mean(np.asarray(y[i:i + 320], np.float64) ** 2) + 1e-12) for i in range(0, len(y) - 319, 160)])
    v = liv(x[-1920:-80] if fine else x[80:1920]); v = v[v < np.percentile(liv(x), 95) - 30]; return float(np.median(v)) if len(v) else math.nan


def lato(f, testo):
    """Misure di una frase che servono ai suoi due passaggi."""
    x = _leggi(f, 16000); n = 24000; st = lambda a: sorted(a)[len(a) >> 1] if a else math.nan; db, s = _volume(x)
    return dict(tono=st(_f0(x)), i=st(_f0(x[:n])), f=st(_f0(x[-n:])), db=db, dbi=_volume(x[:n])[0], dbf=_volume(x[-n:])[0], ritmo=_sill(testo) / s, fi=_fondo(x, False), ff=_fondo(x, True))


def passaggio(A, B, fondo=True):
    """Salti fra due frasi (misure di lato) e quelli fuori fascia. Una misura che manca e fuori. Senza fondo sulle frasi non ancora montate:
    la rifinitura ha gia tolto il silenzio ai bordi e li non si misura."""
    g = dict(tono=B['tono'] - A['tono'], giunta=B['i'] - A['f'], vol=B['dbi'] - A['dbf'], volm=B['db'] - A['db'], ritmo=B['ritmo'] - A['ritmo'])
    if fondo: g['fondo'] = B['fi'] - A['ff']
    return {k: round(float(q), 2) for k, q in g.items()}, [k for k, q in g.items() if not GIUNTURE[k][0] <= q <= GIUNTURE[k][1]]


def giudica(r):
    """Prima misura caduta, o None. Una misura che manca non passa mai: e un controllo che non ha lavorato. Senza enfasi (meno di tre
    parole piene in ogni gruppo) decide il resto, come nelle prove."""
    if not r.get('parole'): return 'parole'
    if r.get('vera') is None or r.get('timbro') is None or r.get('tratto') is None or r.get('coda') is None or r.get('scatto') is None: return 'misura mancante'
    if r['vera'] < r['vera_min']: return 'somiglianza'
    if r['timbro'] < TIMBRO_PEZZO: return 'timbro'
    if min(r['tratto'], r['coda']) < TIMBRO_TRATTO: return 'tratto'
    if r.get('enfasi') is not None and r['enfasi'] > ENFASI_MAX: return 'enfasi'
    if r['scatto'] > r['scatto_max'] or r.get('clip'): return 'suono'
    return None


class Voce4:
    def __init__(self, V, rif, centro):
        if not os.path.exists(rif): raise V.Paracadute('riferimento della voce 4 mancante')
        import numpy as np
        self.V, self.rif = V, rif; self.U = np.array(json.load(open(centro)), dtype=np.float32); self.U /= np.linalg.norm(self.U)
        self.ec = self.wl = None; self.tenute = {}; self.pezzi_fatti = []; self.contatore = 0; self.misurate, self.provate = {}, set()

    # ---- strumenti ----
    def _emb(self, x):
        import numpy as np, torch
        if self.ec is None:
            from speechbrain.inference.speaker import EncoderClassifier
            self.ec = EncoderClassifier.from_hparams(source='/tmp/ecapa-src', savedir='/tmp/ecapa', run_opts={'device': 'cpu'})
        e = self.ec.encode_batch(torch.tensor(x).unsqueeze(0)).squeeze().detach().numpy(); return e / np.linalg.norm(e)

    def timbri(self, x): return [float(self._emb(x[i:i + 80000]) @ self.U) for i in range(0, max(1, len(x) - 79999), 40000)]

    def coda(self, x):
        """Timbro degli ultimi 5 s: le finestre di timbri partono ogni 2,5 s e la fine del pezzo poteva restare fuori."""
        return float(self._emb(x[-80000:]) @ self.U)

    def leggi(self, wm, f):
        W = [(w.word.strip(), float(w.start), float(w.end)) for s in wm.transcribe(f, language='it', beam_size=5, word_timestamps=True)[0] for w in (s.words or [])]
        return W, ' '.join(w[0] for w in W)

    def rileggi(self, f):
        if self.wl is None:
            from faster_whisper import WhisperModel
            self.wl = WhisperModel('large-v3', device='cpu', compute_type='int8')
        return ' '.join(s.text.strip() for s in self.wl.transcribe(f, language='it', beam_size=5)[0])

    # ---- una presa ----
    def _genera(self, m, testo, g, piu=0.0):
        """Una presa grezza in g. Torna la misura caduta (vuota, fuga) o None."""
        import soundfile as sf
        tetto = int(GETTONI_S * (TETTO_DURATA * stima(testo) + piu)); vera = m.t3.inference
        m.t3.inference = lambda *a, **k: vera(*a, **{**k, 'max_new_tokens': tetto})   # la libreria non lascia scegliere il tetto da generate()
        try: w = m.generate(self.V.pron(testo), language_id='it', audio_prompt_path=self.rif, **IMPOSTAZIONI)
        finally: m.t3.inference = vera
        if self.V.presa_vuota(w, m.sr): return 'vuota'
        if w.shape[-1] / m.sr * GETTONI_S >= tetto - 3: return 'fuga'
        sf.write(g, w.squeeze().detach().cpu().numpy(), m.sr)

    def presa(self, m, wm, testi, base):
        """Genera, monta e misura una presa del pezzo. Torna un dizionario con 'ko' (misura caduta o None), 'file' e 'pause'."""
        g = base + '-g.wav'; ko = self._genera(m, ' '.join(testi), g); return {'ko': ko} if ko else dict(self.valuta(wm, testi, g, base), g=g)

    def sola(self, m, wm, testi, i, base):
        """Una presa della sola frase i del pezzo, controllata come le frasi tagliate da una presa intera. Non vale mai come pezzo."""
        import numpy as np
        g = base + '-g.wav'; ko = self._genera(m, testi[i], g, .6)
        if ko: return {'ko': ko, 'sola': i, 'tagliate': []}
        x = _leggi(g); d = _livelli(x); su = np.where(d > sorted(d)[int(len(d) * .95)] - 32)[0]   # ai lati al piu 150 ms di silenzio vero, come mezza pausa
        c = self.frase(wm, _sfuma(x[max(0, su[0] - 15) * 480:min(len(x), (su[-1] + 16) * 480)].copy()), testi[i], i, base)
        return {'ko': c['ko'] or 'sola', 'sola': i, 'tagliate': [] if c['ko'] else [c], 'cadute': [c['ko']]}

    def valuta(self, wm, testi, g, base, vel=None, prese=None):
        """Monta e misura una presa grezza (g). Le parole decidono sul pezzo FINITO: la grezza letta male puo essere giusta (27/12, serie
        della frase 31: 0 grezze su 9 lette giuste, una giusta per intero dopo il montaggio). Prima si ferma solo cio che e lontano.
        Pezzo composto: vel e la velocita gia usata per misurarlo (altrimenti il timbro cambia), prese da quale presa viene ogni frase; dove
        cambia si controlla la giuntura."""
        import numpy as np
        V, testo = self.V, ' '.join(testi); r = {'ko': 'parole', 'vera_min': V.SOMIGLIANZA_MIN, 'scatto_max': V.SCATTO_MAX, **({'prese': list(prese)} if prese else {})}
        if vel is None:
            V.rifinisci(g, base + '-a.wav'); W, s = self.leggi(wm, base + '-a.wav'); sil = ritmo(W); r['grezza'] = uguale(V, testo, s)
            if V.voto(testo, s) < GREZZA_MIN or not sil: return r
            vel = velocita(sil)
        r['vel'] = vel; f = base + '.wav'; monta_pezzo(V, g, f, vel, base + '-m', pausa_massima(V, testi))
        x16 = _leggi(f, 16000); t = self.timbri(x16); W, s = self.leggi(wm, f); x = _leggi(f)
        r.update(timbro=float(np.median(t)), tratto=min(t), coda=self.coda(x16), vera=V.SIM['f'](f) if V.SIM['f'] else None, scatto=float(V.scatto(f)[0]), clip=int((np.abs(x) >= .999).sum()),
                 enfasi=enfasi(x16, W), durata=len(x) / SR, parole=uguale(V, testo, s)); r['ko'] = giudica(r)
        if r['ko']: return r
        if not uguale(V, testo, self.rileggi(f)): r['ko'] = 'parole'; return r
        conf = confini(V, testi, W, x)
        if conf is None: r['ko'] = 'taglio'; return r
        fr, r['pause'] = taglia(x, conf); r['file'] = []; r['frasi'] = []
        for i, y in enumerate(fr): r['file'].append(f'{base}-{i}.wav'); _scrivi(y, r['file'][i])
        if prese:
            L = [lato(h, t) for h, t in zip(r['file'], testi)]; r['giunture'] = [passaggio(L[i], L[i + 1]) for i in range(len(L) - 1) if prese[i] != prese[i + 1]]
            if any(q[1] for q in r['giunture']): r['ko'] = 'giuntura'; return r
        for i, h in enumerate(r['file']):   # la frase tagliata si rilegge da sola: un attacco mangiato qui si sente
            q = _leggi(h, 16000); tf = float(self._emb(q) @ self.U)
            r['frasi'].append({'timbro': tf, 'somiglianza': V.SIM['f'](h), 'scatto': float(V.scatto(h)[0])})
            if not uguale(V, testi[i], self.leggi(wm, h)[1]) or not uguale(V, testi[i], self.rileggi(h)): r['ko'] = 'parole'; return r
            if tf < TIMBRO_FRASE: r['ko'] = 'timbro della frase'; return r
            if r['frasi'][-1]['scatto'] > V.SCATTO_MAX: r['ko'] = 'suono'; return r
            if V.no_isolati(testi[i])[0] and not V.no_buono(V.misura_no(h, wm, testi[i])): r['ko'] = 'no'; return r
        return r

    # ---- frase per frase ----
    def frasi_di(self, wm, r, testi, nome):
        """Le frasi giuste di una presa grezza, tagliate nel punto piu quieto fra due frasi: ognuna si porta dietro mezza pausa vera."""
        import numpy as np
        V, g = self.V, r['g']; x = _leggi(g); W, s = self.leggi(wm, g); conf = confini(V, testi, W, x)
        if conf is None: return []
        d = _livelli(x); m = [0] + [(a + int(np.argmin(d[a:b]))) * 480 + 480 for a, b in conf] + [len(x)]
        out = [self.frase(wm, _sfuma(x[m[i]:m[i + 1]].copy(), inizio=i > 0, fine=i < len(testi) - 1), t, i, nome) for i, t in enumerate(testi)]
        for c in out: r.setdefault('cadute', []).append(c['ko'])
        return [c for c in out if not c['ko']]

    def frase(self, wm, y, t, i, nome):
        """Tutti i controlli che si possono fare su una frase sola, con le soglie del pezzo: c['ko'] e il primo caduto o None. Prima quelli
        che costano meno, per ultima la seconda lettura."""
        V, h, f = self.V, f'{nome}-f{i}.wav', f'{nome}-r{i}.wav'; _scrivi(y, h); V.rifinisci(h, f); q = _leggi(f, 16000); c = dict(presa=nome, i=i, h=h, f=f, s=len(q) / 16000, ko=None)
        def cade(ko): c['ko'] = ko; return c
        if len(q) < 12800 or c['s'] > 1.6 * stima(t) + .6: return cade('durata')   # coda inventata dal motore
        c['W'], s = self.leggi(wm, f)
        if not uguale(V, t, s): return cade('parole')
        c['e'] = self._emb(q); c.update(t=float(c['e'] @ self.U), vera=V.SIM['f'](f) if V.SIM['f'] else None, scatto=float(V.scatto(f)[0]))
        if c['vera'] is None: return cade('misura mancante')
        if c['scatto'] > V.SCATTO_MAX: return cade('suono')
        if c['t'] < TIMBRO_FRASE: return cade('timbro')
        if c['s'] >= FINESTRA_S and self.coda(q) < TIMBRO_TRATTO: return cade('fine')
        n = enfasi(q, c['W'])
        if n is not None and n > ENFASI_MAX: return cade('enfasi')
        if V.no_isolati(t)[0]:
            c['no'] = V.misura_no(f, wm, t)
            if not V.no_buono(c['no']): return cade('no')
        if not self.giusta(c, t): return cade('parole')
        c['lato'] = lato(f, t); return c

    def _attesa(self, C):
        """Timbro e somiglianza attesi del pezzo dalle sue frasi, sopra le soglie, in unita di dispersione fra prese (0,017 e 0,025). Serve
        solo a decidere che cosa montare per primo: a giudicare sono le misure vere."""
        import numpy as np
        w = [c['s'] for c in C]; n = np.linalg.norm(sum(a * c['e'] for a, c in zip(w, C))); att = lambda k: sum(a * c[k] for a, c in zip(w, C)) / n
        return float(min((att('t') - TIMBRO_PEZZO) / .017, (att('vera') - self.V.SOMIGLIANZA_MIN) / .025))

    def unisci(self, C, g):
        import numpy as np
        _scrivi(np.concatenate([_leggi(c['h']) for c in C]), g)

    def giusta(self, c, testo):
        """Seconda lettura della frase, una volta sola."""
        if 'due' not in c: c['due'] = uguale(self.V, testo, self.rileggi(c['f']))
        return c['due']

    def leggera(self, C, base, pausa_max=PAUSA_MAX):
        """La combinazione montata e misurata senza riletture (3-4 s), alla stessa velocita che usera valuta. None se il ritmo non si misura."""
        import numpy as np
        V, W, z = self.V, [], 0
        for c in C: W += [(w, a + z, b + z) for w, a, b in c['W']]; z += c['s'] + 1
        sil = ritmo(W)
        if not sil: return None
        g, f, vel = base + '-g.wav', base + '.wav', velocita(sil); self.unisci(C, g); monta_pezzo(V, g, f, vel, base + '-m', pausa_max); x = _leggi(f, 16000); t = self.timbri(x)
        r = dict(vel=vel, timbro=float(np.median(t)), ok=min(t + [self.coda(x)]) >= TIMBRO_TRATTO and (V.SIM['f'](f) or 0) >= V.SOMIGLIANZA_MIN and V.scatto(f)[0] <= V.SCATTO_MAX)
        r['ok'] = r['ok'] and r['timbro'] >= TIMBRO_PEZZO; return r

    def in_fila(self, frasi, nome, fine, quante=MONTATE, pausa_max=PAUSA_MAX):
        """Combinazioni di frasi di prese diverse da controllare, dal timbro misurato piu alto: si montano le 'quante' piu promettenti fra quelle
        senza salti alle giunture. Le prese intere sono gia state giudicate, qui non tornano."""
        comb = [C for C in itertools.product(*frasi) if len({c['presa'] for c in C}) > 1] if all(frasi) else []; Q, n = [], 0
        for C in sorted(comb, key=self._attesa, reverse=True):
            k = tuple(c['h'] for c in C)
            if k in self.provate or any(a['presa'] != b['presa'] and passaggio(a['lato'], b['lato'], fondo=False)[1] for a, b in zip(C, C[1:])): continue
            if k not in self.misurate:
                if n >= quante or time.monotonic() > fine: continue
                n += 1; self.misurate[k] = self.leggera(C, f'/tmp/v4-{nome}-prova', pausa_max)
            r = self.misurate[k]
            if r and r['ok']: Q.append((r['timbro'], r['vel'], C))
        return sorted(Q, key=lambda q: -q[0]), n

    def componi(self, wm, testi, p, nome, minuti, nuove=True):
        """Dalle prese p di un pezzo le versioni composte, controllate come una presa intera: si aggiungono a p e ci si ferma alla prima valida.
        nuove=False: prima quelle gia montate e sopra le soglie, se ne restano."""
        t0 = time.monotonic(); fine = t0 + minuti * 60; peggio = 60.0; fatte = 0; pm = pausa_massima(self.V, testi)
        for r in p:
            if r.get('g') and 'tagliate' not in r and time.monotonic() < fine: r['tagliate'] = self.frasi_di(wm, r, testi, r['g'][:-6])
        frasi = [[c for r in p for c in r.get('tagliate', ()) if c['i'] == i] for i in range(len(testi))]; Q, n = self.in_fila(frasi, nome, fine, 0, pm) if not nuove else ([], 0)
        buchi = [c for r in p for c in r.get('cadute', ()) if c]
        if not Q: Q, n = self.in_fila(frasi, nome, fine - 2 * peggio, pausa_max=pm)
        print(f'{nome}: frasi giuste per posto {[len(c) for c in frasi]}, cadute ' + (', '.join(f'{k} {buchi.count(k)}' for k in sorted(set(buchi))) or 'nessuna') + f', combinazioni montate {n}, sopra le soglie {len(Q)}', flush=True)
        for _, vel, C in Q:
            a = time.monotonic()
            if fatte >= COMPOSTE or a + peggio > fine: break
            self.provate.add(tuple(c['h'] for c in C))
            if not all(self.giusta(c, t) for c, t in zip(C, testi)): continue
            fatte += 1; self.contatore += 1; base = f'/tmp/v4-{nome}-{self.contatore}'; self.unisci(C, base + '-g.wav')
            r = self.valuta(wm, testi, base + '-g.wav', base, vel, [c['presa'] for c in C]); p.append(r); peggio = max(peggio, time.monotonic() - a); self._scrivi_log(f'{nome} composta {fatte} da {len(set(r["prese"]))} prese', r, a)
            if not r['ko']: return True
        return False

    def _scrivi_log(self, chi, r, a):
        print(f'{chi}: {"valida" if not r["ko"] else "ko " + r["ko"]}' + ''.join(f' {n} {r[n]:.3f}' for n in ('timbro', 'tratto', 'coda', 'vera', 'enfasi', 'scatto', 'vel', 'durata') if r.get(n) is not None)
              + ''.join(' giuntura ' + ' '.join(f'{k} {v:.2f}' for k, v in q[0].items()) + (' FUORI ' + ','.join(q[1]) if q[1] else '') for q in r.get('giunture', ())) + f' ({time.monotonic() - a:.0f} s)', flush=True)

    # ---- pezzi ----
    def pezzi(self, m, wm, gruppi, minuti, nome, sole_max=40):
        """Prese a turno di ogni pezzo finche ognuno ne ha PRESE_PRIMA; a chi non ne ha una valida si compone frase per frase e, se non basta,
        si rigenera la sola frase con meno prese buone e si ricompone, finche c e tempo (COMPONI_S restano per ogni altro pezzo ancora senza).
        Torna per ogni pezzo la lista delle prese, composte comprese: le valide prima, timbro piu alto in testa."""
        t0 = time.monotonic(); P = [[] for _ in gruppi]; peggio, sola = 0.0, 45.0; valida = lambda p: any(not r['ko'] for r in p); resta = lambda: minuti * 60 - (time.monotonic() - t0)
        intere = lambda p: sum('prese' not in r and 'sola' not in r for r in p); sole = lambda p: sum('sola' in r for r in p)
        def comp(i):
            altri = COMPONI_S * sum(not valida(p) for j, p in enumerate(P) if j != i)
            return self.componi(wm, gruppi[i], P[i], f'{nome}-p{i + 1}', min(resta(), max(COMPONI_S, resta() - altri)) / 60)
        for k in range(PRESE_PRIMA):
            for i, testi in enumerate(gruppi):
                a = time.monotonic()
                if peggio + COMPONI_S * sum(not valida(p) for p in P) > resta(): break
                self.contatore += 1; r = self.presa(m, wm, testi, f'/tmp/v4-{nome}-{self.contatore}'); P[i].append(r); peggio = max(peggio, time.monotonic() - a); self._scrivi_log(f'{nome} pezzo {i + 1} presa {intere(P[i])}', r, a)
            else: continue
            break
        manca = [i for i, p in enumerate(P) if not valida(p) and not comp(i)]; giro = 0
        while manca:   # a turno fra i pezzi che mancano
            i = manca[giro % len(manca)]; giro += 1; testi = gruppi[i]; a = time.monotonic()
            if sola + 60 > resta() or sole(P[i]) >= sole_max: break
            j = self.scarsa(P[i], testi); self.contatore += 1; r = self.sola(m, wm, testi, j, f'/tmp/v4-{nome}-{self.contatore}'); P[i].append(r); sola = max(sola, time.monotonic() - a)
            print(f'{nome} pezzo {i + 1} frase {j + 1} da sola {sole(P[i])}: ' + ('buona' if r['ko'] == 'sola' else 'ko ' + r['ko']) + f' ({time.monotonic() - a:.0f} s)', flush=True)
            if r['tagliate'] and comp(i): manca.remove(i)
        print(f'{nome}: valide per pezzo ' + ' '.join(f'{sum(not r["ko"] for r in p)} ({intere(p)} prese, {sole(p)} frasi sole, {sum("prese" in r for r in p)} composte)' for p in P) + f' in {(time.monotonic() - t0) / 60:.0f} minuti', flush=True)
        return [sorted(p, key=lambda r: (bool(r['ko']), -r.get('timbro', 0))) for p in P]

    def scarsa(self, p, testi):
        """La frase del pezzo con meno prese buone; a parita quella con meno tentativi da sola, poi quella con il timbro migliore piu basso."""
        C = [[c for r in p for c in r.get('tagliate', ()) if c['i'] == i] for i in range(len(testi))]
        return min(range(len(testi)), key=lambda i: (len(C[i]), sum(r.get('sola') == i for r in p), max((c['t'] for c in C[i]), default=0)))

    def motivo(self, p):
        """Le misure cadute nelle prese del pezzo, dalla piu frequente."""
        ko = [r['ko'] for r in p if r['ko'] and r['ko'] != 'sola']; return ', '.join(f'{k} {ko.count(k)}' for k in sorted(set(ko), key=lambda k: -ko.count(k))) or 'nessuna presa nel tempo'

    def pezzo(self, m, wm, testi, minuti, nome='lungo'):
        """Per i video lunghi: un pezzo solo. {'file': [...], 'pause': [...], 'misure': {...}} oppure {'motivo': 'timbro 3, parole 1', 'cadute': [...], 'prese': n}."""
        p = self.pezzi(m, wm, [testi], minuti, nome)[0]
        if not p or p[0]['ko']: return {'motivo': self.motivo(p), 'cadute': [r['ko'] for r in p], 'prese': len(p)}
        r = p[0]; return {'file': r['file'], 'pause': r['pause'], 'misure': {k: r.get(k) for k in ('timbro', 'tratto', 'coda', 'vera', 'enfasi', 'scatto', 'vel', 'durata')}, 'frasi': r['frasi'], 'prese': len(p)}

    def esito(self, dati):
        """voce.json: misure dei pezzi; quella della frase sola cambia nome, perche K-Hub riscrive le frasi con somiglianza sotto la regola
        della voce di prima, che qui non vale."""
        d = dict(dati, voce=4, pezzi=self.pezzi_fatti)
        if 'frasi' in d: d['frasi'] = [{('somiglianza_frase' if k == 'somiglianza' else k): x for k, x in f.items()} for f in d['frasi']]
        return d

    # ---- reel: stessa firma di voce.genera ----
    def _metti(self, nome, i, r):
        g = self.tenute[nome]['gruppi'][i]
        for j, f in zip(g, r['file']): shutil.copyfile(f, f'/tmp/voce-{nome}-{j}.wav')
        if nome == 'reel':
            for j, q in zip(g, r['frasi']): self.V.FRASI[j].update(voto=1.0, pezzo=i + 1, scatto=round(q['scatto'], 1), somiglianza=round(q['somiglianza'], 3) if q['somiglianza'] is not None else None)

    def genera(self, m, wm, testi, nome, solo=None, tentativi=3):
        V = self.V; passati = (time.monotonic() - V.AVVIO[0]) / 60 if V.AVVIO[0] is not None else 0
        if solo is not None:   # una frase non si capisce con la musica: si cambia il PEZZO INTERO con la presa valida dopo, mai la frase sola
            T = self.tenute[nome]; i = next(i for i, g in enumerate(T['gruppi']) if solo in g); T['uso'][i] += 1; p = T['prese'][i]; valide = lambda: [r for r in p if not r['ko']]
            if T['uso'][i] >= len(valide()) and min(MINUTI_ALTRA, MINUTI_FINE - passati) >= 1.5: self.componi(wm, [testi[j] for j in T['gruppi'][i]], p, f'{nome}-p{i + 1}', min(MINUTI_ALTRA, MINUTI_FINE - passati), nuove=False)   # un altra combinazione
            v = valide()
            if T['uso'][i] >= len(v): raise V.Paracadute(f'nessuna altra presa valida del pezzo {i + 1}')
            self._metti(nome, i, v[T['uso'][i]])
        else:
            G = dividi(testi); quanto = MINUTI - passati if nome == 'reel' else min(MINUTI_TT, MINUTI_FINE - passati)
            if nome == 'reel': V.FRASI[:] = [{} for _ in testi]; V.MIX['testi'] = list(testi)
            P = self.pezzi(m, wm, [[testi[j] for j in g] for g in G], max(quanto, 0), nome); self.tenute[nome] = {'gruppi': G, 'prese': P, 'uso': [0] * len(G)}
            for i, p in enumerate(P):
                for j in G[i]:
                    if nome == 'reel': V.FRASI[j]['tentativi'] = len(p)
            for i, p in enumerate(P):
                if not p or p[0]['ko']: raise V.Paracadute(f'voce 4, frasi da {G[i][0] + 1} a {G[i][-1] + 1} senza presa valida ({len(p)} prese: {self.motivo(p)})')
            for i, p in enumerate(P): self._metti(nome, i, p[0])
            if nome == 'reel': self.pezzi_fatti = [{'frasi': [j + 1 for j in g], 'prese': len(p), 'valide': sum(not r['ko'] for r in p), 'da_prese': len(set(p[0].get('prese') or [0])), **{k: round(p[0][k], 3) for k in ('timbro', 'tratto', 'coda', 'vera', 'vel', 'durata')}} for g, p in zip(G, P)]
        return [f'/tmp/voce-{nome}-{j}.wav' for j in range(len(testi))]


# ---- prove senza modelli ----
def prova(V):
    assert uguale(V, "Poi l'ordine va annullato.", 'poi l ordine va annullato') and uguale(V, "È rimasta com'era.", 'È rimasta come era.') and uguale(V, 'Bastano tre prove.', 'Bastano 3 prove.')
    for a, b in (('La copia salvata.', 'La coppia salvata.'), ('Il sito li interrogava.', "Il sito l'interrogava."), ('Ma se la causa resta.', 'Ma la causa resta.'), ('Non parte.', 'Parte.')): assert not uguale(V, a, b), (a, b)
    f = lambda *n: [' '.join(['parola'] * k) for k in n]
    assert dividi(f(11, 11, 13, 12, 8)) == [[0, 1, 2], [3, 4]] or dividi(f(11, 11, 13, 12, 8)) == [[0, 1], [2, 3, 4]]
    assert dividi(f(5)) == [[0]] and dividi([]) == [] and dividi(f(9, 9)) == [[0, 1]]
    for n in range(2, 60):
        g = dividi(f(*[6 + (7 * i) % 11 for i in range(n)])); assert [j for p in g for j in p] == list(range(n)) and all(2 <= len(p) <= 3 for p in g), n
    buona = dict(parole=True, vera=.60, timbro=.83, tratto=.80, coda=.80, enfasi=3.0, scatto=20.0, clip=0, vera_min=.547, scatto_max=30.0); assert giudica(buona) is None and giudica(dict(buona, enfasi=None)) is None
    for k, v, ko in (('parole', False, 'parole'), ('vera', .5469, 'somiglianza'), ('timbro', .8129, 'timbro'), ('tratto', .7629, 'tratto'), ('coda', .7629, 'tratto'), ('coda', None, 'misura mancante'), ('enfasi', 5.51, 'enfasi'), ('scatto', 30.1, 'suono'), ('clip', 3, 'suono'),
                     ('vera', None, 'misura mancante'), ('timbro', None, 'misura mancante')): assert giudica(dict(buona, **{k: v})) == ko, k
    import contextlib, io
    with contextlib.redirect_stdout(io.StringIO()): prova_giro(V); prova_composte(V); prova_frase(V); prova_no(V)   # i giri finti scrivono righe come quelle vere
    try: import numpy, librosa   # noqa: F401
    except ImportError: print('voce4: prove di testo e regole ok (suono dopo le librerie)', flush=True); return
    prova_suono(V); print('voce4: prove ok', flush=True)


def prova_giro(V):
    """Scelta fra le prese, cambio del pezzo intero e paracadute, con prese finte."""
    import tempfile
    d = tempfile.mkdtemp(); v = Voce4.__new__(Voce4); v.V, v.tenute, v.contatore, v.pezzi_fatti, v.misurate, v.provate = V, {}, 0, [], {}, set(); salva = (list(V.FRASI), V.AVVIO[0], V.MIX['testi'], shutil.copyfile); V.AVVIO[0] = None; copie = []
    shutil.copyfile = lambda a, b: copie.append((a, b))
    def fine(serie):
        it = {}
        def presa(m, wm, testi, base):
            k = it.setdefault(testi[0], iter(serie[testi[0]])); ko, t = next(k); return {'ko': ko, 'timbro': t, 'tratto': t, 'coda': t, 'vera': .6, 'vel': 1.0, 'durata': 9.0, 'scatto': 9.0, 'pause': [.3], 'file': [f'{base}-{i}' for i in range(len(testi))], 'frasi': [{'timbro': .8, 'somiglianza': .5, 'scatto': 9.0} for _ in testi]}
        v.presa = presa; v.sola = lambda m, wm, testi, i, base: {'ko': 'no', 'sola': i, 'tagliate': []}
    T = [c + ' parola' * 12 for c in 'abcd']
    try:
        fine({T[0]: [(None, .82), ('timbro', .80), (None, .85), ('parole', .9), ('timbro', .79)], T[2]: [('parole', .9), ('enfasi', .9), (None, .84), ('timbro', .8), ('timbro', .8)]}); c = v.genera(None, None, T, 'reel')
        assert len(c) == 4 and [p['prese'] for p in v.pezzi_fatti] == [5, 5] and v.pezzi_fatti[0]['timbro'] == .85 and all('voto' in f for f in V.FRASI), v.pezzi_fatti
        e = v.esito({'esito': 'ok', 'frasi': V.FRASI}); assert e['voce'] == 4 and len(e['pezzi']) == 2 and all('somiglianza' not in f and 'somiglianza_frase' in f for f in e['frasi'])
        copie.clear(); v.genera(None, None, T, 'reel', solo=1); assert len(copie) == 2, 'si cambia il pezzo intero'
        for s in (1, 2):
            try: v.genera(None, None, T, 'reel', solo=s); assert False
            except V.Paracadute as e: assert 'nessuna altra presa' in str(e)
        fine({T[0]: [(None, .82)] * 5, T[2]: [('timbro', .80)] * 99})
        try: v.genera(None, None, T, 'reel'); assert False
        except V.Paracadute as e: assert 'frasi da 3 a 4' in str(e) and 'no 40, timbro 5' in str(e) and 'parola' not in str(e), str(e)
    finally: V.FRASI[:], V.AVVIO[0], V.MIX['testi'], shutil.copyfile = salva; os.rmdir(d)


def prova_composte(V):
    """Nessuna presa intera valida: si uniscono frasi di prese diverse, dal timbro piu alto; con due uscite dalla fascia non si uniscono; il
    cambio del pezzo da un altra combinazione, mai la stessa. Misure finte."""
    L = dict(tono=5., i=5., f=5., db=-19., dbi=-18., dbf=-20., ritmo=7.5, fi=-80., ff=-70.); assert passaggio(L, L) == ({'tono': 0., 'giunta': 0., 'vol': 2., 'volm': 0., 'ritmo': 0., 'fondo': -10.}, [])
    for k, x, f in (('i', 9.6, 'giunta'), ('dbi', -12., 'vol'), ('dbi', -23., 'vol'), ('tono', 8., 'tono'), ('fi', -60., 'fondo'), ('fi', math.nan, 'fondo')): assert passaggio(L, dict(L, **{k: x}))[1] == [f], (k, x)
    assert passaggio(L, dict(L, fi=math.nan), fondo=False)[1] == []
    v = Voce4.__new__(Voce4); v.V, v.tenute, v.contatore, v.pezzi_fatti, v.misurate, v.provate = V, {}, 0, [], {}, set(); salva = (list(V.FRASI), V.AVVIO[0], V.MIX['testi'], shutil.copyfile); V.AVVIO[0] = None
    shutil.copyfile = lambda a, b: None; T = ['a parola', 'b parola', 'c parola']; fatte = []; n = [0]
    def presa(m, wm, testi, base): n[0] += 1; return {'ko': 'timbro', 'timbro': .80, 'g': f'{base}-g.wav'}
    def frasi_di(wm, r, testi, nome): k = int(nome.split('-')[-1]); return [dict(presa=nome, i=i, h=f'{k}{i}', f=f'{k}{i}', t=.80 + k / 100, q=.80 + k / 100, lato=dict(L, tono=20. if k == 5 and i == 1 else 5.)) for i in range(3)]
    def valuta(wm, testi, g, base, vel=None, prese=None):
        t = v.ultima; fatte.append(tuple(c['h'] for c in t)); ko = 'enfasi' if len(fatte) == 1 else None
        return {'ko': ko, 'timbro': .83, 'tratto': .8, 'coda': .8, 'vera': .6, 'vel': vel, 'durata': 9., 'scatto': 9., 'pause': [.3, .3], 'prese': prese, 'file': [f'{base}-{i}' for i in range(3)], 'frasi': [{'timbro': .8, 'somiglianza': .5, 'scatto': 9.}] * 3}
    v.presa, v.frasi_di, v.valuta, v.unisci, v._attesa = presa, frasi_di, valuta, lambda C, g: setattr(v, 'ultima', C), lambda C: sum(c['q'] for c in C)
    v.leggera = lambda C, base, pm=0: dict(vel=1.1, timbro=sum(c['q'] for c in C) / 3, ok=True); v.rileggi = lambda f: 'altro' if f == '40' else T[int(f[1])].replace('.', '')
    try:
        v.genera(None, None, T, 'reel'); p = v.pezzi_fatti[0]
        assert n[0] == 5 and len(fatte) == 2 and p['da_prese'] > 1 and p['valide'] == 1 and all('51' not in h and '40' not in h for h in fatte), (n, fatte, p)
        v.genera(None, None, T, 'reel', solo=1); assert len(set(fatte)) == 3, fatte
        v.valuta = lambda *a: {'ko': 'giuntura', 'prese': ['x', 'y']}; v.tenute.clear(); v.provate.clear(); v.misurate.clear(); k = v.componi(None, T, [presa(None, None, T, f'/tmp/v4-reel-{i}') for i in (1, 2, 3)], 'x', 9); assert k is False and len(v.provate) == COMPOSTE
    finally: V.FRASI[:], V.AVVIO[0], V.MIX['testi'], shutil.copyfile = salva


def prova_frase(V):
    """I controlli sulla frase sola: ognuno la ferma da solo, con la soglia del pezzo, e la seconda lettura si fa solo se il resto passa."""
    import types
    g = globals(); nomi = ('_scrivi', '_leggi', 'enfasi', 'lato'); vero = {k: g[k] for k in nomi}; t = 'Un ordine fermo a Natale si nota, una data spostata a gennaio no.'; M = {}; lette = []; LETTO = 'un ordine fermo a natale si nota una data spostata a gennaio no'
    finto = types.SimpleNamespace(rifinisci=lambda a, b: None, voto=V.voto, no_isolati=V.no_isolati, no_buono=V.no_buono, SCATTO_MAX=V.SCATTO_MAX, SIM={'f': lambda f: M['vera']}, scatto=lambda f: (M['scatto'], 0), misura_no=lambda f, wm, x: M['no'])
    v = Voce4.__new__(Voce4); v.V, v.U = finto, 1.0; v._emb = lambda q: type('E', (), {'__matmul__': lambda a, b: M['t']})(); v.coda = lambda q: M['coda']; v.leggi = lambda wm, f: ([], M['letto']); v.rileggi = lambda f: lette.append(1) or M['due']
    buona = dict(s=5.2, letto=LETTO, due=LETTO, t=.75, vera=.55, scatto=20., coda=.80, enfasi=3., no=[(200, -2.)])
    try:
        g.update(_scrivi=lambda x, f: None, _leggi=lambda f, sr=SR: range(int(M['s'] * 16000)), enfasi=lambda q, W: M['enfasi'], lato=lambda f, x: {})
        def prova(x=t, **k): M.clear(); M.update(buona, **k); lette.clear(); return v.frase(None, None, x, 1, 'x')['ko'], len(lette)
        assert prova() == (None, 1), prova()
        for k, x, ko, n in (('s', .5, 'durata', 0), ('s', 9.9, 'durata', 0), ('letto', 'un ordine fermo a natale si nota una data spostata a gennaio nove', 'parole', 0), ('vera', None, 'misura mancante', 0), ('scatto', 30.1, 'suono', 0), ('t', .579, 'timbro', 0), ('coda', .7629, 'fine', 0), ('enfasi', 5.51, 'enfasi', 0),
                            ('no', [(610, 0.)], 'no', 0), ('no', [(70, 0.)], 'no', 0), ('no', [(200, -8.1)], 'no', 0), ('no', None, 'no', 0), ('due', 'un ordine fermo a natale si nota una data spostata a gennaio nove', 'parole', 1)): assert prova(**{k: x}) == (ko, n), (k, x, prova(**{k: x}))
        assert prova(s=4., coda=.5) == (None, 1) and prova(enfasi=None) == (None, 1)   # fine misurata solo da FINESTRA_S in su
        s = LETTO[:-3]; assert prova(x=s + '.', letto=s, due=s, no=None) == (None, 1)   # senza "no" isolato la misura non serve
    finally: g.update(vero)
    assert pausa_massima(V, ['Una frase.', t]) == PAUSA_MAX_NO < V.NO_PAUSA[1] / 1000 and pausa_massima(V, ['Una frase.', 'Non parte.']) == PAUSA_MAX


def prova_no(V):
    """Il caso del reel caduto il 28/12: in tutte le prese intere il "no" della seconda frase e sbagliato. Nessuna composta parte con quel
    "no"; si rigenera solo quella frase, e il pezzo gia valido e la frase gia buona non si toccano."""
    v = Voce4.__new__(Voce4); v.V, v.tenute, v.contatore, v.pezzi_fatti, v.misurate, v.provate = V, {}, 0, [], {}, set(); salva = (list(V.FRASI), V.AVVIO[0], V.MIX['testi'], shutil.copyfile); V.AVVIO[0] = None; shutil.copyfile = lambda a, b: None
    L = dict(tono=5., i=5., f=5., db=-19., dbi=-18., dbf=-20., ritmo=7.5, fi=-80., ff=-70.); T = ['a' + ' parola' * 11 + '.', 'b' + ' parola' * 11 + ' no.', 'c' + ' parola' * 11 + '.', 'd' + ' parola' * 11 + '.']; chieste, unite, n = [], [], [0, 0]
    bene = lambda base, k, **x: dict({'ko': None, 'timbro': .83, 'tratto': .8, 'coda': .8, 'vera': .6, 'vel': 1., 'durata': 9., 'scatto': 9., 'pause': [.3], 'file': [f'{base}-{i}' for i in range(k)], 'frasi': [{'timbro': .8, 'somiglianza': .5, 'scatto': 9.}] * k}, **x)
    def presa(m, wm, testi, base): i = testi[0] != T[0]; n[i] += 1; return bene(base, 2) if i else dict(ko='no', g=f'{base}-g.wav')
    def sola(m, wm, testi, i, base):
        chieste.append((testi[0][0], i)); ok = len(chieste) == 3
        return {'ko': 'sola' if ok else 'no', 'sola': i, 'cadute': [None if ok else 'no'], 'tagliate': [dict(presa=base, i=i, h=base, f=base, t=.8, lato=L, due=True)] if ok else []}
    def frasi_di(wm, r, testi, nome): r['cadute'] = [None, 'no']; return [dict(presa=nome, i=0, h=nome, f=nome, t=.8, lato=L, due=True)]
    v.presa, v.sola, v.frasi_di, v._attesa = presa, sola, frasi_di, lambda C: 0; v.unisci = lambda C, g: unite.append([c['h'] for c in C]); v.leggera = lambda C, base, pm=0: dict(vel=1., timbro=.82, ok=pm == PAUSA_MAX_NO)
    v.valuta = lambda wm, testi, g, base, vel=None, prese=None: bene(base, 2, prese=prese)
    try:
        v.genera(None, None, T, 'reel'); assert n == [PRESE_PRIMA] * 2 and chieste == [('a', 1)] * 3 and len(unite) == 1 and [p['da_prese'] for p in v.pezzi_fatti] == [2, 1], (n, chieste, unite, v.pezzi_fatti)
    finally: V.FRASI[:], V.AVVIO[0], V.MIX['testi'], shutil.copyfile = salva


def prova_suono(V):
    """Tre tratti di voce finta con due silenzi: i tagli cadono nei silenzi, niente va perso, la pausa lunga si allunga."""
    import numpy as np
    rng = np.random.default_rng(1); t = np.arange(int(1.2 * SR)) / SR; parla = (np.sin(2 * np.pi * 140 * t) * (.6 + .4 * np.sin(2 * np.pi * 4 * t)) * .3).astype(np.float32); fondo = lambda s: (rng.standard_normal(int(s * SR)) * 3e-4).astype(np.float32)
    x = np.concatenate([fondo(.2), parla, fondo(.4), parla, fondo(.3), parla, fondo(.2)]); W = [('uno', .2, .8), ('due', .8, 1.4), ('tre', 1.8, 2.4), ('quattro', 2.4, 3.0), ('cinque', 3.3, 3.9), ('sei', 3.9, 4.5)]
    c = confini(V, ['Uno due.', 'Tre quattro.', 'Cinque sei.'], W, x); assert c and abs(sum(c[0]) / 200 - 1.6) < .06 and abs(sum(c[1]) / 200 - 3.15) < .06, c
    fr, pa = taglia(x, c); assert len(fr) == 3 and len(pa) == 2 and abs(sum(len(f) for f in fr) / SR + sum(pa) - len(x) / SR) < .05, (pa, [len(f) for f in fr])
    assert confini(V, ['Uno due.', 'Tre quattro.'], [('altro', 0, 1)], x) is None
    _scrivi(x, '/tmp/v4p.wav'); monta_pezzo(V, '/tmp/v4p.wav', '/tmp/v4q.wav', 1.0); y = _leggi('/tmp/v4q.wav'); s = [round((b - a) * .01, 2) for a, b in _silenzi(_livelli(y), 10)[1]]
    assert len(s) >= 2 and .58 < s[0] < .72 and .32 < s[1] < .46, s
    # giunture su suono vero: stessa voce prima e dopo dentro la fascia; piu acuta di 6 semitoni o con il fondo piu alto di 30 dB fuori, e solo per quello
    f2 = lambda hz, r, amp=.2: np.concatenate([fondo(.15) * r, sum(np.sin(2 * np.pi * hz * k * t) / k for k in range(1, 6)).astype(np.float32) * amp, fondo(.15) * r]); m = []
    for y in (f2(140, 1), f2(140 * 2 ** .5, 1), f2(140, 30, .2)): _scrivi(y, '/tmp/v4p.wav'); m.append(lato('/tmp/v4p.wav', 'una frase di prova con sillabe'))
    assert abs(m[0]['tono'] - 12 * math.log2(1.4)) < .3 and passaggio(m[0], m[0])[1] == [] and set(passaggio(m[0], m[1])[1]) == {'tono', 'giunta'} and passaggio(m[0], m[2])[1] == ['fondo'], [passaggio(m[0], z) for z in m]
    for f in ('/tmp/v4p.wav', '/tmp/v4q.wav'): os.remove(f)
