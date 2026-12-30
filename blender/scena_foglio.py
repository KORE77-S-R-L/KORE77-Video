"""foglio: fogli di calcolo in tante versioni cadono uno sull altro in disordine; una scheda sola scende, li raccoglie e si alza verso chi guarda. Camera: dall alto, scende davanti alla scheda."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 210; set_studio(1.05); bpy.data.objects['chiave'].visible_glossy = False; random.seed(11); ZT = 0.34; W, H = 3.0, 2.15; LINEA = mat('linea', 'B7AD97', Roughness=0.7); CELLA = mat('cella', '1C2A4A', Roughness=0.6); TES = [mat('testata', c, Roughness=0.5) for c in ('2C4E8C', '3E6B8F', '54648C')]; ERR = mat('err', 'D9584A', Roughness=0.5); GIA = mat('gia', 'E3BC63', Roughness=0.5)
lastra('tavolo', [tondo(7.4, 4.6, 0.5)], 0.30, LACCA, 0.05, None, (0, 0, ZT - 0.15), (0, 0, 0)); lastra('filo', [tondo(7.44, 4.64, 0.52)], 0.03, ORO_L, 0.01, None, (0, 0, ZT - 0.09), (0, 0, 0)); FO = []; Z = (0, 0, 0)
for i in range(9):
    p = vuoto('foglio', None); lastra('carta', [tondo(W, H, 0.03)], 0.022, AVORIO, 0.004, p, (0, 0, 0), Z); quadri([(0, H / 2 - 0.19, W - 0.04, 0.34)], TES[i % 3], p, (0, 0, 0.0125), Z); scritta('v%d' % (i + 1), 0.17, AVORIO, p, (-W / 2 + 0.30, H / 2 - 0.27, 0.014), 0.001, Z, sm=0.0005)
    nr, nc = 7, 5; y0 = H / 2 - 0.38; dy = (H - 0.42) / nr; dx = (W - 0.04) / nc; quadri([(0, y0 - dy * r, W - 0.04, 0.010) for r in range(1, nr)] + [(-W / 2 + 0.02 + dx * c, y0 - dy * nr / 2, 0.010, dy * nr) for c in range(1, nc)], LINEA, p, (0, 0, 0.0125), Z); L, E = [], []
    for r in range(nr):
        for c in range(nc):
            if random.random() < 0.80: w = dx * random.uniform(0.35, 0.72); L.append((-W / 2 + 0.02 + dx * c + 0.07 + w / 2, y0 - dy * (r + 0.5), w, 0.055))
            elif random.random() < 0.6: E.append((-W / 2 + 0.02 + dx * (c + 0.5), y0 - dy * (r + 0.5), dx - 0.02, dy - 0.02))
    quadri(L, CELLA, p, (0, 0, 0.0128), Z)
    if E: quadri(E, (ERR, GIA)[i % 2], p, (0, 0, 0.0126), Z)
    FO.append((p, random.uniform(-0.95, 0.95), random.uniform(-0.42, 0.42), random.uniform(-30, 30), -0.50 + 0.35 * i, random.uniform(-1, 1), random.uniform(-1, 1)))
S = vuoto('scheda', None); lastra('corpo', [tondo(W + 0.10, H + 0.10, 0.10)], 0.10, carta(luminoso('scheda', 'F7EEDC', 0.03, Roughness=0.45)), 0.02, S, (0, 0, 0.05), Z); lastra('cornice', [tondo(W + 0.42, H + 0.42, 0.22), tondo(W + 0.06, H + 0.06, 0.09)], 0.42, ORO_V, 0.03, S, (0, 0, -0.06), Z); quadri([(0, H / 2 - 0.24, W - 0.16, 0.34)], BLU, S, (0, 0, 0.102), Z); quadri([(-W / 2 + 0.75, H / 2 - 0.24, 0.95, 0.09)], AVORIO, S, (0, 0, 0.104), Z)
quadri([(0, H / 2 - 0.50 - 0.38 * r, W - 0.24, 0.010) for r in range(1, 4)], LINEA, S, (0, 0, 0.102), Z); quadri([(-W / 2 + 0.22 + w / 2, H / 2 - 0.70 - 0.38 * r, w, 0.085) for r, w in enumerate((1.15, 0.9, 1.3, 1.0))], CELLA, S, (0, 0, 0.102), Z); SP = []
quadri([(0.62, H / 2 - 0.70 - 0.38 * r, 0.42, 0.085) for r in range(4)], CELLA, S, (0, 0, 0.102), Z)
for r in range(4): v = vuoto('sp', S, (W / 2 - 0.36, H / 2 - 0.70 - 0.38 * r, 0.115), (-math.pi / 2, 0, 0)); spunta(ORO_V, v, (0, 0, 0), 0.30).scale = (1, 1, 0.45); v.rotation_euler = (-math.pi / 2, 0, 0); SP.append(v)
LL = luce('lampo', (0, -2.4, 1.0), None, 0.4, 0, 0, 'FFD98A', 'POINT'); TC = 3.95
for f in range(-1, N + 2):
    t = f / FPS; al = dolce((t - 3.05) / 0.65)
    for i, (p, x, y, a, t0, rx, ry) in enumerate(FO):
        q = lim((t - t0) / 0.85); c = 1 - (1 - q) ** 2.2; z = ZT + 0.014 + 0.034 * i * (1 - 0.35 * al); r = 1 - c; K(p, f, (x * (1 - al) + rx * 2.2 * r, y * (1 - al) + ry * 1.2 * r, z + 6.2 * r), (rad(26 * rx * r * math.cos(5 * q)), rad(30 * ry * r * math.cos(4 * q)), rad((a + 70 * rx * r) * (1 - al)))); scambia(p, f, t < TC + 0.12)
    q = lim((t - 3.3) / (TC - 3.3)); z = 6.5 * (1 - q * q) if q < 1 else 0; up = dolce((t - 4.25) / 1.35); K(S, f, (0, -0.35 * up, ZT + 0.27 + z + 1.45 * up), (rad(68 * up), 0, rad(-7 * up + 5 * max(0, t - 5.4) / 1.6))); e = math.exp(-((t - TC - 0.03) / 0.12) ** 2); luce_viva(LL, f, 160 * e)
    for r, v in enumerate(SP): K(v, f, sca=max(0.001, scatta((t - 5.0 - 0.16 * r) / 0.5) if t > 5.0 + 0.16 * r else 0.001))
def vista(t): d = avanza(t, 7); e = dolce((t - 3.8) / 2.0); return (0, 0, 0.55 + 1.0 * e), 9.7 - 0.6 * d - 1.1 * e, -20 + 24 * d, 44 - 27 * e, 0.45, (0, -0.4 * e, 0.6 + 1.0 * e)
camera(N, vista); resa('foglio', N)
