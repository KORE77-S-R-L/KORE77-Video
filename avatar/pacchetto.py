"""Prepara un aspetto per avatar.yml, sul PC e una volta sola per aspetto. Da qui non esce niente in rete.
   python avatar/pacchetto.py <foto 512x512.png> <testo.txt> <cartella con foto vere.jpg> <modelli> <uscita.tar>
Poi si cifra con la chiave pubblica della consegna:  node lungo/prendi-estratti.js cifra <uscita.tar> aspetto <chiave.pem> <uscita.ke1>
Dentro il tar: foto.png, testo.txt e riferimenti.json (impronte SFace delle foto vere: solo numeri, ma riservati come il volto)."""
import glob, io, json, os, sys, tarfile
import cv2
foto, testo, vere, modelli, uscita = sys.argv[1:6]
im = cv2.imread(foto); assert im is not None and im.shape[:2] == (512, 512), 'il fotogramma deve essere 512x512'
det = cv2.FaceDetectorYN.create(os.path.join(modelli, 'yunet.onnx'), '', (320, 320), .6); rec = cv2.FaceRecognizerSF.create(os.path.join(modelli, 'sface.onnx'), ''); volti = []
for f in sorted(glob.glob(os.path.join(vere, '*.jpg'))):
    x = cv2.imread(f); s = 640 / max(x.shape[:2]); x = cv2.resize(x, None, fx=s, fy=s); det.setInputSize(x.shape[1::-1]); r = det.detect(x)[1]
    if r is not None: volti.append([round(float(v), 5) for v in rec.feature(rec.alignCrop(x, r[0]))[0]])
assert len(volti) >= 4, 'servono almeno 4 foto vere con il volto visibile'; volti = volti[::max(1, len(volti) // 12)][:12]
with tarfile.open(uscita, 'w', format=tarfile.USTAR_FORMAT) as t:
    for n, b in (('foto.png', open(foto, 'rb').read()), ('testo.txt', open(testo, 'rb').read()), ('riferimenti.json', json.dumps(dict(volti=volti)).encode())): i = tarfile.TarInfo(n); i.size = len(b); t.addfile(i, io.BytesIO(b))
print('aspetto pronto,', len(volti), 'impronte')
