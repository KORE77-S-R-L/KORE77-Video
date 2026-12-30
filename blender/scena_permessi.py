"""permessi: cinque chiavi d oro nella parete; quattro girano, si sfilano e la loro luce si spegne, ne resta una sola, accesa. Camera: di tre quarti, stringe sulla chiave rimasta."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 210; set_studio(1.25); ZK = 2.55; X = [-3.7 + 1.85 * i for i in range(5)]; RESTA = 3
lastra('parete', [tondo(11.5, 3.5, 0.25, 0, ZK)], 0.5, LACCA, 0.05, None, (0, 0.27, 0)); lastra('bordo', [tondo(11.62, 3.62, 0.31, 0, ZK), tondo(11.42, 3.42, 0.21, 0, ZK)], 0.10, ORO_V, 0.02, None, (0, 0.02, 0)); cubo('zoccolo', 12.2, 1.3, 0.70, LACCA, 0.05, None, (0, 0.27, 0.35)); cubo('filo', 12.22, 1.32, 0.03, ORO_L, 0.01, None, (0, 0.27, 0.58))
for x in [a + 0.925 for a in X[:-1]]: cubo('fuga', 0.02, 0.02, 3.2, BLU, 0.004, None, (x, 0.015, ZK), seg=1)
CH = []
for i, x in enumerate(X):
    m = luminoso('ghiera', 'F2C464', 7, Roughness=0.3); anello('ghiera', 0.66, 0.030, m, None, (x, 0.0, ZK)); cilindro('borchia', 0.56, 0.14, ORO, 0.03, None, (x, -0.04, ZK), 'y'); anello('gola', 0.40, 0.018, BLU, None, (x, -0.112, ZK)); tb = vuoto('tamburo', None, (x, -0.11, ZK)); cilindro('tamburo', 0.30, 0.08, ACCIAIO, 0.015, tb, (0, 0, 0), 'y'); cubo('fessura', 0.10, 0.02, 0.40, SCURO, 0.01, tb, (0, -0.042, -0.02), seg=2)
    O = vuoto('chiave', None, (x, 0, ZK)); g = vuoto('asse', O, rot=(0, 0, math.pi / 2)); cilindro('gambo', 0.085, 1.75, ORO_V, 0.012, g, (-0.45, 0, 0), 'x'); [cilindro('collare', r, 0.07, ORO_L, 0.012, g, (a, 0, 0), 'x') for a, r in ((-1.25, 0.15), (-1.12, 0.12))]
    lastra('testa', [cerchio(0.50, -1.76, 0), cerchio(0.27, -1.76, 0)], 0.13, ORO_V, 0.035, g); anello('perla', 0.385, 0.018, ORO_L, g, (-1.76, -0.066, 0))
    for a, h in ((0.12, 0.20), (0.25, 0.13), (0.38, 0.22)): cubo('dente', 0.085, 0.09, h, ORO_V, 0.01, g, (a, 0, -0.07 - h / 2), seg=2)
    L = luce('alone', (x, -0.6, ZK), None, 0.35, 0, 18, 'F2C464', 'POINT'); CH.append((O, tb, m, L))
ordine = [i for i in (0, 4, 1, 2)]; T = {i: 0.55 + 0.72 * k for k, i in enumerate(ordine)}
for f in range(-1, N + 2):
    t = f / FPS
    for i, (O, tb, m, L) in enumerate(CH):
        if i == RESTA: g = dolce((t - 3.75) / 1.1); K(O, f, rot=(0, rad(-180 * g), 0)); K(tb, f, rot=(0, rad(-180 * g), 0)); e = dolce((t - 4.45) / 0.35); accendi(m, f, 7 + 14 * e); luce_viva(L, f, 18 + 60 * e); continue
        u = t - T[i]; g = dolce(u / 0.45); y = dolce((u - 0.40) / 0.65); v = max(0, u - 0.95); K(O, f, (X[i] - 0.5 * v * v, -1.45 * y - 0.8 * v * v, ZK + 3.4 * v * v), (rad(-16 * v), rad(-90 * g * (1 - g) * 1.6), 0)); K(tb, f, rot=(0, rad(-90 * g * (1 - g) * 1.6), 0))
        e = 1 - dolce((u - 0.45) / 0.35); accendi(m, f, 0.03 + 7 * e, base=mist(lin('3A4664'), lin('F2C464'), e)); luce_viva(L, f, 18 * e)
def vista(t): d = avanza(t, 7); e = dolce((t - 2.2) / 3.8); return (-0.4 + 1.6 * e, -0.4, ZK - 0.05), 12.2 - 3.0 * e - 0.3 * d, -38 + 12 * d, 7 + 5 * d, 0.40, (X[RESTA] * (0.3 + 0.7 * e), -0.7, ZK)
camera(N, vista); resa('permessi', N)
