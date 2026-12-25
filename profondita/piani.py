"""Da una foto a due piani con profondita (prova del 2026-12-25).

Profondita: Depth Anything V2 Small (codice e pesi Apache 2.0), revisione fissa. Il modello lascia i contorni morbidi: si rendono
netti, poi la foto si divide in due piani. Davanti: la foto intera, trasparente sulla frangia dei contorni. Dietro: vicino ai
contorni il primo piano e tolto e lo sfondo ricostruito, cosi quando la camera si sposta non si vedono buchi ne stiramenti.
Uso: python piani.py foto.jpg cartella_uscita
"""
import json, sys, time
import cv2, numpy as np, torch
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForDepthEstimation

MODELLO, REV = 'depth-anything/Depth-Anything-V2-Small-hf', '5426e4f0f36572d16453bbda7a8389317b1bef99'
LATO = 1400        # lato lungo dei piani, px
SOGLIA = 0.055     # salto di profondita (0-1) che conta come contorno
BANDA = 34         # px di sfondo da ricostruire dietro il primo piano
FRANGIA = 3        # px di sfondo sporcati dal primo piano

src, out = sys.argv[1], sys.argv[2]
t0 = time.time()
img = Image.open(src).convert('RGB')
s = LATO / max(img.size)
img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
rgb = np.array(img)
H, W = rgb.shape[:2]

torch.manual_seed(0)
proc = AutoImageProcessor.from_pretrained(MODELLO, revision=REV)
mod = AutoModelForDepthEstimation.from_pretrained(MODELLO, revision=REV, use_safetensors=True).eval()


def stima(a):
    # lato corto a 770 (multiplo di 14): contorni piu precisi dei 518 di base
    x = proc(images=Image.fromarray(a), return_tensors='pt', size={'height': 770, 'width': 770})
    with torch.no_grad():
        d = mod(**x).predicted_depth[0].float().numpy()
    return cv2.resize(d, (W, H), interpolation=cv2.INTER_CUBIC)


d = (stima(rgb) + stima(rgb[:, ::-1].copy())[:, ::-1]) / 2   # media con la foto specchiata: meno rumore
a, b = np.percentile(d, [0.5, 99.5])
d = np.clip((d - a) / (b - a), 0, 1).astype(np.float32)      # 1 = vicino


def guidato(I, p, r, eps):
    m = lambda x: cv2.blur(x, (2 * r + 1, 2 * r + 1))
    mi, mp = m(I), m(p)
    k = (m(I * p) - mi * mp) / (m(I * I) - mi * mi + eps)
    return m(k) * I + m(mp - k * mi)


gri = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
d = np.clip(guidato(gri, d, 6, 1e-4), 0, 1)
k = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * n + 1, 2 * n + 1))
for n in (6, 4, 3):    # contorni netti: ogni pixel vicino a un salto va con il lato piu simile
    hi, lo = cv2.dilate(d, k(n)), cv2.erode(d, k(n))
    d = np.where(hi - lo > SOGLIA, np.where(hi - d < d - lo, hi, lo), d)
d = cv2.medianBlur(d.astype(np.float32), 5)

lontano = cv2.erode(d, k(BANDA))
davanti = (d - lontano) > SOGLIA                                        # primo piano entro BANDA da un contorno
frangia = (cv2.dilate(d, k(FRANGIA)) - d) > SOGLIA                      # sfondo sporcato
buco = cv2.dilate((davanti | frangia).astype(np.uint8), k(2))

# davanti: trasparente sulla frangia, con un bordo morbido di poco piu di un pixel
alfa = cv2.GaussianBlur(1 - frangia.astype(np.float32), (0, 0), 1.0)
alfa = np.clip((alfa - 0.35) / 0.65, 0, 1)
# dietro: colore e profondita dello sfondo portati sotto il primo piano, dal bordo verso l interno
col = cv2.inpaint(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), buco, 7, cv2.INPAINT_TELEA)
dd = d.copy()
m = buco > 0
dd[m] = lontano[m]
liscia = cv2.GaussianBlur(dd, (0, 0), 6)
dd[m] = np.minimum(liscia, d)[m]
serve = cv2.dilate(buco, k(3))

cv2.imwrite(f'{out}/davanti.png', np.dstack([cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR), (alfa * 255).round().astype(np.uint8)]))
cv2.imwrite(f'{out}/dietro.png', np.dstack([col, serve * 255]))
cv2.imwrite(f'{out}/foto.png', cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))
cv2.imwrite(f'{out}/profondita.png', (d * 255).astype(np.uint8))
d.astype('<f4').tofile(f'{out}/d1.bin')
dd.astype('<f4').tofile(f'{out}/d0.bin')
json.dump({'w': W, 'h': H, 'contorni': round(float(m.mean()), 4), 'secondi': round(time.time() - t0, 1)}, open(f'{out}/piani.json', 'w'))
print('PIANI', open(f'{out}/piani.json').read())
