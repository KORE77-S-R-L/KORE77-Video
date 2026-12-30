"""Seconda raccolta di scene 3D (30/12/2026): pezzi in piu rispetto a comune.py, che resta identico alla prima raccolta.
Rulli con cifre a scelta, casse contatore, scatole, sagome di prodotto, ruote dentate, scritte piatte. Tutto materiale nostro."""
from comune import *
import random
from mathutils import Matrix
CARTONE = carta(mat('cartone', 'E9DCC0', Roughness=0.7), 0.12, 70); NASTRO = mat('nastro', 'CFA047', Metallic=0.55, Roughness=0.42)
GRIGIO = mat('grigio', 'B9B09C', Roughness=0.6); SCURO = mat('scuro', '0A1226', Roughness=0.5); ACCIAIO = mat('acciaio', '8C97B0', Metallic=1.0, Roughness=0.3)
ROSSO_S, AMBRA, VERDE = 'E5342A', 'FF9A1F', '3CCB74'

def opaco(m): bsdf(m)['Roughness'].default_value = 0.75; bsdf(m)['Specular IOR Level'].default_value = 0.12; return m
opaco(BLU)                                         # inchiostro: in controluce le cifre restano scure, non grigie

class Rulli:
    """Rulli a sei facce con le cifre che si vogliono: colonne = liste di al massimo sei testi; segna(f, [posizione per colonna]), anche oltre 6 (giri interi)."""
    def __init__(s, padre, colonne, R=0.45, passi=None, pos=(0, 0, 0), luce=0.14, alt=0.70):
        s.p = vuoto('rulli', padre, pos); s.R = R; passi = passi or [R * 1.06] * len(colonne); s.L = sum(passi); s.r = []; x = -s.L / 2
        s.smalto = luminoso('smalto', 'FBF3E2', luce, Roughness=0.3); s.cifra = opaco(mat('cifra', '0F1E3D')); ap = R * math.cos(rad(30))
        for w, facce in zip(passi, colonne):
            t = vuoto('rullo', s.p, (x + w / 2, 0, 0)); x += w; s.r.append(t); P = [(-R * math.cos(rad(30 + 60 * j)), R * math.sin(rad(30 + 60 * j))) for j in range(6)]; L = w * 0.96 / 2
            me = bpy.data.meshes.new('esa'); me.from_pydata([(a, y, z) for a in (-L, L) for y, z in P], [], [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6)] + [(j, j + 6, (j + 1) % 6 + 6, (j + 1) % 6) for j in range(6)])
            b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free(); me.materials.append(ORO); smussa(link(bpy.data.objects.new('esa', me), t), 0.022 * R, 3)
            for j in range(6):
                q = vuoto('faccia', t, rot=(rad(60 * j), 0, 0)); cubo('smalto', w - 0.13 * R, 0.045 * R, R * 0.88, s.smalto, 0.018 * R, q, (0, -ap, 0), seg=2)
                if j < len(facce) and facce[j]: scritta(facce[j], R * alt, s.cifra, q, (0, -ap - 0.028 * R, -R * alt / 2 * 0.985), 0.003, sm=0.0015)
    def segna(s, f, u):
        for r, k in zip(s.r, u): r.rotation_euler.x = rad(-60 * k); r.keyframe_insert('rotation_euler', frame=f)
def scatti(k):                                     # posizione continua k -> a scatti morbidi, faccia per faccia
    n = math.floor(k); return n + dolce((k - n) * 1.25)

def cassa(padre, pos, colonne, R=0.45, passi=None, bordo=0.2, m=None, luce=0.14, alt=0.70, basso=0.0):
    """Cassa laccata con finestra e cornice d oro attorno ai rulli. Centro in pos; basso: spazio in piu sotto la finestra. Ritorna (perno, rulli, larghezza, altezza)."""
    m = m or LACCA; p = vuoto('cassa', padre, pos); r = Rulli(p, colonne, R, passi, (0, 0, 0), luce, alt); W, H = r.L + 0.2 * R + 2 * bordo, 1.44 * R + 2 * bordo; zc = -basso / 2; Ht = H + basso; a, h = r.L + 0.07 * R, 1.13 * R
    lastra('fronte', [tondo(W, Ht, 0.22 * R, 0, zc), tondo(a + 0.03, h + 0.03, 0.10 * R)], 0.25 * R, m, 0.035 * R, p, (0, -0.96 * R, 0))
    lastra('cornice', [tondo(a + 0.28 * R, h + 0.28 * R, 0.17 * R), tondo(a, h, 0.10 * R)], 0.11 * R, ORO_V, 0.022 * R, p, (0, -1.11 * R, 0))
    for s in (-1, 1): cubo('cassa', W - 0.1 * R, 2.0 * R, 0.08 * R, m, 0.02, p, (0, 0.10 * R, zc + s * (Ht / 2 - 0.07 * R))); cubo('cassa', 0.08 * R, 2.0 * R, Ht - 0.12 * R, m, 0.02, p, (s * (W / 2 - 0.07 * R), 0.10 * R, zc))
    cubo('cassa', W - 0.1 * R, 0.08 * R, Ht - 0.12 * R, m, 0.02, p, (0, 1.08 * R, zc)); return p, r, W, Ht

def quadri(lista, m, padre, pos=(0, 0, 0), rot=(math.pi / 2, 0, 0)):   # tanti rettangoli stampati in un solo oggetto: (x, y, larghezza, altezza)
    v, f = [], []
    for x, y, w, h in lista: n = len(v); v += [(x - w / 2, y - h / 2, 0), (x + w / 2, y - h / 2, 0), (x + w / 2, y + h / 2, 0), (x - w / 2, y + h / 2, 0)]; f.append((n, n + 1, n + 2, n + 3))
    me = bpy.data.meshes.new('stampa'); me.from_pydata(v, [], f); me.materials.append(m); o = link(bpy.data.objects.new('stampa', me), padre); o.location = pos; o.rotation_euler = rot; return o
def scatola(padre, pos, w=1.9, d=1.5, h=1.3):      # scatola chiusa con nastro ed etichetta; pos = centro della base
    p = vuoto('scatola', padre, pos); cubo('corpo', w, d, h, CARTONE, 0.025, p, (0, 0, h / 2)); cubo('nastro', w * 0.16, d + 0.012, h + 0.012, NASTRO, 0.02, p, (0, 0, h / 2))
    x0, z0 = w * 0.27, h * 0.40; cubo('etichetta', w * 0.30, 0.012, h * 0.36, AVORIO, 0.004, p, (x0, -d / 2 - 0.006, z0), seg=2); u = w * 0.30; L = [(x0 - u * 0.10, z0 + h * 0.11, u * 0.6, h * 0.028), (x0 - u * 0.18, z0 + h * 0.055, u * 0.44, h * 0.028)]; x = x0 - u * 0.40
    for k in (3, 1, 2, 1, 1, 3, 1, 2, 2, 1, 3): b = u * 0.022 * k; L.append((x + b / 2, z0 - h * 0.07, b, h * 0.14)); x += b + u * 0.034
    quadri(L, BLU, p, (0, -d / 2 - 0.0135, 0)); return p
def sagoma(n):                                     # prodotti stilizzati, alti circa 0,9
    if n == 'maglia': return [[(-.2, .45), (-.52, .26), (-.40, .03), (-.27, .11), (-.27, -.45), (.27, -.45), (.27, .11), (.40, .03), (.52, .26), (.2, .45), (.09, .37), (-.09, .37)]]
    if n == 'pantaloni': return [[(-.27, .45), (-.36, -.45), (-.09, -.45), (0, .10), (.09, -.45), (.36, -.45), (.27, .45)]]
    if n == 'flacone': return [tondo(.62, .62, .07, 0, -.14), ][:1] + [tondo(.26, .22, .03, 0, .33)]
    return [[(-.44, -.42), (.44, -.42), (.35, .13), (.25, .13)] + [(.25 * math.cos(rad(a)), .15 + .28 * math.sin(rad(a))) for a in range(0, 181, 10)] + [(-.25, .13), (-.35, .13)], [(.17 * math.cos(rad(a)), .16 + .20 * math.sin(rad(a))) for a in range(0, 181, 10)]]
def ruota(R, denti, h=0.16):                       # profilo di una ruota dentata
    P = []
    for i in range(denti):
        for q, r in ((-0.30, R - h), (-0.17, R), (0.17, R), (0.30, R - h)): a = 2 * math.pi * (i + q) / denti; P.append((r * math.cos(a), r * math.sin(a)))
    return P
def ingranaggio(padre, pos, R, denti, m=None, spess=0.24):   # faccia verso -y, gira attorno a y
    g = vuoto('ruota', padre, pos); fori = [cerchio(R * 0.17, R * 0.50 * math.cos(rad(60 * i)), R * 0.50 * math.sin(rad(60 * i)), 40) for i in range(6)]
    lastra('ruota', [ruota(R, denti, 2.2 * R / denti * 1.1)] + fori, spess, m or ORO, 0.018, g); cilindro('mozzo', R * 0.20, spess + 0.14, ACCIAIO, 0.02, g, asse='y'); cilindro('perno', R * 0.08, spess + 0.24, ORO_L, 0.01, g, asse='y'); return g
def cartellino(padre, pos, testo, w=2.1, h=2.7, alt=0.40, z=1.40, base=True, m=None, spess=0.13):   # in piedi sulla sua base; pos = centro della base
    p = vuoto('cartellino', padre, pos); z0 = 0.33 if base else 0
    if base: cubo('base', w * 0.72, 0.8, 0.20, LACCA, 0.04, p, (0, 0, 0.13)); cubo('fascia', w * 0.725, 0.82, 0.03, ORO_L, 0.008, p, (0, 0, 0.16)); cubo('morsa', w * 0.48, 0.22, 0.16, ORO, 0.03, p, (0, 0, 0.29))
    m = m or AVORIO; lastra('corpo', [tondo(w, h, 0.10, 0, z0 + h / 2, tagli=w * 0.25), cerchio(0.10, 0, z0 + h - 0.31)], spess, m, 0.02, p); anello('occhiello', 0.12, 0.028, ORO_L, p, (0, -spess / 2 - 0.001, z0 + h - 0.31))
    if testo: scritta(testo, alt, BLU, p, (0, -spess / 2 - 0.003, z0 + z), 0.002, sm=0.001)
    return p
def colore(m, f, a, b, k, f0, f1): accendi(m, f, f0 + (f1 - f0) * k, mist(lin(a), lin(b), k), mist(lin(a), lin(b), k))
def luce_viva(L, f, pot, col=None):
    L.data.energy = pot; L.data.keyframe_insert('energy', frame=f)
    if col: L.data.color = col[:3]; L.data.keyframe_insert('color', frame=f)
def scambia(o, f, visibile): K(o, f, sca=1 if visibile else 0.0001)      # hide_render non passa ai figli: si rimpicciolisce il perno
def avanza(t, T): k = t / T; return 0.6 * k + 0.4 * dolce(k)      # camera: mai ferma, nemmeno in coda
