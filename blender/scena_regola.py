"""regola: una pressa con ingranaggi imprime lo stesso +10% su ogni cartellino che passa, uno dopo l altro. Camera: dall alto, scende verso la pressa."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 210; set_studio(1.05); ZN = 0.95; PASSO = 2.55; T0, DT = 0.10, 1.32; YB = -0.62; NASTRO_S = mat('gomma', '16223F', Roughness=0.62)
for y in (-1.72, 1.72): cubo('sponda', 60, 0.18, 0.42, LACCA, 0.04, None, (0, y, ZN - 0.12)); cubo('filetto', 60, 0.02, 0.035, ORO_L, 0.008, None, (0, y - 0.095, ZN - 0.04))
cubo('nastro', 60, 3.24, 0.06, NASTRO_S, 0.01, None, (0, 0, ZN - 0.03)); LIST = [cubo('listello', 0.05, 3.1, 0.02, PIASTRA, 0.006, None, (0, 0, ZN), seg=1) for i in range(26)]
for x in range(-12, 13, 4): cubo('gamba', 0.2, 0.2, ZN - 0.3, LACCA, 0.03, None, (x, -1.7, (ZN - 0.3) / 2))
CAR = []
for i, pr in enumerate(('€ 60', '€ 120', '€ 80', '€ 45', '€ 100', '€ 75', '€ 150', '€ 90', '€ 60')):
    p = vuoto('cartellino', None); lastra('corpo', [tondo(1.95, 2.75, 0.10, 0, 0, tagli=0.50), cerchio(0.10, 0, 1.06)], 0.10, AVORIO, 0.02, p, (0, 0, 0.055), (0, 0, 0)); anello('occhiello', 0.12, 0.026, ORO_L, p, (0, 0, 1.06 * 0 + 0.108), (0, 0, 0)).location = (0, 1.06, 0.108)
    scritta(pr, 0.40, BLU, p, (0, 0.10, 0.108), 0.002, (0, 0, 0), sm=0.001); s = vuoto('segno', p, (0, YB, 0.108)); lastra('targa', [tondo(1.42, 0.66, 0.12)], 0.05, ORO_V, 0.012, s, (0, 0, 0.012), (0, 0, 0)); scritta('+10%', 0.32, BLU, s, (0, -0.16, 0.038), 0.002, (0, 0, 0), sm=0.001); CAR.append((p, s))
# pressa: colonna dietro, braccio sopra il nastro, stelo e timbro
Y0 = 2.75; cubo('colonna', 1.5, 0.95, 4.3, LACCA, 0.07, None, (0, Y0 + 0.2, 2.15)); cubo('base', 2.1, 1.3, 0.22, ORO, 0.03, None, (0, Y0 + 0.2, 0.11)); cubo('braccio', 1.15, 3.9, 0.62, LACCA, 0.07, None, (0, 1.0, 4.05)); cubo('filo', 1.17, 3.92, 0.035, ORO_L, 0.01, None, (0, 1.0, 3.82))
cilindro('guida', 0.36, 0.55, ORO, 0.03, None, (0, YB, 3.62)); TI = vuoto('timbro', None, (0, YB, 0)); cilindro('stelo', 0.20, 2.6, ACCIAIO, 0.02, TI, (0, 0, 1.75)); cubo('testa', 1.62, 0.86, 0.36, ORO, 0.05, TI, (0, 0, 0.30)); cubo('piastra', 1.46, 0.70, 0.12, LACCA, 0.02, TI, (0, 0, 0.07)); LED = luminoso('led', 'FFD98A', 2, Roughness=0.3); cubo('led', 1.64, 0.88, 0.03, LED, 0.01, TI, (0, 0, 0.16), seg=2)
G1 = ingranaggio(None, (-1.72, Y0 - 0.45, 3.05), 1.02, 20); G2 = ingranaggio(None, (-0.36 - 2.55, Y0 - 0.45, 4.05), 0.52, 10, ORO_V); LL = luce('lampo', (0, YB - 0.9, ZN + 0.5), None, 0.3, 0, 0, 'FFD98A', 'POINT')
cubo('asse', 1.2, 0.3, 0.3, LACCA, 0.05, None, (-1.1, Y0 + 0.1, 3.05)); cubo('asse', 2.6, 0.24, 0.24, LACCA, 0.05, None, (-1.7, Y0 + 0.1, 4.05))
def nastro(t): u = max(0, (t - T0) / DT); n = math.floor(u); return PASSO * (n + dolce((u - n) / 0.52))
CO = [T0 + DT * (k + 0.66) for k in range(-1, 6)]      # istanti del colpo
def giu(t):
    q = 0
    for c in CO[1:]: u = t - c; q = max(q, dolce((u + 0.16) / 0.16) if u < 0 else 1 - dolce((u - 0.09) / 0.32))
    return q
for f in range(-1, N + 2):
    t = f / FPS; s = nastro(t); q = giu(t); K(TI, f, (0, YB, ZN + 0.13 + 1.15 * (1 - q)))
    for i, o in enumerate(LIST): K(o, f, (((i * 0.85 + s + 11) % 22.1) - 11, 0, ZN))
    for i, (p, m) in enumerate(CAR):                # il cartellino i arriva sotto la pressa al passo i - 1
        K(p, f, ((1 - i) * PASSO + s - PASSO * 1.0 + 0.0, 0, ZN)); scambia(m, f, i < 1 or t >= CO[min(i, 6)] - 0.02 if i <= 6 else False); K(m, f, (0, YB, 0.108))
    K(G1, f, rot=(0, rad(-(s / PASSO) * 90 - 40 * q), 0)); K(G2, f, rot=(0, rad(((s / PASSO) * 90 + 40 * q) * 2 + 9), 0)); e = max(math.exp(-((t - c) / 0.13) ** 2) for c in CO[1:]); accendi(LED, f, 2 + 16 * e); luce_viva(LL, f, 60 * e)
def vista(t): d = avanza(t, 7); return (-0.15, 0.25, 1.75), 13.4 - 1.7 * d, -20 + 22 * d, 36 - 8 * d, 0.45, (0, YB, 1.1)
camera(N, vista); resa('regola', N)
