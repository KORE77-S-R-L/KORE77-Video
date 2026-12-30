"""catalogo: le schede prodotto arrivano alla rinfusa e riempiono la parete, poi si scambiano di posto e si ordinano per tipo; una luce le percorre. Camera: arretra e gira piano."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 195; set_studio(1.05); random.seed(5); NC, NR = 6, 3; PX, PZ = 1.86, 1.94; ZC = 3.15; TIPI = ('borsa', 'maglia', 'flacone'); FON = [mat('fondo_' + k, c, Roughness=0.55) for k, c in (('borsa', '24457F'), ('maglia', 'C9A050'), ('flacone', '6F86B8'))]; OGG = [AVORIO, mat('blu_prod', '14244A', Roughness=0.4), AVORIO]
def cella(i): return ((i % NC) - (NC - 1) / 2) * PX, ZC + (1 - i // NC) * PZ
lastra('parete', [tondo(NC * PX + 0.5, NR * PZ + 0.5, 0.2, 0, ZC)], 0.24, LACCA, 0.04, None, (0, 0.30, 0)); lastra('bordo', [tondo(NC * PX + 0.62, NR * PZ + 0.62, 0.26, 0, ZC), tondo(NC * PX + 0.46, NR * PZ + 0.46, 0.18, 0, ZC)], 0.10, ORO_V, 0.02, None, (0, 0.16, 0))
for i in range(NC * NR): x, z = cella(i); lastra('sede', [tondo(1.68, 1.76, 0.09, x, z), tondo(1.63, 1.71, 0.075, x, z)], 0.02, ORO, 0.005, None, (0, 0.18, 0))
arrivo = list(range(18)); random.shuffle(arrivo); CAR = []
for i in range(18):                                 # i = posto finale: una riga per tipo
    k = i // NC; p = vuoto('scheda', None); lastra('corpo', [tondo(1.60, 1.68, 0.07)], 0.08, AVORIO, 0.015, p); lastra('foto', [tondo(1.44, 1.10, 0.05, 0, 0.21)], 0.03, FON[k], 0.006, p, (0, -0.045, 0)); s = 0.86 + 0.05 * (i % 3)
    lastra('prodotto', [[(a * s, b * s) for a, b in q] for q in sagoma(TIPI[k])], 0.06, OGG[k], 0.012, p, (0, -0.075, 0.21)); quadri([(-0.72 + w / 2, y, w, h) for w, y, h in ((0.86 - 0.07 * (i % 3), -0.47, 0.075), (0.52 + 0.06 * (i % 4), -0.62, 0.06))], BLU, p, (0, -0.0415, 0)); cubo('tasto', 0.34, 0.03, 0.17, ORO_V, 0.02, p, (0.53, -0.045, -0.56), seg=3)
    j = arrivo[i]; CAR.append((p, j, -0.45 + 0.14 * ((j * 7) % 18), random.uniform(-13, 13), random.uniform(-0.13, 0.13), random.uniform(-0.1, 0.1), random.uniform(-1, 1)))
LS = luce('passata', (0, -1.6, ZC), (0, 0.2, ZC), 0.25, 6.0, 0, 'FFE2A8'); LS.visible_camera = LS.visible_glossy = False
for f in range(-1, N + 2):
    t = f / FPS
    for i, (p, j, t0, a, dx, dz, r) in enumerate(CAR):
        xa, za = cella(j); xb, zb = cella(i); q = dolce((t - t0) / 1.05); s0 = 3.15 + 0.10 * (i % NC); m = dolce((t - s0) / 0.95); arco = math.sin(math.pi * m); xi, zi = xa + dx + 5.0 * r, za + dz - 5.4
        K(p, f, ((xi + (xa + dx - xi) * q) * (1 - m) + xb * m, -5.2 * (1 - q) ** 1.5 + 0.10 - 0.08 * (1 - m) - arco * (0.35 + 0.09 * (i % 7)), (zi + (za + dz - zi) * q) * (1 - m) + zb * m), (rad(50 * (1 - q)), rad((a + 90 * r * (1 - q)) * (1 - m)), rad(40 * r * (1 - q) + 9 * arco * (1 if xb > xa else -1))))
    v = (t - 4.95) / 1.5; LS.location.x = -6.5 + 13 * lim(v); LS.keyframe_insert('location', frame=f); luce_viva(LS, f, 150 * math.sin(math.pi * lim(v)))
def vista(t): d = avanza(t, 7); e = dolce(t / 4.5); return (0, 0, ZC - 0.02), 12.2 + 2.5 * e - 0.5 * dolce((t - 4.6) / 3), 20 - 31 * d, 3 + 2 * d, 0.5, (0, -0.2, ZC)
camera(N, vista); resa('catalogo', N)
