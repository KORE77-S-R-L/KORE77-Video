"""Controlli sulle versioni di una clip, scelta della migliore e ritaglio finale. Nel log solo numeri, mai immagini.
   python avatar/misura.py <versioni> <ingresso> <modelli> <uscita>     scrive avatar.mp4 e scelta.json; uscita 1 se nessuna versione passa:
                                                                       avatar.mp4 è allora la meno lontana, da guardare e mai da usare
   python avatar/misura.py --prova                                    regole di scelta con numeri finti, senza modelli e senza librerie
   python avatar/misura.py --librerie <modelli>                       librerie e modelli veri si aprono e girano su immagini senza volto
Somiglianza: SFace (Apache 2.0) e YuNet (MIT) contro le impronte di riprese vere, che arrivano cifrate. Punti del volto: MediaPipe (Apache 2.0).
Labbra a tempo: labbra.py. Sorriso e sopracciglia: media su 0,6 secondi, perché una i o una e tirano gli angoli della bocca per un attimo senza essere un sorriso."""
import json, os, subprocess as sp, sys
QUI = os.path.dirname(os.path.abspath(__file__)); LIM = json.load(open(os.path.join(QUI, 'limiti.json'))); SOG = json.load(open(os.path.join(QUI, 'soglie.json')))
VOLTI = 2.25   # lato del quadrato finale, in larghezze del volto: capelli e orecchie interi dentro il cerchio

def difetti(m, s=SOG):
    """Elenco dei motivi, vuoto se la versione passa. Una misura che manca boccia."""
    if m.get('volto_visto', 0) < s['volto_visto']: return ['volto non sempre visibile']
    k = []; b = m['battiti'] * 10 / max(1, m['secondi'])
    if m['somiglianza'] < s['somiglianza_media']: k.append('somiglianza %.2f' % m['somiglianza'])
    if m['somiglianza_minima'] < s['somiglianza_minima']: k.append('somiglianza minima %.2f' % m['somiglianza_minima'])
    if m['sorriso'] > s['sorriso_tenuto']: k.append('sorriso %.2f' % m['sorriso'])
    if m['sopracciglia'] > s['sopracciglia_tenute']: k.append('sopracciglia %.2f' % m['sopracciglia'])
    if m['battiti'] < s['battiti_10s'][0] or (b > s['battiti_10s'][1] and m['battiti'] > 6):   # su 5 secondi 5 battiti sono normali: il ritmo da solo bocciava clip approvate
        k.append('battiti %d' % m['battiti'])
    if not sicuro(m, s): k.append('labbra non verificabili sulla voce')
    elif abs(m['ritardo']) > s['ritardo_massimo']: k.append('labbra fuori di %d fotogrammi' % m['ritardo'])
    if m['bocca'] < s['bocca_minima']: k.append('bocca quasi ferma')
    if m['giunta'] > s['salto_giunta']: k.append('salto a una giunta')
    if m['luce_giunta'] > s['luce_giunta']: k.append('cambio di luce a una giunta')
    return k
def sicuro(m, s=SOG): return m['sincronia'] >= s['sincronia_minima'] and m['distacco'] >= s['distacco_minimo']   # solo allora il ritardo vuol dire qualcosa
def voto(m): return m['somiglianza'] + 0.5 * m['somiglianza_minima'] - 0.15 * m['sorriso'] - 0.1 * m['sopracciglia'] - 0.02 * abs(m['ritardo'])
def scegli(tutte):
    buone = [n for n in sorted(tutte) if not difetti(tutte[n])]
    return max(buone, key=lambda n: voto(tutte[n])) if buone else None
def meno_lontana(tutte):
    """Fra le bocciate quella con meno motivi: solo da guardare."""
    v = [n for n in sorted(tutte) if tutte[n].get('somiglianza')]; return min(v, key=lambda n: (tutte[n]['volto_visto'] < SOG['volto_visto'], len(difetti(tutte[n])), -voto(tutte[n]))) if v else None

def leggi(f):
    import numpy as np
    j = json.loads(sp.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'json', f], capture_output=True, check=True).stdout)['streams'][0]; w, h = j['width'], j['height']
    b = sp.run(['ffmpeg', '-nostdin', '-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(b, np.uint8).reshape(-1, h, w, 3)
def ascolta(f, da):
    import numpy as np
    return np.frombuffer(sp.run(['ffmpeg', '-nostdin', '-v', 'error', '-ss', str(da), '-i', f, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32)
def punti(F, modelli):
    """Punti del volto in pixel, espressioni e quanti fotogrammi hanno un volto; dove manca vale il fotogramma prima."""
    import cv2, numpy as np, mediapipe as mp
    from mediapipe.tasks import python as P
    from mediapipe.tasks.python import vision as V
    lm = V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=P.BaseOptions(model_asset_buffer=open(os.path.join(modelli, 'punti.task'), 'rb').read()), output_face_blendshapes=True))
    H, W = F.shape[1:3]; pt, bs, visti, vuoti = [], [], 0, 0
    for x in F:
        r = lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(x, cv2.COLOR_BGR2RGB)))
        if r.face_landmarks: visti += 1; pt.append([[p.x * W, p.y * H] for p in r.face_landmarks[0]]); bs.append({c.category_name: c.score for c in r.face_blendshapes[0]})
        elif pt: pt.append(pt[-1]); bs.append(bs[-1])
        else: vuoti += 1
    return (np.array(pt[:1] * vuoti + pt) if pt else None), bs[:1] * vuoti + bs, visti   # sempre un valore per fotogramma, se no la voce scivola
def misura(f, volti, labbra, modelli, prima, n_utili):
    import cv2, numpy as np, labbra as LB
    tutti = leggi(f); F = tutti[prima:prima + n_utili]; N, H, W = F.shape[:3]; pt, bs, visti = punti(F, modelli)
    if pt is None: return dict(volto_visto=0, secondi=N / 25), None
    det = cv2.FaceDetectorYN.create(os.path.join(modelli, 'yunet.onnx'), '', (W, H), .6); rec = cv2.FaceRecognizerSF.create(os.path.join(modelli, 'sface.onnx'), '')
    fw = np.hypot(*(pt[:, 454] - pt[:, 234]).T); ap = np.hypot(*(pt[:, 13] - pt[:, 14]).T) / fw
    vv = [np.float32(v).reshape(1, -1) for v in volti]; so = []
    for i in range(0, N, 5):
        det.setInputSize((W, H)); r = det.detect(F[i])[1]
        if r is not None: e = rec.feature(rec.alignCrop(F[i], r[0])).copy(); so.append(np.mean([rec.match(e, v, cv2.FaceRecognizerSF_FR_COSINE) for v in vv]))
    la = LB.confronta(LB.bocca(pt, bs), LB.suono(ascolta(f, prima / 25)[:len(pt) * 640]), labbra); tenuto = lambda x: float(np.convolve(x, np.ones(15) / 15, 'valid').max()) if len(x) >= 15 else float(x.max())
    bl = np.array([max(b['eyeBlinkLeft'], b['eyeBlinkRight']) for b in bs]); mu = np.array([(b['mouthSmileLeft'] + b['mouthSmileRight']) / 2 for b in bs]); so2 = np.array([b['browInnerUp'] for b in bs])
    # giunte fra i pezzi calcolati a parte: differenza fra fotogrammi vicini e luce del fondo, contro il resto della clip
    g = np.array([np.abs(tutti[i].astype(np.int16) - tutti[i - 1]).mean() for i in range(1, len(tutti))]); med = float(np.median(g)) + .3; luce = np.array([x[:H // 8].mean() for x in tutti]); gi = [i for i in range(81, len(tutti), 72) if prima < i < prima + N - 2]
    m = dict(volto_visto=round(visti / N, 3), secondi=round(N / 25, 2), somiglianza=round(float(np.mean(so)), 3) if so else 0, somiglianza_minima=round(float(min(so)), 3) if so else 0, sorriso=round(tenuto(mu), 2), sopracciglia=round(tenuto(so2), 2), sorriso_picco=round(float(mu.max()), 2), sopracciglia_picco=round(float(so2.max()), 2),
             battiti=int(((bl[1:] > .5) & (bl[:-1] <= .5)).sum()), **la, bocca=round(float(np.percentile(ap, 95)), 3), giunta=round(max([g[i - 1] / med for i in gi], default=0), 2), luce_giunta=round(max([abs(luce[i:i + 3].mean() - luce[i - 3:i].mean()) for i in gi], default=0), 2))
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
    os.makedirs(uscita, exist_ok=True); clip = json.load(open(os.path.join(ingresso, 'clip.json'))); rif = json.load(open(os.path.join(ingresso, 'riferimenti.json'))); prima, n = LIM['fotogrammiPrima'], round(clip['durata'] * LIM['fps']); tutte, dove = {}, {}
    for v in ('v1', 'v2'):
        f = os.path.join(versioni, v + '.mp4')
        if not os.path.exists(f): continue
        tutte[v], dove[v] = misura(f, rif['volti'], rif['labbra'], modelli, prima, n); print(v, json.dumps(tutte[v]), '| ' + (', '.join(difetti(tutte[v])) or 'passa'), flush=True)
    s = scegli(tutte); g = s or meno_lontana(tutte)
    if g: ritaglia(os.path.join(versioni, g + '.mp4'), os.path.join(ingresso, 'voce.wav'), dove[g], tutte[g]['ritardo'] if s else 0, prima,   # una bocciata si vede com'è uscita
                   clip['durata'], os.path.join(uscita, 'avatar.mp4'))
    json.dump(dict(scelta=s, bocciata=None if s else g, misure=tutte.get(g), motivi=[] if s else [v + ': ' + ', '.join(difetti(m)) for v, m in tutte.items()]), open(os.path.join(uscita, 'scelta.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print('scelta:', s or 'nessuna' + (', da guardare ' + g if g else '')); return 0 if s else 1
def prova():
    b = dict(volto_visto=1, secondi=8, somiglianza=.86, somiglianza_minima=.8, sorriso=.1, sopracciglia=.2, battiti=2, ritardo=-1, sincronia=.35, distacco=.2, bocca=.08, giunta=1.2, luce_giunta=1)
    assert difetti(b) == []
    for k, v, t in [('somiglianza', .5, 'somiglianza'), ('somiglianza_minima', .3, 'minima'), ('sorriso', .95, 'sorriso'), ('sopracciglia', .9, 'sopracciglia'), ('battiti', 0, 'battiti'), ('battiti', 9, 'battiti'), ('ritardo', 5, 'labbra fuori'), ('sincronia', .1, 'non verificabili'), ('distacco', .01, 'non verificabili'), ('bocca', .005, 'ferma'), ('giunta', 6, 'giunta'), ('luce_giunta', 20, 'luce'), ('volto_visto', .5, 'visibile')]:
        d = difetti(dict(b, **{k: v})); assert len(d) == 1 and t in d[0], (k, d)
    assert difetti(dict(volto_visto=0, secondi=8)) == ['volto non sempre visibile']
    assert scegli({'v1': b, 'v2': dict(b, somiglianza=.9)}) == 'v2' and scegli({'v1': b, 'v2': dict(b, somiglianza=.9, sorriso=.95)}) == 'v1' and scegli({'v1': dict(b, sorriso=.95)}) is None and scegli({}) is None
    assert [x[:6] for x in difetti(dict(b, ritardo=6, distacco=.01))] == ['labbra'], 'un ritardo non sicuro non si dichiara'
    k = dict(b, sorriso=.95); assert meno_lontana({'v1': dict(k, ritardo=9), 'v2': k}) == 'v2' and meno_lontana({'v1': dict(volto_visto=0, secondi=8)}) is None and meno_lontana({}) is None
    # approvate da Dino il 30/12 (c1b, f1b, f3b) e il sorriso tenuto che si vedeva (c1): solo numeri
    for so, sp2, ba, se, no in ((.42, .46, 5, 5.3, 0), (.42, .46, 7, 5.3, 1), (.74, .42, 4, 8.4, 0), (.42, .46, 8, 9.88, 0), (.44, .33, 7, 9.88, 0), (.93, .20, 4, 8.4, 1)): assert len(difetti(dict(b, sorriso=so, sopracciglia=sp2, battiti=ba, secondi=se))) == no, so
    print('misura.py: prova ok')
def librerie(modelli):
    import tempfile, numpy as np, labbra as LB
    # labbra a tempo, spostate e di un'altra voce, con una bocca finta che segue il suono
    r = np.random.default_rng(7); K = lambda n: np.convolve(r.normal(size=n), np.ones(3) / 3, 'same'); a = [K(225) for _ in range(9)]; T = np.arange(225 * 640) / 16000
    su = [LB.suono((sum(np.sin(2 * np.pi * h * T) * np.exp(np.repeat(x, 640) * q) for h, q in ((400, 2), (1500, -2))) * .1).astype(np.float32)) for x in a]; bo = [np.stack([LB.piano(x + .5 * K(225)) for _ in range(4)], 1) for x in a]; L = LB.impara(list(zip(bo[:8], su[:8]))); assert LB.valido(json.loads(json.dumps(L))) and not LB.valido({}) and not LB.valido(None)
    x = LB.confronta(bo[8], su[8], L); assert x['ritardo'] == 0 and sicuro(x), x
    for d in (-6, 5): x = LB.confronta(np.roll(bo[8], d, 0), su[8], L); assert abs(x['ritardo'] - d) <= 1 and sicuro(x), (d, x)
    assert not sicuro(LB.confronta(bo[3], su[8], L)) and not sicuro(LB.confronta(bo[8][:40], su[8][:40], L)) and not sicuro(LB.confronta(bo[8] * 0, su[8], L))
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'x.mp4'); sp.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=512x512:r=25:d=1', '-f', 'lavfi', '-i', 'sine=300:d=1', '-pix_fmt', 'yuv420p', f], check=True)
        m, dove = misura(f, [[0.1] * 128], L, modelli, 0, 25); assert m['volto_visto'] == 0 and dove is None and difetti(m), m
        ritaglia(f, f, (256, 256, 200), 0, 0, 1, os.path.join(d, 'y.mp4')); assert leggi(os.path.join(d, 'y.mp4')).shape[1:] == (512, 512, 3)
        import cv2; r = cv2.FaceRecognizerSF.create(os.path.join(modelli, 'sface.onnx'), ''); e = r.feature(np.zeros((112, 112, 3), np.uint8)); assert e.shape == (1, 128)
    print('misura.py: librerie e modelli veri ok')
if __name__ == '__main__' and sys.argv[1:2] == ['--librerie']: librerie(sys.argv[2])
elif __name__ == '__main__': sys.exit(prova() if sys.argv[1:] == ['--prova'] else principale(*sys.argv[1:5]))
