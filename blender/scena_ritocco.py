"""ritocco: una mano meccanica scende, gira la manopola di un solo cartellino e lo porta a € 135; gli altri restano a € 120 e si accende il rosso. Camera: stringe sul cartellino cambiato."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 195; set_studio(1.05); XT = (-5.0, -2.5, 0, 2.5, 5.0); ZW = 1.42; R = 0.40; C = []; ZM = 3.02
for i, x in enumerate(XT):
    p = vuoto('cartellino', None, (x, 0.22 * abs(i - 2) ** 1.3, 0), (0, 0, rad(-3.5 * (i - 2)))); m = carta(luminoso('carta', 'E5342A', 0.0, 'F7EEDC', Roughness=0.5)); cubo('base', 1.7, 1.1, 0.22, LACCA, 0.04, p, (0, 0.2, 0.11)); cubo('fascia', 1.72, 1.12, 0.03, ORO_L, 0.008, p, (0, 0.2, 0.15))
    lastra('corpo', [tondo(2.12, 2.62, 0.10, 0, 0.22 + 1.31, tagli=0.52), tondo(1.80, R * 1.18, 0.05, 0, ZW)], 0.16, m, 0.02, p); lastra('cornice', [tondo(1.93, R * 1.18 + 0.13, 0.09, 0, ZW), tondo(1.78, R * 1.16, 0.05, 0, ZW)], 0.05, ORO_V, 0.012, p, (0, -0.095, 0)); cubo('scatola', 1.95, 0.05, 0.98, PIASTRA, 0.02, p, (0, 0.76, ZW)); [cubo('scatola', 0.05, 0.72, 0.98, PIASTRA, 0.02, p, (s * 0.95, 0.42, ZW)) for s in (-1, 1)]; [cubo('scatola', 1.95, 0.72, 0.05, PIASTRA, 0.02, p, (0, 0.42, ZW + s * 0.47)) for s in (-1, 1)]
    lastra('prodotto', [[(a * 0.62, b * 0.62) for a, b in q] for q in sagoma('borsa')], 0.03, BLU, 0.005, p, (0, -0.09, 2.27))
    r = Rulli(p, [['€'], ['1'], ['2', '3'], ['0', '1', '2', '3', '4', '5']], R, [0.435] * 4, (0, 0.30, ZW), 0.12); r.segna(-1, [0] * 4); b = luminoso('barra', 'F2C464', 4, Roughness=0.3); cubo('barra', 1.1, 0.03, 0.05, b, 0.01, p, (0, -0.09, 0.72), seg=2)
    k = vuoto('manopola', p, (0, 0, 2.84)); cilindro('collo', 0.10, 0.12, ACCIAIO, 0.01, k, (0, 0, 0.03)); lastra('zigrino', [ruota(0.24, 26, 0.022)], 0.20, ORO_V, 0.012, k, (0, 0, 0.18), (0, 0, 0)); C.append((r, m, b, k))
M = vuoto('mano', None); cilindro('asta', 0.16, 6, ACCIAIO, 0.02, M, (0, 0, 4.35)); cilindro('manicotto', 0.27, 1.5, LACCA, 0.04, M, (0, 0, 2.35)); [anello('giro', 0.272, 0.022, ORO_L, M, (0, 0, z), (0, 0, 0)) for z in (1.72, 2.9)]; POL = vuoto('polso', M); sfera('snodo', 0.27, ORO, POL, (0, 0, 1.50)); cilindro('palmo', 0.40, 0.26, LACCA, 0.05, POL, (0, 0, 1.18)); anello('palmo_filo', 0.402, 0.02, ORO_L, POL, (0, 0, 1.18), (0, 0, 0)); DITA = []
for j in range(3):
    d = vuoto('dito', POL, (0, 0, 1.10), (0, 0, rad(30 + 120 * j))); q = vuoto('perno', d, (0.33, 0, 0)); cilindro('cerniera', 0.09, 0.22, ORO_L, 0.012, q, (0, 0, 0), 'y', 40); cubo('falange', 0.13, 0.17, 0.56, LACCA, 0.035, q, (0.10, 0, -0.25), (0, rad(-22), 0)); cilindro('nocca', 0.085, 0.20, ORO_L, 0.012, q, (0.205, 0, -0.50), 'y', 40); cubo('falangetta', 0.11, 0.15, 0.56, ORO, 0.035, q, (0.08, 0, -0.74), (0, rad(26), 0)); cubo('polpastrello', 0.07, 0.17, 0.20, SCURO, 0.025, q, (-0.02, 0, -0.95), (0, rad(6), 0)); DITA.append(q)
ROS = luce('rosso', (0, -1.3, 0.55), None, 0.3, 0, 0, ROSSO_S, 'POINT'); R2 = luce('rosso2', (0, -1.6, 2.6), None, 0.4, 0, 0, ROSSO_S, 'POINT')
for f in range(-1, N + 2):
    t = f / FPS; g = dolce((t - 0.15) / 1.35); su = dolce((t - 4.05) / 1.5); K(M, f, (0.0, 0, ZM + 3.6 * (1 - g) + 4.2 * su)); ch = dolce((t - 1.45) / 0.35) * (1 - dolce((t - 3.7) / 0.35)); k = lim((t - 1.95) / 1.55); gi = 150 * (0.5 * k + 0.5 * dolce(k)); K(POL, f, rot=(0, 0, rad(-gi))); K(C[2][3], f, rot=(0, 0, rad(-gi)))
    for q in DITA: K(q, f, rot=(0, rad(2 - 24 * (1 - ch)), 0))
    u = min(5.0, 5 * k); C[2][0].segna(f, [0, 0, dolce((k - 0.45) / 0.4), 5 if k >= 1 else scatti(u)]); r = dolce((t - 3.35) / 0.45); colore(C[2][2], f, 'F2C464', ROSSO_S, r, 4, 1.5); accendi(C[2][1], f, 0.05 * r, base=mist(lin('F7EEDC'), lin('E28A7B'), r)); pul = 1 + 0.25 * math.sin(4.5 * (t - 3.4)) * r; luce_viva(ROS, f, 75 * r * pul); luce_viva(R2, f, 35 * r * pul)
def vista(t): d = avanza(t, 7); e = dolce((t - 0.6) / 4.6); return (0, 0, 2.15 - 0.20 * e), 13.4 - 2.9 * e, -20 + 27 * d, 6 + 2 * d, 0.36, (0, -0.1, 1.8)
camera(N, vista); resa('ritocco', N)
