"""verifica: una lente d oro scorre davanti a un campione di schede; ognuna, quando la lente la guarda, prende la sua spunta. Camera: accompagna la lente."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 210; set_studio(1.1); PX = 2.45; XT = [PX * (i - 2) for i in range(5)]; FON = [mat('f%d' % i, c, Roughness=0.55) for i, c in enumerate(('24457F', 'C9A050', '6F86B8', '24457F', 'C9A050'))]; OG = [AVORIO, BLU, AVORIO, AVORIO, BLU]; SG = []
cubo('mensola', 14.5, 1.0, 0.24, LACCA, 0.05, None, (0, 0.1, 0.62)); cubo('mensola_filo', 14.52, 1.02, 0.03, ORO_L, 0.01, None, (0, 0.1, 0.66)); [cubo('gamba', 0.3, 0.6, 0.5, LACCA, 0.04, None, (x, 0.1, 0.25)) for x in (-5.5, 0, 5.5)]
for i, x in enumerate(XT):
    p = vuoto('scheda', None, (x, 0, 0.74), (rad(-4), 0, 0)); lastra('corpo', [tondo(2.05, 2.75, 0.12, 0, 1.38)], 0.13, AVORIO, 0.025, p); cubo('morsa', 1.0, 0.30, 0.14, ORO, 0.03, p, (0, 0, 0.05)); lastra('foto', [tondo(1.79, 1.42, 0.07, 0, 1.91)], 0.03, FON[i], 0.006, p, (0, -0.07, 0)); lastra('prodotto', [[(a * 1.15, b * 1.15) for a, b in q] for q in sagoma(('borsa', 'maglia', 'flacone', 'pantaloni', 'borsa')[i])], 0.07, OG[i], 0.014, p, (0, -0.11, 1.91))
    quadri([(-0.88 + w / 2, y, w, h) for w, y, h in ((0.95, 0.92, 0.10), (0.68, 0.70, 0.075), (0.80, 0.52, 0.075))], BLU, p, (0, -0.0665, 0)); cilindro('sede', 0.37, 0.02, mat('sede', 'DDD0B4', Roughness=0.6), 0.005, p, (0.56, -0.07, 0.70), 'y'); v = vuoto('segno', p, (0.56, -0.09, 0.70)); cilindro('disco', 0.37, 0.05, BLU, 0.012, v, (0, 0, 0), 'y'); spunta(ORO_V, v, (0, -0.05, -0.01), 0.46); SG.append(v)
# lente vera: due calotte di vetro, ingrandisce circa 1,35 volte quello che ha dietro
RL, RS = 1.30, 5.0; LE = vuoto('lente', None); vs, fs = [], []; n = 96; an = 18
for lato in (-1, 1):
    b0 = len(vs); vs.append((0, lato * (RS - math.sqrt(RS * RS - RL * RL)), 0))
    for k in range(1, an + 1):
        r = RL * k / an; y = lato * (math.sqrt(RS * RS - r * r) - math.sqrt(RS * RS - RL * RL)); vs += [(r * math.cos(2 * math.pi * j / n), y, r * math.sin(2 * math.pi * j / n)) for j in range(n)]
    for j in range(n): fs.append((b0, b0 + 1 + j, b0 + 1 + (j + 1) % n))
    for k in range(an - 1):
        for j in range(n): a = b0 + 1 + k * n; fs.append((a + j, a + n + j, a + n + (j + 1) % n, a + (j + 1) % n))
me = bpy.data.meshes.new('lente'); me.from_pydata(vs, [], fs); b = bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free(); me.materials.append(mat('cristallo', 'FFFFFF', Roughness=0.0, IOR=1.46, Transmission_Weight=1.0)); [setattr(q, 'use_smooth', True) for q in me.polygons]
o = link(bpy.data.objects.new('lente', me), LE); o.visible_shadow = False; anello('ghiera', RL + 0.05, 0.115, ORO_V, LE); anello('ghiera2', RL - 0.03, 0.03, ORO_L, LE, (0, -0.10, 0)); M = vuoto('manico', LE, rot=(0, rad(142), 0)); cilindro('collo', 0.10, 0.5, ORO_L, 0.02, M, (0, 0, RL + 0.35)); cilindro('manico', 0.17, 1.9, LACCA, 0.06, M, (0, 0, RL + 1.5), r2=0.20); [cilindro('anello', r, 0.10, ORO_V, 0.02, M, (0, 0, RL + z)) for r, z in ((0.20, 0.58), (0.225, 2.44))]
def px(t): u = (t + 0.15) / 1.22; n = math.floor(u); return -2 * PX - PX + PX * (n + 0.35 * (u - n) + 0.65 * dolce(u - n))
def arriva(x): return next((k / 100 for k in range(0, 900) if px(k / 100) >= x), 99)
TP = [arriva(x - 0.30) for x in XT]
for f in range(-1, N + 2):
    t = f / FPS; x = px(t); K(LE, f, (x, -1.75, 2.02 + 0.07 * math.sin(1.6 * t)), (rad(-3), 0, rad(5 * math.sin(0.9 * t))))
    for v, t0 in zip(SG, TP): K(v, f, sca=max(0.001, scatta((t - t0) / 0.6)) if t > t0 else 0.001)
def vista(t): d = avanza(t, 7); return (-2.3 + 4.6 * d, 0, 2.02), 12.4 - 0.5 * math.sin(math.pi * d), -15 + 22 * d, 6, 0.6, (px(t) * 0.5, -0.2, 2.0)
camera(N, vista); resa('verifica', N)
