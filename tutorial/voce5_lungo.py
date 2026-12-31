"""
Voce nuova (metodo 5, video/voce5.py) nei video lunghi. La chiama voce_tutorial.py solo se il copione ha metodo = 5 (lo scrive lungo/prepara.js
quando i dati di K-Hub hanno voce.metodo = 5, come nei reel); senza, questo file non si carica.

Ogni lavoro della matrice prende un pezzo di frasi vicine (pezzi), non una ogni otto: le giunture stanno quasi tutte dentro un pezzo solo e si
scelgono ascoltando tutte e due le frasi. Timbro, tono e ritmo restano uguali fra i pezzi perche ogni lavoro misura contro lo stesso
riferimento, mai contro le frasi degli altri: somiglianza, tono di base entro TONO_ST semitoni dal riferimento, sillabe al secondo di voce5.py.

Una presa vale se passa le regole di voce5.py e tutte quelle di oggi dei video lunghi (tratto piatto, fondo, rilettura della finale, parole che
cambiano il senso, fine della presa) con le stesse soglie; solo lo scatto passa da 25 a 28 (voce_tutorial.soglia_scatto), con 25 come mira. Fra le prese valide migliori() sceglie la serie con le giunture piu
morbide. Una frase senza nessuna presa valida ferma la parte e va fra le non capite, con il motivo, come con la voce di sempre.
Nel log solo numeri (repository pubblico).        python tutorial/voce5_lungo.py --prova
"""
import sys, os, json, time, shutil
sys.path.insert(0, 'video'); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import voce as V
import voce_tutorial as VT

SCATTO_MIRA = 25.0                    # oltre si riprova come per ogni misura non giusta; fino a V.SCATTO_MAX la presa vale, misurata anche come nel mix
TONO_ST = 3.0                         # tono di base di una frase contro quello del riferimento: oltre si riprova, da solo non boccia
MINUTI, MINUTI_FINE = 52, 62          # dall avvio: ultima presa per migliorare; oltre MINUTI_FINE nemmeno per chi non ha una presa valida
MINUTI_RIPARA = 35                    # riparazione nel lavoro audio (al massimo 4 frasi)
PRESE_MAX, PRESE_MEGLIO = 12, 5       # prese al massimo: frase senza presa valida, frase che si puo solo migliorare
PAUSE_DB = (4, 8, 12)                 # quanto si abbassa il fondo fuori dalla voce, solo se la presa supera FONDO_MAX: il minimo che basta


# ---- pezzi ----
def pezzi(parole, scene, parti):
    """Indici delle frasi di ogni parte: tratti di frasi vicine, con circa le stesse parole, tagliati se si puo fra due scene."""
    n = len(parole); parti = max(1, parti); q = sum(parole) / min(parti, max(n, 1)) if n else 1; s = [0]
    for p in parole: s.append(s[-1] + p)
    k = min(parti, n); D = [[(0.0, 0)] + [(9e9, 0)] * n]
    for _ in range(k):
        r = [(9e9, 0)] * (n + 1)
        for b in range(1, n + 1):
            taglio = 0.15 if b < n and scene[b - 1] == scene[b] else 0.0
            r[b] = min((D[-1][a][0] + ((s[b] - s[a]) / q) ** 2 + taglio, a) for a in range(b))
        D.append(r)
    out, b = [], n
    for j in range(k, 0, -1): a = D[j][b][1]; out.append(list(range(a, b))); b = a
    return out[::-1] + [[] for _ in range(parti - k)]


# ---- scelta ----
def costo(r):
    return (0.0 if r['buona'] else 1.0 + len(r['manca'])) + (0.0 if r.get('tiene', True) else 3.0) + 0.1 * abs(r.get('tono', 0.0))


def costo_giuntura(st):
    """st in semitoni (nan = non misurabile): libero fino a MIRA_ST, poi sale; oltre il tetto della finale pesa piu di qualunque misura non giusta."""
    import giunture as G
    e = abs(st)
    return 0.0 if e != e or e <= G.MIRA_ST else e - G.MIRA_ST if e <= G.TETTO_ST else 6.0 + e


def migliori(P, ordine, scene, mire=None):
    """{frase: presa} fra le sole prese valide, con il costo totale piu basso, giunture comprese. mire: intonazione delle vicine gia fissate."""
    import giunture as G
    mire = mire or {}; buone = {i: [r for r in P[i] if r['valida']] for i in ordine}; esce, tratto = {}, []
    propria = lambda i, r: costo(r) + (costo_giuntura(G.errore((r['f0i'], r['f0f']), mire[i])) if i in mire else 0.0)
    def chiudi():
        if not tratto: return
        D = [[(propria(tratto[0], r), 0) for r in buone[tratto[0]]]]
        for a, b in zip(tratto, tratto[1:]):
            D.append([min((D[-1][k][0] + costo_giuntura(G.salto(p['f0f'], r['f0i'])), k) for k, p in enumerate(buone[a])) for r in buone[b]])
            D[-1] = [(c + propria(b, r), k) for (c, k), r in zip(D[-1], buone[b])]
        k = min(range(len(D[-1])), key=lambda k: D[-1][k][0])
        for j in range(len(tratto) - 1, -1, -1): esce[tratto[j]] = buone[tratto[j]][k]; k = D[j][k][1]
        tratto.clear()
    for i in ordine:
        if tratto and (tratto[-1] != i - 1 or scene[i - 1] != scene[i]): chiudi()
        if buone[i]: tratto.append(i)
        else: chiudi()
    chiudi(); return esce


def aspre(S, scene, mire=None, tetto=None):
    """Frasi della serie S con una giuntura oltre tetto semitoni (MIRA_ST se manca)."""
    import giunture as G
    tetto = tetto or G.MIRA_ST
    out = {i for i in S if mire and i in mire and G.errore((S[i]['f0i'], S[i]['f0f']), mire[i]) > tetto}
    for i in S:
        if i + 1 in S and scene[i] == scene[i + 1] and abs(G.salto(S[i]['f0f'], S[i + 1]['f0i'])) > tetto: out |= {i, i + 1}
    return out


def prossima(P, ordine, scene, mire=None, bordo=()):
    """Frase da riprovare: prima chi non ha una presa valida, poi chi ha una misura non giusta o una giuntura aspra.
    bordo: frasi attaccate a quelle di un altra parte, almeno due prese valide cosi unisci() puo scegliere. None: basta cosi."""
    import giunture as G
    S = migliori(P, ordine, scene, mire); A = aspre(S, scene, mire); K = aspre(S, scene, mire, G.TETTO_ST)   # K: la finale boccia il video, si riprova quanto una frase senza presa valida
    senza = [i for i in ordine if i not in S and len(P[i]) < PRESE_MAX]
    altre = [i for i in S if (not S[i]['buona'] or not S[i].get('tiene', True) or i in A or (i in bordo and sum(r['valida'] for r in P[i]) < 2)) and len(P[i]) < (PRESE_MAX if i in K else PRESE_MEGLIO)]
    if not senza and not altre: return None
    return min(senza + altre, key=lambda i: (len(P[i]) + (0 if i in senza else 1), i))


# ---- giunture fra due parti ----
def bordi_parte(mie, scene):
    """(frasi attaccate a un altra parte, frasi delle scene divise fra due parti): di queste ultime la parte consegna tutte le prese valide."""
    if not mie: return set(), []
    b = {i for i, j in ((mie[0], mie[0] - 1), (mie[-1], mie[-1] + 1)) if 0 <= j < len(scene) and scene[i] == scene[j]}
    return b, [i for i in mie if scene[i] in {scene[j] for j in b}]


def unisci(cop, cartella):
    """Nel lavoro audio, prima del mix: nelle scene divise fra due parti sceglie di nuovo la serie fra le prese valide di tutte e due."""
    import glob, giunture as G
    scene = G.scene_di(cop); P = {}
    for f in sorted(glob.glob(os.path.join(cartella, 'alt-*.json'))):
        for r in json.load(open(f)): P.setdefault(r['i'], []).append(r)
    ordine = sorted(P); S = migliori(P, ordine, scene); n = 0
    for f in sorted(glob.glob(os.path.join(cartella, 'voti-[0-9]*.json'))):
        v = json.load(open(f))
        for k in v:
            r = S.get(int(k))
            if r: v[k] = r['voto']; n += not r['scelta']; shutil.copyfile(os.path.join(cartella, r['file']), os.path.join(cartella, f'f-{k}.wav'))
        json.dump(v, open(f, 'w'))
    s = [abs(x) for i in ordine if i + 1 in S and scene[i] == scene[i + 1] and (x := G.salto(S[i]['f0f'], S[i + 1]['f0i'])) == x]
    print(f'giunture fra le parti: {len(ordine)} frasi in scene divise, prese {sum(map(len, P.values()))}, cambiate {n}, salto massimo {max(s, default=0):.1f} st', flush=True); return n


# ---- misure in piu dei video lunghi ----
def intonazione(x):
    """(inizio, fine, mediana) in Hz, stessa misura di giunture.bordi con in piu la mediana di tutta la frase."""
    import librosa, numpy as np, giunture as G
    f, _, _ = librosa.pyin(x, fmin=60, fmax=300, sr=G.SR); f = f[~np.isnan(f)]
    return (float(np.median(f[:60])), float(np.median(f[-60:])), float(np.median(f))) if len(f) else (None, None, None)


def abbassa_pause(f, db):
    """Abbassa di db quello che sta fuori dalla voce (la stessa maschera di fondo_presa), con discese di 40 ms: la stanza del riferimento."""
    import librosa, numpy as np, soundfile as sf
    x, sr = sf.read(f, dtype='float64'); y = librosa.resample(x, orig_sr=sr, target_sr=16000); g = np.full(len(x), -float(db)); t = np.arange(len(x)) / sr; r = 0.04
    for a, b in librosa.effects.split(y, top_db=30, frame_length=512, hop_length=160):
        a, b = max(0, a - 320) / 16000, (b + 320) / 16000; g = np.maximum(g, -db * np.clip(np.maximum(a - t, t - b) / r, 0, 1))
    sf.write(f, x * 10 ** (g / 20), sr, subtype='PCM_16')


def completa(cop, wm, r, i, testo, base, durate, sotto):
    """Aggiunge a una presa di voce5 le regole dei video lunghi. r['perche'] dice la prima che non passa."""
    import controllo_mix as CM, senso as SE, sotto_musica as SM, giunture as G, numpy as np, librosa, soundfile as sf
    f = r['f']
    if r['scatto'] > SCATTO_MIRA:
        r['manca'].append('scatto')
        if r['valida'] and scatto_mix(r, CM.scatti_presa(f)['corpo'][0], CM.SCATTO_PRESA): r['valida'] = False
    r['perche'] = '' if r['valida'] else 'voce5'
    fo = VT.fondo_presa(f); r['pause'] = 0
    if fo > VT.FONDO_MAX and r['valida']:
        shutil.copyfile(f, f + '.intera')
        for d in PAUSE_DB:
            shutil.copyfile(f + '.intera', f); abbassa_pause(f, d); fo = VT.fondo_presa(f); r['pause'] = d
            if not fo > VT.FONDO_MAX: break
        os.remove(f + '.intera')
    r['fondo'], r['piatto'], r['fine'] = fo, CM.piatto_frase(f), V.scatto_fine(f)[0]
    r['f0i'], r['f0f'], m = intonazione(librosa.load(f, sr=G.SR, mono=True)[0]); r['tono'] = float(12 * np.log2(m / base)) if m and base else 0.0
    r['dur'] = sf.info(f).duration; r['tiene'] = i not in durate or VT.durata_ok(r['dur'], durate[i]); r['riletta'] = None
    if r['valida'] and not VT.presa_ok(r['piatto'], fo, CM.VICINO_PIATTO): r['perche'] = 'fondo'
    elif r['valida'] and not r['fine'] < V.FINE_MAX: r['perche'] = 'fine'
    elif r['valida']:   # la rilettura costa un giro di Whisper: solo per chi passa il resto
        rv, letto = VT.rileggi(wm, f, testo); r['riletta'] = rv; gr = SE.gravi(testo, SM.lettura(cop, i + 1, letto))
        if rv < V.SOGLIA or gr: r['perche'] = 'parole'; r['sentito'] = letto
        elif i in sotto:
            rm, letto = VT.rileggi_musica(wm, f, testo, os.environ['SOTTO_MIX'], sotto[i])
            if rm < V.SOGLIA: r['perche'] = 'musica'; r['sentito'] = letto
    if abs(r['tono']) > TONO_ST: r['manca'].append('tono')
    if r['riletta'] is not None and r['riletta'] < VT.RV_COMODO: r['manca'].append('riletta')
    r['valida'] = not r['perche']; r['buona'] = r['valida'] and not r['manca']; return r


def scatto_mix(r, x, limite):
    """Scatto della presa posata nel mix (due posizioni, la peggiore): oltre il limite la presa non vale e il motivo resta uno scatto."""
    if x <= limite: return False
    r['scatto'] = max(r['scatto'], x, V.SCATTO_MAX + .1); return True


def motivo(r, sbagli):
    """Perche la presa meno lontana di una frase non vale, con le parole che K-Hub gia riconosce nei motivi dei reel."""
    import voce5
    if r is None: return 'non capita (prese vuote)', []
    if r['perche'] in ('parole', 'musica'): return 'non capita alla rilettura', sbagli or []
    if r['perche'] in ('fondo', 'fine'): return 'coda: fondo sporco o colpo a fine frase', []
    d = voce5.difetto(V, r, sbagli)
    return {'scatto': 'uno scatto in tutti i tentativi', 'no': 'nessuna presa buona con il no staccato', 'parole': f'non capita ({r["voto"]:.2f})', 'timbro': 'voce poco somigliante',
            'esse': 'accento: s sonora o non misurata', 'coda': 'coda: rumore dopo la voce', 'ritmo': 'ritmo: fuori misura'}[d], (sbagli or []) if d == 'parole' else []


def senza_presa(P, ferme):
    """(non capite, tempo) delle frasi senza una presa valida. tempo: numeri delle frasi mai provate perche il tempo e finito: il testo non ha
    colpa, quindi mai fra le non capite, che K-Hub riscrive."""
    import voce5
    nc, tempo = [], []
    for i in ferme:
        if not P[i]: tempo.append(i + 1); continue
        vere = [r for r in P[i] if r['perche'] != 'vuota']; sb = [set(r['sbagliate']) for r in vere]; comuni = sorted(set.intersection(*sb)) if sb else []
        q, par = motivo(max(vere, key=lambda r: (r['perche'] != 'voce5', voce5.posto(r))) if vere else None, comuni); nc.append({'frase': i + 1, 'motivo': q, 'parole': par})
    return nc, tempo


def giro(prendi, ordine, scene, mire, limite, fine, minuti, bordo=()):
    """Prese a giro finche serve e c e tempo. prendi(i, k) torna una presa completa o None (vuota). Torna le prese di ogni frase."""
    P = {i: [] for i in ordine}
    while (i := prossima(P, ordine, scene, mire, bordo)) is not None:
        tutte = len(migliori(P, ordine, scene, mire)) == len(ordine)
        if minuti() >= (limite if tutte else fine): break
        r = prendi(i, len(P[i]) + 1)
        P[i].append(r or dict(valida=False, buona=False, manca=[], perche='vuota'))
    return P


def main(cop, tutte, parte, parti, rif, uscita):
    import librosa, voce5, somiglianza as S, giunture as G
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    from faster_whisper import WhisperModel
    V.AVVIO[0] = time.monotonic(); scene = G.scene_di(cop); amb = os.environ.get
    coppie = lambda k: {int(n) - 1: float(s) for n, s in (x.split(':') for x in amb(k, '').split(',') if x.strip())}
    rifai = [int(x) - 1 for x in amb('RIFAI', '').split(',') if x.strip()]; mire = G.leggi_mire(amb('MIRE', '')); durate = coppie('DURATE'); sotto = coppie('SOTTO')
    if sotto: T = json.load(open(os.path.join(amb('SOTTO_MIX'), 'tempi.json')))['frasi']; sotto = {i: T[i] for i in sotto}
    mie = sorted(rifai) if rifai else pezzi([len(t.split()) for t in tutte], scene, parti)[parte]; os.makedirs(uscita, exist_ok=True)
    g = voce5.Voce5(V, rif, cop.get('cadenza')); g.seme += 1009 * (parte + 1) + (500000 if rifai else 0)   # stesso montaggio, semi diversi in ogni parte e nella riparazione
    V.VOCE5[0] = g; print(f'voce nuova: parte {parte + 1} di {parti}, {len(mie)} frasi' + (f', dalla {mie[0] + 1} alla {mie[-1] + 1}' if mie else ''), flush=True)
    base = intonazione(librosa.load(rif, sr=G.SR, mono=True)[0])[2]
    voti, cadute = {}, {}
    if mie:
        V.SIM['f'] = S.somiglianza   # la misura della finale (misura_tutorial.py), sul file che esce
        m = g.carica(ChatterboxMultilingualTTS); wm = WhisperModel('medium', device='cpu', compute_type='int8')
    def prendi(i, k):
        t0 = time.monotonic(); r = g.presa(m, wm, tutte[i], f'/tmp/v5-l-{i}-{k}.wav', bool(V.no_isolati(tutte[i])[0])); chi = f'frase {i + 1} presa {k}'
        if r is None: print(f'{chi}: vuota, scartata', flush=True); return None
        completa(cop, wm, r, i, tutte[i], base, durate, sotto); sec = time.monotonic() - t0
        if r['voto'] < V.SOGLIA or r['perche'] in ('parole', 'musica'):
            try: import riparate as R; cadute.setdefault(i + 1, []).append(R.parole_sbagliate(tutte[i], r['sentito']))
            except Exception as e: print(f'parole delle prese cadute: non raccolte ({type(e).__name__})', flush=True)
        print(f"{chi}: {'buona' if r['buona'] else 'valida, manca ' + ' '.join(r['manca']) if r['valida'] else 'non valida, ' + (voce5.difetto(V, r, []) if r['perche'] == 'voce5' else r['perche']) + ', manca ' + ' '.join(r['manca'])} voto {r['voto']:.2f}"
              + (f"/{r['grande']:.2f}" if 'grande' in r else '') + (f" riletta {r['riletta']:.2f}" if r['riletta'] is not None else '') + (f" somiglianza {r['sim']:.3f}" if r['sim'] is not None else '')
              + ' s ' + ('non misurate' if r['s'] is None else ' '.join(f"{q['son']:+.1f}/{q['calo']:.0f}" for q in r['s']) or 'nessuna') + f" ritmo {r['ritmo']:.2f} vel {r['vel']:.3f} coda {r['coda']:.2f}"
              + (' sporca' if r['sporca'] else '') + f" scatto {r['scatto']:.1f} fine {r['fine']:.1f} piatto {r['piatto']:.2f} fondo {r['fondo']:.1f}" + (f" (pause {-r['pause']} dB)" if r['pause'] else '')
              + f" tono {r['tono']:+.1f} st durata {r['dur']:.2f}" + (' fuori tolleranza' if not r['tiene'] else '') + f' ({sec:.0f} s)', flush=True)
        return r
    bordo, divise = (set(), []) if rifai else bordi_parte(mie, scene)
    P = giro(prendi, mie, scene, mire, MINUTI_RIPARA if rifai else MINUTI, MINUTI_RIPARA if rifai else MINUTI_FINE, g.minuti, bordo)
    S_ = migliori(P, mie, scene, mire); A = aspre(S_, scene, mire); n = sum(len(x) for x in P.values())
    print(f'parte {parte + 1}: prese {n} per {len(mie)} frasi, buone {sum(r["buona"] for r in S_.values())}, valide {len(S_)}, giunture oltre {G.MIRA_ST:.0f} st attorno a {len(A)} frasi, {g.minuti():.0f} minuti', flush=True)
    nc, tempo = senza_presa(P, [i for i in mie if i not in S_])
    if tempo: json.dump(tempo, open(os.path.join(uscita, f'tempo-{parte}.json'), 'w')); print('parte', parte + 1, 'frasi senza prese, tempo finito:', tempo, flush=True)
    if nc: json.dump(nc, open(os.path.join(uscita, f'non-capite-{parte}.json'), 'w'), ensure_ascii=False)
    if nc or tempo:
        print('parte', parte + 1, 'frasi senza una presa valida:', [x['frase'] for x in nc], flush=True)
        if not (rifai and S_): sys.exit(4)   # nella riparazione le frasi riuscite si tengono, per le altre resta la presa di prima
    A = []
    for i in divise:
        for k, r in enumerate(x for x in P[i] if x['valida']):
            shutil.copyfile(r['f'], os.path.join(uscita, f'alt-{i}-{k}.wav')); A.append(dict({q: r.get(q) for q in ('valida', 'buona', 'manca', 'tiene', 'tono', 'f0i', 'f0f')}, i=i, file=f'alt-{i}-{k}.wav', voto=min(r['voto'], r['riletta']), scelta=r is S_[i]))
    if A: json.dump(A, open(os.path.join(uscita, f'alt-{parte}.json'), 'w'), default=float)
    for i, r in S_.items(): shutil.copyfile(r['f'], os.path.join(uscita, f'f-{i}.wav')); voti[i] = min(r['voto'], r['riletta'])
    r_ = 'r' if rifai else ''
    json.dump(cadute, open(os.path.join(uscita, f'cadute-{r_}{parte}.json'), 'w'), ensure_ascii=False); json.dump(voti, open(os.path.join(uscita, f'voti-{r_}{parte}.json'), 'w'))


# ---- coerenza del video intero (misura_tutorial.py): segnala, non ferma; i limiti che fermano sono quelli di ogni presa ----
def coerenza(clip, testi, salta=()):
    """(riga con i numeri, [frasi da ascoltare]) su tutte le frasi unite: tono di base e sillabe al secondo contro la mediana del video.
    salta: frasi (da 0) con la voce vera di Dino, fuori dal confronto."""
    import librosa, numpy as np, giunture as G, voce5
    Q = [i for i in range(len(clip)) if i not in salta]; X = [librosa.load(clip[i], sr=G.SR, mono=True)[0] for i in Q]; h = [intonazione(x)[2] for x in X]; r = [voce5.ritmo(x, voce5.parole_dette(V, t))[0] for x, t in zip(X, [testi[i] for i in Q])]
    mh = float(np.median([x for x in h if x])); mr = float(np.median(r)); st = [12 * np.log2(x / mh) if x else 0.0 for x in h]
    strane = [f'frase {Q[i] + 1}: ' + ', '.join(q) for i in range(len(Q)) if (q := ([f'tono {st[i]:+.1f} st dal resto del video'] if abs(st[i]) > TONO_ST else []) + ([f'ritmo {r[i]:.1f} contro {mr:.1f}'] if abs(r[i] / mr - 1) > 0.15 else []))]
    return f'coerenza: tono entro {max(map(abs, st)):.1f} st (scarto tipico {np.std(st):.1f}), ritmo {min(r):.1f}-{max(r):.1f}, mediana {mr:.1f} sillabe al secondo', strane


def prova():
    import giunture as G
    assert 'SCATTO_VOCE' in os.environ or (VT.soglia_scatto({'metodo': 5}), VT.soglia_scatto({})) == (28.0, 25.0)
    # scatto: 25 e la mira, fra 25 e 28 vale ma perde contro una presa piu pulita; oltre il limite del mix cade, e il motivo resta lo scatto
    a, b = dict(scatto=26.0), dict(scatto=26.0)
    assert not scatto_mix(a, 27.9, 28.0) and a['scatto'] == 26.0 and scatto_mix(b, 29.5, 28.0) and b['scatto'] > V.SCATTO_MAX   # qui 30, quella dei reel: la cambia solo voce_tutorial.py
    assert motivo(dict(b, no=None, voto=1.0, grave=None, sim=.6, sporca=0, manca=['scatto'], perche='voce5'), [])[0].startswith('uno scatto')
    assert costo(dict(buona=False, manca=['scatto'])) > costo(dict(buona=True, manca=[]))
    # pezzi: tutte le frasi una volta, vicine, bilanciate, tagli fra le scene se si puo; meno frasi che parti
    par, sc = [10] * 16, [0] * 4 + [1] * 5 + [2] * 3 + [3] * 4; Q = pezzi(par, sc, 4)
    assert sum(Q, []) == list(range(16)) and [len(q) for q in Q] == [4, 5, 3, 4], Q
    assert pezzi([5, 5], [0, 0], 4) == [[0], [1], [], []] and pezzi([], [], 2) == [[], []] and len(pezzi([9] * 70, [i // 6 for i in range(70)], 8)) == 8
    assert max(len(q) for q in pezzi([9] * 70, [i // 6 for i in range(70)], 8)) <= 12
    r = lambda v=1, b=1, i=120, f=120, **k: dict(dict(valida=bool(v), buona=bool(v and b), manca=[] if b else ['ritmo'], f0i=i, f0f=f, tono=0.0, perche='' if v else 'voce5'), **k)
    # la serie: fra due prese buone vince quella che si attacca; una non valida non vince mai; fra due scene il salto non conta
    P = {0: [r(f=160)], 1: [r(i=110), r(i=155)]}; assert migliori(P, [0, 1], [0, 0])[1] is P[1][1] and migliori(P, [0, 1], [0, 1])[1] is P[1][0]
    P = {0: [r(f=160)], 1: [r(i=110), r(b=0, i=155), r(v=0, i=160)]}; assert migliori(P, [0, 1], [0, 0])[1] is P[1][1]   # una misura appena sotto pesa meno di una giuntura che la finale boccia
    P = {0: [r()], 1: [r(v=0)], 2: [r()]}; assert set(migliori(P, [0, 1, 2], [0] * 3)) == {0, 2} and prossima(P, [0, 1, 2], [0] * 3) == 1
    P = {4: [r(i=110), r(i=150)]}; assert migliori(P, [4], [0] * 5, {4: (160, None)})[4] is P[4][1]
    P = {4: [r(tiene=False), r(b=0)]}; assert migliori(P, [4], [0] * 5)[4] is P[4][1]
    P = {0: [r(f=160)], 1: [r(i=110)]}; assert aspre(migliori(P, [0, 1], [0, 0]), [0, 0]) == {0, 1} and prossima(P, [0, 1], [0, 0]) == 0 and prossima(P, [0, 1], [0, 1]) is None
    P = {0: [r(f=160)] * PRESE_MEGLIO, 1: [r(i=110)] * PRESE_MEGLIO}; assert prossima(P, [0, 1], [0, 0]) == 0   # oltre il tetto della finale: fino a PRESE_MAX
    P = {0: [r(f=160)] * PRESE_MEGLIO, 1: [r(i=132)] * PRESE_MEGLIO}; assert aspre(migliori(P, [0, 1], [0, 0]), [0, 0]) == {0, 1} and prossima(P, [0, 1], [0, 0]) is None   # fra mira e tetto: basta PRESE_MEGLIO
    P = {0: [r(f=160)] * PRESE_MAX, 1: [r(i=110)] * PRESE_MAX}; assert prossima(P, [0, 1], [0, 0]) is None
    assert costo_giuntura(float('nan')) == 0 == costo_giuntura(-G.MIRA_ST) and costo_giuntura(G.TETTO_ST + .1) > 9 > 1 >= costo_giuntura(G.TETTO_ST)
    # il giro: si ferma alla serie buona, tetti di prese e di minuti, prese vuote contate
    def corri(serie, passo=1.0, lim=100, fin=200):
        ora, fatte = [0.0], {i: 0 for i in serie}
        def prendi(i, k): ora[0] += passo; fatte[i] += 1; x = serie[i][min(k, len(serie[i])) - 1]; return dict(x) if x else None
        P = giro(prendi, sorted(serie), list(range(9)), {}, lim, fin, lambda: ora[0]); return fatte, P
    assert corri({0: [r()], 1: [r(v=0), r()], 2: [None, r()]})[0] == {0: 1, 1: 2, 2: 2}
    assert corri({0: [r(b=0)], 1: [r(v=0)]})[0] == {0: PRESE_MEGLIO, 1: PRESE_MAX}
    assert sum(corri({0: [r(b=0)], 1: [r()]}, 10, 25, 99)[0].values()) == 3 and sum(corri({0: [r(v=0)], 1: [r()]}, 10, 25, 65)[0].values()) == 7
    q = dict(scatto=10, no=None, voto=1.0, grave=None, sim=.6, sporca=0, manca=['esse'], perche='voce5')
    assert motivo(q, [])[0].startswith('accento') and motivo(dict(q, voto=.5), ['x']) == ('non capita (0.50)', ['x']) and motivo(None, None)[0].endswith('(prese vuote)') and motivo(dict(q, perche='parole'), ['x']) == ('non capita alla rilettura', ['x'])
    assert 'scatt' not in motivo(dict(q, perche='fine'), [])[0]   # K-Hub: uno scatto non si riscrive, un colpo in coda si
    assert senza_presa({3: [], 4: [dict(valida=False, buona=False, manca=[], perche='vuota')], 5: []}, [3, 4, 5]) == ([{'frase': 5, 'motivo': 'non capita (prese vuote)', 'parole': []}], [4, 6])
    # fra le parti: solo le scene divise; la serie si sceglie di nuovo sulle prese di tutte e due, una presa sola non cambia niente
    assert bordi_parte([2, 3, 4], [0, 0, 0, 1, 1, 1]) == ({2, 4}, [2, 3, 4]) and bordi_parte([3, 4, 5], [0, 0, 0, 1, 1, 1]) == (set(), []) and bordi_parte([], [0]) == (set(), []) and bordi_parte([0, 1, 2], [0, 1, 1, 1]) == ({2}, [1, 2])
    assert prossima({0: [r()]}, [0], [0, 0], None, {0}) == 0 and prossima({0: [r(), r()]}, [0], [0, 0], None, {0}) is None and prossima({0: [r()] + [r(v=0)] * 4}, [0], [0, 0], None, {0}) is None
    import tempfile
    d = tempfile.mkdtemp(); p = lambda n: os.path.join(d, n)
    for n in ('alt-1-0.wav', 'alt-1-1.wav', 'alt-2-0.wav', 'f-0.wav', 'f-1.wav', 'f-2.wav'): open(p(n), 'w').write(n)
    q = lambda i, k, s, **a: dict(r(**a), i=i, file=f'alt-{i}-{k}.wav', voto=.9 + k / 100, scelta=s)
    json.dump([q(1, 0, True, f=110), q(1, 1, False, f=158)], open(p('alt-0.json'), 'w')); json.dump([dict(q(2, 0, True), f0i=160)], open(p('alt-1.json'), 'w'))
    json.dump({'0': 1.0, '1': .9}, open(p('voti-0.json'), 'w')); json.dump({'2': .9}, open(p('voti-1.json'), 'w'))
    assert unisci({'scene': [{'frasi': ['a']}, {'frasi': ['b', 'c']}]}, d) == 1
    assert [open(p(f'f-{i}.wav')).read() for i in range(3)] == ['f-0.wav', 'alt-1-1.wav', 'alt-2-0.wav'] and json.load(open(p('voti-0.json'))) == {'0': 1.0, '1': .91}; shutil.rmtree(d)
    print('prova di voce5_lungo: ok (pezzi, serie, giro, giunture fra le parti, motivi)', flush=True)


if __name__ == '__main__' and sys.argv[1:] == ['--prova']: prova()
elif __name__ == '__main__' and sys.argv[1:2] == ['--unisci']: unisci(json.load(open(sys.argv[2], encoding='utf-8')), sys.argv[3])
