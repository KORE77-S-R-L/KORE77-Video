"""magazzino: scaffale con la giacenza sopra ogni vano; il carrello prende una scatola e il numero scende di uno, prende l ultima e il contatore va a zero, rosso. Camera: scivola verso il vano rimasto vuoto."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 210; set_studio(1.05); XB = (-2.75, 0, 2.75); ZD = (0.42, 2.95); PY = -2.35; R = 0.40; GIAC = (('0', '6'), ('0', '9'), ('0', '1')), (('1', '2'), ('0', '4'), ('0', '7')); C = {}; S = {}
for x in (-4.16, -1.375, 1.375, 4.16):
    for y in (-0.92, 2.3): cubo('montante', 0.12, 0.12, 5.35, ORO, 0.02, None, (x, y, 2.68)); cubo('piede', 0.3, 0.3, 0.06, LACCA, 0.015, None, (x, y, 0.03))
for l, z in enumerate(ZD):
    cubo('ripiano', 8.45, 3.3, 0.10, LACCA, 0.02, None, (0, 0.68, z - 0.05)); cubo('filetto', 8.45, 0.02, 0.03, ORO_L, 0.006, None, (0, -0.98, z - 0.05))
    for b, x in enumerate(XB):
        g = GIAC[l][b]; n = int(g[0] + g[1]); u = [g[1], str((int(g[1]) - 1) % 10)]; p, r, W, H = cassa(None, (x, -0.52, z + 1.93), [[g[0]], u], R, [0.46, 0.46], 0.13); m = luminoso('spia', 'F2C464', 5, Roughness=0.3); cubo('spia', 0.9, 0.03, 0.035, m, 0.01, p, (0, -0.44, -0.375), seg=2); C[l, b] = (r, m); r.segna(-1, [0, 0])
        for s in (-1, 1): cubo('traversa', (2.63 - W) / 2, 0.10, 0.16, LACCA, 0.02, None, (x + s * (W / 2 + (2.63 - W) / 4), -0.80, z + 1.93))
        L = luce('vano', (x, -0.25, z + 1.50), (x, 0.3, z), 1.9, 0.25, 26, 'FFE2B0'); L.visible_camera = L.visible_glossy = False
        w, h = 1.95 - 0.12 * ((b + l) % 3), 1.28 - 0.10 * ((b * 2 + l) % 3); S[l, b] = scatola(None, (x, -0.10, z), w, 1.5, h)
        if n > 1: scatola(None, (x + 0.08, 1.5, z), w - 0.1, 1.4, h - 0.05)
T = vuoto('carrello', None); FORCA = vuoto('forca', T)
cubo('binario', 40, 0.22, 0.07, ORO, 0.015, None, (0, PY - 1.0, 0.035)); cubo('piano', 4.75, 1.75, 0.09, LACCA, 0.02, FORCA, (0, 0, -0.05)); cubo('filo', 4.75, 0.02, 0.035, ORO_L, 0.006, FORCA, (0, -0.88, -0.05))
for s in (-1, 1): cubo('colonna', 0.13, 0.13, 9, ORO, 0.02, T, (s * 2.46, PY - 1.0, 4.5)); cubo('ruota', 0.5, 0.36, 0.16, LACCA, 0.03, T, (s * 2.46, PY - 1.0, 0.15)); cubo('slitta', 0.26, 0.3, 0.42, LACCA, 0.03, FORCA, (s * 2.46, -1.0, -0.02)); cubo('braccio', 0.12, 0.5, 0.10, LACCA, 0.02, FORCA, (s * 2.36, -0.75, -0.05))
ROS = luce('rosso', (2.75, -1.6, ZD[0] + 1.6), None, 0.3, 0, 0, ROSSO_S, 'POINT'); a, b = S[1, 0], S[0, 2]
for f in range(-1, N + 2):
    t = f / FPS; k = dolce((t - 1.55) / 1.75); v = dolce((t - 4.45) / 3.1); x = -1.55 + 3.1 * k + 6.2 * v; z = ZD[1] + (ZD[0] - ZD[1]) * k; K(T, f, (x, 0, 0)); K(FORCA, f, (0, PY, z + 0.005))
    q = dolce((t - 0.45) / 1.0); K(a, f, (XB[0] + 3.1 * k + 6.2 * v, -0.10 + (PY + 0.10) * q, z if q >= 1 else ZD[1])); q = dolce((t - 3.35) / 1.0); K(b, f, (XB[2] + 6.2 * v, -0.10 + (PY + 0.10) * q, ZD[0]))
    C[1, 0][0].segna(f, [0, dolce((t - 1.05) / 0.4)]); C[0, 2][0].segna(f, [0, dolce((t - 3.95) / 0.45)]); r = dolce((t - 4.2) / 0.35); colore(C[0, 2][1], f, 'F2C464', ROSSO_S, r, 5, 1.6); accendi(C[0, 2][0].smalto, f, 0.14 + 0.12 * r, mist(lin('FBF3E2'), lin('FF6A55'), r), mist(lin('FBF3E2'), lin('F2B3A6'), r)); luce_viva(ROS, f, 70 * r)
def vista(t): d = avanza(t, 7); e = dolce((t - 1.6) / 4.8); return (-0.4 + 1.5 * e, 0, 2.75 - 0.25 * e), 14.2 - 2.6 * e - 0.4 * d, -17 + 13 * d, 5 + 1 * d, 0.40, (0.5 * e, -1.2, 2.5)
camera(N, vista); resa('magazzino', N)
