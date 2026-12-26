"""Prova temporanea: palpebre, sguardo, sopracciglia e testa da una ripresa vera (solo numeri), labbra dalla voce. Generatore talkinghead (Apache 2.0).
  sfondo <foto> <uscita.png>                          scontorno (BiRefNet-portrait, MIT) e sfondo neutro
  numeri <guida.mp4> <uscita.json>                    movimento letto fotogramma per fotogramma
  vivo <foto.png> <voce> <numeri.json> <uscita.mp4> [impostazioni json]"""
import json, math, os, sys, time
import numpy as np, cv2
sys.path.insert(0, __file__.rsplit("/", 1)[0])
import volto as V

T = os.environ.get("AV_T", "/tmp/t/")
OCCHI, SOPRA = [11, 13, 15, 16, 18], [1, 2]


def sfondo(foto, out):
    import torch
    from transformers import AutoModelForImageSegmentation
    I = cv2.imread(foto).astype(np.float32); h, w = I.shape[:2]
    m = AutoModelForImageSegmentation.from_pretrained("ZhengPeng7/BiRefNet-portrait", revision="e91ff64c3d4c3b10e661db76f05ee45c18e938a8", trust_remote_code=True).float().eval()
    x = cv2.resize(I[..., ::-1].copy(), (1024, 1024), interpolation=cv2.INTER_AREA) / 255; x = (x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    with torch.no_grad(): a = m(torch.from_numpy(x.transpose(2, 0, 1)[None]).float())[-1].sigmoid()[0, 0].numpy()
    a = cv2.resize(a, (w, h), interpolation=cv2.INTER_CUBIC).clip(0, 1); cv2.imwrite(out.replace(".png", "-maschera.png"), (a * 255).astype(np.uint8))
    a = np.clip((cv2.GaussianBlur(a, (0, 0), 0.8) - 0.12) / 0.86, 0, 1)[..., None]
    F = np.where(a > 0.05, (I - (1 - a) * 252) / np.maximum(a, 0.05), I).clip(0, 255)   # via il bianco del cielo dai capelli
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); r = np.clip(np.hypot((xx / w - 0.55) / 0.9, (yy / h - 0.35) / 0.95), 0, 1)[..., None]
    B = np.array([176, 184, 189], np.float32) * (1 - r) + np.array([118, 125, 131], np.float32) * r + np.random.default_rng(1).normal(0, 1.2, (h, w, 1))
    cv2.imwrite(out, np.clip(F * a + B * (1 - a), 0, 255).astype(np.uint8)); print("sfondo pronto", w, h, "coperto", round(float(a.mean()), 2))


def numeri(guida, out):
    from ampixa_talkinghead import avatar as A
    from ampixa_talkinghead.ops.motion_stitch import bin66_to_degree as g
    A.smooth_x_s_info_lst = lambda l, **k: l   # nessuna media: spegnerebbe gli ammiccamenti
    t = time.time(); a = A.Avatar(guida, network_backend="torch"); i = a.info; o = []
    for k, M, e, b in zip(i["x_s_info_lst"], i["M_c2o_lst"], i["eye_open_lst"], i["eye_ball_lst"]):
        c = M @ np.array([256, 256, 1.0]); s = math.hypot(M[0, 0], M[1, 0])
        o.append(dict(pitch=float(np.ravel(g(k["pitch"]))[0]), yaw=float(np.ravel(g(k["yaw"]))[0]), roll=float(np.ravel(g(k["roll"]))[0]) + math.degrees(math.atan2(M[1, 0], M[0, 0])),
                      cx=float(c[0] / s), cy=float(c[1] / s), s=float(s), occhi=np.ravel(e).tolist(), sguardo=np.ravel(b).tolist(), exp=np.round(np.ravel(k["exp"]), 5).tolist()))
    json.dump(o, open(out, "w")); print("numeri", len(o), f"{time.time() - t:.0f} s")


def corpo(frames, dx, dy, m=40):
    """Testa e busto insieme: spostamento vero pieno sulla testa, ridotto verso il fondo del quadro, piu il respiro."""
    h, w = frames[0].shape[:2]; yy, xx = np.mgrid[m:h - m, m:w - m].astype(np.float32); z = np.clip((yy / h - 0.70) / 0.30, 0, 1); k = 1 - 0.55 * z * z * (3 - 2 * z); o = []
    for i, f in enumerate(frames):
        r = (0.5 - 0.5 * math.cos(2 * math.pi * i / 30 / 3.7)) * 5 * np.clip((yy / h - 0.6) / 0.2, 0, 1)
        o.append(cv2.remap(f, xx - dx[i] * k, yy - dy[i] * k + r, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE))
    return o


def vivo(foto, voce, num, out, imp="{}"):
    from ampixa_talkinghead import Avatar, avatar as A
    from ampixa_talkinghead.ops import motion_stitch as M
    P = dict(da=0.0, modo="cordiale", testa=0.85, occhi=1.0, sopra=0.8, corpo=0.7, giu=0.0, distendi=0.0, seme=77); P.update(json.loads(imp))
    q = json.load(open(num)); j = int(P["da"] * 25); q = q[j:j + 121]; L = lambda k: V.a30([x[k] for x in q]); G = lambda v, s: cv2.GaussianBlur(np.asarray(v, np.float32).reshape(-1, 1), (0, 0), s, borderType=cv2.BORDER_REPLICATE).ravel()
    ap = np.array([np.mean(x["occhi"]) for x in q]); E = np.array([x["exp"] for x in q], np.float32).reshape(-1, 21, 3)
    rif = np.median(E[ap > np.quantile(ap, 0.45)], 0); D = np.zeros_like(E); D[:, OCCHI] = P["occhi"] * (E - rif)[:, OCCHI]; D[:, SOPRA] = P["sopra"] * (E - np.median(E, 0))[:, SOPRA]
    D[:, SOPRA] = np.stack([cv2.GaussianBlur(D[:, s], (0, 0), sigmaX=0.01, sigmaY=1.2) for s in SOPRA], 1); D = V.a30(D)   # tremolio di lettura via dalle sopracciglia, palpebre intatte
    D[:, 1, 1] += P["distendi"] / 1000; D[:, 2, 1] -= P["distendi"] / 1000
    pos = {k: P["testa"] * (G(L(k), 1.4) - float(np.mean(L(k)))) for k in ("pitch", "yaw", "roll")}; pos["pitch"] = pos["pitch"] + P["giu"]
    ms0, rv0 = Avatar._motion_seq, Avatar._render_video; S = {}
    def ms(self, *a):
        m = ms0(self, *a); n = int(round(len(m) * 1.2)); s = {k: V.a30([x[k] for x in m], n) for k in m[0]}; m = [{k: s[k][i] for k in s} for i in range(n)]
        b, _ = V.labbra(m, np.asarray(self.info["x_s_info_lst"][0]["exp"], np.float32), P["modo"], 30)
        for x in m[1:]: e = x["exp"].reshape(21, 3).copy(); e[V.LAB] = m[0]["exp"].reshape(21, 3)[V.LAB]; x["exp"] = e.reshape(x["exp"].shape)
        S["d"] = b.reshape(n, 21, 3) + D[np.minimum(np.arange(n), len(D) - 1)]; return m
    Avatar._motion_seq = ms; Avatar._render_video = lambda self, m, n, *a: rv0(self, m, len(m), *a)
    A.gesture_offsets = lambda spec, n, fps=25: [dict(**{"delta_" + k: float(v[min(i, len(v) - 1)]) for k, v in pos.items()}, delta_exp=S["d"][i].reshape(1, 63)) for i in range(n)]
    M._set_eye_blink_idx = lambda N, *a, **k: [0] * N; M._fix_gaze = lambda p, x: x   # ammiccamenti e sguardo vengono dalla ripresa
    a = Avatar(foto, renderer="full", network_backend="torch"); T = a.info["x_s_info_lst"][0]; sc = math.hypot(*a.info["M_c2o_lst"][0][:2, 0])
    print("posa della foto", {k: round(float(np.ravel(M.bin66_to_degree(T[k]))[0]), 1) for k in ("pitch", "yaw", "roll")}, "occhi", np.round(a.info["eye_open_lst"][0], 2).tolist(), "guida mediana", round(float(np.median(ap)), 2))
    a.speak(voce, T + "g.mp4", seed=int(P["seme"]), head_motion=0.0); f = V.leggi(T + "g.mp4")
    dx, dy = ([P["corpo"] * sc * np.clip(G(L(k), 3) - float(np.mean(L(k))), -30, 30) for k in ("cx", "cy")]); print("movimento, px", np.ptp(dx).round(1), np.ptp(dy).round(1), {k: round(float(np.ptp(v)), 1) for k, v in pos.items()})
    f = V.grana(f, foto); V.scrivi(corpo(f, dx, dy), voce, out, 30)


def pulisci(f, lato=(960, 902), x=0, w=300):
    """Ripresa vera ingrandita al quadro finale, colori suoi. Il quadro finisce sopra il velo viola; quel poco che resta su giacca e camicia si spegne piano. Pelle e barba non si toccano."""
    h = round(w * lato[1] / lato[0]); f = cv2.resize(f[:h, x:x + w], lato, interpolation=cv2.INTER_LANCZOS4); y = cv2.cvtColor(f, cv2.COLOR_BGR2YCrCb).astype(np.float32)
    b = cv2.GaussianBlur(y, (0, 0), 14); s = 0.8 * np.clip((b[..., 2] - 128.5) / 6, 0, 1); y[..., 1] += s * (129.5 - b[..., 1]); y[..., 2] += s * (126.5 - b[..., 2])
    return cv2.cvtColor(y.clip(0, 255).astype(np.uint8), cv2.COLOR_YCrCb2BGR)


def vere(m, foto, modo, voce, chiusa, P):
    """Labbra con l ampiezza vera di Dino: niente aperture piu grandi delle sue, posa di riposo quasi tutta sua."""
    import librosa
    y, sr = librosa.load(voce, sr=16000); e = librosa.feature.rms(y=y, frame_length=1024, hop_length=640)[0]; su = np.where(e > 0.06 * e.max())[0]; da, a = su[0] / 25, su[-1] / 25
    base, tetto = dict(vera=(0.28, 1.15), ampia=(0.48, 2.4))[modo]; g = np.stack([x["exp"].reshape(21, 3)[V.LAB] for x in m]).astype(np.float32); s = foto.reshape(21, 3)[V.LAB]; c = g.mean(0)
    v = (g - c) * np.clip(V.VERE / np.maximum(g.std(0), 1e-4), base, 1.2); L = tetto * V.VERE + 5e-4; v = L * np.tanh(v / L); q = np.arange(len(m)) / 25
    w = np.clip(np.minimum((q - da + 0.13) / 0.15, (a + 0.30 - q) / 0.28), 0, 1); w = (w * w * (3 - 2 * w))[:, None, None]
    u = c + 0.92 * (s - c) + v; k = P["anticipo"]; u = np.concatenate([u[k:], np.repeat(u[-1:], k, 0)]) if k else u   # labbra un poco prima del suono, come nel parlato vero
    for t0 in P["chiuse"]: z = (P["forza"] * np.exp(-((q - t0) / 0.05) ** 2))[:, None, None]; u = u * (1 - z) + chiusa.reshape(21, 3)[V.LAB] * z   # P e M: labbra chiuse come le chiude lui
    d = np.zeros((len(m), 21, 3), np.float32); d[:, V.LAB] = (u - s) * w; print("voce da", round(da, 2), "a", round(a, 2)); return d


def tempo(vera, *clip):
    """Labbra a tempo: dalla ripresa vera si impara come il suono muove le sue labbra, poi si cerca lo scarto migliore. Vale solo se sulla ripresa vera, su pezzi mai visti, lo trova a zero."""
    import librosa
    from ampixa_talkinghead.detector import FaceLandmarks
    F = FaceLandmarks()
    def leggi(v):
        o = []
        for x in V.leggi(v):
            m = F.mesh(cv2.cvtColor(x, cv2.COLOR_BGR2RGB)); h, w = x.shape[:2]; d = lambda i, j: float(np.hypot((m[i, 0] - m[j, 0]) * w, (m[i, 1] - m[j, 1]) * h)); o.append([np.nan] * 2 if m is None else [d(13, 14) / d(33, 263), d(78, 308) / d(33, 263)])
        o = np.array(o); o = np.where(np.isnan(o), np.nanmedian(o, 0), o); y, sr = librosa.load(v, sr=16000); a = np.log(librosa.feature.melspectrogram(y=y, sr=sr, n_fft=1024, hop_length=640, n_mels=24) + 1e-6).T
        n = min(len(o), len(a)); o, a = o[:n], a[:n]; o = o - cv2.GaussianBlur(o.astype(np.float32), (1, 0), sigmaX=0.01, sigmaY=25, borderType=cv2.BORDER_REPLICATE); a = (a - a.mean(0)) / (a.std(0) + 1e-3)
        return o, np.concatenate([np.roll(a, s, 0) for s in range(-3, 4)], 1)
    def impara(A, o): return np.linalg.solve(A.T @ A + 300 * np.eye(A.shape[1]), A.T @ ((o - o.mean(0)) / (o.std(0) + 1e-6)))
    def curva(p, o):
        k = {}
        for s in range(-10, 11): x, y = p[max(0, -s):len(p) - max(0, s)], o[max(0, s):len(o) + min(0, s)]; k[s] = float(np.mean([np.corrcoef(x[:, c], y[:, c])[0, 1] for c in range(2)]))
        return k
    o, A = leggi(vera); n = len(o); p = np.zeros_like(o); b = np.array_split(np.arange(n), 6)
    for q in b: t = np.setdiff1d(np.arange(n), np.arange(q[0] - 12, q[-1] + 13)); p[q] = A[q] @ impara(A[t], o[t])
    di = lambda k: f"migliore {max(k, key=k.get)} ({max(k.values()):.2f}) a zero {k[0]:.2f} a +5 {k[5]:.2f} a -5 {k[-5]:.2f}"
    print("tempo vera", di(curva(p, o)), flush=True); z = [max(k, key=k.get) for k in (curva(p[i:i + 88], o[i:i + 88]) for i in range(0, n - 88, 44))]; print("tempo vera, finestre di 3,5 s: scarti", z, flush=True)
    print("tempo vera con voce in ritardo di 200 ms", di(curva(np.roll(p, 5, 0)[5:], o[5:])), flush=True); W = impara(A, o)
    for v in clip: q, B = leggi(v); print("tempo", v.rsplit("/", 1)[-1], di(curva(B @ W, q)), flush=True)


def ripresa(clip, voce, cartella, imp="{}"):
    """Ripresa vera a 25: testa, occhi e corpo restano suoi; labbra in valore assoluto su quelle della voce, guance e mento fermi sulla mediana
    (se no resta la mandibola di cio che diceva). Piu modi con una sola preparazione."""
    import subprocess
    from ampixa_talkinghead import Avatar, avatar as A
    from ampixa_talkinghead.ops import motion_stitch as M
    P = dict(modi=["cordiale"], seme=77, x=0, w=300, ferma=1.0, calma=0.7, anticipo=4, chiuse=[1.46, 3.38, 3.86], forza=0.9); P.update(json.loads(imp)); g = [pulisci(f, x=P["x"], w=P["w"]) for f in V.leggi(clip)][:122]; h, w = g[0].shape[:2]
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", "25", "-i", "-", "-c:v", "libx264", "-crf", "4", "-pix_fmt", "yuv420p", T + "r.mp4"], stdin=subprocess.PIPE)
    for f in g: p.stdin.write(f.tobytes())
    p.stdin.close(); p.wait(); V.scrivi(g, voce, cartella + "/prima.mp4", 25); ms0 = Avatar._motion_seq; S = {}
    from ampixa_talkinghead.detector import FaceLandmarks
    F = FaceLandmarks(); o = []
    for x in g: k = F.mesh(cv2.cvtColor(x, cv2.COLOR_BGR2RGB)); o.append(9.0 if k is None else float(np.hypot(*(k[13, :2] - k[14, :2]))) / float(np.hypot(*(k[33, :2] - k[263, :2]))))
    S["chiusa"] = int(np.argmin(o)); print("bocca piu chiusa della ripresa: fotogramma", S["chiusa"], round(min(o), 3)); del g, F; A.smooth_x_s_info_lst = lambda l, **k: l; M._fix_gaze = lambda p, x: x
    altri = [i for i in range(21) if i not in V.LAB + OCCHI + SOPRA]
    def ms(self, *a):
        m = ms0(self, *a); n = len(m); X = np.array([x["exp"] for x in self.info["x_s_info_lst"]], np.float32).reshape(-1, 21, 3); rif = np.median(X, 0)
        b = vere(m, rif, S["modo"], voce, X[S["chiusa"]], P)
        for x in m[1:]: e = x["exp"].reshape(21, 3).copy(); e[V.LAB] = m[0]["exp"].reshape(21, 3)[V.LAB]; x["exp"] = e.reshape(x["exp"].shape)
        for i in range(n): r = rif - X[A._mirror_index(i, len(X))]; b[i, V.LAB] += r[V.LAB]; b[i, altri] += P["ferma"] * r[altri]
        su = np.clip(X[:, 1, 1] - X[:, 2, 1] + 0.020, 0, None); su = cv2.GaussianBlur(su.reshape(-1, 1), (0, 0), 3, borderType=cv2.BORDER_REPLICATE).ravel()   # fronte distesa nei primi 3,5 s: da -20 a -25
        for i in range(n): s = P["calma"] * su[A._mirror_index(i, len(X))] / 2; b[i, 1, 1] -= s; b[i, 2, 1] += s   # quando si alza la si riporta li, in parte e piano
        S["d"] = b; return m
    Avatar._motion_seq = ms; A.gesture_offsets = lambda spec, n, fps=25: [dict(delta_exp=S["d"][i].reshape(1, 63)) for i in range(n)]
    # poca memoria (26/12): quadri e volumi scritti su disco mentre si leggono, mai tutti in memoria. Stessi numeri, nessuna giunzione
    from ampixa_talkinghead.nets.appearance_feature_extractor import AppearanceFeatureExtractor as AE
    import torch
    D = T; leggi0, avanti0 = Avatar._load_frames, AE.forward; vol = open(D + "volumi.bin", "wb"); forma = []
    def quadri(self, s):
        l, foto = leggi0(self, s); fs = (len(l),) + l[0].shape
        with open(D + "quadri.bin", "wb") as o:
            for k in range(len(l)): o.write(np.ascontiguousarray(l[k]).tobytes()); l[k] = None
        return [np.asarray(x) for x in np.memmap(D + "quadri.bin", np.uint8, "r", shape=fs)], foto
    def avanti(self, x): r = avanti0(self, x).float().cpu().numpy().astype(np.float16); forma.append(r.shape); vol.write(r.tobytes()); return torch.zeros(1)
    Avatar._load_frames, AE.forward = quadri, avanti
    a = Avatar(D + "r.mp4", renderer="full", network_backend="torch"); vol.close(); Avatar._load_frames, AE.forward = leggi0, avanti0; L = len(forma)
    a.info["f_s_lst"] = [np.asarray(x) for x in np.memmap(D + "volumi.bin", np.float16, "r", shape=(L,) + forma[0])]
    print("ripresa pronta", L)
    for modo in P["modi"]:
        S["modo"] = modo; a.speak(voce, T + "g.mp4", seed=int(P["seme"]), head_motion=0.0); V.scrivi(V.leggi(T + "g.mp4"), voce, f"{cartella}/{modo}.mp4", 25)


def chiusure(voce, *video):
    """Apertura delle labbra intorno ai momenti chiesti: fotogramma per fotogramma, per il controllo a mano."""
    from ampixa_talkinghead.detector import FaceLandmarks
    F = FaceLandmarks()
    for v in video:
        o = []
        for x in V.leggi(v): m = F.mesh(cv2.cvtColor(x, cv2.COLOR_BGR2RGB)); o.append(np.nan if m is None else float(np.hypot(*((m[13, :2] - m[14, :2]) * x.shape[1::-1]))) / float(np.hypot(*((m[33, :2] - m[263, :2]) * x.shape[1::-1]))))
        o = np.array(o); print("chiusure", v.rsplit("/", 1)[-1], "mediana", round(float(np.nanmedian(o)), 3), {t: np.round(o[int(t * 25) - 4:int(t * 25) + 5], 3).tolist() for t in (1.46, 3.38, 3.86)}, "fine", np.round(o[108:118:2], 3).tolist(), flush=True)


def misura(*video):
    """Apertura delle labbra contro volume della voce: correlazione migliore e ritardo in fotogrammi. Solo numeri."""
    import librosa
    from ampixa_talkinghead.detector import FaceLandmarks
    F = FaceLandmarks()
    for v in video:
        f = V.leggi(v); c = cv2.VideoCapture(v).get(cv2.CAP_PROP_FPS); o, e = [], []
        for x in f:
            m = F.mesh(cv2.cvtColor(x, cv2.COLOR_BGR2RGB)); d = (lambda i, j: float(np.hypot((m[i, 0] - m[j, 0]) * x.shape[1], (m[i, 1] - m[j, 1]) * x.shape[0]))) if m is not None else None
            o.append(d(13, 14) / d(78, 308) if d else np.nan); e.append((d(159, 145) / d(33, 133) + d(386, 374) / d(263, 362)) / 2 if d else np.nan)
        o, e = np.array(o), np.array(e); o = np.where(np.isnan(o), np.nanmedian(o), o); y, sr = librosa.load(v, sr=16000); n = len(o); r = librosa.feature.rms(y=y, frame_length=1024, hop_length=int(sr / c))[0][:n]; n = min(n, len(r)); o, r = o[:n], np.sqrt(r[:n])
        k = {s: float(np.corrcoef(o[max(0, s):n + min(0, s)], r[max(0, -s):n - max(0, s)])[0, 1]) for s in range(-8, 9)}; s = max(k, key=k.get)
        print("misura", v.rsplit("/", 1)[-1], "labbra media", o.mean().round(3), "massimo", o.max().round(3), "| accordo", round(k[s], 2), "ritardo labbra", s, "| a zero", round(k[0], 2), "| occhi mediana", np.nanmedian(e).round(3), "sotto meta", int((e < 0.5 * np.nanmedian(e)).sum()), flush=True)


if __name__ == "__main__": dict(sfondo=sfondo, numeri=numeri, vivo=vivo, ripresa=ripresa, misura=misura, tempo=tempo, chiusure=chiusure)[sys.argv[1]](*sys.argv[2:])
