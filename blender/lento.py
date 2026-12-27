"""Video lungo "Sito lento": gli stessi blocchi di vetro della vetrina (blocchi.py), in 16:9, senza contatore: MAGAZZINO, LISTINO, NEGOZI e, in V6, SITO.
Uso: blender -b --factory-startup -P blender/lento.py -- --pezzo V1|V2|V4|V5|V6 --quadri 0,60 | --da-a 0,120 --campioni 24 --scala 100 --out cartella
Ogni pezzo ha 1 secondo in piu prima e dopo. V2 continua nel primo piano di V3."""
import sys, os
P_ = sys.argv[sys.argv.index('--') + 1:]; PEZZO = P_[P_.index('--pezzo') + 1]
_t = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'blocchi.py'), encoding='utf-8').read().split('# ---------- ')
sez = {x.split('\n')[0].split(' ')[0]: x.split('\n', 1)[1] for x in _t[1:]}
exec(_t[0]); exec('XA = 0\nFACCIA = 0\n' + sez['fondo'])                  # materiali, forme, fondale e luci della vetrina, senza copiarli
DUR = {'V1': 10.3, 'V2': 7.2, 'V4': 11.5, 'V5': 5.9, 'V6': 9.2}[PEZZO]; N = round(DUR * FPS); LW, LD, LH, Z0 = 3.15, 1.5, 1.9, -1.2
def mist(a, b, k): return [x + (y - x) * k for x, y in zip(a, b)]
def blocco(nome):
    p = link(bpy.data.objects.new('p_' + nome, None)); cubo('vetro_' + nome, LW, LD, LH, VETRO, 0.10, p, seg=6)
    prisma('mozzo', 6, 0.46, LW - 0.5, PIASTRA, 0.02, p, (0, 0.18, 0.12))
    for s in (-1, 1): prisma('anello', 48, 0.30, 0.10, ORO_L, 0.02, p, (s * (LW / 2 - 0.20), 0.18, 0.12))
    m = mat('voce_' + nome, 'F6EEDD', Roughness=0.35); scritta(nome, 0.365, m, p, (0, -LD / 2 - 0.012, -0.16), 0.014)
    k = mat('barra_' + nome, 'E2BD6B', Roughness=0.3); cubo('barra', LW - 0.7, 0.05, 0.055, k, 0.02, p, (0, -LD / 2 + 0.16, -0.70), 3)
    L = bpy.data.lights.new('dentro_' + nome, 'POINT'); L.shadow_soft_size = 0.25; o = link(bpy.data.objects.new('dentro', L), p); o.location = (0, -0.2, -0.45); o.visible_camera = o.visible_transmission = o.visible_glossy = False   # la lampada illumina ma non si vede
    return p, m, k, L
NOMI = ['MAGAZZINO', 'LISTINO', 'NEGOZI'] + (['SITO'] if PEZZO == 'V6' else []); B = {n: blocco(n) for n in NOMI}; X = {'MAGAZZINO': -3.75, 'LISTINO': 0, 'NEGOZI': 3.75, 'SITO': 0}
ASTA = prisma('asta', 48, 0.115, 11.6, ORO_L, 0.03, None, (30, 0.18, Z0 + 0.12))
def posa(n, t):                                  # x, y, z, giro, acceso 0-1, rosso 0-1
    i = NOMI.index(n); x, y, z, g, a, r = X[n], 0, Z0, 0, 0, 0
    if PEZZO == 'V1': q = scatta((t - [4.5, 6.0, 7.2][i]) / 0.9); x, y, z, g, a = X[n] * 1.04, [0.45, 0.9, 0.3][i] - 0.55 * q, Z0 + [0.05, 0.22, 0.0][i] * (1 - q), [7, -5, -8][i] * (1 - 0.6 * q), dolce((t - [4.5, 6.0, 7.2][i]) / 0.35)
    if PEZZO == 'V2':
        if i: q = scatta((t - 0.85 - 0.18 * i) / 0.8); x += (0.45 if i == 1 else 0.15) * q; y, a = 0.6 - 2.0 * q, dolce((t - 0.85 - 0.18 * i) / 0.3)
        else: y, g, r = 0.6, 6, dolce((t - 3.3) / 1.2)
    if PEZZO == 'V4': q = scatta((t - 1.6 - 0.35 * [0, 1, 0.5][i]) / 1.7); x = X[n] * 1.06 + (((i - 1) * (LW + 0.05)) - X[n] * 1.06) * q; y, z, g, a = [0.7, -0.4, 0.3][i] * (1 - q), Z0 + [0.1, 0.35, 0.0][i] * (1 - q), [10, -7, -11][i] * (1 - q), 0.35 + 0.65 * dolce((t - 5.0) / 0.7)
    if PEZZO == 'V5':
        a = 1
        if not i: q = scatta((t - 1.0) / 0.6) - dolce((t - 2.1) / 0.5) + (scatta((t - 4.0) / 0.6) if t > 4 else 0); y, g, a, r = 2.4 * (1 - q), 9 * (1 - q), max(0, min(1, q)), 0
    if PEZZO == 'V6':
        q = scatta((t - 4.5 - 0.2 * (i % 3)) / 1.1)
        if n == 'SITO': y, z, a = -2.6, Z0, dolce((t - 5.7) / 0.5)
        else: x, y, z, g, a = X[n] * 0.98, 1.9, Z0 + 0.95, [15, -6, -9][i] * (1 - q), 0.15 + 0.85 * q; z += [0.25, 0.1, 0.0][i] * (1 - q)
    return x, y, z, g, a, r
def vista(t):
    k = t / DUR; d = dolce(k) * 0.4 + k * 0.6
    if PEZZO == 'V1': return Vector((0.12, 0, Z0 + 0.10)), 14.6 - 1.2 * d, -8 + 13 * d, 7 + 3 * d, 0.24
    if PEZZO == 'V2': j = dolce((t - 3.0) / 3.2); return Vector((0.35 - 4.35 * j, 0.6 * j, Z0 + 0.1)), 14.9 - 0.5 * k - 7.0 * j, 6 - 4 * k - 8 * j, 9 - 3 * j, 0.24
    if PEZZO == 'V4': return Vector((0, 0, Z0 + 0.10)), 14.4 - 2.2 * dolce(t / 6.5) - 0.3 * k, 10 - 25 * d, 7 + 5 * d, 0.24
    if PEZZO == 'V5': return Vector((0, 0.3, Z0 + 0.1)), 13.6 - 0.8 * d, 12 - 8 * d, 10, 0.24
    return Vector((0, 0, Z0 + 0.45)), 15.0 - 1.5 * d, -7 + 12 * d, 13 - 2 * d, 0.22
cam = bpy.data.cameras.new('cam'); cam.lens = 70; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.clip_end = 200; co = link(bpy.data.objects.new('cam', cam)); sc.camera = co; co.rotation_mode = 'QUATERNION'; cam.dof.use_dof = True; cam.dof.aperture_blades = 9
VIVA.data.energy = 0; bpy.data.lights['chiave'].energy *= 0.7
for n_ in ('dietro', 'taglio', 'chiave', 'alone'): bpy.data.objects[n_].visible_transmission = False      # dietro il vetro si vedevano le lampade: MAGAZZINO sembrava acceso anche da spento
 AV, RO, OR = lin('F6EEDD'), lin('E5342A'), lin('F2C464')
def chiave(m, col, f, e): b = m.node_tree.nodes['Principled BSDF']; s_, c_ = b.inputs['Emission Strength'], b.inputs['Emission Color']; s_.default_value = e; c_.default_value = col; s_.keyframe_insert('default_value', frame=f); c_.keyframe_insert('default_value', frame=f)
for f in range(N + 1):
    t = f / FPS
    for n in NOMI:
        x, y, z, g, a, r = posa(n, t); p, m, k, L = B[n]; p.location = (x, y, z); p.rotation_euler = (0, 0, math.radians(g)); p.keyframe_insert('location', frame=f); p.keyframe_insert('rotation_euler', frame=f)
        chiave(m, mist(AV, lin('FFB9A8'), r), f, 0.02 + 0.80 * max(a, r)); bc = m.node_tree.nodes['Principled BSDF'].inputs['Base Color']; bc.default_value = mist(lin('8490AC'), AV, max(a, r)); bc.keyframe_insert('default_value', frame=f); chiave(k, mist(OR, RO, r), f, 6.0 * max(a, 0.55 * r)); L.energy = 95 * max(a, r); L.color = mist(OR, RO, r)[:3]; L.keyframe_insert('energy', frame=f); L.keyframe_insert('color', frame=f)
    s = dolce((t - 4.35) / 1.3) if PEZZO == 'V4' else 0; ASTA.location = (14 * (1 - s), 0.18, Z0 + 0.12); ASTA.hide_render = PEZZO != 'V4'; ASTA.keyframe_insert('location', frame=f)
    c, dist, az, al, st = vista(t); az, al = math.radians(az), math.radians(al); dire = Vector((math.sin(az) * math.cos(al), -math.cos(az) * math.cos(al), math.sin(al)))
    co.location = c + dire * dist; co.rotation_quaternion = (-dire).to_track_quat('-Z', 'Y'); cam.dof.aperture_fstop = st; cam.dof.focus_distance = (Vector((c.x, -2.6 - LD / 2 if PEZZO == 'V6' else c.y - LD / 2, c.z)) - co.location).dot(-dire)
    co.keyframe_insert('location', frame=f); co.keyframe_insert('rotation_quaternion', frame=f); cam.dof.keyframe_insert('focus_distance', frame=f)
for a in bpy.data.actions:
    for c in a.fcurves:
        for k in c.keyframe_points: k.interpolation = 'LINEAR'
exec(sez['resa'].replace('r.resolution_x, r.resolution_y, r.fps = 1080, 1920, FPS', 'r.resolution_x, r.resolution_y, r.fps = 1920, 1080, FPS').replace("'TEMPO', SCENA", "'TEMPO', PEZZO"))
