"""parete <clip.mp4> ...: via bande e macchie di compressione dalla parete dietro. Persona, capelli e abiti non si toccano."""
import os, subprocess, sys
import cv2, numpy as np

for v in sys.argv[1:]:
    c = cv2.VideoCapture(v); f = []
    while True:
        ok, x = c.read()
        if not ok: break
        f.append(x)
    h, w = f[0].shape[:2]; r = np.random.default_rng(3).normal(0, 1.1, (h, w, 1)).astype(np.float32); prima = None; t = v + ".x.mp4"; q = []
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", "25", "-i", "-", "-i", v, "-map", "0:v", "-map", "1:a?", "-c:v", "libx264", "-crf", "10", "-pix_fmt", "yuv420p", "-c:a", "copy", t], stdin=subprocess.PIPE)
    for x in f:
        y = cv2.cvtColor(cv2.GaussianBlur(x, (0, 0), 1.5), cv2.COLOR_BGR2YCrCb).astype(np.int32); m = ((y[..., 0] > 148) & (np.abs(y[..., 1] - 130) < 11) & (np.abs(y[..., 2] - 124) < 12)).astype(np.uint8)
        n, l, s, _ = cv2.connectedComponentsWithStats(m); su = np.unique(l[:12]); m = np.isin(l, [i for i in su if i and s[i, 4] > 2000]).astype(np.uint8)   # solo la parete che arriva al bordo alto
        m = cv2.erode(cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))).astype(np.float32)
        a = cv2.resize(x.astype(np.float32) * m[..., None], (w // 4, h // 4), interpolation=cv2.INTER_AREA); b = cv2.resize(m, (w // 4, h // 4), interpolation=cv2.INTER_AREA)
        g = cv2.GaussianBlur(a, (0, 0), 38) / (cv2.GaussianBlur(b, (0, 0), 38)[..., None] + 1e-3); prima = g if prima is None else 0.85 * prima + 0.15 * g
        g = cv2.resize(prima, (w, h), interpolation=cv2.INTER_CUBIC); e = g.mean(2, keepdims=True); g = e + 0.45 * (g - e) + 0.55 * np.array([-5, 0, 3], np.float32) + r
        k = cv2.GaussianBlur(m, (0, 0), 3.5)[..., None]; q.append(float(m.mean())); p.stdin.write(np.clip(x * (1 - k) + g * k, 0, 255).astype(np.uint8).tobytes())
    p.stdin.close(); assert p.wait() == 0; os.replace(t, v); print("parete", v.rsplit("/", 1)[-1], "coperta", round(min(q), 2), round(max(q), 2), flush=True)
