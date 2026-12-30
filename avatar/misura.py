"""Controlli sulle versioni di una clip, scelta della migliore e ritaglio finale. Nel log solo numeri, mai immagini.
   python avatar/misura.py <versioni> <ingresso> <modelli> <uscita>     scrive avatar.mp4 e scelta.json; uscita 1 se nessuna versione passa
   python avatar/misura.py --prova                                    regole di scelta con numeri finti, senza modelli e senza librerie
   python avatar/misura.py --librerie <modelli>                       librerie e modelli veri si aprono e girano su immagini senza volto
Somiglianza: SFace (Apache 2.0) e YuNet (MIT) contro le impronte di riprese vere, che arrivano cifrate. Punti del volto: MediaPipe (Apache 2.0)."""
import json, os, subprocess as sp, sys
QUI = os.path.dirname(os.path.abspath(__file__)); LIM = json.load(open(os.path.join(QUI, 'limiti.json'))); SOG = json.load(open(os.path.join(QUI, 'soglie.json')))
VOLTI = 2.25   # lato del quadrato finale, in larghezze del volto: capelli e orecchie interi dentro il cerchio

def difetti(m, s=SOG):
    """Elenco dei motivi, vuoto se la versione passa. Una misura che manca boccia."""
    if m.get('volto_visto', 0) < s['volto_visto']: return ['volto non sempre visibile']
    k = []; b = m['battiti'] * 10 / max(1, m['secondi'])
    if m['somiglianza'] < s['somiglianza_media']: k.append('somiglianza %.2f' % m['somiglianza'])
    if m['somiglianza_minima'] < s['somiglianza_minima']: k.append('somiglianza minima %.2f' % m['somiglianza_minima'])
    if m['sorriso'] > s['sorriso_massimo']: k.append('sorriso %.2f' % m['sorriso'])
    if m['sopracciglia'] > s['sopracciglia_massimo']: k.append('sopracciglia %.2f' % m['sopracciglia'])
    if m['battiti'] < s['battiti_10s'][0] or b > s['battiti_10s'][1]: k.append('battiti %d' % m['battiti'])
    if abs(m['ritardo']) > s['ritardo_massimo']: k.append('labbra fuori di %d fotogrammi' % m['ritardo'])
    if m['bocca'] < s['bocca_minima']: k.append('bocca quasi ferma')
    if m['giunta'] > s['salto_giunta']: k.append('salto a una giunta')
    if m['luce_giunta'] > s['luce_giunta']: k.append('cambio di luce a una giunta')
    return k
def voto(m): return m['somiglianza'] + 0.5 * m['somiglianza_minima'] - 0.15 * m['sorriso'] - 0.1 * m['sopracciglia'] - 0.02 * abs(m['ritardo'])
def scegli(tutte):
    buone = [n for n in sorted(tutte) if not difetti(tutte[n])]
    return max(buone, key=lambda n: voto(tutte[n])) if buone else None

def leggi(f):
    import numpy as np
    j = json.loads(sp.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'json', f], capture_output=True, check=True).stdout)['streams'][0]; w, h = j['width'], j['height']
    b = sp.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.uint8).reshape(-1, h, w, 3)
def misura(f, volti, modelli, prima, n_utili):
    import cv2, numpy as np, mediapipe as mp
    from mediapipe.tasks import python as P
    from mediapipe.tasks.python import vision as V
    tutti = leggi(f); F = tutti[prima:prima + n_utili]; N, H, W = F.shape[:3]
    lm = V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=P.BaseOptions(model_asset_buffer=open(os.path.join(modelli, 'punti.task'), 'rb').read()), output_face_blendshapes=True))
    det = cv2.FaceDetectorYN.create(os.path.join(modelli, 'yunet.onnx'), '', (W, H), .6); rec = cv2.FaceRecognizerSF.create(os.path.join(modelli, 'sface.onnx'), '')
    pt, bs, visti = [], [], 0
    for x in F:
        r = lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(x, cv2.COLOR_BGR2RGB)))
        if r.face_landmarks: visti += 1; pt.append([[p.x * W, p.y * H] for p in r.face_landmarks[0]]); bs.append({c.category_name: c.score for c in r.face_blendshapes[0]})
        elif pt: pt.append(pt[-1]); bs.append(bs[-1])
    if not pt: return dict(volto_visto=0, secondi=N / 25), None
    pt = np.array(pt); N2 = len(pt); fw = np.hypot(*(pt[:, 454] - pt[:, 234]).T); ap = np.hypot(*(pt[:, 13] - pt[:, 14]).T) / fw
    vv = [np.float32(v).reshape(1, -1) for v in volti]; so = []
    for i in range(0, N, 5):
        det.setInputSize((W, H)); r = det.detect(F[i])[1]
        if r is not None: e = rec.feature(rec.alignCrop(F[i], r[0])).copy(); so.append(np.mean([rec.match(e, v, cv2.FaceRecognizerSF_FR_COSINE) for v in vv]))
    # ritardo: apertura della bocca contro volume della voce, fotogramma per fotogramma
    w = np.frombuffer(sp.run(['ffmpeg', '-nostdin', '-v', 'error', '-ss', str(prima / 25), '-i', f, '-af', 'highpass=f=250,lowpass=f=1200', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True).stdout, np.float32); n = min(N2, len(w) // 640)
    e = np.sqrt([np.mean(w[i * 640:(i + 1) * 640] ** 2) for i in range(n)]); piano = lambda x: x - np.convolve(np.pad(x, 12, 'edge'), np.ones(25) / 25, 'valid'); a1, b1 = piano(ap[:n]), piano(e / (e.max() + 1e-9))
    cc = {k: float(np.nan_to_num(np.corrcoef(a1[max(0, k):n + min(0, k)], b1[max(0, -k):n - max(0, k)])[0, 1])) for k in range(-6, 7)}; rit = max(cc, key=cc.get)
    bl = np.array([max(b['eyeBlinkLeft'], b['eyeBlinkRight']) for b in bs]); mu = np.array([(b['mouthSmileLeft'] + b['mouthSmileRight']) / 2 for b in bs]); so2 = np.array([b['browInnerUp'] for b in bs])
    # giunte fra i pezzi calcolati a parte: differenza fra fotogrammi vicini e luce del fondo, contro il resto della clip
    g = np.array([np.abs(tutti[i].astype(np.int16) - tutti[i - 1]).mean() for i in range(1, len(tutti))]); med = float(np.median(g)) + .3; luce = np.array([x[:H // 8].mean() for x in tutti]); gi = [i for i in range(81, len(tutti), 72) if prima < i < prima + N - 2]
    m = dict(volto_visto=round(visti / N, 3), secondi=round(N / 25, 2), somiglianza=round(float(np.mean(so)), 3) if so else 0, somiglianza_minima=round(float(min(so)), 3) if so else 0, sorriso=round(float(mu.max()), 2), sopracciglia=round(float(so2.max()), 2),
             battiti=int(((bl[1:] > .5) & (bl[:-1] <= .5)).sum()), ritardo=rit, sincronia=round(cc[rit], 2), bocca=round(float(np.percentile(ap, 95)), 3), giunta=round(max([g[i - 1] / med for i in gi], default=0), 2), luce_giunta=round(max([abs(luce[i:i + 3].mean() - luce[i - 3:i].mean()) for i in gi], default=0), 2))
    c = np.median(pt, 0); return m, (float(c[168][0]), float(c[168][1]), float(np.median(fw)))
def ritaglia(f, voce, dove, ritardo, prima, durata, uscita):
    """Quadrato attorno al volto, 512x512: la parte che andrà nel cerchio. Via il silenzio davanti; le labbra si riportano sulla voce spostando l'immagine."""
    import cv2, numpy as np
    F = leggi(f); cx, cy, fw = dove; H, W = F.shape[1:3]; L = min(fw * VOLTI, W, H); x = min(max(0, cx - L / 2), W - L); y = min(max(0, cy - L * .44), H - L); lato = LIM['lato']; fps = LIM['fps']; n = round(durata * fps)
    A = np.float32([[lato / L, 0, -x * lato / L], [0, lato / L, -y * lato / L]])
    p = sp.Popen(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{lato}x{lato}', '-r', str(fps), '-i', '-', '-ss', str(prima / fps), '-i', voce, '-map', '0:v', '-map', '1:a', '-t', str(n / fps), '-map_metadata', '-1', '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', uscita], stdin=sp.PIPE)
    for i in range(n): p.stdin.write(cv2.warpAffine(F[min(max(0, prima + ritardo + i), len(F) - 1)], A, (lato, lato), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).tobytes())
    p.stdin.close()
    if p.wait(): raise RuntimeError('ritaglio non riuscito')
def principale(versioni, ingresso, modelli, uscita):
    os.makedirs(uscita, exist_ok=True); clip = json.load(open(os.path.join(ingresso, 'clip.json'))); volti = json.load(open(os.path.join(ingresso, 'riferimenti.json')))['volti']; prima, n = LIM['fotogrammiPrima'], round(clip['durata'] * LIM['fps']); tutte, dove = {}, {}
    for v in ('v1', 'v2'):
        f = os.path.join(versioni, v + '.mp4')
        if not os.path.exists(f): continue
        tutte[v], dove[v] = misura(f, volti, modelli, prima, n); print(v, json.dumps(tutte[v]), '| ' + (', '.join(difetti(tutte[v])) or 'passa'), flush=True)
    s = scegli(tutte)
    if s: ritaglia(os.path.join(versioni, s + '.mp4'), os.path.join(ingresso, 'voce.wav'), dove[s], tutte[s]['ritardo'], prima, clip['durata'], os.path.join(uscita, 'avatar.mp4'))
    json.dump(dict(scelta=s, misure=tutte.get(s), motivi=[] if s else [v + ': ' + ', '.join(difetti(m)) for v, m in tutte.items()]), open(os.path.join(uscita, 'scelta.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print('scelta:', s or 'nessuna'); return 0 if s else 1
def prova():
    b = dict(volto_visto=1, secondi=8, somiglianza=.86, somiglianza_minima=.8, sorriso=.1, sopracciglia=.2, battiti=2, ritardo=-1, bocca=.08, giunta=1.2, luce_giunta=1)
    assert difetti(b) == []
    for k, v, t in [('somiglianza', .5, 'somiglianza'), ('somiglianza_minima', .3, 'minima'), ('sorriso', .95, 'sorriso'), ('sopracciglia', .9, 'sopracciglia'), ('battiti', 0, 'battiti'), ('battiti', 9, 'battiti'), ('ritardo', 5, 'labbra'), ('bocca', .005, 'ferma'), ('giunta', 6, 'giunta'), ('luce_giunta', 20, 'luce'), ('volto_visto', .5, 'visibile')]:
        d = difetti(dict(b, **{k: v})); assert len(d) == 1 and t in d[0], (k, d)
    assert difetti(dict(volto_visto=0, secondi=8)) == ['volto non sempre visibile']
    assert scegli({'v1': b, 'v2': dict(b, somiglianza=.9)}) == 'v2' and scegli({'v1': b, 'v2': dict(b, somiglianza=.9, sorriso=.95)}) == 'v1' and scegli({'v1': dict(b, sorriso=.95)}) is None and scegli({}) is None
    print('misura.py: prova ok')
def librerie(modelli):
    import tempfile, numpy as np
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'x.mp4'); sp.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=512x512:r=25:d=1', '-f', 'lavfi', '-i', 'sine=300:d=1', '-pix_fmt', 'yuv420p', f], check=True)
        m, dove = misura(f, [[0.1] * 128], modelli, 0, 25); assert m['volto_visto'] == 0 and dove is None and difetti(m), m
        ritaglia(f, f, (256, 256, 200), 0, 0, 1, os.path.join(d, 'y.mp4')); assert leggi(os.path.join(d, 'y.mp4')).shape[1:] == (512, 512, 3)
        import cv2; r = cv2.FaceRecognizerSF.create(os.path.join(modelli, 'sface.onnx'), ''); e = r.feature(np.zeros((112, 112, 3), np.uint8)); assert e.shape == (1, 128)
    print('misura.py: librerie e modelli veri ok')
if __name__ == '__main__' and sys.argv[1:2] == ['--librerie']: librerie(sys.argv[2])
elif __name__ == '__main__': sys.exit(prova() if sys.argv[1:] == ['--prova'] else principale(*sys.argv[1:5]))
