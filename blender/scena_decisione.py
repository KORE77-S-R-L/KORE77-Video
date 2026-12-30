"""decisione: tre strade di luce partono dallo stesso punto e si propongono a turno; la sfera d oro si ferma al bivio, poi una sola strada si accende fino in fondo. Camera: da dietro la sfera, si alza e accompagna la scelta."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 210; set_studio(0.95, alone=1.2); YI, YF = -9.0, -4.7; FINE = [(-5.0, 2.7), (0.0, 3.7), (5.0, 2.7)]; NS = 34; STR = []; TS = 3.15; RB = 0.36; FR, OR_ = lin('A9BEEA'), lin('F7C35A'); SPE = lin('2A3A62')
def punto(i, k):                                   # strada i, k 0-1: parte dritta, poi si apre
    x1, y1 = FINE[i]; s = 1 - k; a, b, c, d = (0, YF), (0, YF + 3.4), (x1, y1 - 4.2), (x1, y1); return tuple(s ** 3 * a[j] + 3 * s * s * k * b[j] + 3 * s * k * k * c[j] + k ** 3 * d[j] for j in (0, 1))
def tang(i, k): a, b = punto(i, max(0, k - 0.01)), punto(i, min(1, k + 0.01)); return math.atan2(b[1] - a[1], b[0] - a[0])
def bordo(pt, an, s, l): return (pt[0] - math.sin(an) * s * l, pt[1] + math.cos(an) * s * l, 0.02)
for i in range(3):
    seg = []
    for j in range(NS): k = (j + 0.5) / NS; x, y = punto(i, k); m = luminoso('luce', 'A9BEEA', 0, '2A3A62', Roughness=0.4); p, q = punto(i, j / NS), punto(i, (j + 1) / NS); cubo('luce', math.dist(p, q) * 0.70, 0.34, 0.04, m, 0.012, None, (x, y, 0.022 + 0.004 * i), (0, 0, tang(i, k)), 2); seg.append(m)
    for s in (-1, 1):                               # il bordo comincia dove le strade non si toccano piu
        B = [bordo(punto(i, k / 90), tang(i, k / 90), s, 0.46) for k in range(91)]; via = max([k for k in range(91) if any(math.dist(B[k][:2], punto(h, z / 90)) < 0.50 for h in range(3) if h != i for z in range(91))] + [0]); filo('bordo', B[via + 1:], 0.028, ORO_V, None)
    x, y = FINE[i]; a = -math.atan2(x * 0.55, 12); g = vuoto('porta', None, (x, y + 0.55, 0), (0, 0, a)); prof = lambda w, h: [(w / 2, 0)] + [(w / 2 * math.cos(rad(b)), h - w / 2 + w / 2 * math.sin(rad(b))) for b in range(0, 181, 6)] + [(-w / 2, 0)]
    e = prof(2.5, 3.1); n = prof(1.7, 2.65)[::-1]; lastra('arco', [e + n], 0.6, LACCA, 0.04, g); lm = luminoso('luce_arco', 'A9BEEA', 0, '2A3A62', Roughness=0.75); c = prof(1.88, 2.75); filo('luce_arco', [(u, -0.31, v) for u, v in c], 0.035, lm, g); c = prof(2.56, 3.13); filo('filo_arco', [(u, -0.30, v) for u, v in c], 0.022, ORO_V, g); L = luce('arco', (0, -0.5, 1.5), None, 0.5, 0, 0, 'F2C464', 'POINT', g); STR.append((seg, lm, L))
INI = []
for j in range(16): y = YI + (YF - YI) * (j + 0.5) / 16; m = luminoso('luce', 'A9BEEA', 2.4, 'A9BEEA', Roughness=0.4); cubo('luce', 0.34, 0.19, 0.04, m, 0.012, None, (0, y, 0.022), seg=2); INI.append(m)
for s in (-1, 1): cubo('bordo', 0.056, YF - YI - 0.1, 0.05, ORO_V, 0.02, None, (s * 0.46, (YI + YF) / 2, 0.02))
BI = sfera('sfera', RB, ORO_V); LB = luce('scia', (0, 0, 0.5), None, 0.3, 0, 10, 'F2C464', 'POINT'); LUN = [sum(math.dist(punto(2, k / 100), punto(2, (k + 1) / 100)) for k in range(int(100 * z))) for z in (1,)][0]; pre = [0.0, 0.0, 0.0]; ROT = Matrix.Identity(4); BI.rotation_mode = 'QUATERNION'
def pos(t):
    if t < TS: k = 1 - (1 - lim(t / 1.35)) ** 2.4; return (0.10 * math.sin(3.4 * (t - 1.35)) * lim((t - 1.35) / 0.3) * lim((TS - t) / 0.3), -7.5 + (YF + 7.5 - 0.1) * k)
    k = (t - TS) / 2.9; k = lim(k); return punto(2, 0.93 * (0.15 * k + 0.85 * dolce(k))) if k > 0.0 else (0, YF - 0.1)
for f in range(-1, N + 2):
    t = f / FPS; x, y = pos(t); y = max(y, pos(max(0, t - 1 / 30))[1]); dx, dy = (x - pre[0], y - pre[1]) if f > -1 else (0, 0); pre = [x, y, 0]; l = math.hypot(dx, dy)
    if l > 1e-6: ROT = Matrix.Rotation(l / RB, 4, Vector((-dy, dx, 0))) @ ROT
    BI.location = (x, y, RB + 0.045); BI.rotation_quaternion = ROT.to_quaternion(); BI.keyframe_insert('location', frame=f); BI.keyframe_insert('rotation_quaternion', frame=f); K(LB, f, (x, y - 0.3, 0.9)); luce_viva(LB, f, 10 + 26 * dolce((t - TS) / 0.4)); fr = (t - TS) / 1.5 * NS
    for i, (seg, lm, L) in enumerate(STR):
        turno = math.exp(-((t - (1.35 + 0.55 * i)) / 0.30) ** 2); via = 1 - dolce((t - TS + 0.1) / 0.45)
        for j, m in enumerate(seg):
            v = (0.55 + 2.6 * turno * (0.55 + 0.45 * math.cos(2 * math.pi * (j / 11 - t * 1.6)))) * via; s = dolce(fr - j + 0.5) if i == 2 else 0; on = 0.25 + 0.75 * min(1, turno); accendi(m, f, v * (1 - s) + 8.5 * s * (0.8 + 0.2 * math.cos(2 * math.pi * (j / 11 - t * 1.4))), mist(FR, OR_, s), mist(mist(SPE, FR, on * via), OR_, s))
        s = dolce((t - TS - 1.45) / 0.4) if i == 2 else 0; accendi(lm, f, (0.4 + 3 * turno) * via * (1 - s) + 12 * s, mist(FR, OR_, s), mist(mist(SPE, FR, 0.6 * via), OR_, s)); luce_viva(L, f, 130 * s)
    for m in INI: accendi(m, f, 2.4 - 1.2 * dolce((t - TS) / 1), mist(FR, OR_, dolce((t - TS) / 0.4)), mist(FR, OR_, dolce((t - TS) / 0.4)))
def vista(t): d = avanza(t, 7); e = dolce((t - 2.9) / 3.0); return (0.2 + 1.3 * e, -2.0 + 1.0 * e, 0.85), 14.6 - 1.6 * dolce(t / 2.6) + 0.2 * e, -9 + 17 * d, 25 - 5 * d, 0.6, (1.2 * e, -3.5 + 3.4 * e, 0.6)
camera(N, vista); resa('decisione', N)
