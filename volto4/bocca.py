"""bocca <vera ripulita.mp4> <modello.mp4> <voce> <uscita.mp4>: del modello resta solo la zona di bocca e mento, il resto e la ripresa vera.
Bordo largo e sfumato dentro la barba; la luce della zona nuova si porta su quella vera lungo il bordo."""
import sys
import numpy as np, cv2
sys.path.insert(0, __file__.replace("\\", "/").rsplit("/", 1)[0])
import volto as V
from ampixa_talkinghead.detector import FaceLandmarks


def main(vera, mod, voce, out, zona="mento"):
    A, B = V.leggi(vera), V.leggi(mod); n = min(len(A), len(B)); F = FaceLandmarks(); P, G, R, U, I, C = [], [], [[], []], [], [], []
    FUORI, DENTRO = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185], [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
    def labbra(m, x):
        z = np.zeros(x.shape[:2], np.uint8); s = np.array(x.shape[1::-1]); cv2.fillPoly(z, [(m[FUORI, :2] * s).astype(np.int32)], 255); cv2.fillPoly(z, [(m[DENTRO, :2] * s).astype(np.int32)], 0); return z
    for i in range(n):
        q = []; U.append(np.zeros(A[i].shape[:2], np.uint8))
        for j, x in enumerate((A[i], B[i])):
            m = F.mesh(cv2.cvtColor(x, cv2.COLOR_BGR2RGB)); z = labbra(m, x) if m is not None else np.zeros(x.shape[:2], np.uint8)
            if z.any(): R[j].append(cv2.cvtColor(x, cv2.COLOR_BGR2YCrCb)[z > 0].mean(0)[1:])
            if j: G.append(z)
            if m is not None: cv2.fillPoly(U[i], [(m[FUORI, :2] * np.array(x.shape[1::-1])).astype(np.int32)], 255)
            z = np.zeros(x.shape[:2], np.uint8)
            if m is not None: cv2.fillPoly(z, [(m[DENTRO, :2] * np.array(x.shape[1::-1])).astype(np.int32)], 255)
            if j: I.append(z)
            elif (z > 0).sum() > 500: C.append(cv2.cvtColor(x, cv2.COLOR_BGR2YCrCb)[z > 0])
            q.append(None if m is None else np.array([[m[k, 0] * x.shape[1], m[k, 1] * x.shape[0]] for k in (2, 152, 58, 288, 13)]))
        P.append(q[0] if q[0] is not None else P[-1])   # posa dalla ripresa vera: la testa e la stessa
    tinta = np.mean(R[0], 0) - np.mean(R[1], 0); print("bocca, colore delle labbra: correzione Cr Cb", tinta.round(1))   # labbra del colore delle sue
    C = np.concatenate(C).astype(np.float32); buio = C[C[:, 0] <= np.percentile(C[:, 0], 40)]; buio = np.array([np.percentile(C[:, 0], 30), *buio[:, 1:].mean(0)]); print("bocca, buio dentro la sua bocca", buio.round(1))
    P = np.array(P); P = cv2.GaussianBlur(P.reshape(n, -1).astype(np.float32), (1, 0), sigmaX=0.01, sigmaY=1.5, borderType=cv2.BORDER_REPLICATE).reshape(n, 5, 2); h, w = A[0].shape[:2]; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); o, sc = [], []
    for i in range(n):
        naso, mento, sx, dx, _ = P[i]; L = float(np.linalg.norm(dx - sx)); H = float(np.linalg.norm(mento - naso)); c = naso * 0.42 + mento * 0.58; u = (dx - sx) / L; v = np.array([-u[1], u[0]])
        a = (xx - c[0]) * u[0] + (yy - c[1]) * u[1]; b = (xx - c[0]) * v[0] + (yy - c[1]) * v[1]; r = np.sqrt((a / (0.35 * L)) ** 2 + (b / (0.72 * H)) ** 2)
        M = np.clip((1.12 - r) / 0.42, 0, 1); M = (M * M * (3 - 2 * M))[..., None]; an = ((r > 0.75) & (r < 1.1))
        y = cv2.cvtColor(B[i], cv2.COLOR_BGR2YCrCb).astype(np.float32); y[..., 1:] += cv2.GaussianBlur(G[i].astype(np.float32) / 255, (0, 0), 3)[..., None] * tinta; y = cv2.cvtColor(y.clip(0, 255).astype(np.uint8), cv2.COLOR_YCrCb2BGR).astype(np.float32); x = A[i].astype(np.float32)
        # barba: colore e trama della ripresa vera, dal modello solo luce e movimento. Bocca (sua e del modello) esclusa, appena piu nitida
        l = cv2.GaussianBlur(cv2.dilate(U[i], np.ones((15, 15), np.uint8)).astype(np.float32) / 255, (0, 0), 5)[..., None]; f = lambda q, s: cv2.GaussianBlur(q, (0, 0), s)
        yb, ya = cv2.cvtColor(np.clip(y, 0, 255).astype(np.uint8), cv2.COLOR_BGR2YCrCb).astype(np.float32), cv2.cvtColor(A[i], cv2.COLOR_BGR2YCrCb).astype(np.float32); t = ya.copy(); t[..., 0] = f(yb[..., 0], 5) + ya[..., 0] - f(ya[..., 0], 5); s = yb.copy(); s[..., 0] += 0.5 * (yb[..., 0] - f(yb[..., 0], 2.5))
        if zona == "labbra": M, an = l, (l[..., 0] > 0.05) & (l[..., 0] < 0.4)   # mento e barba tutti suoi, sfumatura stretta
        k = cv2.GaussianBlur(I[i].astype(np.float32) / 255, (0, 0), 2) * np.clip((buio[0] - s[..., 0]) / 12, 0, 1); yb0 = np.where(I[i] > 0)[0]; g = np.clip((yy - yb0.min()) / max(float(np.ptp(yb0)), 1), 0, 1) if len(yb0) else yy * 0; fondo = np.stack([buio[0] * (0.75 + 0.65 * g), buio[1] + 4 * g, buio[2] - 1 * g], -1); s += (0.85 * k)[..., None] * (fondo - s)   # dentro la bocca mai piu nero di quanto lo e nella ripresa vera
        y = cv2.cvtColor((s * l + t * (1 - l)).clip(0, 255).astype(np.uint8), cv2.COLOR_YCrCb2BGR).astype(np.float32); d = np.array([float(np.median((x - y)[..., k][an])) for k in range(3)]); sc.append(float(np.abs(d).max())); e = cv2.cvtColor(np.clip(x * (1 - M) + (y + d) * M, 0, 255).astype(np.uint8), cv2.COLOR_BGR2YCrCb).astype(np.float32)
        z = np.clip((1.15 - r) / 0.3, 0, 1) * np.clip((140 - cv2.GaussianBlur(e[..., 0], (0, 0), 4)) / 30, 0, 1); e[..., 2] -= 0.85 * z * np.clip(cv2.GaussianBlur(e[..., 2], (0, 0), 2) - 125, 0, None); o.append(cv2.cvtColor(e.clip(0, 255).astype(np.uint8), cv2.COLOR_YCrCb2BGR))   # blu della compressione nella barba: via
    V.scrivi(o, voce, out, 25); print("bocca", n, "scarto di luce massimo", round(max(sc), 1))


main(*sys.argv[1:])
