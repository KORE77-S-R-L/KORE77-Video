"""veri <ripresa intera 300x360.mp4> <base.mp4> <modello.mp4> <voce> <cartella>: bocche vere al posto di quelle generate.
Il modello dice solo che forma hanno le labbra istante per istante; labbra, denti e interno arrivano dai fotogrammi veri della stessa ripresa,
scelti in sequenza (tratti lunghi, pochi stacchi), portati sulla posa della base e sfumati. Uscite: veri-labbra.mp4 e veri-mento.mp4."""
import sys
import numpy as np, cv2
sys.path.insert(0, __file__.replace("\\", "/").rsplit("/", 1)[0])
import volto as V
from guida4 import pulisci
from scipy.interpolate import RBFInterpolator
from ampixa_talkinghead.detector import FaceLandmarks

FUORI = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]
DENTRO = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
ANELLO = [2, 98, 327, 205, 425, 58, 288, 172, 397, 152, 176, 400]
TUTTI = FUORI + DENTRO + ANELLO + [33, 263, 1, 13, 14, 78, 308]
P = {k: i for i, k in enumerate(TUTTI)}


def liscia(x, s=0.6): n = len(x); return cv2.GaussianBlur(x.reshape(n, -1).astype(np.float32), (1, 0), sigmaX=0.01, sigmaY=s, borderType=cv2.BORDER_REPLICATE).reshape(x.shape)


def punti(F, x):
    m = F.mesh(cv2.cvtColor(x, cv2.COLOR_BGR2RGB)); return None if m is None else (m[TUTTI, :2] * np.array(x.shape[1::-1])).astype(np.float32)


def forma(q):
    """Labbra in misura propria (distanza degli occhi 1, linea degli occhi orizzontale, origine alla base del naso), piu apertura, larghezza e posa."""
    a, b = q[P[33]], q[P[263]]; d = float(np.hypot(*(b - a))); u = (b - a) / d; R = np.array([u, [-u[1], u[0]]]); z = (q - q[P[2]]) @ R.T / d
    ap = float(np.hypot(*(q[P[13]] - q[P[14]]))) / d; la = float(np.hypot(*(q[P[78]] - q[P[308]]))) / d; po = (q[P[1]] - (a + b) / 2) @ R.T / d
    return np.concatenate([z[:40].ravel(), [ap, la], po])


def denti(G, lib, w):
    """Quanto i denti sono chiari e in vista in ogni fotogramma vero, da 0 a 1."""
    o = []
    for x, q in zip(G, lib): m = np.zeros(x.shape[:2], np.uint8); cv2.fillPoly(m, [(q[20:40] * x.shape[1] / w).astype(np.int32)], 1); z = cv2.cvtColor(x, cv2.COLOR_BGR2GRAY)[m > 0]; o.append(np.clip((np.quantile(z, 0.8) - 60) / 60, 0, 1) * min(len(z) / 120, 1) if len(z) else 0)
    return np.array(o)


def scegli(T, L, buoni, d):
    """Sequenza di fotogrammi veri con il costo minore: somiglianza alla forma voluta piu costo di ogni stacco (Viterbi)."""
    di = lambda A, B: (np.maximum((A ** 2).sum(1)[:, None] + (B ** 2).sum(1)[None] - 2 * A @ B.T, 0) / 40) / 0.03 ** 2
    c = di(T[:, :80], L[:, :80]) + (3 + 15 * np.exp(-T[:, 80] / 0.04))[:, None] * ((T[:, None, 80] - L[None, :, 80]) / 0.03) ** 2 + ((T[:, None, 81] - L[None, :, 81]) / 0.04) ** 2 + 0.4 * ((T[:, None, 82:] - L[None, :, 82:]) ** 2).sum(2) / 0.05 ** 2
    c = c + 4 * d[None]; c[:, ~buoni] = 1e6; m = len(L); S = np.vstack([L[1:], L[-1:]]); K = 5 + 2 * di(S[:, :80], L[:, :80]) + 2 * ((S[:, None, 80] - L[None, :, 80]) / 0.03) ** 2
    i = np.arange(m); K[i[:-1], i[1:]] = 0; K[i, i] = 1.0; K[i[:-2], i[2:]] = 0.6
    s, da = c[0].copy(), []
    for t in range(1, len(T)): q = s[:, None] + K; j = q.argmin(0); da.append(j); s = q[j, i] + c[t]
    k = [int(s.argmin())]
    for j in da[::-1]: k.append(int(j[k[-1]]))
    return k[::-1], c


def riempi(q, h, w): z = np.zeros((h, w), np.uint8); cv2.fillPoly(z, [q[:20].astype(np.int32)], 255); return z


def main(tutta, base, mod, voce, cart):
    F = FaceLandmarks(); G, A, B = V.leggi(tutta), V.leggi(base), V.leggi(mod); n = min(len(A), len(B)); h, w = A[0].shape[:2]
    def serie(v):
        o = [punti(F, x) for x in v]; ok = np.array([x is not None for x in o]); u = next(x for x in o if x is not None)
        for i in range(len(o)): u = o[i] = o[i] if o[i] is not None else u
        return liscia(np.array(o)), ok
    lib, buoni = serie([pulisci(x) for x in G]) if len(G) < 300 else serie(pulisci(x) for x in G); qa, _ = serie(A[:n]); qb, _ = serie(B[:n])
    fermi, u = [P[z] for z in (33, 263, 2, 98, 327, 1)], []   # labbra un fotogramma prima, senza spostare la testa
    for t in range(n): s = min(t + 1, n - 1); M = cv2.estimateAffinePartial2D(qa[s][fermi], qa[t][fermi])[0]; u.append(cv2.transform(qb[s][None], M)[0].astype(np.float32))
    qb = np.array(u)
    for t in range(n):   # labbro di sopra vicino alla sua altezza naturale: la bocca si sposta tutta insieme, l apertura non cambia
        d = [cv2.transform(qa[s][None, 11:20], cv2.estimateAffinePartial2D(qa[s][fermi], qa[t][fermi])[0])[0].mean(0) for s in range(max(t - 10, 0), min(t + 11, n), 2)]; qb[t][:40] += 0.6 * (np.mean(d, 0) - qb[t][11:20].mean(0))
    L = np.array([forma(q) for q in lib]); T = np.array([forma(q) for q in qb]); T[:, 82:] = np.array([forma(q) for q in qa])[:, 82:]
    passo = np.abs(np.diff(lib, axis=0)).mean((1, 2)); buoni[1:] &= passo < 25   # via i cambi di inquadratura
    k, c = scegli(T, L, buoni, denti(G, lib, w)); st = [t for t in range(1, n) if k[t] - k[t - 1] not in (0, 1, 2)]; print("veri, fotogrammi veri", int(buoni.sum()), "su", len(G), "| tratti", len(st) + 1, "stacchi ai fotogrammi", st, "| diversi", len(set(k)), flush=True)
    print("veri, apertura voluta e trovata, scarto medio", round(float(np.abs(T[:, 80] - L[k, 80]).mean()), 3), "massimo", round(float(np.abs(T[:, 80] - L[k, 80]).max()), 3), flush=True)
    pezzi = [[(x, 1.0)] for x in k]
    for t in st:   # stacco in dissolvenza su due fotogrammi, con le labbra gia sulla stessa forma
        a, b = k[t - 1], k[t]; pezzi[t - 1] = [(a, 2 / 3), (max(b - 1, 0), 1 / 3)]; pezzi[t] = [(min(a + 1, len(G) - 1), 1 / 3), (b, 2 / 3)]
    giu = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31)); giu[24:] = 0   # verso l alto quasi niente: i baffi restano quelli della base
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); cache = {}
    def quadro(i):
        if i not in cache:
            if len(cache) > 12: cache.pop(next(iter(cache)))
            cache[i] = pulisci(G[i]).astype(np.float32)
        return cache[i]
    for zona in ("labbra",):
        o, res = [], []
        for t in range(n):
            t0 = np.concatenate([qb[t][:40], (qa if zona == "labbra" else qb)[t][40:52]]); r0 = qa[t][40:52]; x0, y0 = np.maximum(r0.min(0) - 60, 0).astype(int); x1, y1 = np.minimum(r0.max(0) + 60, [w, h]).astype(int); x0, y0, x1, y1 = int(x0), int(y0), int(x1), int(y1)
            gx, gy = np.meshgrid(np.arange(x0, x1 + 8, 8), np.arange(y0, y1 + 8, 8)); C = 0
            for i, p in pezzi[t]:
                s = lib[i][:52]; f = RBFInterpolator(t0, s - t0, kernel="thin_plate_spline", smoothing=6)(np.stack([gx.ravel(), gy.ravel()], 1).astype(np.float64)).reshape(gx.shape + (2,)).astype(np.float32)
                s0 = (xx[y0:y1, x0:x1] - x0) / 8, (yy[y0:y1, x0:x1] - y0) / 8; d = [cv2.remap(f[..., j], s0[0], s0[1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) for j in (0, 1)]
                C = C + p * cv2.remap(quadro(i), xx[y0:y1, x0:x1] + d[0], yy[y0:y1, x0:x1] + d[1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); R = s[:40] - t0[:40]; res.append(float(np.abs(R - R.mean(0)).mean()))
            bocche = cv2.max(riempi(qa[t], h, w), riempi(qb[t], h, w)); a = A[t].astype(np.float32); naso, mento, sx, dx = (qa[t][P[z]] for z in (2, 152, 58, 288)); D = float(np.hypot(*(dx - sx))); H = float(np.hypot(*(mento - naso)))
            ce = naso * 0.42 + mento * 0.58; u = (dx - sx) / D; e = np.sqrt((((xx - ce[0]) * u[0] + (yy - ce[1]) * u[1]) / (0.35 * D)) ** 2 + ((-(xx - ce[0]) * u[1] + (yy - ce[1]) * u[0]) / (0.72 * H)) ** 2)
            if zona == "labbra": m = cv2.GaussianBlur(cv2.dilate(bocche, giu).astype(np.float32) / 255, (0, 0), 6)
            else: m = np.clip((1.12 - e) / 0.42, 0, 1); m = m * m * (3 - 2 * m)
            m = m[y0:y1, x0:x1, None]; pelle = ((cv2.dilate(bocche, np.ones((21, 21), np.uint8)) == 0) & (e < 1.25))[y0:y1, x0:x1].astype(np.float32)[..., None]   # luce e colore della base, letti fuori dalle labbra
            g = lambda q: cv2.GaussianBlur(q, (0, 0), 28).reshape(q.shape[:2] + (-1,)); C = C + g((a[y0:y1, x0:x1] - C) * pelle) / (g(pelle) + 1e-3)
            su = ((cv2.dilate(bocche, np.ones((5, 5), np.uint8)) == 0) & (((yy - ce[1]) * u[0] - (xx - ce[0]) * u[1]) < 0) & (e < 1))[y0:y1, x0:x1].astype(np.float32)[..., None]; j = lambda q: cv2.GaussianBlur(q, (0, 0), 7).reshape(q.shape[:2] + (-1,))
            C = C + np.clip(j((a[y0:y1, x0:x1] - C) * su) / (j(su) + 0.15), -70, 70)   # baffi con il tono della base, senza scatti
            z = np.zeros((h, w), np.float32); cv2.fillPoly(z, [t0[20:40].astype(np.int32)], 1.0); z = cv2.GaussianBlur(z, (0, 0), 3)[y0:y1, x0:x1, None]; C = C * (1 - z) + cv2.GaussianBlur(C, (0, 0), 1.8) * z   # denti senza i gradini della compressione
            a[y0:y1, x0:x1] = a[y0:y1, x0:x1] * (1 - m) + C * m; y = cv2.cvtColor(np.clip(a, 0, 255).astype(np.uint8), cv2.COLOR_BGR2YCrCb).astype(np.float32)
            z = np.clip((1.15 - e) / 0.3, 0, 1) * np.clip((140 - cv2.GaussianBlur(y[..., 0], (0, 0), 4)) / 30, 0, 1); y[..., 2] -= 0.85 * z * np.clip(cv2.GaussianBlur(y[..., 2], (0, 0), 2) - 125, 0, None)
            o.append(cv2.cvtColor(y.clip(0, 255).astype(np.uint8), cv2.COLOR_YCrCb2BGR))
        V.scrivi(o, voce, f"{cart}/veri-{zona}.mp4", 25); print("veri", zona, "correzione della forma, px medi", round(float(np.mean(res)), 1), "massimo", round(float(np.max(res)), 1), flush=True)
        scatti(zona, o, qa)
    scatti("ripresa vera", A[:n], qa); scatti("modello", B[:n], qa)


def scatti(nome, f, q):
    """Quanto cambia la bocca da un fotogramma all altro: valori molto sopra quelli della ripresa vera sono scatti."""
    p = []
    for x, y in zip(f, q): c = y[:20].mean(0); M = np.float32([[1, 0, 130 - c[0]], [0, 1, 80 - c[1]]]); p.append(cv2.warpAffine(cv2.cvtColor(x, cv2.COLOR_BGR2GRAY), M, (260, 160)).astype(np.float32))
    d = np.array([np.abs(b - a).mean() for a, b in zip(p, p[1:])]); print("scatti", nome, "mediana", round(float(np.median(d)), 2), "95%", round(float(np.quantile(d, 0.95)), 2), "massimo", round(float(d.max()), 2), "ai fotogrammi", (np.argsort(-d)[:6] + 1).tolist(), flush=True)


main(*sys.argv[1:])
