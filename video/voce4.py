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
"""
import difflib, json, math, os, re, shutil, subprocess, time

TIMBRO_PEZZO, TIMBRO_TRATTO, TIMBRO_FRASE, ENFASI_MAX = 0.813, 0.763, 0.580, 5.5
VEL_BERSAGLIO, VEL_LIMITI = 7.2, (0.90, 1.12)
PAUSA_MIN, PAUSA_MAX, PAUSA_GIRO = 0.25, 0.72, (1.6, 1.25, 1.9, 1.4)
PEZZO_S, PAROLE_S = (8.0, 14.0), 3.3   # durata del pezzo e ritmo medio misurato sulle prime 30 frasi
GREZZA_MIN = 0.80   # parole della presa grezza: sotto, non si monta nemmeno. Non e una soglia di uscita: quella resta parole uguali, due letture
PRESE_PRIMA = 3   # prese di ogni pezzo prima di scegliere, anche se la prima e gia valida (vince il timbro piu alto)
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


def monta_pezzo(V, src, out, vel, tmp='/tmp/v4m'):
    """Dalla presa grezza al pezzo finito: bordi, velocita, pause, rifinitura di sempre."""
    import numpy as np
    x = _leggi(src); d = _livelli(x); pk = sorted(d)[int(len(d) * .95)]; su = np.where(d > pk - 32)[0]
    x = _sfuma(x[max(0, su[0] - 3) * 480:min(len(x), (su[-1] + 6) * 480)]); _scrivi(x, tmp + '-t.wav')
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', tmp + '-t.wav', '-af', f'atempo={vel:.3f}', '-c:a', 'pcm_s24le', tmp + '-u.wav'], check=True)
    x = _leggi(tmp + '-u.wav'); d = _livelli(x); pezzi, c, g = [], 0, 0
    for i, j in _silenzi(d, 10)[1]:
        T = (j - i) * .01
        if T < PAUSA_MIN: continue
        n = round((min(PAUSA_MAX, T * PAUSA_GIRO[g % 4]) - T) * SR); g += 1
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


def giudica(r):
    """Prima misura caduta, o None. Una misura che manca non passa mai: e un controllo che non ha lavorato. Senza enfasi (meno di tre
    parole piene in ogni gruppo) decide il resto, come nelle prove."""
    if not r.get('parole'): return 'parole'
    if r.get('vera') is None or r.get('timbro') is None or r.get('tratto') is None or r.get('scatto') is None: return 'misura mancante'
    if r['vera'] < r['vera_min']: return 'somiglianza'
    if r['timbro'] < TIMBRO_PEZZO: return 'timbro'
    if r['tratto'] < TIMBRO_TRATTO: return 'tratto'
    if r.get('enfasi') is not None and r['enfasi'] > ENFASI_MAX: return 'enfasi'
    if r['scatto'] > r['scatto_max'] or r.get('clip'): return 'suono'
    return None


class Voce4:
    def __init__(self, V, rif, centro):
        if not os.path.exists(rif): raise V.Paracadute('riferimento della voce 4 mancante')
        import numpy as np
        self.V, self.rif = V, rif; self.U = np.array(json.load(open(centro)), dtype=np.float32); self.U /= np.linalg.norm(self.U)
        self.ec = self.wl = None; self.tenute = {}; self.pezzi_fatti = []; self.contatore = 0

    # ---- strumenti ----
    def _emb(self, x):
        import numpy as np, torch
        if self.ec is None:
            from speechbrain.inference.speaker import EncoderClassifier
            self.ec = EncoderClassifier.from_hparams(source='/tmp/ecapa-src', savedir='/tmp/ecapa', run_opts={'device': 'cpu'})
        e = self.ec.encode_batch(torch.tensor(x).unsqueeze(0)).squeeze().detach().numpy(); return e / np.linalg.norm(e)

    def timbri(self, x): return [float(self._emb(x[i:i + 80000]) @ self.U) for i in range(0, max(1, len(x) - 79999), 40000)]

    def leggi(self, wm, f):
        W = [(w.word.strip(), float(w.start), float(w.end)) for s in wm.transcribe(f, language='it', beam_size=5, word_timestamps=True)[0] for w in (s.words or [])]
        return W, ' '.join(w[0] for w in W)

    def rileggi(self, f):
        if self.wl is None:
            from faster_whisper import WhisperModel
            self.wl = WhisperModel('large-v3', device='cpu', compute_type='int8')
        return ' '.join(s.text.strip() for s in self.wl.transcribe(f, language='it', beam_size=5)[0])

    # ---- una presa ----
    def presa(self, m, wm, testi, base):
        """Genera, monta e misura una presa del pezzo. Torna un dizionario con 'ko' (misura caduta o None), 'file' e 'pause'."""
        import soundfile as sf
        w = m.generate(self.V.pron(' '.join(testi)), language_id='it', audio_prompt_path=self.rif, **IMPOSTAZIONI)
        if self.V.presa_vuota(w, m.sr): return {'ko': 'vuota'}
        g = base + '-g.wav'; sf.write(g, w.squeeze().detach().cpu().numpy(), m.sr); return self.valuta(wm, testi, g, base)

    def valuta(self, wm, testi, g, base):
        """Monta e misura una presa grezza (g). Le parole decidono sul pezzo FINITO: la grezza letta male puo essere giusta (27/12, serie
        della frase 31: 0 grezze su 9 lette giuste, una giusta per intero dopo il montaggio). Prima si ferma solo cio che e lontano."""
        import numpy as np
        V, testo = self.V, ' '.join(testi); r = {'ko': 'parole', 'vera_min': V.SOMIGLIANZA_MIN, 'scatto_max': V.SCATTO_MAX}
        V.rifinisci(g, base + '-a.wav'); W, s = self.leggi(wm, base + '-a.wav'); sil = ritmo(W); r['grezza'] = uguale(V, testo, s)
        if V.voto(testo, s) < GREZZA_MIN or not sil: return r
        r['vel'] = min(VEL_LIMITI[1], max(VEL_LIMITI[0], VEL_BERSAGLIO / sil)); f = base + '.wav'; monta_pezzo(V, g, f, r['vel'], base + '-m')
        x16 = _leggi(f, 16000); t = self.timbri(x16); W, s = self.leggi(wm, f); x = _leggi(f)
        r.update(timbro=float(np.median(t)), tratto=min(t), vera=V.SIM['f'](f) if V.SIM['f'] else None, scatto=float(V.scatto(f)[0]), clip=int((np.abs(x) >= .999).sum()),
                 enfasi=enfasi(x16, W), durata=len(x) / SR, parole=uguale(V, testo, s)); r['ko'] = giudica(r)
        if r['ko']: return r
        if not uguale(V, testo, self.rileggi(f)): r['ko'] = 'parole'; return r
        conf = confini(V, testi, W, x)
        if conf is None: r['ko'] = 'taglio'; return r
        fr, r['pause'] = taglia(x, conf); r['file'] = []; r['frasi'] = []
        for i, y in enumerate(fr):   # la frase tagliata si rilegge da sola: un attacco mangiato qui si sente
            h = f'{base}-{i}.wav'; _scrivi(y, h); q = _leggi(h, 16000); tf = float(self._emb(q) @ self.U); r['file'].append(h)
            r['frasi'].append({'timbro': tf, 'somiglianza': V.SIM['f'](h), 'scatto': float(V.scatto(h)[0])})
            if not uguale(V, testi[i], self.leggi(wm, h)[1]) or not uguale(V, testi[i], self.rileggi(h)): r['ko'] = 'parole'; return r
            if tf < TIMBRO_FRASE: r['ko'] = 'timbro della frase'; return r
            if r['frasi'][-1]['scatto'] > V.SCATTO_MAX: r['ko'] = 'suono'; return r
            if V.no_isolati(testi[i])[0] and not V.no_buono(V.misura_no(h, wm, testi[i])): r['ko'] = 'no'; return r
        return r

    # ---- pezzi ----
    def pezzi(self, m, wm, gruppi, minuti, nome, prese_max=40):
        """Prese a turno di ogni pezzo finche ognuno ha PRESE_PRIMA prese e almeno una valida, o finisce il tempo. Torna per ogni pezzo la
        lista delle prese (le valide prima, timbro piu alto in testa)."""
        t0 = time.monotonic(); P = [[] for _ in gruppi]; peggio = 0.0
        for k in range(prese_max):
            for i, testi in enumerate(gruppi):
                if len(P[i]) >= PRESE_PRIMA and any(not r['ko'] for r in P[i]): continue
                a = time.monotonic()
                if a - t0 + peggio > minuti * 60: break
                self.contatore += 1; r = self.presa(m, wm, testi, f'/tmp/v4-{nome}-{self.contatore}'); P[i].append(r); peggio = max(peggio, time.monotonic() - a)
                print(f'{nome} pezzo {i + 1} presa {len(P[i])}: {"valida" if not r["ko"] else "ko " + r["ko"]}' + ''.join(f' {n} {r[n]:.3f}' for n in ('timbro', 'tratto', 'vera', 'enfasi', 'scatto', 'vel', 'durata') if r.get(n) is not None)
                      + f' ({time.monotonic() - a:.0f} s)', flush=True)
            else:
                if all(len(p) >= PRESE_PRIMA and any(not r['ko'] for r in p) for p in P): break
                continue
            break
        print(f'{nome}: prese per pezzo ' + ' '.join(f'{sum(not r["ko"] for r in p)}/{len(p)}' for p in P) + f' in {(time.monotonic() - t0) / 60:.0f} minuti', flush=True)
        return [sorted(p, key=lambda r: (bool(r['ko']), -r.get('timbro', 0))) for p in P]

    def motivo(self, p):
        """Le misure cadute nelle prese del pezzo, dalla piu frequente."""
        ko = [r['ko'] for r in p if r['ko']]; return ', '.join(f'{k} {ko.count(k)}' for k in sorted(set(ko), key=lambda k: -ko.count(k))) or 'nessuna presa nel tempo'

    def pezzo(self, m, wm, testi, minuti, nome='lungo'):
        """Per i video lunghi: un pezzo solo. {'file': [...], 'pause': [...], 'misure': {...}} oppure {'motivo': 'timbro 3, parole 1', 'cadute': [...], 'prese': n}."""
        p = self.pezzi(m, wm, [testi], minuti, nome)[0]
        if not p or p[0]['ko']: return {'motivo': self.motivo(p), 'cadute': [r['ko'] for r in p], 'prese': len(p)}
        r = p[0]; return {'file': r['file'], 'pause': r['pause'], 'misure': {k: r.get(k) for k in ('timbro', 'tratto', 'vera', 'enfasi', 'scatto', 'vel', 'durata')}, 'frasi': r['frasi'], 'prese': len(p)}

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
        V = self.V
        if solo is not None:   # una frase non si capisce con la musica: si cambia il PEZZO INTERO con la presa valida dopo, mai la frase sola
            T = self.tenute[nome]; i = next(i for i, g in enumerate(T['gruppi']) if solo in g); T['uso'][i] += 1; v = [r for r in T['prese'][i] if not r['ko']]
            if T['uso'][i] >= len(v): raise V.Paracadute(f'nessuna altra presa valida del pezzo {i + 1}')
            self._metti(nome, i, v[T['uso'][i]])
        else:
            G = dividi(testi); quanto = V.PRESE_MINUTI - ((time.monotonic() - V.AVVIO[0]) / 60 if V.AVVIO[0] is not None else 0)
            if nome == 'reel': V.FRASI[:] = [{} for _ in testi]; V.MIX['testi'] = list(testi)
            P = self.pezzi(m, wm, [[testi[j] for j in g] for g in G], max(quanto, 8 if nome != 'reel' else 0), nome); self.tenute[nome] = {'gruppi': G, 'prese': P, 'uso': [0] * len(G)}
            for i, p in enumerate(P):
                for j in G[i]:
                    if nome == 'reel': V.FRASI[j]['tentativi'] = len(p)
            for i, p in enumerate(P):
                if not p or p[0]['ko']: raise V.Paracadute(f'voce 4, frasi da {G[i][0] + 1} a {G[i][-1] + 1} senza presa valida ({len(p)} prese: {self.motivo(p)})')
            for i, p in enumerate(P): self._metti(nome, i, p[0])
            if nome == 'reel': self.pezzi_fatti = [{'frasi': [j + 1 for j in g], 'prese': len(p), 'valide': sum(not r['ko'] for r in p), **{k: round(p[0][k], 3) for k in ('timbro', 'tratto', 'vera', 'vel', 'durata')}} for g, p in zip(G, P)]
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
    buona = dict(parole=True, vera=.60, timbro=.83, tratto=.80, enfasi=3.0, scatto=20.0, clip=0, vera_min=.547, scatto_max=30.0); assert giudica(buona) is None and giudica(dict(buona, enfasi=None)) is None
    for k, v, ko in (('parole', False, 'parole'), ('vera', .5469, 'somiglianza'), ('timbro', .8129, 'timbro'), ('tratto', .7629, 'tratto'), ('enfasi', 5.51, 'enfasi'), ('scatto', 30.1, 'suono'), ('clip', 3, 'suono'),
                     ('vera', None, 'misura mancante'), ('timbro', None, 'misura mancante')): assert giudica(dict(buona, **{k: v})) == ko, k
    prova_giro(V)
    try: import numpy, librosa   # noqa: F401
    except ImportError: print('voce4: prove di testo e regole ok (suono dopo le librerie)', flush=True); return
    prova_suono(V); print('voce4: prove ok', flush=True)


def prova_giro(V):
    """Scelta fra le prese, cambio del pezzo intero e paracadute, con prese finte."""
    import tempfile
    d = tempfile.mkdtemp(); v = Voce4.__new__(Voce4); v.V, v.tenute, v.contatore, v.pezzi_fatti = V, {}, 0, []; salva = (list(V.FRASI), V.AVVIO[0], V.MIX['testi'], shutil.copyfile); V.AVVIO[0] = None; copie = []
    shutil.copyfile = lambda a, b: copie.append((a, b))
    def fine(serie):
        it = {}
        def presa(m, wm, testi, base):
            k = it.setdefault(testi[0], iter(serie[testi[0]])); ko, t = next(k); return {'ko': ko, 'timbro': t, 'tratto': t, 'vera': .6, 'vel': 1.0, 'durata': 9.0, 'scatto': 9.0, 'pause': [.3], 'file': [f'{base}-{i}' for i in range(len(testi))], 'frasi': [{'timbro': .8, 'somiglianza': .5, 'scatto': 9.0} for _ in testi]}
        v.presa = presa
    T = [c + ' parola' * 12 for c in 'abcd']
    try:
        fine({T[0]: [(None, .82), ('timbro', .80), (None, .85)], T[2]: [('parole', .9), ('enfasi', .9), (None, .84)]}); c = v.genera(None, None, T, 'reel')
        assert len(c) == 4 and [p['prese'] for p in v.pezzi_fatti] == [3, 3] and v.pezzi_fatti[0]['timbro'] == .85 and all('voto' in f for f in V.FRASI), v.pezzi_fatti
        e = v.esito({'esito': 'ok', 'frasi': V.FRASI}); assert e['voce'] == 4 and len(e['pezzi']) == 2 and all('somiglianza' not in f and 'somiglianza_frase' in f for f in e['frasi'])
        copie.clear(); v.genera(None, None, T, 'reel', solo=1); assert len(copie) == 2, 'si cambia il pezzo intero'
        for s in (1, 2):
            try: v.genera(None, None, T, 'reel', solo=s); assert False
            except V.Paracadute as e: assert 'nessuna altra presa' in str(e)
        fine({T[0]: [(None, .82)] * 3, T[2]: [('timbro', .80)] * 99})
        try: v.genera(None, None, T, 'reel'); assert False
        except V.Paracadute as e: assert 'frasi da 3 a 4' in str(e) and 'timbro 40' in str(e) and 'parola' not in str(e), str(e)
    finally: V.FRASI[:], V.AVVIO[0], V.MIX['testi'], shutil.copyfile = salva; os.rmdir(d)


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
    for f in ('/tmp/v4p.wav', '/tmp/v4q.wav'): os.remove(f)
