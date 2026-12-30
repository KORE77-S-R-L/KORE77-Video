"""Raccolta di scene 3D per i video lunghi (29/12/2026): materiali, set, camera e resa comuni. Stessa ricetta della vetrina e di Sito lento (blocchi.py).
Tutta geometria nostra; unica risorsa esterna il carattere Montserrat (SIL OFL 1.1). Blender 4.5.18, Cycles su CPU, 1920x1080 a 30 fps.
Uso: blender -b --factory-startup --python-exit-code 1 -P scena_X.py -- --quadri 0,60 | --da-a 0,30  --campioni 16 --scala 100 --out cartella"""
import bpy, bmesh, sys, os, math, time, json
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]
def arg(n, d): return A[A.index('--' + n) + 1] if '--' + n in A else d
QUI = os.path.dirname(os.path.abspath(__file__)); FPS = 30; rad = math.radians
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene

# ---------- curve di movimento (0-1) ----------
def lim(x): return max(0.0, min(1.0, x))
def dolce(x): x = lim(x); return x * x * x * (x * (6 * x - 15) + 10)
def scatta(x): x = lim(x); return 1 - math.exp(-6.5 * x) * math.cos(7.5 * x) * (1 - x)      # arriva deciso, supera di poco, si ferma
def mist(a, b, k): return [x + (y - x) * k for x, y in zip(a, b)]
def lin(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v] + [1]

# ---------- materiali ----------
def mat(nome, col, **k):
    m = bpy.data.materials.new(nome); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(col)
    for n, v in k.items(): b.inputs[n.replace('_', ' ')].default_value = v
    return m
def bsdf(m): return m.node_tree.nodes['Principled BSDF'].inputs
def grana(m, forza, scala, det=6):                # la rugosita cambia appena: il metallo non sembra plastica
    t = m.node_tree; n = t.nodes; b = n['Principled BSDF']; c = n.new('ShaderNodeTexCoord'); p = n.new('ShaderNodeMapping'); p.inputs['Scale'].default_value = scala
    r = n.new('ShaderNodeTexNoise'); r.inputs['Scale'].default_value = det; r.inputs['Detail'].default_value = 4; u = n.new('ShaderNodeMapRange'); base = b.inputs['Roughness'].default_value
    u.inputs[3].default_value, u.inputs[4].default_value = base * (1 - forza), base * (1 + forza)
    t.links.new(c.outputs['Object'], p.inputs[0]); t.links.new(p.outputs[0], r.inputs['Vector']); t.links.new(r.outputs[0], u.inputs[0]); t.links.new(u.outputs[0], b.inputs['Roughness']); return m
def carta(m, forza=0.10, scala=55):               # grana fine in rilievo: carta e cartone veri, non plastica
    t = m.node_tree; n = t.nodes; c = n.new('ShaderNodeTexCoord'); r = n.new('ShaderNodeTexNoise'); r.inputs['Scale'].default_value = scala; r.inputs['Detail'].default_value = 6; b = n.new('ShaderNodeBump'); b.inputs['Strength'].default_value = forza; b.inputs['Distance'].default_value = 0.02
    t.links.new(c.outputs['Object'], r.inputs['Vector']); t.links.new(r.outputs[0], b.inputs['Height']); t.links.new(b.outputs[0], n['Principled BSDF'].inputs['Normal']); return m
ORO = grana(mat('oro', 'D9B25F', Metallic=1.0, Roughness=0.24), 0.15, (2, 2, 40), 3); ORO_L = mat('oro_lucido', 'E2BD6B', Metallic=1.0, Roughness=0.12)
PIASTRA = mat('piastra', '1A2B52', Metallic=0.9, Roughness=0.42); LACCA = mat('lacca', '1B3060', Roughness=0.34, Coat_Weight=0.6, Coat_Roughness=0.12)
AVORIO = carta(mat('avorio', 'F7EEDC', Roughness=0.5)); BLU = mat('blu', '0F1E3D', Roughness=0.3)
def vetro(tinta=0.55):
    m = mat('vetro', 'FFFFFF', Roughness=0.0, IOR=1.46, Transmission_Weight=1.0); t = m.node_tree
    v = t.nodes.new('ShaderNodeVolumeAbsorption'); v.inputs['Color'].default_value = lin('4F86E8'); v.inputs['Density'].default_value = tinta
    t.links.new(v.outputs[0], t.nodes['Material Output'].inputs['Volume']); return m
def luminoso(nome, col, forza=0.0, base=None, **k):   # materiale con luce propria, da animare con accendi()
    m = mat(nome, base or col, **k); bsdf(m)['Emission Color'].default_value = lin(col); bsdf(m)['Emission Strength'].default_value = forza; return m
ORO_V = luminoso('oro_vivo', 'E0A83A', 0.20, 'E0AE4E', Metallic=0.8, Roughness=0.30)      # oro che resta oro anche dove i softbox non si riflettono
ORO_P = mat('oro_pieno', 'E2B455', Metallic=1.0, Roughness=0.30)      # oro vero dentro il vetro: lo accendono solo le luci di luci_oro()
ORO_C, ROSSO_C, AVO_C = lin('F2C464'), lin('E5342A'), lin('F6EEDD')
def accendi(m, f, forza=None, col=None, base=None):
    b = bsdf(m)
    for n, v in (('Emission Strength', forza), ('Emission Color', col), ('Base Color', base)):
        if v is not None: b[n].default_value = v; b[n].keyframe_insert('default_value', frame=f)

# ---------- forme ----------
def link(o, padre=None): sc.collection.objects.link(o); o.parent = padre; return o
def vuoto(nome, padre=None, pos=(0, 0, 0), rot=(0, 0, 0)): o = link(bpy.data.objects.new(nome, None), padre); o.location = pos; o.rotation_euler = rot; return o
def smussa(o, r, seg=4):
    v = o.modifiers.new('b', 'BEVEL'); v.width = r; v.segments = seg; v.limit_method = 'ANGLE'; v.angle_limit = rad(25); v.harden_normals = True
    for p in o.data.polygons: p.use_smooth = True
    return o
def cubo(nome, w, d, h, m, r, padre=None, pos=(0, 0, 0), rot=(0, 0, 0), seg=4):
    me = bpy.data.meshes.new(nome); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=(w, d, h), verts=b.verts); b.to_mesh(me); b.free(); me.materials.append(m)
    o = link(bpy.data.objects.new(nome, me), padre); o.location = pos; o.rotation_euler = rot; o.visible_shadow = not m.name.startswith('vetro'); return smussa(o, r, seg)
def cilindro(nome, r, lung, m, sm, padre=None, pos=(0, 0, 0), asse='z', lati=96, r2=None):
    from mathutils import Matrix
    me = bpy.data.meshes.new(nome); b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=lati, radius1=r, radius2=r if r2 is None else r2, depth=lung); b.to_mesh(me); b.free(); me.materials.append(m)
    if asse == 'x': me.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
    if asse == 'y': me.transform(Matrix.Rotation(math.pi / 2, 4, 'X'))
    o = link(bpy.data.objects.new(nome, me), padre); o.location = pos; return smussa(o, sm, 3)
def sfera(nome, r, m, padre=None, pos=(0, 0, 0)):
    me = bpy.data.meshes.new(nome); b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=64, v_segments=32, radius=r); b.to_mesh(me); b.free(); me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    o = link(bpy.data.objects.new(nome, me), padre); o.location = pos; return o
def anello(nome, R, r, m, padre=None, pos=(0, 0, 0), rot=(math.pi / 2, 0, 0)):
    c = bpy.data.curves.new(nome, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 6; s = c.splines.new('POLY'); s.points.add(95); s.use_cyclic_u = True
    for i, p in enumerate(s.points): a = 2 * math.pi * i / 96; p.co = (R * math.cos(a), R * math.sin(a), 0, 1)
    c.materials.append(m); o = link(bpy.data.objects.new(nome, c), padre); o.location = pos; o.rotation_euler = rot; return o
def filo(nome, punti, r, m, padre=None):          # tubo lungo una spezzata morbida
    c = bpy.data.curves.new(nome, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 6; c.use_fill_caps = True; s = c.splines.new('POLY'); s.points.add(len(punti) - 1)
    for p, q in zip(s.points, punti): p.co = (*q, 1)
    s.use_smooth = True; c.materials.append(m); return link(bpy.data.objects.new(nome, c), padre)
def tondo(w, h, r, cx=0, cy=0, tagli=None, n=10):  # rettangolo ad angoli tondi; tagli: smusso dritto degli angoli alti (cartellino)
    P = []
    for sx, sy, a0 in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)):
        if tagli and sy > 0:
            a, b = (cx + sx * w / 2, cy + h / 2 - tagli), (cx + sx * (w / 2 - tagli), cy + h / 2); P += [a, b] if sx > 0 else [b, a]; continue
        for i in range(n + 1): a = rad(a0 + 90 * i / n); P.append((cx + sx * (w / 2 - r) + r * math.cos(a), cy + sy * (h / 2 - r) + r * math.sin(a)))
    return P
def cerchio(r, cx=0, cy=0, n=64): return [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
def lastra(nome, profili, spess, m, sm=0.015, padre=None, pos=(0, 0, 0), rot=(math.pi / 2, 0, 0)):   # sagoma piena con i suoi fori, bordi smussati, faccia verso -y
    c = bpy.data.curves.new(nome, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = spess / 2 - sm; c.bevel_depth = sm; c.bevel_resolution = 3; c.offset = -sm
    for P in profili:
        s = c.splines.new('POLY'); s.points.add(len(P) - 1); s.use_cyclic_u = True
        for p, q in zip(s.points, P): p.co = (q[0], q[1], 0, 1)
    c.materials.append(m); o = link(bpy.data.objects.new(nome, c), padre); o.location = pos; o.rotation_euler = rot; return o
_f = [p for p in (os.path.join(QUI, 'Montserrat-Bold.otf'), os.path.join(QUI, '..', 'video', 'font', 'Montserrat-Bold.otf')) if os.path.exists(p)]
FONT = bpy.data.fonts.load(_f[0])
def scritta(testo, alt, m, padre, pos, spess=0.012, rot=(math.pi / 2, 0, 0), spazio=1.04, sm=0.004):   # pos: centro in basso della scritta; alt: altezza delle maiuscole
    c = bpy.data.curves.new(testo, 'FONT'); c.body = testo; c.font = FONT; c.size = alt / 0.7; c.extrude = spess; c.bevel_depth = sm; c.bevel_resolution = 2; c.align_x = 'CENTER'; c.space_character = spazio
    c.materials.append(m); o = link(bpy.data.objects.new('t_' + testo, c), padre); o.rotation_euler = rot; o.location = pos; return o
def spunta(m, padre, pos, l=0.5):                 # segno di spunta spesso, estruso
    s = 0.13 * l / 0.5; P = [(-0.5 * l, 0.02 * l), (-0.5 * l + s * .7, 0.02 * l + s * .7), (-0.13 * l, -0.35 * l + s * 1.4), (0.5 * l - s * .7, 0.28 * l + s * 1.0), (0.5 * l, 0.28 * l + s * .3), (-0.13 * l, -0.35 * l)]
    return lastra('spunta', [P], 0.07, m, 0.012, padre, pos)
def croce(m, padre, pos, l=0.5):
    s = 0.050 * l / 0.5; h = 0.50 * l; P = []
    for a in (0, 90, 180, 270):
        c, q = math.cos(rad(a + 45)), math.sin(rad(a + 45))
        for x, y in ((s, s), (h, s), (h, -s)): P.append((x * c - y * q, x * q + y * c))
    # contorno in ordine: per ogni braccio angolo interno, punta alta, punta bassa
    Q = []
    for i in range(4): Q += [P[i * 3 + 2], P[i * 3 + 1], P[i * 3]]
    return lastra('croce', [Q], 0.07, m, 0.012, padre, pos)

# ---------- rullo a sei facce, come nella vetrina ----------
class Contatore:
    """Quattro caselle: euro, centinaia, decine, unita. Da € 120 a € 135: le decine salgono di una faccia, le unita di cinque."""
    def __init__(s, padre, R=0.62, passo=0.66, pos=(0, 0, 0), luce=0.12):
        s.p = vuoto('contatore', padre, pos); s.R = R; s.passo = passo; s.r = {}; s.smalto = luminoso('smalto', 'FBF3E2', luce, Roughness=0.3); s.cifra = mat('cifra', '0F1E3D', Roughness=0.3)
        for i, (k, facce) in enumerate((('e', '€'), ('c', '1'), ('d', '234567'), ('u', '012345'))):
            t = vuoto('rullo_' + k, s.p, ((i - 1.5) * passo, 0, 0)); s.r[k] = t
            P = [(-R * math.cos(rad(30 + 60 * j)), R * math.sin(rad(30 + 60 * j))) for j in range(6)]        # vertici in (y, z): la prima faccia piatta guarda -y
            me = bpy.data.meshes.new('esa'); L = passo * 0.96 / 2; me.from_pydata([(x, y, z) for x in (-L, L) for y, z in P], [], [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6)] + [(j, j + 6, (j + 1) % 6 + 6, (j + 1) % 6) for j in range(6)])
            b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free(); me.materials.append(ORO); smussa(link(bpy.data.objects.new('esa', me), t), 0.015, 3)
            ap = R * math.cos(rad(30))
            for j in range(6):
                q = vuoto('faccia', t, rot=(rad(60 * j), 0, 0)); cubo('smalto', passo * 0.86, 0.03, R * 0.88, s.smalto, 0.012, q, (0, -ap, 0), seg=2)
                if j < len(facce): scritta(facce[j], R * 0.72, s.cifra, q, (0, -ap - 0.018, -R * 0.25), 0.003, sm=0.002)
    def segna(s, f, k):                           # k 0 = € 120, 1 = € 135, con lo scatto delle facce
        u = k * 5; n = min(4, int(u)); u = 5.0 if k >= 1 else n + dolce((u - n) * 1.25)
        s.r['u'].rotation_euler.x = rad(-60 * u); s.r['d'].rotation_euler.x = rad(-60 * dolce((k - 0.45) / 0.4))
        for r in ('u', 'd'): s.r[r].keyframe_insert('rotation_euler', frame=f)

def blocco_prezzo(nome, V, W=3.6, D=1.75, H=2.35):   # blocco di vetro con dentro il contatore, la voce e la barra di luce
    p = vuoto('p_' + nome, None, (0, 0, H / 2 + 0.02)); cubo('vetro_' + nome, W, D, H, V, 0.10, p, seg=6); L = 2.98
    for z in (-0.24, 1.02): cubo('piastra', L, 1.2, 0.05, PIASTRA, 0.02, p, (0, 0.05, z))
    for s in (-1, 1): cubo('guancia', 0.05, 1.2, 1.22, PIASTRA, 0.02, p, (s * (L / 2 - 0.03), 0.05, 0.39))
    lastra('cornice', [tondo(L, 1.26, 0.06, 0, 0.39), tondo(2.80, 0.60, 0.05, 0, 0.39)], 0.05, LACCA, 0.012, p, (0, -0.56, 0)); lastra('filo', [tondo(2.92, 0.72, 0.09, 0, 0.39), tondo(2.80, 0.60, 0.05, 0, 0.39)], 0.05, ORO_P, 0.014, p, (0, -0.60, 0))
    c = Contatore(p, 0.60, 0.70, (0, 0.05, 0.39), 0.16); m = luminoso('voce_' + nome, 'F6EEDD', 1.2, Roughness=0.35); scritta(nome, 0.27, m, p, (0, -D / 2 - 0.012, -0.72), 0.012)
    b = luminoso('barra_' + nome, 'F2C464', 4.0, Roughness=0.3); cubo('barra', 2.9, 0.06, 0.06, b, 0.02, p, (0, -D / 2 + 0.2, -0.95), seg=3)
    return p, c, m, b, luce('dentro', (0, -0.45, -0.45), None, 0.25, 0, 60, 'F2C464', 'POINT', p)

# ---------- set: fondale curvo, softbox lunghi ----------
def luce(nome, pos, mira, w, h, pot, col, tipo='AREA', padre=None):
    L = bpy.data.lights.new(nome, tipo); L.energy = pot; L.color = lin(col)[:3]; o = link(bpy.data.objects.new(nome, L), padre); o.location = pos
    if tipo == 'AREA': L.shape = 'RECTANGLE'; L.size, L.size_y = w, h; o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); o.visible_transmission = False
    else: L.shadow_soft_size = w; o.visible_camera = o.visible_transmission = o.visible_glossy = False
    return o
def set_studio(k=1.0, fondo='1D2B4A', alone=1.0):
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=1, y_subdivisions=80, size=1); g = bpy.context.object; g.name = 'limbo'
    for v in g.data.vertices:
        q = v.co.y + 0.5; x = v.co.x * 120
        if q < 0.45: v.co = (x, -22 + q / 0.45 * 29, 0)
        else: a = min(1, (q - 0.45) / 0.35) * math.pi / 2; v.co = (x, 7 + 7 * math.sin(a), 7 * (1 - math.cos(a)) + max(0, q - 0.8) * 120)
    for p in g.data.polygons: p.use_smooth = True
    g.data.materials.append(grana(mat('fondo', fondo, Roughness=0.56), 0.08, (0.6, 0.6, 0.6), 3))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = lin('2A3F70'); b.inputs[1].default_value = 0.22
    luce('chiave', (-6.5, -7.0, 8.5), (0, 0, 1.2), 3.0, 6.0, 1900 * k, 'FFEFD6'); luce('taglio', (7.5, 1.5, 5.0), (0, 0, 1.4), 0.9, 8.0, 800 * k, 'CFE0FF'); luce('dietro', (-5.0, 5.0, 4.2), (0, 0, 1.2), 1.0, 7.0, 800 * k, 'FFDFA6')
    luce('alto', (0, 0.5, 9.5), (0, 0, 0), 6.0, 3.0, 700 * k, 'FFFFFF'); luce('alone', (0, 5.2, 0.6), (0, 13, 5.0), 8.0, 1.0, 1500 * k * alone, '7F9ACF')

def luci_oro(k=1.0):                             # due strisce basse davanti, legate al solo oro: il vetro e il piano non le vedono, il filo prende un riflesso che scorre con la camera
    c = bpy.data.collections.new('solo_oro')
    for o in sc.objects:
        if o.type in ('MESH', 'CURVE') and o.data.materials and o.data.materials[0] == ORO_P: c.objects.link(o)
    for x, w, p in ((-3.2, 2.2, 420), (3.6, 1.0, 260), (0.4, 9.0, 160)):
        l = luce('oro', (x, -10.5, -0.6), (x * 0.3, 0, 1.4), w, 5.0, p * k, 'FFE9C4'); l.light_linking.receiver_collection = c; l.light_linking.blocker_collection = c; l.visible_camera = False

# ---------- camera e resa ----------
def camera(N, vista, lente=70):                   # vista(t) -> centro, distanza, azimut, alzo, diaframma [, punto a fuoco]
    cam = bpy.data.cameras.new('cam'); cam.lens = lente; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.clip_end = 300; co = link(bpy.data.objects.new('cam', cam)); sc.camera = co; co.rotation_mode = 'QUATERNION'; cam.dof.use_dof = True; cam.dof.aperture_blades = 9
    for f in range(-1, N + 2):
        v = vista(f / FPS); c, dist, az, al = Vector(v[0]), v[1], rad(v[2]), rad(v[3]); d = Vector((math.sin(az) * math.cos(al), -math.cos(az) * math.cos(al), math.sin(al)))
        co.location = c + d * dist; co.rotation_quaternion = (-d).to_track_quat('-Z', 'Y'); cam.dof.aperture_fstop = v[4]; cam.dof.focus_distance = (Vector(v[5] if len(v) > 5 else v[0]) - co.location).dot(-d)
        co.keyframe_insert('location', frame=f); co.keyframe_insert('rotation_quaternion', frame=f); cam.dof.keyframe_insert('focus_distance', frame=f)
def K(o, f, loc=None, rot=None, sca=None):
    if loc is not None: o.location = loc; o.keyframe_insert('location', frame=f)
    if rot is not None: o.rotation_euler = rot; o.keyframe_insert('rotation_euler', frame=f)
    if sca is not None: o.scale = (sca,) * 3 if isinstance(sca, (int, float)) else sca; o.keyframe_insert('scale', frame=f)
def resa(nome, N):
    for a in bpy.data.actions:
        for c in a.fcurves:
            for k in c.keyframe_points: k.interpolation = 'LINEAR'
    r = sc.render; r.resolution_x, r.resolution_y, r.fps = 1920, 1080, FPS; r.resolution_percentage = int(arg('scala', '100')); r.use_motion_blur = True; r.motion_blur_shutter = 0.5; r.use_persistent_data = True
    r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'; r.dither_intensity = 1; r.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = int(arg('campioni', '16')); c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 12; c.diffuse_bounces = 2; c.glossy_bounces = 5; c.transmission_bounces = 10; c.volume_bounces = 0; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 6
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(arg('esposizione', '0')); sc.frame_start, sc.frame_end = 0, N - 1
    out = os.path.abspath(arg('out', 'fuori')); os.makedirs(out, exist_ok=True); tempi = {}
    lista = list(range(*[int(x) for x in arg('da-a', '').split(',')])) if '--da-a' in A else [int(x) for x in arg('quadri', '0').split(',')]
    for f in lista:
        s = time.time(); sc.frame_set(f); r.filepath = os.path.join(out, 'q%04d.png' % f); bpy.ops.render.render(write_still=True); tempi[f] = round(time.time() - s, 1); print('TEMPO', nome, f, tempi[f], flush=True)
    json.dump(tempi, open(os.path.join(out, 'tempi.json'), 'w'))
