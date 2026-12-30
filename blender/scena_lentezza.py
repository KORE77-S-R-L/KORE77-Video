"""lentezza: a sinistra una pagina arriva a pezzi e resta a meta; accanto un altra si riempie in un istante. Camera: passa dalla pagina lenta a quella veloce."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 195; set_studio(1.05); W, H = 3.9, 4.5; ZC = 2.62; T0 = 3.45; VUOTO = mat('vuoto', '24355F', Roughness=0.6); FOTO = mat('foto', '2C5AA8', Roughness=0.5); SAB = mat('sabbia', 'D9BE8A', Roughness=0.55); CIE = mat('cielo', '7F9BD0', Roughness=0.55)
def pagina(x, giro):
    p = vuoto('pagina', None, (x, 0, ZC), (0, 0, rad(giro))); lastra('schermo', [tondo(W, H, 0.16)], 0.16, LACCA, 0.03, p); lastra('bordo', [tondo(W + 0.10, H + 0.10, 0.20), tondo(W - 0.02, H - 0.02, 0.15)], 0.20, ORO_V, 0.02, p); zt = H / 2 - 0.28
    for i, c in enumerate((ORO_V, AVORIO, GRIGIO)): cilindro('punto', 0.055, 0.03, c, 0.008, p, (-W / 2 + 0.24 + 0.18 * i, -0.09, zt), 'y', 32)
    lastra('indirizzo', [tondo(W - 1.25, 0.20, 0.095, 0.32, zt)], 0.02, VUOTO, 0.004, p, (0, -0.085, 0)); cubo('traccia', W - 0.3, 0.02, 0.05, SCURO, 0.006, p, (0, -0.085, zt - 0.23), seg=1); b = luminoso('barra', 'F2C464', 8, Roughness=0.3); bo = cubo('barra', 1, 0.03, 0.055, b, 0.006, p, (0, -0.092, zt - 0.23), seg=2)
    zone = [(-0.0, 0.62, W - 0.34, 1.72), (-0.62, -0.50, 2.1, 0.17), (-1.02, -0.76, 1.3, 0.11), (1.22, -0.60, 1.05, 0.40)] + [((i - 1) * 1.21, -1.52, 1.10, 1.02) for i in range(3)]
    for a, c, w, h in zone: lastra('sede', [tondo(w, h, min(0.06, h * 0.45), a, c)], 0.02, VUOTO, 0.004, p, (0, -0.080, 0))
    E = []; a, c, w, h = zone[0]
    for i in range(4):                              # la foto grande arriva a fasce
        e = vuoto('el', p, (a, -0.105, c + h * (0.375 - 0.25 * i))); cubo('fascia', w, 0.04, h / 4 + 0.001, FOTO, 0.0006, e, seg=1); E.append(e)
    e = vuoto('el', p, (a - 0.72, -0.15, c)); lastra('prodotto', [[(u * 1.45, v * 1.45) for u, v in q] for q in sagoma('borsa')], 0.10, AVORIO, 0.02, e); E.append(e); e = vuoto('el', p, (a + 0.72, -0.13, c)); quadri([(0, 0.30, 1.15, 0.16), (-0.12, 0.05, 0.90, 0.16), (-0.25, -0.22, 0.65, 0.08)], AVORIO, e); E.append(e)
    e = vuoto('el', p, (zone[1][0], -0.105, zone[1][1])); cubo('testo', zone[1][2], 0.03, zone[1][3], AVORIO, 0.02, e); E.append(e); e = vuoto('el', p, (zone[2][0], -0.105, zone[2][1])); cubo('testo', zone[2][2], 0.03, zone[2][3], GRIGIO, 0.02, e); E.append(e)
    e = vuoto('el', p, (zone[3][0], -0.12, zone[3][1])); lastra('tasto', [tondo(zone[3][2], zone[3][3], 0.12)], 0.08, ORO_V, 0.02, e); E.append(e)
    for i, (n, m) in enumerate((('maglia', SAB), ('flacone', CIE), ('pantaloni', FOTO))): e = vuoto('el', p, (zone[4 + i][0], -0.115, zone[4 + i][1])); lastra('quadro', [tondo(1.10, 1.02, 0.06)], 0.05, m, 0.01, e); lastra('prodotto', [[(u * 0.85, v * 0.85) for u, v in q] for q in sagoma(n)], 0.05, (BLU, AVORIO, AVORIO)[i], 0.01, e, (0, -0.045, 0)); E.append(e)
    return p, b, bo, E
XP = 2.35; A, B = pagina(-XP, 9), pagina(XP, -9); [(cilindro('stelo', 0.10, 0.5, ORO, 0.01, None, (s * XP, 0.05, 0.22)), cilindro('piede', 0.95, 0.08, LACCA, 0.02, None, (s * XP, 0.05, 0.04)), anello('piede_filo', 0.952, 0.014, ORO_L, None, (s * XP, 0.05, 0.05), (0, 0, 0))) for s in (-1, 1)]
RU = []
for i in range(10): m = luminoso('giro', 'F6EEDD', 0, '5C72A6', Roughness=0.4); a = rad(90 - 36 * i); RU.append(m); sfera('giro', 0.075, m, A[0], (0.55 * math.cos(a) + 0.0, -0.30, 0.62 + 0.55 * math.sin(a)))
TL = [0.55, 1.35, 2.25, 9, 9, 9, 3.05, 4.05, 9, 5.0, 9, 9]; LU = luce('veloce', (XP - 0.4, -1.9, ZC), None, 0.6, 0, 0, 'FFE2A8', 'POINT')
def quota(t): return 0.04 + sum(0.085 * dolce((t - x) / 0.25) for x in TL if x < 9) + 0.02 * lim(t / 7)
for f in range(-1, N + 2):
    t = f / FPS
    for (p, b, bo, E), lento in ((A, True), (B, False)):
        q = quota(t) if lento else max(0.001, dolce((t - T0 + 0.15) / 0.40)); L = (W - 0.3) * q; K(bo, f, (-(W - 0.3) / 2 + L / 2, -0.092, H / 2 - 0.51), sca=(L, 1, 1)); (colore(b, f, 'F2C464', AMBRA, 1, 8, 8) if lento else accendi(b, f, 8 + 10 * math.exp(-((t - T0 - 0.35) / 0.25) ** 2)))
        for i, e in enumerate(E): u = t - TL[i] if lento else t - T0 - 0.035 * i; s = (dolce(u / 0.22) if lento else scatta(u / 0.55)) if u > 0 else 0; K(e, f, sca=(max(0.001, 1 if lento or i < 4 else s), 1, max(0.001, s)) if s > 0 else (0.001, 0.001, 0.001))
    for i, m in enumerate(RU): a = (t * 1.05 - i / 10) % 1; accendi(m, f, 0.02 + 5 * a ** 2.5)
    e = dolce((t - T0) / 0.5); K(B[0], f, (XP, -0.55 * e, ZC), (0, 0, rad(-9 + 3 * e))); luce_viva(LU, f, 90 * math.exp(-((t - T0 - 0.3) / 0.35) ** 2) + 22 * e)
def vista(t): d = avanza(t, 7); e = dolce((t - 2.3) / 2.2); return (-0.75 + 1.35 * e, 0, ZC - 0.08), 11.6 + 0.9 * math.sin(math.pi * e) - 0.7 * d, -13 + 22 * d, 4 + 2 * d, 0.5, (-XP * (1 - 2 * e) * 0.8, -0.3, ZC)
camera(N, vista); resa('lentezza', N)
