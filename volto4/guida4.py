"""Prova temporanea: palpebre, sguardo, sopracciglia e testa da una ripresa vera (solo numeri), labbra dalla voce. Generatore talkinghead (Apache 2.0).
  sfondo <foto> <uscita.png>                          scontorno (BiRefNet-portrait, MIT) e sfondo neutro
  numeri <guida.mp4> <uscita.json>                    movimento letto fotogramma per fotogramma
  vivo <foto.png> <voce> <numeri.json> <uscita.mp4> [impostazioni json]"""
import json, math, sys, time
import numpy as np, cv2
sys.path.insert(0, __file__.rsplit("/", 1)[0])
import volto as V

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
    a.speak(voce, "/tmp/g.mp4", seed=int(P["seme"]), head_motion=0.0); f = V.leggi("/tmp/g.mp4")
    dx, dy = ([P["corpo"] * sc * np.clip(G(L(k), 3) - float(np.mean(L(k))), -30, 30) for k in ("cx", "cy")]); print("movimento, px", np.ptp(dx).round(1), np.ptp(dy).round(1), {k: round(float(np.ptp(v)), 1) for k, v in pos.items()})
    f = V.grana(f, foto); V.scrivi(corpo(f, dx, dy), voce, out, 30)


def pulisci(f):
    """Ripresa vera ingrandita al quadro finale; via la dominante blu e viola di fondo e giacca, pelle intatta."""
    f = cv2.resize(f[:338], (960, 1080), interpolation=cv2.INTER_LANCZOS4); y = cv2.cvtColor(f, cv2.COLOR_BGR2YCrCb).astype(np.float32); b = cv2.GaussianBlur(y, (0, 0), 6)
    m = np.clip((b[..., 2] - 122) / 6, 0, 1); y[..., 1] = 128 + (y[..., 1] - 128) * (1 - m) + 1.5 * m; y[..., 2] = 128 + (y[..., 2] - 128) * (1 - m) - 3 * m
    return cv2.cvtColor(y.clip(0, 255).astype(np.uint8), cv2.COLOR_YCrCb2BGR)


def ripresa(clip, voce, out, imp="{}"):
    """Ripresa vera a 25: testa, occhi e corpo restano suoi; labbra portate in valore assoluto su quelle della voce, senza residui di cio che diceva."""
    import subprocess
    from ampixa_talkinghead import Avatar, avatar as A
    from ampixa_talkinghead.ops import motion_stitch as M
    P = dict(modo="cordiale", seme=77); P.update(json.loads(imp)); g = [pulisci(f) for f in V.leggi(clip)][:122]; h, w = g[0].shape[:2]
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", "25", "-i", "-", "-c:v", "libx264", "-crf", "4", "-pix_fmt", "yuv420p", "/tmp/r.mp4"], stdin=subprocess.PIPE)
    for f in g: p.stdin.write(f.tobytes())
    p.stdin.close(); p.wait(); ms0 = Avatar._motion_seq; S = {}; A.smooth_x_s_info_lst = lambda l, **k: l; M._fix_gaze = lambda p, x: x
    def ms(self, *a):
        m = ms0(self, *a); n = len(m); X = np.array([x["exp"] for x in self.info["x_s_info_lst"]], np.float32).reshape(-1, 21, 3); rif = np.median(X, 0)
        b, _ = V.labbra(m, rif.reshape(1, 63), P["modo"], 25); b = b.reshape(n, 21, 3)
        for x in m[1:]: e = x["exp"].reshape(21, 3).copy(); e[V.LAB] = m[0]["exp"].reshape(21, 3)[V.LAB]; x["exp"] = e.reshape(x["exp"].shape)
        for i in range(n): b[i, V.LAB] += (rif - X[A._mirror_index(i, len(X))])[V.LAB]
        S["d"] = b; return m
    Avatar._motion_seq = ms; A.gesture_offsets = lambda spec, n, fps=25: [dict(delta_exp=S["d"][i].reshape(1, 63)) for i in range(n)]
    a = Avatar("/tmp/r.mp4", renderer="full", network_backend="torch"); print("ripresa pronta", len(a.info["x_s_info_lst"])); a.speak(voce, "/tmp/g.mp4", seed=int(P["seme"]), head_motion=0.0)
    f = V.leggi("/tmp/g.mp4"); V.scrivi(f, voce, out, 25); V.scrivi(g[:len(f)], voce, out.replace(".mp4", "-prima.mp4"), 25)


if __name__ == "__main__": dict(sfondo=sfondo, numeri=numeri, vivo=vivo, ripresa=ripresa)[sys.argv[1]](*sys.argv[2:])
