"""giacenza_unica: due negozi, un pezzo solo al centro. Il negozio a sinistra lo prende e nello stesso istante il contatore va a zero in tutti e due. Camera: arco basso davanti ai due negozi."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 210; set_studio(1.1); PELLE = carta(mat('pelle', 'EBD3A6', Roughness=0.42), 0.18, 40); XS, YS, A = 3.45, 0.95, 18; F = 1.42; XE = XS - F * math.sin(rad(A)); YE = YS - F * math.cos(rad(A)); NEG = []; W, D, ZB = 2.9, 1.7, 0.42
def negozio(s):
    p = vuoto('negozio', None, (s * XS, YS, 0), (0, 0, rad(-s * A))); cubo('base', W + 0.3, D + 1.5, ZB, LACCA, 0.04, p, (0, -0.70, ZB / 2)); cubo('filo', W + 0.32, D + 1.52, 0.03, ORO_L, 0.01, p, (0, -0.70, ZB - 0.07))
    cubo('retro', W, 0.12, 3.0, LACCA, 0.03, p, (0, D / 2 - 0.06, ZB + 1.5)); cubo('tetto', W, D, 0.12, LACCA, 0.03, p, (0, 0, ZB + 1.86))
    for q in (-1, 1): cubo('fianco', 0.14, D, 1.9, LACCA, 0.03, p, (q * (W / 2 - 0.07), 0, ZB + 0.95)); cubo('stipite', 0.06, 0.06, 1.8, ORO_V, 0.012, p, (q * (W / 2 - 0.17), -D / 2 + 0.02, ZB + 0.9))
    cubo('mensola', W - 0.35, 0.40, 0.05, ORO, 0.012, p, (0, D / 2 - 0.34, ZB + 0.95))
    for i, (x, h) in enumerate(((-0.95, .34), (-0.52, .26), (0.55, .34), (0.98, .22))): cubo('pacco', 0.34, 0.26, h, (AVORIO, CARTONE)[i % 2], 0.02, p, (x, D / 2 - 0.34, ZB + 0.975 + h / 2))
    ins, r, wi, hi = cassa(p, (0, -0.22, ZB + 2.62), [['1', '0']], 0.80, [0.98], 0.16); n = 9; ps = (W + 0.24) / n
    for q in (-1, 1): cubo('ala', (W - wi) / 2 + 0.02, 0.9, 0.62, LACCA, 0.03, p, (q * (W + wi) / 4, -0.38, ZB + 2.20)); cubo('ala_filo', (W - wi) / 2 - 0.1, 0.02, 0.03, ORO_L, 0.006, p, (q * (W + wi) / 4, -0.84, ZB + 2.20))
    for i in range(n): x = (i - (n - 1) / 2) * ps; lastra('tenda', [tondo(ps * 0.99, 0.86, ps * 0.44)], 0.035, (AVORIO, BLU)[i % 2], 0.008, p, (x, -D / 2 - 0.40, ZB + 1.78), (rad(90 - 58), 0, 0))
    lum = luce('interno', (0, -0.1, ZB + 1.7), (0, 0.2, 0), 2.2, 0.8, 60, 'FFD9A0', padre=p); lum.rotation_euler = (0, 0, 0); lum.visible_camera = lum.visible_glossy = False
    m = luminoso('spia', 'F2C464', 4, Roughness=0.3); cubo('spia', 0.8, 0.03, 0.04, m, 0.01, ins, (0, -0.90, -0.655), seg=2); return r, lum, m
NEG = [negozio(-1), negozio(1)]; IMP = []
cilindro('piedistallo', 1.05, ZB, LACCA, 0.05, None, (0, YE, ZB / 2)); anello('fascia', 1.055, 0.025, ORO_L, None, (0, YE, ZB - 0.09), (0, 0, 0)); AN = luminoso('anello', 'F2C464', 5, Roughness=0.3); anello('luce', 0.86, 0.022, AN, None, (0, YE, ZB + 0.005), (0, 0, 0))
for s in (-1, 1):
    cubo('guida', XE - 1.4, 0.50, ZB - 0.02, LACCA, 0.03, None, (s * (XE - 0.05) / 2, YE, (ZB - 0.02) / 2))
    for q in (-1, 1): cubo('rotaia', XE - 0.9, 0.05, 0.05, ORO, 0.01, None, (s * XE / 2, YE + q * 0.17, ZB + 0.0))
    m = luminoso('impulso', 'FFD98A', 14, Roughness=0.3); o = sfera('impulso', 0.075, m, None, (0, YE, ZB + 0.06)); IMP.append((o, luce('scia', (0, YE, ZB + 0.4), None, 0.2, 0, 0, 'F2C464', 'POINT')))
B = vuoto('borsa', None); cilindro('piatto', 0.62, 0.05, ORO, 0.012, B, (0, 0, 0.055)); PR = [(-.62, 0), (.62, 0), (.50, .88), (-.50, .88)]; lastra('corpo', [PR], 0.46, PELLE, 0.07, B, (0, 0, 0.085)); lastra('patta', [[(-.53, .40), (-.40, .34), (.40, .34), (.53, .40), (.505, .895), (-.505, .895)]], 0.06, PELLE, 0.02, B, (0, -0.235, 0.085)); cubo('chiusura', 0.20, 0.05, 0.15, ORO_V, 0.015, B, (0, -0.285, 0.47))
filo('manico', [(0.27 * math.cos(rad(a)), 0, 0.96 + 0.40 * math.sin(rad(a))) for a in range(0, 181, 6)], 0.035, ORO_V, B)
for q in (-1, 1): sfera('attacco', 0.06, ORO_V, B, (q * 0.27, 0, 0.97))
for f in range(-1, N + 2):
    t = f / FPS; k = dolce((t - 1.75) / 1.8); K(B, f, (-XE * k, YE, ZB), (0, rad(-5 * math.sin(math.pi * k) * (1 - k)), rad(18 - 38 * k + 10 * math.sin(t * 0.8)))); z = dolce((t - 2.15) / 0.5)
    for i, (r, lum, m) in enumerate(NEG): r.segna(f, [z]); accendi(m, f, 4 + 10 * math.exp(-((t - 2.45) / 0.3) ** 2) - 2.5 * z); luce_viva(lum, f, (60 + 70 * k) if i == 0 else 60 - 42 * dolce((t - 4.55) / 0.6))
    for i, (o, l) in enumerate(IMP):
        t0 = (0.55, 3.75)[i]; s = (-1, 1)[i]; q = dolce((t - t0) / 0.95); a = lim((t - t0) / 0.1) * lim((t0 + 1.0 - t) / 0.1); x = s * (XE - 0.7 - (XE - 1.6) * q); K(o, f, (x, YE, ZB + 0.05), sca=(3.4 * a + .001, a + .001, a + .001)); K(l, f, (x, YE - 0.2, ZB + 0.4)); luce_viva(l, f, 28 * a)
    e = dolce((t - 2.0) / 0.6); accendi(AN, f, 5 + 8 * math.exp(-((t - 1.5) / 0.3) ** 2) - 4.8 * e + 3.5 * math.exp(-((t - 4.75) / 0.22) ** 2))
def vista(t): d = avanza(t, 7); return (0, 0, 1.75), 12.6 - 1.0 * d, 13 - 22 * d, 12 - 3 * d, 0.45, (0, YE, 1.4)
camera(N, vista); resa('giacenza_unica', N)
