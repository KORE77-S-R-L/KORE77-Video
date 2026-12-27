"""Tratti che fanno suonare finta una voce, uguali per Dino e per la voce generata (Orchestratore, 25/12). f(x a 16 kHz, parole con tempi)."""
import re, numpy as np, librosa
sill = lambda w: len(re.findall('[aeiouàèéìòùáíóú]+', w.lower()))
def tratti(x, W):
    """W: (parola, inizio, fine) relativi a x."""
    f0, v, _ = librosa.pyin(x, fmin=60, fmax=350, sr=16000, frame_length=1024, hop_length=160); t = np.arange(len(f0)) * .01; ok = v & np.isfinite(f0)
    if ok.sum() < 40: return None
    st = 12 * np.log2(f0[ok] / np.median(f0[ok])); tt = t[ok]
    db = 20 * np.log10(librosa.feature.rms(y=x, frame_length=320, hop_length=160)[0] + 1e-7); T = np.arange(len(db)) * .01; pk = np.percentile(db, 95)
    # melodia: 20 punti sulla frase, media tolta; discesa finale: ultimi 0,25 s con voce contro la mediana
    mel = np.interp(np.linspace(tt[0], tt[-1], 20), tt, np.convolve(np.pad(st, 3, 'edge'), np.ones(7) / 7, 'valid')); mel = mel - mel.mean()
    fin = float(np.median(st[tt > tt[-1] - .25])); pend = float(np.polyfit(tt, st, 1)[0])
    # pause interne da 0,1 s: sotto -30 dB dal picco; respiro: in una pausa da 0,15 s un soffio senza voce fra -55 e -30 per almeno 0,1 s
    giu = db < pk - 30; P = []; i = 0; a0, b0 = W[0][1], W[-1][2]
    while i < len(db):
        if giu[i]:
            j = i
            while j < len(db) and giu[j]: j += 1
            if (j - i) >= 10 and T[i] > a0 and T[min(j, len(T) - 1)] < b0: P.append(((j - i) * .01, bool((j - i) >= 15 and ((db[i:j] > pk - 55).sum() >= 10))))
            i = j
        else: i += 1
    # enfasi: per ogni parola piena (2 sillabe o piu) livello e tono massimi; quanto spicca la prima sulla mediana e quanto variano fra loro
    L, H = [], []
    for w, a, b in W:
        if sill(w) < 2 or b - a < .1: continue
        k = (T >= a) & (T <= b); h = st[(tt >= a) & (tt <= b)]
        if k.any() and len(h) > 3: L.append(np.percentile(db[k], 90)); H.append(np.percentile(h, 90))
    if len(L) < 3: return None
    return dict(sil=sum(sill(w) for w, _, _ in W), mel=mel.tolist(), fin=fin, pend=pend, est=float(np.percentile(st, 95) - np.percentile(st, 5)), pause=[p for p, _ in P], respiri=sum(r for _, r in P), lunghe=sum(p >= .15 for p, _ in P),
                spicco_db=float(max(L) - np.median(L)), var_db=float(np.std(L)), spicco_st=float(max(H) - np.median(H)), var_st=float(np.std(H)))
def silenzi(x):
    """Pause (inizio, durata, respiro) da 0,1 s: sotto -30 dB dal picco locale. Respiro: soffio fra -55 e -30 dB per almeno 0,1 s in una pausa da 0,15."""
    db = 20 * np.log10(librosa.feature.rms(y=x, frame_length=320, hop_length=160)[0] + 1e-7); pk = np.percentile(db, 95); giu = db < pk - 30; S = []; i = 0
    while i < len(db):
        if not giu[i]: i += 1; continue
        j = i
        while j < len(db) and giu[j]: j += 1
        if j - i >= 10 and i > 0 and j < len(db): S.append((i * .01, (j - i) * .01, bool(j - i >= 15 and (db[i:j] > pk - 55).sum() >= 10)))
        i = j
    return S
def gruppi(x, W, taglio=.2):
    """Gruppi di respiro: fra due pause da 0,2 s. Stesso taglio per Dino e per la voce generata."""
    S = silenzi(x); tg = [(a + d / 2) for a, d, _ in S if d >= taglio]; G = {}
    for w in W: G.setdefault(sum((w[1] + w[2]) / 2 > z for z in tg), []).append(w)
    out = []
    for g in G.values():
        a, b = max(0, g[0][1] - .05), g[-1][2] + .05; r = tratti(x[int(a * 16000):int(b * 16000)], [(w, p - a, q - a) for w, p, q in g])
        if r: out.append(r)
    return out, S, sum(sill(w[0]) for w in W)
def riassunto(et, P):
    """P: lista di (id del testo, x, parole). Le melodie si confrontano solo fra testi diversi."""
    R, S, n = [], [], 0; giro = [d for d in P]
    for d, x, W in P:
        if len(W) < 2: continue
        o, s, k = gruppi(x, W); S += s; n += k; R += [dict(r, id=(d, h)) for h, r in enumerate(o)]
    p = np.array([d for _, d, _ in S]); q = lambda z: '/'.join(f'{v:.2f}' for v in np.percentile(z, [25, 50, 75])) if len(z) else '-'; lu = [b for _, d, b in S if d >= .15]
    print(f"PAUSE {et}: ogni 100 sillabe {100 * len(p) / n:.1f} ({len(p)} pause, {n} sillabe), durata quartili {q(p)}, varieta (dev/media) {p.std() / p.mean() if len(p) else 0:.2f}, con respiro {sum(lu)} su {len(lu)}", flush=True)
    for a, b in ((6, 14), (15, 30), (6, 30)):
        Q = [r for r in R if a <= r['sil'] <= b]
        if len(Q) < 5: print('TRATTI', et, f'{a}-{b} sillabe: troppo pochi', len(Q), flush=True); continue
        M = np.array([r['mel'] for r in Q]); K = np.corrcoef(M); c = [K[i, j] for i in range(len(Q)) for j in range(i) if Q[i]['id'][0] != Q[j]['id'][0]]
        g = lambda k: f"{np.mean([r[k] for r in Q]):+.2f} (dev {np.std([r[k] for r in Q]):.2f})"
        print(f"TRATTI {et} {a}-{b} sillabe: gruppi {len(Q)} | melodie simili {np.mean(c):+.2f} | finale st {g('fin')}, che scende {np.mean([r['fin'] < -1 for r in Q]):.0%} | estensione {g('est')} | enfasi: spicco dB {g('spicco_db')}, varia {g('var_db')}; spicco st {g('spicco_st')}, varia {g('var_st')}", flush=True)
    return R
