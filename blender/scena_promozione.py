"""promozione: il bollo -25% si aggancia al cartellino e il prezzo scende a € 90; poi si stacca da solo, cade, e il prezzo torna a € 120. Camera: arco lento che segue la caduta."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 210; set_studio(1.05); luce('fronte', (6.0, -8.0, 0.6), (0, 0, 3.0), 5.0, 1.6, 420, 'FFF1DA'); ZP = 4.95; YAW = 7
P = vuoto('cartellino', None, (0, 0, ZP)); lastra('corpo', [tondo(3.7, 3.45, 0.16, 0, -1.275, tagli=0.95), tondo(2.62, 0.80, 0.08, 0, -2.0), cerchio(0.17)], 0.34, AVORIO, 0.03, P)
lastra('cornice', [tondo(2.84, 1.02, 0.13, 0, -2.0), tondo(2.60, 0.78, 0.08, 0, -2.0)], 0.07, ORO_V, 0.015, P, (0, -0.19, 0))
for s in (-1, 1): anello('occhiello', 0.20, 0.055, ORO_L, P, (0, s * 0.17, 0))
for z in (-1.43, -2.57): cubo('scatola', 2.7, 1.15, 0.06, PIASTRA, 0.02, P, (0, 0.62, z))
for x in (-1.35, 1.35): cubo('scatola', 0.06, 1.15, 1.2, PIASTRA, 0.02, P, (x, 0.62, -2.0))
cubo('scatola', 2.76, 0.06, 1.2, PIASTRA, 0.02, P, (0, 1.2, -2.0)); C = Rulli(P, [['€'], ['1', ''], ['2', '9'], ['0']], 0.66, [0.64] * 4, (0, 0.44, -2.0), 0.10)
for x, y in ((-0.03, -0.02), (0.03, 0.02)): filo('cordino', [(x * 0.2, -0.10 + 0.2 * (y > 0), -0.07), (x, y - 0.05, 0.5), (x, y, 1.4), (x, y, 7)], 0.035, ORO, P)
B = vuoto('bollo', None); RB = 0.86; n = 30; PR = [((RB if i % 2 else RB * 0.92) * math.cos(math.pi * i / n), (RB if i % 2 else RB * 0.92) * math.sin(math.pi * i / n)) for i in range(2 * n)]
BO = grana(mat('bollo', 'D9A441', Metallic=0.85, Roughness=0.34), 0.2, (6, 6, 6)); lastra('bollo', [PR], 0.13, BO, 0.02, B); anello('giro', RB * 0.80, 0.016, BLU, B, (0, -0.066, 0)); scritta('-25%', 0.40, BLU, B, (0, -0.068, -0.20), 0.004, sm=0.002, spazio=1.0); cilindro('calamita', 0.30, 0.08, ACCIAIO, 0.015, B, (0, 0.09, 0), 'y')
SEDE = Vector((1.30, -0.30, -0.62)); TA, TS = 1.35, 4.05; G = 6.0; TERRA = RB * 0.98
def oscilla(t):
    a = 0
    for t0, k in ((TA, 2.6), (TS, -1.7)):
        u = t - t0; a += rad(k) * math.exp(-1.2 * u) * math.sin(4.0 * u) if u > 0 else 0
    return a
def sede(t): return Vector((0, 0, ZP)) + (Matrix.Rotation(rad(YAW), 4, 'Z') @ Matrix.Rotation(oscilla(t), 4, 'Y')) @ SEDE
V0 = sede(TS); TC = TS + math.sqrt(2 * (V0.z - TERRA) / G)
for f in range(-1, N + 2):
    t = f / FPS; K(P, f, rot=(0, oscilla(t), rad(YAW))); s = scatti(0) + dolce((t - 1.5) / 0.5) - dolce((t - TS - 0.12) / 0.55); C.segna(f, [0, s, s if s > 0 else 0, 0])
    if t < TA: q = lim(t / TA); q = q * q * (2.2 - 1.2 * q); q = lim(q); A0 = Vector((3.6, -4.6, 6.4)); pos = A0 + (sede(TA) - A0) * q; rot = (rad(35 * (1 - q)), rad(-150 * (1 - q)), rad(YAW + 50 * (1 - q)))
    elif t < TS: w = lim((t - 3.35) / 0.7); pos = sede(t) + Vector((0, -0.07 * w * w, 0)); rot = (rad(5 * w * w), oscilla(t) + rad(-9 * w * w + 1.6 * w * math.sin(38 * t)), rad(YAW))
    else:
        u = t - TS; g = lim((t - TC) / 0.85); th = 90 * g ** 2.1; th -= 5 * math.sin(math.pi * lim((t - TC - 0.85) / 0.22)) if g >= 1 else 0; z = V0.z - G * u * u / 2 if t < TC else TERRA * math.cos(rad(th)) + 0.075 * math.sin(rad(th)); y = V0.y - 0.07 - 1.5 * min(u, TC - TS) + RB * math.sin(rad(th)) * (t >= TC)
        pos = Vector((V0.x - 0.10 * min(u, TC - TS), y, z)); rot = (Matrix.Rotation(rad(YAW), 3, 'Z') @ Matrix.Rotation(rad(5 * (1 - lim(u / 0.7)) - th), 3, 'X') @ Matrix.Rotation(rad(-9 + 20 * dolce(min(u, TC - TS))), 3, 'Y')).to_euler()
    K(B, f, pos, rot)
def vista(t): d = avanza(t, 7); e = dolce((t - 3.7) / 1.6); return (0.15 + 0.2 * e, 0, 3.40 - 1.35 * e), 10.4 - 0.7 * dolce(t / 3) + 2.5 * e, -17 + 27 * d, 3 + 9 * e, 0.45, (0.3, -0.35 - 0.6 * e, 3.2 - 1.0 * e)
camera(N, vista); resa('promozione', N)
