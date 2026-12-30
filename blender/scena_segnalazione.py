"""segnalazione: una passata di luce attraversa un campo di tessere tutte uguali; una sola si alza, si gira verso chi guarda e si accende. Camera: scende e stringe sulla tessera."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seconda import *
N = 210; set_studio(1.0); P = 1.32; NX, NY = 13, 11; X0, Y0 = -(NX - 1) / 2 * P, -5.4; SX, SY = 7, 4; TX, TY = X0 + SX * P, Y0 + SY * P; TA = 2.55; TE = []; S = 1.18
LAC2 = mat('lacca2', '223A72', Roughness=0.32, Coat_Weight=0.6, Coat_Roughness=0.12); me = None; mf = None
for j in range(NY):
    for i in range(NX):
        if (i, j) == (SX, SY): continue
        p = vuoto('tessera', None, (X0 + i * P, Y0 + j * P, 0))
        if me is None: o = cubo('tessera', S, S, 0.34, LAC2, 0.07, p, (0, 0, 0.17), seg=4); me = o.data; fi = lastra('filo', [tondo(0.92, 0.92, 0.09), tondo(0.87, 0.87, 0.075)], 0.012, ORO_V, 0.003, p, (0, 0, 0.342), (0, 0, 0)); mf = fi.data
        else: o = link(bpy.data.objects.new('tessera', me), p); o.location = (0, 0, 0.17); smussa(o, 0.07, 4); fi = link(bpy.data.objects.new('filo', mf), p); fi.location = (0, 0, 0.342)
        m = luminoso('punto', 'F2C464', 0.0, '7E8CB4', Roughness=0.4); quadri([(0, 0, 0.34, 0.055)], m, p, (0, -0.0, 0.3425), (0, 0, 0)); TE.append((p, m, X0 + i * P + 0.35 * (Y0 + j * P)))
A = vuoto('alta', None, (TX, TY, 0)); TI = vuoto('testa', A, (0, 0, 0.17)); MA = luminoso('ambra', AMBRA, 0.0, '223A72', Roughness=0.32, Coat_Weight=0.5); cubo('tessera', S, S, 0.34, MA, 0.07, TI, seg=4); fi = link(bpy.data.objects.new('filo', mf), TI); fi.location = (0, 0, 0.172); SE = luminoso('segno', '0F1E3D', 0, '223A72', Roughness=0.35); scritta('!', 0.66, SE, TI, (0, -0.33, 0.175), 0.006, (0, 0, 0), sm=0.003); ST = cilindro('stelo', 0.13, 3.0, ORO, 0.02, A, (0, 0.05, -1.55)); cubo('pozzo', S, S, 0.02, SCURO, 0.004, None, (TX, TY, 0.012), seg=1)
LU = luce('ambra', (TX, TY - 0.1, 0.55), None, 0.4, 0, 0, AMBRA, 'POINT'); L2 = luce('ambra2', (TX, TY - 1.4, 2.0), None, 0.4, 0, 0, 'FFC774', 'POINT'); XF = TX + 0.35 * TY
def onda(t): return XF - 9.5 + 9.5 * (t / TA) if t < TA else XF + 5.2 * (t - TA)
for f in range(-1, N + 2):
    t = f / FPS; w = onda(t)
    for p, m, c in TE: b = math.exp(-((c - w) / 0.95) ** 2); K(p, f, (p.location.x, p.location.y, 0.20 * b)); accendi(m, f, 9 * b)
    u = t - TA; s = scatta(u / 1.25) if u > 0 else 0; q = dolce((u - 0.12) / 0.8); gal = 0.05 * math.sin(2.1 * max(0, u - 1.2)); K(A, f, (TX, TY, (1.55 + gal) * s)); K(TI, f, rot=(rad(56 * q), 0, rad(8 * q))); e = dolce((u - 0.05) / 0.45); accendi(MA, f, 0.42 * e, lin('FF8A00'), mist(lin('223A72'), lin('FF9500'), e)); accendi(SE, f, base=mist(lin('223A72'), lin('0F1E3D'), e)); pul = 1 + 0.15 * math.sin(4 * u); luce_viva(LU, f, 120 * e * pul); luce_viva(L2, f, 30 * e)
def vista(t): d = avanza(t, 7); e = dolce((t - 1.9) / 3.4); return (TX * (0.35 + 0.5 * e), TY + 0.7 * (1 - e), 0.3 + 1.0 * e), 13.2 - 4.4 * e - 0.5 * d, -24 + 28 * d, 36 - 13 * e, 0.36, (TX, TY - 0.3, 0.3 + 1.2 * e)
camera(N, vista); resa('segnalazione', N)
