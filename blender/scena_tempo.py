"""tempo: un calendario a rulli corre da gennaio a giugno sempre piu veloce e poi si ferma; la spia sopra passa da verde ad ambra. Camera: si avvicina piano, dal basso."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 210; set_studio(1.05); R = 0.98; ZC = 2.12; G = vuoto('calendario', None)
p, r, W, H = cassa(G, (0, 0, ZC), [['1', '6', '12', '18', '24', '30'], ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU']], R, [1.72, 2.72], 0.36, luce=0.12, alt=0.60)
cubo('piede', W + 0.5, 2.7, 0.30, LACCA, 0.05, G, (0, 0.1, 0.17)); cubo('piede_filo', W + 0.52, 2.72, 0.035, ORO_L, 0.01, G, (0, 0.1, 0.24)); [cilindro('collo', 0.24, ZC - H / 2 - 0.25, ORO_V, 0.03, G, (s * W * 0.32, 0.1, (ZC - H / 2 + 0.3) / 2)) for s in (-1, 1)]
for s in (-1, 1):
    for z in (-1, 1): cilindro('vite', 0.065, 0.05, ORO_L, 0.012, p, (s * (W / 2 - 0.17), -1.09 * R, z * (H / 2 - 0.17)), 'y', 32)
    cilindro('fianco', 0.62, 0.10, ORO, 0.03, p, (s * (W / 2 + 0.04), 0.1, 0), 'x')
MA = vuoto('volano', p, (W / 2 + 0.22, 0.1, 0)); q = vuoto('v', MA, rot=(0, 0, math.pi / 2)); lastra('volano', [ruota(0.80, 40, 0.035), cerchio(0.60)], 0.16, ORO_V, 0.02, q); [cubo('razza', 1.3, 0.09, 0.09, ORO_V, 0.02, q, rot=(0, rad(60 * i), 0)) for i in range(3)]; cilindro('mozzo', 0.15, 0.30, ACCIAIO, 0.02, q, asse='y')
ZL = H / 2 - 0.02; cilindro('ghiera', 0.50, 0.16, ORO, 0.03, p, (0, 0.05, ZL + 0.07)); SP = luminoso('spia', VERDE, 3, Roughness=0.12, Coat_Weight=0.6); cu = sfera('cupola', 0.38, SP, p, (0, 0.05, ZL + 0.18)); cu.scale.z = 1.25; LU = luce('spia', (0, -0.75, ZL + 0.75), None, 0.4, 0, 60, VERDE, 'POINT', p); LV, LA = lin('0FB45A'), lin('FFA200')
for f in range(-1, N + 2):
    t = f / FPS; k = lim((t - 0.25) / 5.0); u = 35 * (0.25 * k + 0.75 * (k * k * (3 - 2 * k)) ** 1.15); u = 35 if k >= 1 else u; g = scatti(u) if (k < 0.12 or k > 0.93) else u; m = u / 6; n = math.floor(m); r.segna(f, [g, min(5, n + dolce((m - n - 0.72) / 0.28))]); K(MA, f, rot=(rad(-u * 26), 0, 0))
    a = dolce((t - 4.15) / 0.75); c = mist(LV, LA, a); pul = 1 + 0.35 * a * math.sin(6.3 * (t - 4.7)) * (t > 4.7); accendi(SP, f, (0.75 - 0.40 * a) * pul, c, mist(LV, lin('D98000'), a)); luce_viva(LU, f, (60 + 40 * a) * pul, c); u2 = t - 5.25; K(G, f, rot=(rad(0.9) * math.exp(-5 * u2) * math.sin(18 * u2) if u2 > 0 else 0, 0, 0))
def vista(t): d = avanza(t, 7); return (0.1, 0, 2.38 - 0.03 * d), 13.0 - 2.4 * d, -24 + 32 * d, 3 + 4 * d, 0.40, (0, -1.0, 2.3)
camera(N, vista); resa('tempo', N)
