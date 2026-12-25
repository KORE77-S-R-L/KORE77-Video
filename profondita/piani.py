"""Da una foto a due piani con profondita (prova del 2026-12-25).

Profondita: Depth Anything V2 Small (codice e pesi Apache 2.0), revisione fissa. Il modello lascia i contorni morbidi: si rendono
netti, poi la foto si divide in due piani. Dietro: la foto intera, con lo sfondo ricostruito dove vicino a un contorno c e il primo
piano. Davanti: solo la fascia del primo piano lungo i contorni, con un bordo morbido; oltre il bordo la sua profondita continua per
qualche pixel trasparente, cosi il salto tra vicino e lontano non si vede mai (niente denti ne stiramenti).
Uso: python piani.py foto.jpg cartella_uscita [soglia] [mossa della camera in JSON]
"""
import json, sys, time
import cv2, numpy as np, torch
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForDepthEstimation

MODELLO, REV = 'depth-anything/Depth-Anything-V2-Small-hf', '5426e4f0f36572d16453bbda7a8389317b1bef99'
LATO = 1400        # lato lungo dei piani, px
SOGLIA = float(sys.argv[3]) if len(sys.argv) > 3 else 0.14     # salto di profondita (0-1) che conta come contorno
BANDA = 44         # px di sfondo da ricostruire dietro il primo piano
MARGINE = 0.06     # foto specchiata oltre i lati: la camera che si sposta non scopre mai il vuoto
MOSSA = json.loads(sys.argv[4]) if len(sys.argv) > 4 else {'x': 0.02, 'y': -0.01, 'z': 0.11}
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
d = d.astype(np.float32)
for _ in range(5):
    d = cv2.medianBlur(d, 5)
# frammenti isolati (riflessi del metallo, buchi tra le pinze): tornano alla profondita di chi li circonda
for segno in (1, -1):
    largo = cv2.morphologyEx(d, cv2.MORPH_OPEN if segno > 0 else cv2.MORPH_CLOSE, k(9))
    n, et, st, _ = cv2.connectedComponentsWithStats((segno * (d - largo) > SOGLIA / 2).astype(np.uint8))
    via = np.isin(et, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] < 700])
    d[via] = largo[via]
# strappi corti (un contorno che nasce e muore in mezzo a una trave): si ricuciono, la profondita li passa in modo graduale
for _ in range(2):
    n, et, st, _c = cv2.connectedComponentsWithStats(((cv2.dilate(d, k(FRANGIA)) - d) > SOGLIA).astype(np.uint8), connectivity=8)
    corti = np.isin(et, [i for i in range(1, n) if max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) < 60])
    peso = cv2.GaussianBlur(cv2.dilate(corti.astype(np.uint8), k(12)).astype(np.float32), (0, 0), 4)
    d = (d * (1 - peso) + cv2.GaussianBlur(d, (0, 0), 9) * peso).astype(np.float32)
print('RICUCITI', int(corti.sum()))
# oggetti lisci: contorni senza onde e profondita uniforme lungo un montante o una trave, i salti veri restano
d = cv2.medianBlur((d * 255).round().astype(np.uint8), 13).astype(np.float32) / 255
for _ in range(2):
    d = cv2.bilateralFilter(d, 31, 0.05, 11)

mg = round(LATO * MARGINE)
rgb0 = rgb
rgb = cv2.copyMakeBorder(rgb, mg, mg, mg, mg, cv2.BORDER_REFLECT_101)
d = cv2.copyMakeBorder(d, mg, mg, mg, mg, cv2.BORDER_REFLECT_101)
gri = cv2.copyMakeBorder(gri, mg, mg, mg, mg, cv2.BORDER_REFLECT_101)

lontano = cv2.erode(d, k(BANDA))
davanti = (d - lontano) > SOGLIA                                        # primo piano entro BANDA da un contorno

# davanti: profondita del primo piano prolungata di EST px oltre il contorno; l opacita scende da 1 a 0 nei primi 4 px, il salto e oltre
EST = 8
d1 = cv2.dilate(d, k(EST))
oltre = (d1 - d) > SOGLIA
d1 = np.where(oltre, d1, d).astype(np.float32)
largo = cv2.dilate(davanti.astype(np.uint8), k(12)) > 0                 # sempre 12 px oltre il buco: li i due piani coincidono, nessuna fessura
alfa = (largo & ~oltre).astype(np.float32)
for r, a in ((4, 0.12), (3, 0.35), (2, 0.62), (1, 0.86)):
    alfa[oltre & ((cv2.dilate(d, k(r)) - d) > SOGLIA)] = a
salto = (cv2.dilate(d1, k(2)) - cv2.erode(d1, k(2))) > SOGLIA
alfa[salto] = 0
alfa = np.where(salto, 0, cv2.GaussianBlur(alfa, (0, 0), 0.7))
alfa[alfa < 0.04] = 0
usa = cv2.dilate((alfa > 0).astype(np.uint8), k(2))
# dietro: si ricostruisce solo dove il piano davanti copre, altrove resta la foto
buco = ((alfa > 0) & (davanti | oltre)).astype(np.uint8)
I = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
col = cv2.inpaint(I, buco, 9, cv2.INPAINT_TELEA)
# dietro il primo piano si prolunga solo lo sfondo del lato che la camera scoprira: mescolando i due lati, da dietro un montante
# spuntava la scatola che sta dall altra parte. Verso: opposto a quello in cui il primo piano si sposta rispetto allo sfondo
HH, WW = d.shape
yy, xx = np.mgrid[0:HH, 0:WW].astype(np.float32)
f = H / 2 / np.tan(np.radians(18))
vx = -MOSSA['x'] * f + MOSSA['z'] * (xx - WW / 2)
vy = MOSSA['y'] * f + MOSSA['z'] * (yy - HH / 2)
nv = np.sqrt(vx * vx + vy * vy) + 1e-6
rx, ry = -vx / nv, -vy / nv
dentro = (buco > 0) & ~oltre
trova = np.zeros((HH, WW), bool)
lato = col.copy()
for passo in range(1, 2 * BANDA + 20):
    px = np.clip((xx + rx * passo).round().astype(int), 0, WW - 1)
    py = np.clip((yy + ry * passo).round().astype(int), 0, HH - 1)
    ora = dentro & ~trova & (buco[py, px] == 0)
    if ora.any():
        qx = np.clip((xx + rx * (passo + 2)).round().astype(int), 0, WW - 1)
        qy = np.clip((yy + ry * (passo + 2)).round().astype(int), 0, HH - 1)
        buono = ora & (np.abs(d[qy, qx] - lontano) < SOGLIA)            # solo se li c e davvero lo sfondo, non un altro oggetto vicino
        lato[buono] = I[qy[buono], qx[buono]]
        trova |= ora
# striscia sfumata appena fuori dal contorno: il colore dello sfondo pulito piu vicino, senza mescolare gli oggetti attorno
_, et = cv2.distanceTransformWithLabels(buco, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
liberi = buco == 0
tav = np.zeros((int(et.max()) + 1, 3), np.uint8)
tav[et[liberi]] = I[liberi]
orlo = (buco > 0) & oltre
col[orlo] = tav[et[orlo]]
morb = cv2.GaussianBlur(lato, (0, 0), 1.6)
col[dentro] = morb[dentro]
m = buco > 0
dd = np.where(m, lontano, d).astype(np.float32)
dd[m] = np.minimum(cv2.GaussianBlur(dd, (0, 0), 5), d)[m]
# colore del piano davanti: quello che, sopra lo sfondo ricostruito, torna a dare esattamente la foto (a camera ferma nessun alone)
a3 = np.maximum(alfa, 0.04)[..., None]
F = np.where(alfa[..., None] > 0, (I.astype(np.float32) - (1 - a3) * col.astype(np.float32)) / a3, I)
# mai un colore che attorno non esiste (puntini neri o bianchi quando il piano si sposta)
F = np.clip(F, cv2.erode(I, k(4)).astype(np.float32) - 6, cv2.dilate(I, k(4)).astype(np.float32) + 6)
F = np.clip(F, 0, 255).round().astype(np.uint8)

cv2.imwrite(f'{out}/davanti.png', np.dstack([F, (alfa * 255).round().astype(np.uint8)]))
cv2.imwrite(f'{out}/dietro.png', col)
cv2.imwrite(f'{out}/foto.png', cv2.cvtColor(rgb0, cv2.COLOR_RGB2BGR))
cv2.imwrite(f'{out}/profondita.png', (d * 255).astype(np.uint8))
d1.astype('<f4').tofile(f'{out}/d1.bin')
dd.astype('<f4').tofile(f'{out}/d0.bin')
usa.astype(np.uint8).tofile(f'{out}/usa.bin')
json.dump({'w': W, 'h': H, 'mg': mg, 'perno': round(float(np.median(d)), 4), 'contorni': round(float(m.mean()), 4), 'secondi': round(time.time() - t0, 1)}, open(f'{out}/piani.json', 'w'))
print('PIANI', open(f'{out}/piani.json').read())
