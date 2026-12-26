"""Volto dichiarato per inserti brevi (prova, 25/12). Generatore: Ampixa talkinghead (Apache 2.0), foto pubblica del sito.
  python volto.py foto <foto.png> <voce.wav> <movimento.json> <uscita.mp4>   testa mossa da una curva vera (solo numeri), poi busto che respira
  python volto.py video <busto.mp4> <voce.wav> <uscita.mp4>                  il busto generato tiene il suo movimento, il parlato cambia solo le labbra
  python volto.py bocca <foto.jpg> <f1.png> <uscita.png>                     labbra chiuse di f1 rimesse nella foto intera, il resto resta originale"""
import json, math, subprocess, sys, time
import numpy as np, cv2


def scrivi(frames, voce, out, fps=25):
    h, w = frames[0].shape[:2]
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", str(fps), "-i", "-", "-i", voce,
                          "-c:v", "libx264", "-crf", "12", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", out], stdin=subprocess.PIPE)
    for f in frames: p.stdin.write(f.tobytes())
    p.stdin.close()
    if p.wait(): sys.exit("ffmpeg non riuscito")


def leggi(v):
    c, o = cv2.VideoCapture(v), []
    while True:
        ok, f = c.read()
        if not ok: return o
        o.append(f)


def busto(frames, m):
    """Testa e spalle insieme: oscillazione lenta attorno al fondo del quadro (dai numeri veri) e respiro, piu forte sul petto che sulla testa."""
    h, w = frames[0].shape[:2]; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    petto = 1 / (1 + np.exp(-(yy / h - 0.62) * 22)); o = []
    for i, f in enumerate(frames):
        s = i / 25; r = math.radians(m["lento"][i % len(m["lento"])])
        respiro = (0.5 - 0.5 * math.cos(2 * math.pi * s / 3.9 + 0.6)) * h * 0.0036
        dy = respiro * (0.45 + 0.55 * petto); X, Y = xx - w / 2, yy - h
        o.append(cv2.remap(f, w / 2 + X * math.cos(r) + Y * math.sin(r), np.minimum(h - 1, h - X * math.sin(r) + Y * math.cos(r) + dy), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE))
    return o


def a30(v, n=None):
    """Una serie a 25 al secondo riletta a 30: stessa durata, valori intermedi, nessuna immagine inventata."""
    v = np.asarray(v, np.float32); n = n or int(round(len(v) * 1.2)); p = np.minimum(np.arange(n) / 1.2, len(v) - 1); a = np.floor(p).astype(int); b = np.minimum(a + 1, len(v) - 1)
    k = (p - a).reshape((-1,) + (1,) * (v.ndim - 1)); return (v[a] * (1 - k) + v[b] * k).astype(np.float32)


def spalle(frames, c, fps):
    """Spalle che seguono la testa: rotazione attorno al bacino, fuori quadro, con un piccolo ritardo, e respiro. Taglio 4:5."""
    h, w = frames[0].shape[:2]; g = 0.55 * np.asarray(c["roll"], np.float32) + 0.45 * np.asarray(c["yaw"], np.float32)
    if fps == 30: g = a30(g)
    g = cv2.GaussianBlur(g.reshape(-1, 1), (0, 0), 0.24 * fps, borderType=cv2.BORDER_REPLICATE).ravel(); rit = round(0.16 * fps)
    yy, xx = np.mgrid[60:1320, 8:1016].astype(np.float32); X, Y = xx - w / 2, yy - (h + 260); petto = 1 / (1 + np.exp(-(yy / h - 0.6) * 20)); o = []
    for i, f in enumerate(frames):
        a = math.radians(float(g[min(len(g) - 1, max(0, i - rit))] - g[0]) * 0.30); r = (0.5 - 0.5 * math.cos(2 * math.pi * i / fps / 3.6)) * 7
        o.append(cv2.remap(f, w / 2 + X * math.cos(a) + Y * math.sin(a), h + 260 - X * math.sin(a) + Y * math.cos(a) + r * (0.4 + 0.6 * petto), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE))
    return o


def grana(frames, foto, forza=0.9, s=2.2, soglia=16):
    """Dettaglio vero della foto (pori, barba, capelli) riportato sul volto generato seguendo il movimento; niente dove l immagine e cambiata (labbra, palpebre)."""
    F = (cv2.imread(foto) if isinstance(foto, str) else foto).astype(np.float32); G = cv2.cvtColor(F.astype(np.uint8), cv2.COLOR_BGR2GRAY); h, w = G.shape; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    D = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); basso = cv2.GaussianBlur(F, (0, 0), s); o, usato = [], []
    for f in frames:
        u = D.calc(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), G, None); u = cv2.GaussianBlur(u, (0, 0), 3); mx, my = xx + u[..., 0], yy + u[..., 1]
        T = cv2.remap(F - basso, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); B = cv2.remap(basso, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        q = f.astype(np.float32); qb = cv2.GaussianBlur(q, (0, 0), s); d = cv2.GaussianBlur(np.abs(qb - B).mean(2), (0, 0), 5)
        m = np.clip((soglia - d) / 10, 0, 1)[..., None]; usato.append(float(m[int(h * .2):int(h * .6), int(w * .32):int(w * .72)].mean()))
        o.append(np.clip(q * (1 - m * forza) + (qb + T) * m * forza, 0, 255).astype(np.uint8))
    print("dettaglio della foto usato sul volto, media", round(float(np.mean(usato)), 2)); return o


LAB = [6, 12, 14, 17, 19, 20]
# quanto si muovono le labbra vere di Dino (scarto tipo di ogni punto, solo numeri, 549 fotogrammi)
VERE = np.array([[.1, .1, 0], [0, 0, 0], [1.6, 7.1, 0], [2.6, 3.0, 3.2], [7.8, 11.0, 3.6], [6.2, 5.7, 2.6]], np.float32) / 1000


def labbra(m, foto, modo, fps, voce_da=0.2, voce_a=4.3):
    """Il modello somma il parlato alla bocca della foto, che sorride. Qui la bocca segue il parlato in valore assoluto; labbra chiuse della foto solo prima e dopo la voce."""
    g = np.stack([x["exp"].reshape(21, 3)[LAB] for x in m]).astype(np.float32); s = foto.reshape(21, 3)[LAB]; c = g.mean(0); k = np.ones_like(c)
    if modo == "viva": k = np.clip(VERE / np.maximum(g.std(0), 1e-4), 1, 2.2)
    sorriso = {"accennata": 0.3, "cordiale": 0.5, "distesa": 0.5, "distesa-b": 0.5}.get(modo, 0)   # quanto resta dell espressione della foto sotto il parlato
    if sorriso: k = np.clip(VERE / np.maximum(g.std(0), 1e-4), 0.62, 1.5)   # ampiezza vera: il modello apre piu di Dino e li il mento si sfoca
    q = np.arange(len(m)) / fps; v = (g - c) * k
    if modo.startswith("distesa"):   # attacco piu contenuto (denti irregolari) e chiusura mai al limite (mento sfocato)
        v = v * (0.55 + 0.45 * np.clip((q - 0.45) / 0.3, 0, 1))[:, None, None]; e = 1.25 * v.std(0); v = np.where(v < -e, -e - 0.35 * (-e - v), v); v = np.where(v > 2 * e, 2 * e + 0.5 * (v - 2 * e), v)
    b = c + sorriso * (s - c) + v
    w = np.clip(np.minimum((q - voce_da + 0.13) / 0.15, (voce_a + 0.30 - q) / 0.28), 0, 1); w = (w * w * (3 - 2 * w))[:, None, None]
    d = np.zeros((len(m), 21, 3), np.float32); d[:, LAB] = (b - s) * w
    if modo.startswith("distesa"):   # sopracciglia piu distese per tutta la frase, un poco piu alte sui due prezzi
        o = lambda t0, a: a * np.exp(-((q - t0) / 0.32) ** 2); z = (9 + o(2.3, 6) + o(3.95, 12)) * (0.001 if modo == "distesa" else -0.001)
        d[:, 1, 1] += z; d[:, 2, 1] -= z
    return d.reshape(len(m), 1, 63), dict(foto=s.tolist(), media=c.tolist(), scarto=g.std(0).tolist(), guadagno=k.tolist())


def rifinisci(clip, foto, voce, out):
    """Clip piccola riportata alla misura della foto, con il dettaglio vero dove l immagine corrisponde ancora."""
    f = leggi(clip); F = cv2.imread(foto); h, w = F.shape[:2]; a, l = f[0].shape[:2]; H = int(h * 0.68); W = int(H * l / a) // 2 * 2; H = H // 2 * 2; x, y = (w - W) // 2, int(h * 0.06)
    g = [cv2.resize(q, (W, H), interpolation=cv2.INTER_LANCZOS4) for q in f]; print("rifinitura", W, H, len(g)); scrivi(grana(g, F[y:y + H, x:x + W], 0.9, 3.0, 20), voce, out)


def parla(sorgente, voce, tmp, curva=None, fps=25, modo="base", numeri=None):
    from ampixa_talkinghead import Avatar, avatar as A
    if fps == 30:
        curva = dict(curva, **{k: a30(curva[k]).tolist() for k in ("pitch", "yaw", "roll")}, occhi=[round(x * 1.2) for x in curva["occhi"]])
        ms0 = Avatar._motion_seq; rv0 = Avatar._render_video
        def ms(self, *a):
            m = ms0(self, *a); n = int(round(len(m) * 1.2)); print("movimento da", len(m), "a", n, "campi", {k: np.shape(v) for k, v in m[0].items()})
            s = {k: a30([x[k] for x in m], n) for k in m[0]}; m = [{k: s[k][i] for k in s} for i in range(n)]
            if modo != "base":
                curva["bocca"], z = labbra(m, np.asarray(self.info["x_s_info_lst"][0]["exp"], np.float32), modo, 30); json.dump(z, open(numeri, "w"))
                for x in m[1:]: e = x["exp"].reshape(21, 3).copy(); e[LAB] = m[0]["exp"].reshape(21, 3)[LAB]; x["exp"] = e.reshape(x["exp"].shape)
            return m
        Avatar._motion_seq = ms; Avatar._render_video = lambda self, m, n, *a: rv0(self, m, len(m), *a)
    t = time.time(); a = Avatar(sorgente, renderer="full", network_backend="torch"); print(f"sorgente pronta in {time.time() - t:.0f} s", flush=True)
    kw = {}
    if curva:
        A.gesture_offsets = lambda spec, n, fps=25: [dict(delta_pitch=curva["pitch"][i % len(curva["pitch"])], delta_yaw=curva["yaw"][i % len(curva["yaw"])], delta_roll=curva["roll"][i % len(curva["roll"])], **({"delta_exp": curva["bocca"][i]} if "bocca" in curva else {})) for i in range(n)]
        from ampixa_talkinghead.ops import motion_stitch as M
        def battiti(N, blink_n=15, open_n=-1):   # ammiccamenti ai tempi veri, non a caso ogni 60-100 fotogrammi
            idx, i = [0] * N, 0
            for o in curva["occhi"][:-1]:
                i += o
                for k in range(blink_n):
                    if i + k < N: idx[i + k] = k
                i += blink_n
            return idx
        M._set_eye_blink_idx = battiti; kw = dict(head_motion=0.0)
    t = time.time(); a.speak(voce, tmp, seed=77, **kw); print(f"parlato in {time.time() - t:.0f} s", {k: v for k, v in a.last_stats.items() if isinstance(v, (int, float, str))}, flush=True)
    return leggi(tmp)


def bocca(foto, f1, out):
    F = cv2.imread(foto); h, w = F.shape[:2]; l = 0.68 * w; x, y = int(0.508 * w - l / 2), int(0.40 * h - l / 2); L = int(0.508 * w + l / 2) - x
    v = cv2.resize(cv2.imread(f1), (L, L), interpolation=cv2.INTER_CUBIC); q = F[y:y + L, x:x + L]
    d = np.abs(v.astype(np.float32) - q).mean(2); print("differenza fuori dalla bocca, mediana", float(np.median(d)))
    m = np.zeros((L, L), np.float32); cv2.ellipse(m, (int(L * 0.47), int(L * 0.735)), (int(L * 0.17), int(L * 0.10)), 0, 0, 360, 1, -1); m = cv2.GaussianBlur(m, (0, 0), L * 0.022)[..., None]
    F[y:y + L, x:x + L] = np.clip(v * m + q * (1 - m), 0, 255).astype(np.uint8); cv2.imwrite(out, F)


if __name__ == "__main__":
    c, r = sys.argv[1], sys.argv[2:]
    if c == "bocca": bocca(*r)
    elif c == "foto": m = json.load(open(r[2])); scrivi(busto(parla(r[0], r[1], "/tmp/g.mp4", m), m), r[1], r[3])
    elif c == "rifinisci": rifinisci(*r)   # <clip> <foto.png> <voce.wav> <uscita.mp4>
    elif c == "bocca30":   # <foto.png> <voce.wav> <movimento.json> <cartella> <base|neutra|viva|accennata|cordiale|distesa|distesa-b>
        m = json.load(open(r[2])); m = dict({k: m[k][10:] for k in ("pitch", "yaw", "roll")}, occhi=[33, 42, 400]); d = r[3] + "/" + r[4]
        g = parla(r[0], r[1], "/tmp/g.mp4", m, 30, r[4], d + ".json"); scrivi(spalle(g, m, 30), r[1], d + ".mp4", 30); scrivi(spalle(grana(g, r[0]), m, 30), r[1], d + "-grana.mp4", 30)
    elif c == "trenta":   # <foto.png> <voce.wav> <movimento.json> <cartella>: 30 al secondo, con e senza il dettaglio della foto
        m = json.load(open(r[2])); g = parla(r[0], r[1], "/tmp/g.mp4", m, 30)
        scrivi(spalle(g, m, 30), r[1], r[3] + "/trenta.mp4", 30); scrivi(spalle(grana(g, r[0]), m, 30), r[1], r[3] + "/trenta-grana.mp4", 30)
    else: scrivi(parla(r[0], r[1], "/tmp/g.mp4"), r[1], r[2])
