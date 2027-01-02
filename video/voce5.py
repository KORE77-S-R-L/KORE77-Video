"""
Voce nuova dei reel (metodo 5, ascoltata e approvata da Dino il 29/12). Si accende solo se K-Hub manda voce.metodo = 5 nei dati; senza quel
campo questo file non viene nemmeno caricato e la voce resta quella di prima. I reel passano da genera, i video lunghi prendono una presa alla
volta (presa) e scelgono con le loro regole in piu: tutorial/voce5_lungo.py.

Ricetta: Chatterbox Multilingual con i pesi v3, riferimento N com e (video/riferimento.py), RICETTA qui sotto. Dino dice sorda la s fra due
vocali (causa, mese) e il modello la fa sonora: nel solo testo dato al modello si scrive ss, poi il soffio si accorcia a 80-95 ms perche non
suoni doppia. Sottotitoli, schermo e controllo delle parole usano sempre il testo scritto. Poi finitura senza riduzione del rumore,
velocita ritoccata al massimo del 6% ed espansione dolce delle code (il riferimento ha un po di stanza).

Scelta della presa sulle misure del file FINITO, quello che esce: parole (Whisper medium e large-v3), s sorde, somiglianza, ritmo, coda.
  valida = le regole di sempre (parole da V.SOGLIA, nessuna parola grave, scatto, somiglianza da V.SOMIGLIANZA_FRASE) e in piu ogni s misurata e
  sorda, ritmo dentro RITMO_LARGO, coda pulita. Una frase senza nessuna presa valida: paracadute, e il motivo dice quale frase e perche.
  buona  = valida e tutte le misure giuste: la frase si ferma li. Altrimenti si riprova a giro, finche c e tempo, prima chi non ha una presa
  valida; poi vince la migliore, e quello che le manca (voto, timbro, ritmo o coda appena sotto) va fra gli avvisi, che K-Hub mostra.
Nel log solo numeri, mai parole (repository pubblico).
"""
import json, os, re, shutil, subprocess, sys, time, types, zlib

RICETTA = dict(exaggeration=0.5, cfg_weight=0.5, temperature=0.6, repetition_penalty=2.0)   # 2,0: con 1,2 la libreria taglia le frasi
SOFFIO, SOFFIO_SORDO = (80, 85, 90, 95), -0.5   # ms: il piu corto che resta sordo
S_CALO, RITMO, CODA_MIN, PAROLE = 15.0, (6.3, 7.4), 0.12, 0.97   # dB persi sotto 400 Hz; sillabe al secondo di Dino in intervista; secondi dopo l ultima voce
# oltre questi limiti la presa non vale (misure del 28/12, NOTE.md, sul file gia corretto in velocita): sotto 6,0 le prese che suonavano lente (5,4-5,9; fra
# 5,89 e 6,07 non ce n e nessuna su 80), sopra 7,8 piu in fretta di quanto Dino abbia mai parlato (7,6)
RITMO_LARGO = (6.0, 7.8)
VELOCITA, VEL_MAX = (6.45, 7.3), 0.06
MINUTI, MINUTI_ALTRA, TT_INIZIO, MINUTI_TT, PRESE_MAX = 22, 28, 26, 30, 12   # dall avvio della voce: prese del reel, ultima ripresa, TikTok (il passo si ferma a 35)
GETTONI_S, TETTO, PAROLE_S = 25, 1.7, 3.3   # una presa oltre 1,7 volte la stima e il motore che inventa
RIF, SR = '/tmp/voce5/rif.flac', 48000

CHATTERBOX = ('ResembleAI/chatterbox', '5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18', {
    't3_mtl23ls_v3.safetensors': '5abca8321ede76f8e61f1cc0d19aea6c946b28871017ce8726f8a69203f05953', 's3gen.pt': '9b9ff07e60b20c136e2b1b3d7563a24604e8d2c4c267888d1ee929dd0151d2a3',
    've.pt': '4b16d836bc598509860f6fa068165a8bb5e9ac84f05582dfcf278a5a372879f1'}, ['grapheme_mtl_merged_expanded_v1.json', 'Cangjie5_TC.json'])
FONEMI = ('facebook/wav2vec2-xlsr-53-espeak-cv-ft', '2c733782da5604684829819a5eb744c193fe9398', {   # riconoscitore fonetico, Apache 2.0
    'pytorch_model.bin': '04366b6c8d24099ef313cf02f0e58d26f5dddfda16edbfc8eb2c713d94a9f551', 'vocab.json': 'd732ab2456c0c017930001dc9af0b41b3b93d25b2eb9740bf9d925508d7d87d0'}, ['config.json'])


def scarica(modello):
    """Cartella del modello alla revisione scelta, con i pesi controllati: mai un modello diverso da quello della prova."""
    import hashlib
    from huggingface_hub import snapshot_download
    nome, rev, pesi, altri = modello; d = snapshot_download(nome, revision=rev, allow_patterns=[*pesi, *altri])
    for n, sha in pesi.items():
        with open(os.path.join(d, n), 'rb') as f:
            if hashlib.file_digest(f, 'sha256').hexdigest() != sha: raise ValueError('pesi del modello diversi: ' + n)
    return d


# ---- testo: la grafia ss, solo per il modello ----
VOCALI = 'aeiouàèéìòóùAEIOUÀÈÉÌÒÓÙ'
STRANIERE = set('''design designer user reseller visual museum mouse house showcase case use release database warehouse browser enterprise wise close purchase online base64
 phase please reuse license increase lease purpose response expertise merchandise franchise composable reusable usability visibility disable revise advise userbase'''.split())
S_SOLA = re.compile(f'(?<=[{VOCALI}])s(?=[{VOCALI}])')
PAROLA = re.compile(r"[\w-]+")


def grafia_ss(V, testo):
    """(testo con la s semplice fra vocali scritta ss, parole cambiate in minuscolo). Restano com erano: s iniziale, vicina a consonante o
    gia doppia, parole straniere (anche con un pezzo straniero dopo il trattino) e quelle del dizionario, dette con la grafia scelta da Dino."""
    fissi = [m.span() for a, _ in V.DIZ for p, fl in [V.voce_re(a)] for m in re.finditer(p, testo, fl)]
    cambiate = set()
    def una(m):
        w = m.group(0); a, b = m.span()
        if any(a < y and b > x for x, y in fissi) or any(p.lower() in STRANIERE or V.straniera(p) for p in w.split('-') if p): return w
        n = S_SOLA.sub('ss', w)
        if n != w: cambiate.add(w.lower())
        return n
    return PAROLA.sub(una, testo), cambiate


def testo_modello(V, testo, ss=True):
    """Quello che legge Chatterbox: pausa prima del no, grafia ss, poi il dizionario. pron() dopo stacca_no non lo ripete. ss=False se l adattamento
    ha imparato dai testi come sono scritti: al modello va la s semplice, ma le parole da misurare restano le stesse."""
    s = V.stacca_no(testo); t, cambiate = grafia_ss(V, s); return V.pron(t if ss else s), cambiate


def parole_dette(V, testo):
    """Le parole come si pronunciano, senza ss: servono solo ad allineare il suono alle lettere e a contare le sillabe."""
    t = V.pron(testo).replace('%', ' per cento'); t = re.sub(r'(?<=\d)\.(?=\d{3}\b)', '', t); t = re.sub(r'\d{1,9}', lambda m: ' ' + V.numero(int(m.group())) + ' ', t)
    return [w for w in t.split() if re.search(r'[a-zàèéìòóù]', w, re.I)]


def doppia_sentita(V, sentito, testo, cambiate):
    """Una parola cambiata che Whisper sente con la doppia (casa sentita cassa): e un altra parola, la presa non vale. None se va tutto bene."""
    s, t = set(V.norm(sentito)), set(V.norm(testo))
    return next((w for w in sorted(cambiate) for d in V.norm(S_SOLA.sub('ss', w)) if d in s and d not in t), None)


# ---- suoni: allineamento forzato e s fra vocali (codice delle misure del 28/12) ----
ALT = {'a': 'a aː ɐ ɑ ɑː ʌ æ', 'e': 'e eː ɛ ɛː e̞ ɪ', 'o': 'o oː ɔ ɔː', 'i': 'i iː ɪ j', 'u': 'u uː ʊ w', 's': 's z', 'z': 'ts dz s z t d', 'c': 'tʃ ʃ t', 'g': 'dʒ ʒ d', 'r': 'r ɾ ɹ ʁ', 'n': 'n ŋ',
       'N': 'ɲ n', 'L': 'ʎ l', 'S': 'ʃ s', 'G': 'ɡ ɣ', 'k': 'k', 't': 't', 'd': 'd ð', 'p': 'p', 'b': 'b β', 'f': 'f', 'v': 'v β', 'l': 'l', 'm': 'm', 'j': 'j i iː ɪ', 'w': 'w u ʊ'}
ACCENTI = {'à': 'a', 'è': 'e', 'é': 'e', 'ì': 'i', 'ò': 'o', 'ó': 'o', 'ù': 'u'}


def fonemi(w):
    """[(simbolo, doppia)] di una parola italiana."""
    w = re.sub(r"[^a-zàèéìòóù]", '', w.lower()).replace('qu', 'kW').replace('x', 'ks').replace('y', 'i').replace('ck', 'kk'); o, i = [], 0
    while i < len(w):
        c, r = w[i], w[i:]; n = r[1:2]; d = int(n == c and c in 'bcdfglmnprstvz')
        if c in ACCENTI: s, k, d = ACCENTI[c], 1, 0
        elif r.startswith('gli') and len(r) > 3: s, k, d = 'L', 3 if r[3] in 'aeou' else 2, 1
        elif r.startswith('gn'): s, k, d = 'N', 2, 1
        elif r.startswith('sc') and r[2:3] in ('e', 'i'): s, k, d = 'S', 3 if r[2] == 'i' and r[3:4] and r[3] in 'aou' else 2, 1
        elif r.startswith(('cch', 'ggh')): s, k, d = 'k' if c == 'c' else 'G', 3, 1
        elif r.startswith(('ch', 'gh')): s, k, d = 'k' if c == 'c' else 'G', 2, 0
        elif c in 'cg':
            q = r[1 + d:2 + d]; dolce = bool(q) and q in 'eièéì'
            s = ('c' if c == 'c' else 'g') if dolce else ('k' if c == 'c' else 'G'); k = 1 + d + int(dolce and q == 'i' and r[2 + d:3 + d] != '' and r[2 + d] in 'aouàòù')
        elif c == 'h': i += 1; continue
        elif c == 'W': s, k, d = 'w', 1, 0
        elif c == 'i' and n and n in 'aeouàèéòóù': s, k, d = 'j', 1, 0
        elif c == 'u' and n and n in 'oòaeièé': s, k, d = 'w', 1, 0
        elif c == 'z': s, k, d = 'z', 1 + d, 1
        else: s, k = (c if c in ALT else 'k'), 1 + d
        o.append((s, d)); i += k
    return o


def allinea(Z, parole, vocab):
    """Viterbi CTC con varianti su Z (quadri di 20 ms per simboli, log probabilita): [dict(p, k, s, dop, t, son)] e punteggio medio.
    son = sonorita della s (z contro s nel riconoscitore, sopra 0 sonora)."""
    import numpy as np
    alt = {k: [vocab[x] for x in v.split() if x in vocab] for k, v in ALT.items()}
    S = [(wi, k, s, d) for wi, w in enumerate(parole) for k, (s, d) in enumerate(fonemi(w))]
    if not S or len(Z) < len(S) + 2: return [], -9.0
    T, N = len(Z), 2 * len(S) + 1; e = np.empty((T, N), np.float32); e[:, 0::2] = Z[:, vocab['<pad>']][:, None]; e[:, 1::2] = np.stack([Z[:, alt[s[2]]].max(1) for s in S], 1)
    D = np.full(N, -1e9, np.float32); D[:2] = e[0, :2]; B = np.zeros((T, N), np.int8); od = np.arange(N) % 2 == 1; uguali = np.zeros(N, bool)
    for k in range(1, len(S)): uguali[2 * k + 1] = S[k][2] == S[k - 1][2]
    for t in range(1, T):
        M = np.stack([D, np.concatenate([[-1e9], D[:-1]]), np.where(od & ~uguali, np.concatenate([[-1e9, -1e9], D[:-2]]), -1e9)]); j = M.argmax(0); B[t] = j; D = M[j, np.arange(N)] + e[t]
    k = N - 1 if D[-1] > D[-2] else N - 2; punti = float(D[k]) / T; via = [k]
    for t in range(T - 1, 0, -1): k -= B[t, k]; via.append(k)
    via = np.array(via[::-1]); O = []
    for i, (wi, k, s, d) in enumerate(S):
        q = np.where(via == 2 * i + 1)[0]
        if not len(q): return [], -9.0
        a, b = int(q[0]), int(q[-1]) + 1; r = dict(p=re.sub(r"[^a-zàèéìòóù]", '', parole[wi].lower()), w=wi, k=k, s=s, dop=d, t=(a + b) * .01)
        if s == 's': z = Z[max(0, a - 1):b + 1]; m = z[:, [vocab['s'], vocab['z']]].max(1).argmax(); r['son'] = float(z[m, vocab['z']] - z[m, vocab['s']])
        O.append(r)
    return O, punti


def filtro(ordine, banda, tipo, sr=16000):
    from scipy.signal import butter
    return butter(ordine, banda, tipo, fs=sr, output='sos')


def livelli(x, tempi, sos, w=.006):
    """dB del suono filtrato attorno a ogni istante (16 kHz)."""
    import numpy as np
    from scipy.signal import sosfiltfilt
    h = sosfiltfilt(sos, x); return np.array([10 * np.log10(np.mean(h[max(0, int((t - w) * 16000)):int((t + w) * 16000)] ** 2) + 1e-12) if .01 < t < len(x) / 16000 - .01 else -120 for t in tempi])


def alto(x):
    """dB della voce (250-3200 Hz) ogni 5 ms."""
    import numpy as np
    return livelli(x, np.arange(0, len(x) / 16000, .005), filtro(4, [250, 3200], 'band'))


def esse(x, Z, parole, cambiate, vocab):
    """Le s semplici fra vocali delle parole cambiate: [dict(son, calo, a, b)] con inizio e fine del soffio in secondi; None se il suono non
    si allinea al testo. calo = dB persi sotto 400 Hz nella s rispetto alle vocali vicine (sorda = tanti)."""
    import numpy as np
    from scipy.signal import sosfiltfilt
    if not cambiate: return []
    O, punti = allinea(Z, parole, vocab)
    if punti <= -1: return None
    puro = {re.sub(r"[^a-zàèéìòóù]", "", w) for w in cambiate}; y = sosfiltfilt(filtro(4, [80, 400], 'band'), x); fine = len(x) / 16000; R = []
    e = lambda c: 10 * np.log10(np.mean(y[max(0, int((c - .01) * 16000)):max(1, int((c + .01) * 16000))] ** 2) + 1e-10) if 0 < c < fine - .01 else -100.0
    HF = filtro(4, 3500, 'high')
    for p, r, n in zip(O, O[1:], O[2:]):
        if r['s'] != 's' or r['dop'] or not p['w'] == r['w'] == n['w'] or p['s'] not in 'aeiouw' or n['s'] not in 'aeiouj': continue
        if not any(r['p'] == q or r['p'].endswith(q) for q in puro): continue   # endswith: l uso, un uso scritto attaccato all apostrofo
        t = r['t']; calo = max(e(t - .09), e(t - .12), e(t + .09), e(t + .12)) - min(e(c) for c in np.arange(t - .05, t + .06, .005) if c > .02)
        g = np.arange(max(.02, t - .35), min(fine - .02, t + .3), .004); h = livelli(x, g, HF); z = np.where(abs(g - t) < .06)[0]
        if not len(z): return None
        m = z[h[z].argmax()]; a = b = m
        while a > 0 and h[a - 1] > h[m] - 12: a -= 1
        while b < len(h) - 1 and h[b + 1] > h[m] - 12: b += 1
        R.append(dict(son=round(r['son'], 1), calo=round(float(calo), 1), a=float(g[a]), b=float(g[b])))
    return R


def accorcia(x, sr, a, b, ms, diss=.014):
    """Toglie il centro del soffio (a, b secondi) oltre ms, con dissolvenza incrociata a potenza costante."""
    import numpy as np
    t = (b - a) - ms / 1000
    if t < .012: return x
    c = (a + b) / 2; i, j, n = int((c - t / 2) * sr), int((c + t / 2) * sr), int(diss / 2 * sr); r = np.linspace(0, np.pi / 2, 2 * n)
    return np.concatenate([x[:i - n], x[i - n:i + n] * np.cos(r) + x[j - n:j + n] * np.sin(r), x[j + n:]])


def soffi(x, R, misura):
    """Per ogni s i ms del soffio piu corto fra SOFFIO che resta sordo (95 se nessuno). misura(x) rifa le s sul suono accorciato."""
    ms = {}
    for m in SOFFIO:
        z = x
        for i in reversed(range(len(R))): z = accorcia(z, 16000, R[i]['a'], R[i]['b'], ms.get(i, m))
        R2 = misura(z)
        if R2 and len(R2) == len(R):
            for i, r in enumerate(R2):
                if i not in ms and r['son'] < SOFFIO_SORDO: ms[i] = m
        if len(ms) == len(R): break
    return [ms.get(i, SOFFIO[-1]) for i in range(len(R))]


# ---- finitura ----
def finisci(y, sr):
    """Passa alto a 60 Hz, via il silenzio attorno e il fruscio finale staccato, coda naturale fino a 0,35 s con dissolvenza."""
    import numpy as np
    from scipy.signal import resample_poly, sosfiltfilt
    y = sosfiltfilt(filtro(2, 60, 'high', sr), y); d = alto(resample_poly(y, 2, 3)); su = np.where(d > d.max() - 38)[0]; g = np.where(np.diff(su) > 20)[0]
    if len(g) and len(su) - 1 - g[-1] < 20: su = su[:g[-1] + 1]
    fine = (su[-1] + 1) * .005; ini = max(0, su[0] * .005 - .06); dopo = np.where(d[int(fine / .005) + 20:] > d.max() - 45)[0]
    z = min(len(y) / sr, fine + .35, fine + .1 + dopo[0] * .005 if len(dopo) else 9e9)
    y = y[int(ini * sr):int(z * sr)].copy(); k = int(min(.2, max(.03, z - fine - .02)) * sr); y[-k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2; j = int(.01 * sr); y[:j] *= np.linspace(0, 1, j); return y


def ritmo(x, parole):
    """(sillabe al secondo senza le pause oltre 150 ms, secondi dall ultima voce alla fine) a 16 kHz."""
    import numpy as np
    d = alto(x); su = np.where(d > d.max() - 35)[0]; g = np.diff(su) * .005; t = (su[-1] - su[0]) * .005 - g[g > .15].sum()
    return sum(len(re.findall('[aeiouàèéìòóù]+', w.lower())) for w in parole) / max(t, .1), (len(d) - su[-1]) * .005


def velocita(v): return min(1 + VEL_MAX, VELOCITA[0] / v) if v < VELOCITA[0] else max(1 - VEL_MAX, VELOCITA[1] / v) if v > VELOCITA[1] else 1.0


def espandi(x, rt=.25, rit=.04, piano=12, size=1024, shift=256):
    """Espansione dolce delle code (48 kHz): il riverbero tardivo si stima dal passato di ogni banda (decadimento rt) e si abbassa al massimo di
    piano dB, con il guadagno lisciato in tempo e frequenza. Finestra di Blackman e ricostruzione esatta, come nella prova del 28/12."""
    import numpy as np
    from scipy.ndimage import uniform_filter1d
    from scipy.signal import resample_poly
    y = resample_poly(x, 1, 2); sr = SR // 2; w = np.blackman(size + 1)[:-1]; p = size - shift
    z = np.pad(y, (p, p)); n = -(-(len(z) - size) // shift) + 1; z = np.pad(z, (0, (n - 1) * shift + size - len(z))); i = np.arange(size) + shift * np.arange(n)[:, None]
    Y = np.fft.rfft(z[i] * w, axis=1); P = uniform_filter1d(abs(Y) ** 2, 3, axis=1); dt = shift / sr; a = np.exp(-2 * 6.908 / rt * dt); q = max(1, int(round(rit / dt))); R = np.zeros_like(P); s = np.zeros(P.shape[1])
    for t in range(n):
        s = a * s + (1 - a) * (P[t - q] if t >= q else 0); R[t] = s * np.exp(-2 * 6.908 / rt * rit)
    g = np.maximum(np.sqrt(np.clip(1 - R / (P + 1e-14), 0, 1)), 10 ** (-piano / 20)); g = np.exp(uniform_filter1d(uniform_filter1d(np.log(g), 5, axis=1), 3, axis=0))
    F = np.fft.irfft(Y * g, n=size, axis=1) * w; o = np.zeros(len(z)); c = np.zeros(len(z))
    for t in range(n): o[t * shift:t * shift + size] += F[t]; c[t * shift:t * shift + size] += w ** 2
    return resample_poly((o / np.maximum(c, 1e-9))[p:p + len(y)], 2, 1)[:len(x)]


def coda_ms(x):
    """Quanto ci mette la voce a calare di 15 dB dopo ogni fine di parlato (mediana, ms, 16 kHz); None senza fini misurabili."""
    import numpy as np
    c = np.concatenate([[0], np.cumsum(x.astype(np.float64) ** 2)]); i = np.arange(0, len(x) - 320, 80); d = 10 * np.log10((c[i + 320] - c[i]) / 320 + 1e-12); su = d > np.percentile(d, 95) - 22; T = []
    for k in np.where(su[:-1] & ~su[1:])[0]:
        if k + 45 >= len(d) or su[k + 1:k + 37].any(): continue
        z = d[k:k + 45]; q = np.where(z < z[0] - 15)[0]; T.append(q[0] * 5 if len(q) else 225)
    return float(np.median(T)) if T else None


def livella(y):
    """-16 LUFS come le frasi di oggi (la musica si abbassa su quel volume), guadagno solo lineare, picco sotto -1,5 dB."""
    import pyloudnorm
    y = y * 10 ** ((-16 - pyloudnorm.Meter(SR).integrated_loudness(y)) / 20); return y * min(1, .84 / abs(y).max())


# ---- scelta ----
def seme():
    """Primo seme, legato al montaggio di GitHub: un rimontaggio da prese diverse, e con il numero nel log la stessa presa si puo rifare."""
    return zlib.crc32(f"{os.environ.get('GITHUB_RUN_ID', '')}-{os.environ.get('GITHUB_RUN_ATTEMPT', '')}".encode()) % 10 ** 9


def rumore_coda(V, c):
    """La misura di sempre della coda rumorosa senza la durata: finisci() lascia apposta fino a 0,35 s di coda naturale (una delle 9 prese
    approvate stava a 0,46 s contro 0,45). Un rumore vero dopo la voce si vede dagli altri due numeri."""
    return V.eccesso_coda(dict(c, dopo=0.0)) if c else 0.0


def giudica(V, r):
    """Aggiunge a una presa finita: valida (le regole di sempre), manca (misure non giuste) e buona. Una misura che manca non e giusta."""
    sono = dict(parole=r['voto'] >= PAROLE and r.get('grande', 1.0) >= PAROLE, esse=r['s'] is not None and all(q['son'] < 0 and q['calo'] > S_CALO for q in r['s']),
                timbro=r['sim'] is not None and r['sim'] >= V.SOMIGLIANZA_MIN, ritmo=RITMO[0] <= r['ritmo'] <= RITMO[1], coda=r['coda'] >= CODA_MIN and not r['sporca'])
    r['manca'] = [k for k, v in sono.items() if not v]
    r['valida'] = r['voto'] >= V.SOGLIA and not r['grave'] and r['scatto'] <= V.SCATTO_MAX and r['no'] is not False and (r['sim'] is None or r['sim'] >= V.SOMIGLIANZA_FRASE) \
        and sono['esse'] and RITMO_LARGO[0] <= r['ritmo'] <= RITMO_LARGO[1] and not r['sporca']
    r['buona'] = r['valida'] and not r['manca']; return r


def posto(r):
    """Ordine fra le prese: prima valida, poi le parole piene, poi le s sorde, poi quante misure giuste, voto e somiglianza."""
    return r['valida'], 'parole' not in r['manca'], 'esse' not in r['manca'], -len(r['manca']), round(r['voto'], 2), r['sim'] or 0.0


def difetto(V, r, sbagli):
    """Perche la presa migliore di una frase non vale: il primo motivo in ordine di peso."""
    if r['scatto'] > V.SCATTO_MAX: return 'scatto'
    if r['no'] is False and not sbagli: return 'no'
    if r['voto'] < V.SOGLIA or r['grave'] or r['no'] is False: return 'parole'
    if r['sim'] is not None and r['sim'] < V.SOMIGLIANZA_FRASE: return 'timbro'
    return 'esse' if 'esse' in r['manca'] else 'coda' if r['sporca'] else 'ritmo'


def ferma(V, M, N, sbagli, nome):
    """Paracadute se una frase non ha nessuna presa valida. K-Hub (IGV_VOCE_RIF_RE) legge l inizio del motivo e i numeri delle frasi per
    riscriverle: timbro, accento, ritmo e coda dicono tutte le frasi con quel difetto."""
    for i, r in enumerate(M):
        if r is None: raise V.Paracadute(f'frase {i + 1} di {nome} non capita (prese vuote)' if N[i] else 'tempo finito', [])
    D = [None if r['valida'] else difetto(V, r, s) for r, s in zip(M, sbagli)]; i = next((i for i, d in enumerate(D) if d), None)
    if i is None: return
    d, r = D[i], M[i]; it = lambda x, n: f'{x:.{n}f}'.replace('.', ','); quali = lambda dice=lambda r: '': ', '.join(f'frase {j + 1}{dice(M[j])}' for j, x in enumerate(D) if x == d)
    if d == 'scatto': raise V.Paracadute(f'frase {i + 1} di {nome} con uno scatto in tutti i tentativi')
    if d == 'no': raise V.Paracadute(f'frase {i + 1} di {nome}: nessuna presa buona con il no staccato, {N[i]} tentativi')
    if d == 'parole': raise V.Paracadute(f'frase {i + 1} di {nome} non capita ({r["voto"]:.2f})', sbagli[i] or [])
    if d == 'timbro': raise V.Paracadute('voce poco somigliante: ' + quali(lambda r: f' ({it(r["sim"], 3)})') + f' di {nome}, minimo {it(V.SOMIGLIANZA_FRASE, 3)}')
    if d == 'esse': raise V.Paracadute(f'accento: s sonora o non misurata in {quali()} di {nome}')
    if d == 'coda': raise V.Paracadute(f'coda: rumore dopo la voce in {quali()} di {nome}')
    raise V.Paracadute('ritmo: fuori misura in ' + quali(lambda r: f' ({it(r["ritmo"], 1)})') + f' di {nome}, da {it(RITMO_LARGO[0], 1)} a {it(RITMO_LARGO[1], 1)} sillabe al secondo')


def prossima(M, N):
    """Indice della prossima frase da riprovare, None se hanno tutte una presa buona o PRESE_MAX prese: a giro, chi non ha una presa valida
    passa davanti di una presa."""
    A = [i for i in range(len(M)) if not (M[i] and M[i]['buona']) and N[i] < PRESE_MAX]
    return min(A, key=lambda i: (N[i] + (1 if M[i] and M[i]['valida'] else 0), i)) if A else None


class Voce5:
    adatta = None   # misure dell adattamento (video/cadenza.py), solo se i dati lo chiedono

    def __init__(self, V, rif=RIF, cadenza=None):
        if not os.path.exists(rif): raise V.Paracadute('riferimento della voce nuova mancante')
        if cadenza:   # chiesto e non arrivato: ci si ferma qui, mai la voce di serie di nascosto
            import cadenza as C
            try: self.adatta = C.misure()
            except C.NonValido as e: raise V.Paracadute(C.segna(e))
        self.V, self.rif, self.seme, self.pronto, self._grande = V, rif, seme(), False, None; print('voce nuova: primo seme', self.seme + 1, flush=True)

    def carica(self, Modello):
        """Chatterbox v3 e riconoscitore fonetico. La libreria 0.1.7 sa caricare solo il nome v2: stessa struttura, le si da il file v3 con quel nome."""
        import tempfile, torch
        from transformers import Wav2Vec2ForCTC
        d, f = scarica(CHATTERBOX), scarica(FONEMI); t = tempfile.mkdtemp(prefix='v5-modello-')
        for n in os.listdir(d): os.symlink(os.path.realpath(os.path.join(d, n)), os.path.join(t, n.replace('_v3.safetensors', '_v2.safetensors')))
        self.vocab = json.load(open(os.path.join(f, 'vocab.json'), encoding='utf-8')); self.fono = Wav2Vec2ForCTC.from_pretrained(f, local_files_only=True).eval()
        m = Modello.from_local(t, 'cpu')
        if self.adatta:
            import cadenza as C
            try: C.fondi(m.t3, self.adatta)
            except C.NonValido as e: raise self.V.Paracadute(C.segna(e))
        self.vera = m.t3.inference; print('voce nuova: modello v3 pronto', flush=True); return m

    def somiglianza(self, f):
        """La somiglianza si misura sulla frase passata dalla rifinitura di sempre, come nella taratura della soglia; il file che esce non cambia."""
        if not f: return None
        def misura(p):
            try: self.V.rifinisci(p, '/tmp/v5-sim.wav'); return f('/tmp/v5-sim.wav')
            except Exception as e: print('somiglianza: misura non riuscita,', type(e).__name__, flush=True); return None
        return misura

    def minuti(self): return (time.monotonic() - self.V.AVVIO[0]) / 60 if self.V.AVVIO[0] is not None else 0.0

    def suoni(self, x):
        import numpy as np, torch
        y = ((x - x.mean()) / (x.std() + 1e-6)).astype(np.float32)
        with torch.inference_mode(): return torch.log_softmax(self.fono(torch.tensor(y)[None]).logits[0], -1).numpy()

    def grezza(self, m, testo):
        import torch
        self.seme += 1; torch.manual_seed(self.seme); tetto = int(GETTONI_S * (TETTO * len(testo.split()) / PAROLE_S + 1))
        m.t3.inference = lambda *a, **k: self.vera(*a, **{**k, 'max_new_tokens': tetto})
        w = m.generate(testo, language_id='it', audio_prompt_path=None if self.pronto else self.rif, **RICETTA); self.pronto = True; return w

    def finita(self, y, sr, testo, cambiate, out):
        """Dalla presa grezza al file che esce, e le misure del suono su quel file: (s, ritmo, coda, ms dei soffi, velocita)."""
        import numpy as np, soundfile as sf
        from scipy.signal import resample_poly
        P = parole_dette(self.V, testo); s = lambda x: esse(x, self.suoni(x) if cambiate else None, P, cambiate, getattr(self, 'vocab', None))
        y = y[:len(y) - int(.04 * sr)].astype(np.float64); x = resample_poly(y, 2, 3); R = s(x); ms = soffi(x, R, s) if R else []   # ultimi 40 ms: rumore del motore
        for i in reversed(range(len(ms))): y = accorcia(y, sr, R[i]['a'], R[i]['b'], ms[i])
        y = resample_poly(finisci(y, sr), 2, 1); v = velocita(ritmo(resample_poly(y, 1, 3), P)[0])
        if abs(v - 1) > .005:
            sf.write('/tmp/v5-a.wav', livella(y), SR, subtype='PCM_24')
            subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', '/tmp/v5-a.wav', '-af', f'atempo={v:.4f}', '-ar', str(SR), '-c:a', 'pcm_s24le', '/tmp/v5-b.wav'], check=True); y = sf.read('/tmp/v5-b.wav')[0]
        e = espandi(y); a, b = coda_ms(resample_poly(y, 1, 3)), coda_ms(resample_poly(e, 1, 3))
        if a is None or b is None or b <= a: y = e   # se la coda si allunga resta quella di prima
        y = livella(y); sf.write(out, y, SR, subtype='PCM_16'); x = resample_poly(y, 1, 3); R3 = s(x)
        if R is None or R3 is None or len(R3) != len(R): R3 = None
        return R3, *ritmo(x, P), ms, v

    def presa(self, m, wm, testo, out, col_no):
        V = self.V; detto, cambiate = testo_modello(V, testo, not self.adatta or self.adatta['ss']); w = self.grezza(m, detto)
        if V.presa_vuota(w, m.sr): return None
        s, rit, cod, ms, vel = self.finita(w.squeeze().detach().cpu().numpy(), m.sr, testo, cambiate, out)
        seg = list(wm.transcribe(out, language='it', beam_size=5, word_timestamps=True)[0]); letto = types.SimpleNamespace(transcribe=lambda *a, **k: (seg, None))   # una lettura sola per parole, coda e no
        sentito = ' '.join(g.text for g in seg); r = dict(f=out, s=s, ritmo=rit, coda=cod, ms=ms, vel=vel, voto=V.voto(testo, sentito), grave=V.manca_grave(testo, sentito) or doppia_sentita(V, sentito, testo, cambiate), no=None)
        r.update(scatto=V.scatto(out)[0], sim=V.SIM['f'](out) if V.SIM['f'] else None, sporca=rumore_coda(V, V.coda(out, letto)), sbagliate=V.sbagliate(testo, sentito), diverse=V.diverse(testo, sentito), sentito=sentito)
        if col_no: r['no_misura'] = V.misura_no(out, letto, testo); r['no'] = V.no_buono(r['no_misura'])
        if giudica(V, r)['buona']:   # seconda lettura solo a chi passa tutto il resto
            if self._grande is None:
                from faster_whisper import WhisperModel
                self._grande = WhisperModel('large-v3', device='cpu', compute_type='int8')
            due = ' '.join(g.text for g in self._grande.transcribe(out, language='it', beam_size=5)[0]); r['grande'] = V.voto(testo, due); r['grave'] = V.manca_grave(testo, due) or doppia_sentita(V, due, testo, cambiate); giudica(V, r)
        return r

    def _una(self, m, wm, testo, nome, i, k, M, sbagli, solo=False):
        V, t0 = self.V, time.monotonic(); r = self.presa(m, wm, testo, f'/tmp/v5-{nome}-{i}-{k}.wav', bool(V.no_isolati(testo)[0]))
        chi = f'{nome} frase {i + 1} presa {k}'
        if r is None: print(f'{chi}: vuota, scartata', flush=True); return
        V.SCATTI['max'] = max(V.SCATTI['max'] or 0.0, r['scatto']); V.SCATTI['rifatte'] += r['scatto'] > V.SCATTO_MAX; V.CODA['cattive'] += bool(r['sporca'])
        print(f"{chi}: {'buona' if r['buona'] else 'valida, manca ' + ' '.join(r['manca']) if r['valida'] else 'non valida'} voto {r['voto']:.2f}" + (f"/{r['grande']:.2f}" if 'grande' in r else '')
              + (f" somiglianza {r['sim']:.3f}" if r['sim'] is not None else '') + ' s ' + ('non misurate' if r['s'] is None else ' '.join(f"{q['son']:+.1f}/{q['calo']:.0f}" for q in r['s']) or 'nessuna')
              + f" soffi {r['ms']} ritmo {r['ritmo']:.2f} vel {r['vel']:.3f} coda {r['coda']:.2f}" + (' sporca' if r['sporca'] else '') + f" scatto {r['scatto']:.1f}" + (f" no {r['no_misura']}" if r['no'] is not None else '')
              + (f" parole diverse {r['diverse'].count('->')}" if not r['valida'] and r['diverse'] else '') + (' una parola che conta' if r['grave'] else '') + f' ({time.monotonic() - t0:.0f} s)', flush=True)
        sbagli[i] = r['sbagliate'] if sbagli[i] is None else [p for p in sbagli[i] if p in r['sbagliate']]
        if M[i] is None or posto(r) > posto(M[i]): M[i] = r

    def genera(self, m, wm, testi, nome, solo=None, tentativi=3):
        """Stesso contratto di V.genera: scrive /tmp/voce-<nome>-<i>.wav e torna l elenco, oppure Paracadute. solo=j rifa una frase, una presa."""
        V, n = self.V, len(testi); out = [f'/tmp/voce-{nome}-{i}.wav' for i in range(n)]; M, N, sbagli = [None] * n, [0] * n, [None] * n
        if solo is not None:
            if self.minuti() >= MINUTI_ALTRA: raise V.Paracadute('tempo finito')
            self._una(m, wm, testi[solo], nome, solo, 99, M, sbagli)
            if not (M[solo] and M[solo]['valida']): raise V.Paracadute(f'frase {solo + 1} di {nome} non valida')
            shutil.copyfile(M[solo]['f'], out[solo])
            if nome == 'reel' and solo < len(V.FRASI): V.FRASI[solo].update(self._esito(M[solo], V.FRASI[solo].get('tentativi', 0) + 1))
            return out
        if nome == 'reel': V.FRASI.clear(); V.MIX['testi'] = list(testi)
        elif self.minuti() >= TT_INIZIO: raise V.Paracadute('tempo finito prima delle frasi di ' + nome)
        limite = MINUTI if nome == 'reel' else MINUTI_TT
        while (i := prossima(M, N)) is not None:
            if self.minuti() >= limite and all(N): break
            if self.minuti() >= MINUTI_TT: break   # nemmeno una presa a testa: niente voce, con il motivo, prima che il passo scada
            N[i] += 1; self._una(m, wm, testi[i], nome, i, N[i], M, sbagli)
        print(f'{nome}: prese {N}, buone {sum(bool(r and r["buona"]) for r in M)} su {n}, {self.minuti():.0f} minuti dall avvio', flush=True)
        if nome == 'reel': V.FRASI.extend(self._esito(r, n) if r else {'tentativi': n} for r, n in zip(M, N))   # anche con il paracadute: K-Hub sa quale frase e perche
        ferma(V, M, N, sbagli, nome)
        for i, r in enumerate(M):
            if r['manca']: V.AVVISI.append(f'frase {i + 1} di {nome}, voce nuova: da migliorare ' + ', '.join(r['manca']))
            shutil.copyfile(r['f'], out[i])
        return out

    def _esito(self, r, tentativi):
        return dict({'voto': round(r['voto'], 2), 'tentativi': tentativi, 'scatto': round(r['scatto'], 1), 'ritmo': round(r['ritmo'], 2), 'manca': list(r['manca'])}, **({'somiglianza': round(r['sim'], 3)} if r['sim'] is not None else {}),
                    **({'no': r['no_misura']} if r.get('no_misura') else {}))


# ---- prove (python video/voce.py --prova) ----
def prova_testo(V):
    # le grafie ascoltate da Dino il 29/12, una per una
    for t, ss in (("La causa di solito è un'altra cosa, e si vede dai numeri.", "La caussa di solito è un'altra cossa, e si vede dai numeri."), ('Per esempio, un reso costa più di quanto sembra.', 'Per essempio, un resso costa più di quanto sembra.'),
                  ('Prima di ogni decisione servono le risorse giuste.', 'Prima di ogni decissione servono le rissorse giuste.'), ("Alla base c'è un uso semplice dei dati.", "Alla basse c'è un usso semplice dei dati."),
                  ('È così che si lavora, anche da casa.', 'È cossì che si lavora, anche da cassa.'), ('In un mese i risultati si possono misurare.', 'In un messe i rissultati si possono missurare.'),
                  ('Per mostrare un capo, quella pagina doveva sapere tre cose.', 'Per mostrare un capo, quella pagina doveva sapere tre cosse.')):
        assert grafia_ss(V, t)[0] == ss, t
    # frasi del collaudo della voce nuova (K-Hub, IGV_COLLAUDO_VOCE5): ognuna deve avere almeno una s da provare
    for t, w in (('La causa di un ritardo si vede dai numeri', {'causa'}), ('Ogni reso torna in magazzino e va contato', {'reso'}), ('A fine mese i conti devono tornare', {'mese'}),
                 ('Una decisione di fretta costa più tempo', {'decisione'}), ('Così si lavora bene, anche da casa', {'così', 'casa'})): assert grafia_ss(V, t)[1] == w, (t, grafia_ss(V, t))
    uguale = 'Subito: spesso il passo costa, scusa solo il browser, il visual design e il re-use del database.'
    assert grafia_ss(V, uguale) == (uguale.replace('scusa', 'scussa'), {'scusa'}), grafia_ss(V, uguale)
    for t in ('Il merchandising e l’advertising online.', 'KORE77 e kore77.com', 'Il SEO di fashion e Shopify'): assert grafia_ss(V, t) == (t, set()), t
    detto, c = testo_modello(V, 'Con KORE77 la causa è chiara.'); assert detto == V.pron('Con KORE77 la caussa è chiara.') and 'kòresettantasette' in detto and c == {'causa'}
    assert testo_modello(V, 'Oggi il mese no.')[0] == 'Oggi il messe, no.', 'pausa prima del no'
    assert testo_modello(V, 'La base è su AWS.') == ('La basse è su èi dàbliu ès.', {'base'}) and parole_dette(V, 'Su AWS.') == ['Su', 'èi', 'dàbliu', 'ès.'], 'sigla del dizionario: grafia intatta, senza ss'
    assert testo_modello(V, 'Oggi il mese no.', False) == ('Oggi il mese, no.', {'mese'}), 'adattamento senza grafia ss: stesse parole da misurare'
    assert parole_dette(V, "L'uso cala del 20% in 3 mesi.") == ["L'uso", 'cala', 'del', 'venti', 'per', 'cento', 'in', 'tre', 'mesi.'], parole_dette(V, "L'uso cala del 20% in 3 mesi.")
    assert doppia_sentita(V, 'anche da cassa', 'Anche da casa.', {'casa'}) == 'casa' and doppia_sentita(V, 'anche da casa', 'Anche da casa.', {'casa'}) is None
    assert doppia_sentita(V, 'dalla cassa a casa', 'Dalla cassa a casa.', {'casa'}) is None
    assert [s for s, _ in fonemi('causa')] == list('kausa') and fonemi('cassa')[2] == ('s', 1) and [s for s, _ in fonemi('scegli')][0] == 'S' and [s for s, _ in fonemi('chiede')] == list('kjede')


def prova_scelta(V):
    """La presa si sceglie sulle misure del file finito: prese finte, tempo finto, nessun modello."""
    import tempfile
    S = lambda son=-3.0, calo=30.0: [dict(son=son, calo=calo)]
    def r(**k): return giudica(V, dict(dict(s=S(), ritmo=6.8, coda=.3, voto=1.0, grave=None, no=None, scatto=15.0, sim=.62, sporca=0.0, sbagliate=[], diverse='', ms=[80], vel=1.0), **k))
    assert r()['buona'] and r(s=[])['buona'] and not r(s=None)['buona']
    for k, x in (('ritmo', dict(ritmo=6.1)), ('ritmo', dict(ritmo=7.6)), ('coda', dict(coda=.02)), ('timbro', dict(sim=.5)), ('timbro', dict(sim=None)), ('parole', dict(voto=.93)), ('parole', dict(grande=.93))):
        assert r(**x)['valida'] and r(**x)['manca'] == [k] and not r(**x)['buona'], (k, x)
    for x in (dict(voto=.85), dict(grave='casa'), dict(scatto=31.0), dict(sim=.47), dict(no=False), dict(s=S(.5)), dict(s=S(-3, 12)), dict(s=None), dict(ritmo=5.9), dict(ritmo=7.9), dict(sporca=1.2)): assert not r(**x)['valida'] and not r(**x)['buona'], x
    ordine = [r(voto=.7), r(s=S(2.0), sim=.9), r(voto=.93), r(ritmo=6.1, coda=0, sim=.6), r(ritmo=6.1), r(sim=.60), r(sim=.66)]
    assert sorted(reversed(ordine), key=posto) == ordine, 'ordine delle prese'
    assert rumore_coda(V, dict(m1=.08, m6=.08, dopo=.46)) == 0 and rumore_coda(V, dict(m1=.4, m6=.08, dopo=.3)) > 1 and rumore_coda(V, None) == 0
    b, v, n = r(), r(ritmo=6.1), r(voto=.5)
    assert prossima([None] * 3, [0] * 3) == 0 and prossima([b, None, None], [1, 0, 0]) == 1 and prossima([b, v, n], [1, 1, 1]) == 2 and prossima([b, v, n], [1, 1, 2]) == 1 and prossima([b, b], [1, 1]) is None and prossima([v], [PRESE_MAX]) is None
    tm, frasi, scatti, coda_, mix, avv = time.monotonic, list(V.FRASI), dict(V.SCATTI), dict(V.CODA), dict(V.MIX), V.AVVIO[0]; copia = shutil.copyfile
    def giro(serie, nome='reel', passo=60, solo=None, da=0):
        """serie: le prese di ogni frase in ordine (l ultima si ripete); ogni presa dura passo secondi. Torna (motivo, prese copiate, prese fatte, avvisi)."""
        ora, fatte, preso = [da * 60.0], [0] * len(serie), {}; g = Voce5.__new__(Voce5); g.V = V; V.AVVIO[0] = 0.0; V.AVVISI.clear(); time.monotonic = lambda: ora[0]
        def presa(m, wm, testo, out, col_no):
            i = int(testo); x = serie[i][min(fatte[i], len(serie[i]) - 1)]; fatte[i] += 1; ora[0] += passo; return None if x is None else dict(x, f=(i, fatte[i]))
        g.presa = presa; shutil.copyfile = lambda a, b: preso.update({a[0]: a[1]})
        try: return ('', preso, fatte, list(V.AVVISI)) if g.genera(None, None, [str(i) for i in range(len(serie))], nome, solo) and V.AVVISI == [] else ('', preso, fatte, list(V.AVVISI))
        except V.Paracadute as e: return str(e), preso, fatte, list(V.AVVISI)
        finally: time.monotonic, shutil.copyfile = tm, copia
    try:
        assert giro([[b]] * 5) == ('', {i: 1 for i in range(5)}, [1] * 5, []) and len(V.FRASI) == 5 and V.FRASI[0]['tentativi'] == 1
        assert giro([[b], [n, v, b], [None, b], [b], [b]])[:3] == ('', {0: 1, 1: 3, 2: 2, 3: 1, 4: 1}, [1, 3, 2, 1, 1]), 'si ferma alla prima buona'
        m, p, f, a = giro([[b]] * 4 + [[v, r(ritmo=6.1, sim=.7), v]]); assert m == '' and p[4] == 2 and f[4] == PRESE_MAX and len(a) == 1 and 'frase 5' in a[0] and 'ritmo' in a[0], (m, p, f, a)
        m, p, f, a = giro([[v]] * 5, passo=100); assert m == '' and sum(f) == 14 and max(f) - min(f) <= 1, ('tempo del reel', f)   # 22 minuti a 100 s: 14 prese, a giro
        assert giro([[b]] * 4 + [[n]])[0] == 'frase 5 di reel non capita (0.50)' and giro([[None]] * 5)[0].endswith('(prese vuote)')
        assert giro([[b]] * 5, passo=500)[0] == 'tempo finito', 'il passo non deve scadere'
        # un difetto che si sente non esce mai: paracadute, con le frasi da riscrivere. Questi testi stanno anche nel test di K-Hub (voce.test.js)
        so, B = r(s=S(1.0)), [[b]]; lento, sporca, altra = r(ritmo=5.6), r(sporca=1.2), r(sim=.47)
        assert giro([[so]] + B * 4)[0] == 'accento: s sonora o non misurata in frase 1 di reel' and giro(B + [[so], [b], [r(s=None)], [b]])[0] == 'accento: s sonora o non misurata in frase 2, frase 4 di reel'
        assert giro(B * 2 + [[lento], [b], [r(ritmo=8.0)]])[0] == 'ritmo: fuori misura in frase 3 (5,6), frase 5 (8,0) di reel, da 6,0 a 7,8 sillabe al secondo'
        assert giro(B * 4 + [[sporca]])[0] == 'coda: rumore dopo la voce in frase 5 di reel'
        assert giro(B * 2 + [[altra], [b], [r(sim=.4)]])[0] == 'voce poco somigliante: frase 3 (0,470), frase 5 (0,400) di reel, minimo 0,480'
        assert [f['manca'] for f in V.FRASI] == [[], [], ['timbro'], [], ['timbro']] and V.FRASI[2]['somiglianza'] == .47, V.FRASI
        assert giro([[so, b]] + B * 4)[:3:2] == ('', [2, 1, 1, 1, 1]) and giro([[so], [n]] + B * 3)[0].startswith('accento') and 'scatto' in giro([[r(scatto=40.0)]] + B * 4)[0]
        assert giro([[r(no=False, no_misura=None)]] + B * 4)[0].startswith('frase 1 di reel: nessuna presa buona con il no') and giro([[r(no=False, no_misura=None, sbagliate=['x'])]] + B * 4)[0] == 'frase 1 di reel non capita (1.00)'
        giro([[b]] * 5); assert giro([[b], [v], [b]], solo=1)[:3] == ('', {1: 1}, [0, 1, 0]) and giro([[b], [so]], solo=1)[0] and giro([[b]], solo=0, da=MINUTI_ALTRA)[0] == 'tempo finito'
        assert giro([[b]] * 5, 'tt', da=TT_INIZIO)[0].startswith('tempo finito prima') and giro([[b]] * 5, 'tt', passo=20, da=20)[0] == ''
    finally:
        V.FRASI[:] = frasi; V.SCATTI.update(scatti); V.CODA.update(coda_); V.MIX.clear(); V.MIX.update(mix); V.AVVISI.clear(); V.AVVIO[0] = avv
    try: Voce5(V, '/tmp/che-non-esiste'); assert False
    except V.Paracadute as e: assert 'mancante' in str(e)


def prova_log():
    """Nel log niente parole del testo ne della trascrizione; seme diverso a ogni montaggio, uguale per lo stesso."""
    import contextlib, inspect, io
    V = types.SimpleNamespace(no_isolati=lambda t: ([], 0), SCATTI=dict(max=None, rifatte=0), SCATTO_MAX=30, CODA=dict(cattive=0)); g = Voce5.__new__(Voce5); g.V = V
    g.presa = lambda *a: dict(buona=False, valida=False, manca=['parole'], voto=.8, sim=.6, s=[dict(son=-2.0, calo=30.0)], ms=[80], ritmo=6.5, vel=1.0, coda=.3, sporca=0.0, scatto=12.0, no=None, diverse='causa->cassa; mese->(manca)', grave='casa', sbagliate=['segreta'])
    with contextlib.redirect_stdout(io.StringIO()) as o: g._una(None, None, 'La causa segreta di casa.', 'reel', 0, 1, [None], [None])
    assert 'parole diverse 2' in o.getvalue() and 'una parola che conta' in o.getvalue() and not re.search('causa|cassa|mese|segreta|casa', o.getvalue()), o.getvalue()
    prima = {k: os.environ.pop(k, None) for k in ('GITHUB_RUN_ID', 'GITHUB_RUN_ATTEMPT')}
    try:
        def con(a, b): os.environ.update(GITHUB_RUN_ID=a, GITHUB_RUN_ATTEMPT=b); return seme()
        x = con('52260655617', '1'); assert x == con('52260655617', '1') and len({x, con('52260655617', '2'), con('52260655618', '1')}) == 3 and 0 <= x < 10 ** 9
    finally:
        for k, v in prima.items(): os.environ.pop(k, None) if v is None else os.environ.update({k: v})
    assert 'torch.manual_seed(self.seme)' in inspect.getsource(Voce5.grezza)


def prova_log_musica(V):
    """Rilettura con la musica sotto (V.capisce) e dizionario dai dati: con la voce nuova nel log solo numeri, con quella di sempre la riga di prima."""
    import contextlib, io
    testi = ['La causa di un ritardo si vede dai numeri.', 'Ogni reso torna in magazzino.', 'A fine mese i conti non tornano.']
    sentite = ['La cassa di un ritardo si vede dai numeri.', 'Reso torna in magazzino.', 'A fine mese i conti tornano.']; nel_log = re.compile('|'.join({w for t in testi + sentite for w in re.findall(r'\w{4,}', t.lower())} | {'non'}))
    nomi = ('subprocess', 'durata'); vero = {k: getattr(V, k) for k in nomi}; mix, diz, var, cinque = dict(V.MIX), list(V.DIZ), {k: list(x) for k, x in V.VARIANTI.items()}, V.VOCE5[0]
    def ff(cmd, **k): open(cmd[-1], 'w').close()
    def giro(nuova):
        V.VOCE5[0] = nuova; frasi = iter(sentite); V.MIX.update(testi=testi, wm=types.SimpleNamespace(transcribe=lambda *a, **k: ([types.SimpleNamespace(text=next(frasi))], None)))
        with contextlib.redirect_stdout(io.StringIO()) as o, contextlib.redirect_stderr(o): voti = V.capisce('reel.mp4', [0, 3, 6], ['a', 'b', 'c'], 1.0)
        return voti, list(V.MIX['conta']), o.getvalue()
    try:
        V.subprocess, V.durata = types.SimpleNamespace(run=ff), lambda f: 2.0
        prima, dopo = giro(None), giro(object()); assert prima[:2] == dopo[:2], 'voti e conti non cambiano'
        assert nel_log.search(prima[2]) and 'causa->cassa' in prima[2] and ', manca non, bocciata' in prima[2], prima[2]   # la voce di sempre: riga identica
        assert not nel_log.search(dopo[2]) and dopo[2].count('con la musica sotto') == 3 and ', bocciata' in dopo[2] and 'diverse 1' in dopo[2], dopo[2]
        assert dopo[2] == ''.join(re.sub(r'(importante (?:True|False))(?:: .*?)?(?:, manca .*?(, bocciata))?$', lambda m: m[1] + (m[2] or ''), r) + '\n' for r in prima[2].splitlines()), 'stessi numeri, senza le parole'
        with contextlib.redirect_stderr(io.StringIO()) as o: V.dati_voce({'diz': [['causa<', 'mese'], 'reso'], 'varianti': {'magazzino': 'no'}})
        assert o.getvalue() == 'dizionario dai dati: voci scartate 3\n', o.getvalue()
        # il motivo che va in voce.json resta quello che K-Hub riconosce (IGV_VOCE_RIF_RE)
        V.MIX.update(duck=None, conta=[])
        with contextlib.redirect_stdout(io.StringIO()) as o:
            try: V.con_musica(lambda: V.MIX.update(conta=[(0, 0, 0, False), (0, 1, 0, True)]) or [1.0, .7], lambda: None, scrivi=lambda x: None); assert False
            except V.Paracadute as e: assert str(e) == 'frase 2 non si capisce con la musica sotto', e
    finally:
        for k, x in vero.items(): setattr(V, k, x)
        V.MIX.clear(); V.MIX.update(mix); V.DIZ[:] = diz; V.VARIANTI.clear(); V.VARIANTI.update(var); V.VOCE5[0] = cinque


def prova_suono(V):
    """Voce finta a 24 kHz: vocale, soffio di 160 ms, vocale, coda. Solo con numpy e scipy (nel workflow dopo le librerie)."""
    try:
        import numpy as np, pyloudnorm  # noqa: F401
        from scipy.signal import resample_poly
    except ImportError: print('voce nuova: prova del suono saltata, librerie assenti', flush=True); return
    sr = 24000; q = np.random.default_rng(5); t = lambda s: np.arange(int(s * sr)) / sr
    voc = lambda s: sum(np.sin(2 * np.pi * 120 * k * t(s)) / k for k in range(1, 25)) * .1
    from scipy.signal import sosfiltfilt
    sof = lambda s: sosfiltfilt(filtro(4, 4000, 'high', sr), q.standard_normal(int(s * sr))) * .08
    y = np.concatenate([np.zeros(sr // 2), voc(.3), sof(.16), voc(.3), np.zeros(sr // 2)]); x = resample_poly(y, 2, 3)
    vocab = {k: i for i, k in enumerate(['<pad>', 's', 'z', 'a', 'k', 'u', 'o'])}
    def Z(x, sonora):   # quadri di 20 ms: k a u s a di "causa", la s dove il suono ha il soffio
        n = len(x) // 320; h = livelli(x, np.arange(n) * .02 + .01, filtro(4, 3500, 'high')); m = np.where(h > h.max() - 12)[0]; c = int(m.mean()); z = np.full((n, len(vocab)), -8.0, np.float32); z[:, 0] = -.1
        for f, i in (('k', c - 16), ('a', c - 12), ('u', c - 8), ('s', c), ('a', c + 10)): z[i] = -8; z[i, vocab[f]] = -.1
        z[c, vocab['z']] = 1.0 if sonora(x) else -5.0; return z
    s = lambda x, so=lambda x: False: esse(x, Z(x, so), ['Causa.'], {'causa'}, vocab)
    R = s(x); assert len(R) == 1 and R[0]['son'] < 0 and R[0]['calo'] > S_CALO and abs(R[0]['b'] - R[0]['a'] - .16) < .02, R
    assert s(x, lambda x: True)[0]['son'] > 0 and esse(x, None, ['Causa.'], set(), vocab) == [] and esse(x, Z(x, lambda x: False)[:4], ['Causa.'], {'causa'}, vocab) is None
    tolto = lambda ms: lambda z: s(z, lambda z: (len(x) - len(z)) / 16000 > R[0]['b'] - R[0]['a'] - ms / 1000)   # sonora se il soffio resta sotto ms
    assert soffi(x, R, s) == [80] and soffi(x, R, tolto(87.5)) == [90] and soffi(x, R, tolto(92.5)) == [95]
    z = accorcia(y, sr, .8, .96, 80); assert abs((len(y) - len(z)) / sr - .08) < .001 and accorcia(y, sr, .8, .888, 80) is y
    f = finisci(y, sr); assert .7 < len(f) / sr < 1.25 and abs(f[-1]) < 1e-3
    v, c = ritmo(x, ['causa']); assert 2 < v < 4.5 and .4 < c < .6, (v, c)
    assert velocita(6.8) == 1 and velocita(5.0) == 1.06 and velocita(9.0) == .94 and abs(velocita(6.3) * 6.3 - 6.45) < 1e-9
    k = np.concatenate([voc(.5), np.zeros(sr)]); eco = np.convolve(k, np.concatenate([[1], np.zeros(200), q.standard_normal(sr // 2) * .03 * np.exp(-6.9 * t(.5) / .5)]))[:len(k)]; eco = resample_poly(eco, 2, 1)
    e = espandi(eco); a, b = coda_ms(resample_poly(eco, 1, 3)), coda_ms(resample_poly(e, 1, 3)); assert len(e) == len(eco) and b < a, (a, b)
    assert abs(np.sqrt(np.mean(espandi(eco, piano=0) ** 2)) / np.sqrt(np.mean(eco ** 2)) - 1) < 1e-3, 'ricostruzione'
    l = livella(eco); assert abs(l).max() <= .8401 and pyloudnorm.Meter(SR).integrated_loudness(l) <= -15.9
    # una presa intera con motore, riconoscitore e Whisper finti: dal suono grezzo al file che esce, con le misure prese su quel file
    import tempfile
    import soundfile as sf
    g = Voce5.__new__(Voce5); g.V, g.rif, g.seme, g.pronto, g._grande, g.vocab = V, 'rif', 0, False, None, vocab; g.suoni = lambda x: Z(x, lambda x: False); visti, letti = [], []
    class Onda:   # quello che serve di un tensore
        def __init__(s, x): s.x = x
        def __getattr__(s, n): return (lambda: s.x) if n == 'numpy' else (lambda: len(s.x)) if n == 'numel' else (lambda: s)
    parola = lambda w, a, b: types.SimpleNamespace(word=w, start=a, end=b)
    def leggi(f, **k): letti.append(f); return [types.SimpleNamespace(text='Causa.', words=[parola(' Causa.', .05, .72)])], None
    wm = types.SimpleNamespace(transcribe=leggi); g._grande = wm; g.grezza = lambda m, t: visti.append(t) or Onda(y); sim = V.SIM['f']
    with tempfile.TemporaryDirectory() as d:
        try: V.SIM['f'] = lambda f: letti.append(f) or .62; r = g.presa(types.SimpleNamespace(sr=sr), wm, 'Causa.', d + '/f.wav', False); k, fs = sf.read(d + '/f.wav')
        finally: V.SIM['f'] = sim
    assert visti == ['Caussa.'] and set(letti) == {d + '/f.wav'} and fs == SR and r['ms'] == [80] and r['manca'] == ['ritmo'] and r['voto'] == 1.0 and len(r['s']) == 1, (visti, letti, r)   # ss solo al modello
    assert abs(r['s'][0]['b'] - r['s'][0]['a'] - .08) < .02 and .6 < len(k) / SR < 1.2 and abs(k).max() <= .8402, (r['s'], len(k) / SR)
    print('voce nuova: prova del suono ok', flush=True)


def prova(V):
    prova_testo(V); prova_scelta(V); prova_suono(V); prova_log(); prova_log_musica(V); print('voce5.py: prova ok (grafia ss, scelta della presa)', flush=True)
