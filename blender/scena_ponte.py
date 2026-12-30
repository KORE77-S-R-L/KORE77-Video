"""ponte: GESTIONALE e NEGOZIO sono separati e la luce si ferma sul bordo; un blocco scende nel vuoto fra i due e la luce passa. Camera: di lato, poi frontale."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 210; set_studio(1.1); W, D, H, WC = 3.35, 1.7, 2.95, 2.7; XB = WC / 2 + 0.05 + W / 2; TA = 2.45; ZL = 1.0; Z0 = 0.16; NS = 12; STR = []; ETI = []
def blocco(nome, x, w, m):
    p = vuoto('blocco', None, (x, 0, Z0)); cubo('corpo', w, D, H, m, 0.09, p, (0, 0, H / 2 + 0.02), seg=5); lastra('filetto', [tondo(w - 0.22, H - 0.22, 0.10, 0, H / 2 + 0.02), tondo(w - 0.28, H - 0.28, 0.08, 0, H / 2 + 0.02)], 0.03, ORO_V, 0.008, p, (0, -D / 2, 0)); cubo('canale', w + 0.0, 0.05, 0.24, SCURO, 0.01, p, (0, -D / 2 + 0.005, ZL), seg=2); return p
A, B = blocco('GESTIONALE', -XB, W, LACCA), blocco('NEGOZIO', XB, W, LACCA); C = blocco('', 0, WC, AVORIO)
for p, w, n in ((A, W, 'GESTIONALE'), (C, WC, None), (B, W, 'NEGOZIO')):
    q = (w - 0.10) / NS
    for i in range(NS): m = luminoso('led', 'F2C464', 0, '3A3524', Roughness=0.35); cubo('led', q * 0.74, 0.05, 0.12, m, 0.015, p, (-w / 2 + 0.05 + q * (i + 0.5), -D / 2 - 0.012, ZL), seg=2); STR.append(m)
    if n: e = luminoso('voce', 'F6EEDD', 1.2, Roughness=0.35); scritta(n, 0.30, e, p, (0, -D / 2 - 0.010, 1.86), 0.012); ETI.append(e)
for s, p in ((1, A), (-1, B)):
    for z in (0.55, 2.1): cilindro('perno', 0.13, 0.10, ORO_V, 0.02, p, (s * W / 2, 0, z), 'x'); cilindro('presa', 0.22, 0.03, ACCIAIO, 0.01, p, (s * W / 2, 0, z), 'x')
AN = luminoso('nucleo', 'F2C464', 0.3, 'C79A45', Roughness=0.3); anello('nucleo', 0.36, 0.05, AN, C, (0, -D / 2 - 0.02, 2.02)); cilindro('cuore', 0.20, 0.06, ORO_V, 0.02, C, (0, -D / 2 - 0.01, 2.02), 'y')
cubo('pedana', 2 * XB + W + 0.5, D + 0.6, Z0, LACCA, 0.04, None, (0, 0, Z0 / 2 + 0.005)); cubo('pedana_filo', 2 * XB + W + 0.52, D + 0.62, 0.025, ORO_L, 0.008, None, (0, 0, Z0 - 0.05)); [cubo('traccia', 0.03, D, 0.02, ORO_L, 0.004, None, (s * (WC / 2 + 0.02), 0, Z0 + 0.008)) for s in (-1, 1)]
LU = [luce('riflesso', (x, -D / 2 - 0.7, ZL - 0.4), None, 0.4, 0, 0, 'F2C464', 'POINT') for x in (-XB, 0, XB)]; LR = luce('stop', (-WC / 2 - 0.2, -D / 2 - 0.5, ZL), None, 0.2, 0, 0, ROSSO_S, 'POINT'); GO, SPE, RO = lin('F2C464'), lin('3A3524'), lin(ROSSO_S)
for f in range(-1, N + 2):
    t = f / FPS; u = t - TA; z = 5.6 * (1 - lim((t - 0.7) / (TA - 0.7)) ** 2.6) if t < TA else 0.05 * math.exp(-8 * u) * abs(math.sin(16 * u)); K(C, f, (0, 0, Z0 + z), (0, 0, rad(14 * dolce(z / 5)))); fr = -1 + (t - TA - 0.15) / 1.25 * (2 * NS + 1) if t > TA + 0.15 else -1
    for i, m in enumerate(STR):
        if i < NS: v = 0.35 + 0.65 * max(0, math.cos(2 * math.pi * (i / 9.0 - t * 1.25))) ** 3; r = dolce((i - NS + 3.2) / 2) * (1 - dolce((t - TA) / 0.3)) * (0.6 + 0.4 * math.sin(7 * t)); accendi(m, f, 9 * v, mist(GO, RO, r), mist(GO, RO, r))
        else: k = lim(fr - (i - NS)); v = 0.35 + 0.65 * max(0, math.cos(2 * math.pi * (i / 9.0 - t * 1.25))) ** 3; accendi(m, f, 9 * v * k, GO, mist(SPE, GO, k))
    e = dolce((t - TA - 1.35) / 0.4); accendi(ETI[1], f, 0.10 + 1.3 * e, base=mist(lin('66718F'), AVO_C, e)); accendi(AN, f, 0.3 + 4 * dolce((t - TA - 0.4) / 0.4)); luce_viva(LU[0], f, 34); luce_viva(LU[1], f, 40 * dolce((t - TA - 0.4) / 0.4)); luce_viva(LU[2], f, 34 * dolce((t - TA - 1.0) / 0.5)); luce_viva(LR, f, 16 * (1 - dolce((t - TA) / 0.3)) * (0.6 + 0.4 * math.sin(7 * t)))
def vista(t): d = avanza(t, 7); e = dolce((t - 0.2) / 3.4); return (0, 0, 1.75 - 0.15 * e), 13.8 - 1.4 * e - 0.5 * d, -30 + 36 * d, 11 - 3 * d, 0.40, (0, -0.8, 1.3)
camera(N, vista); resa('ponte', N)
