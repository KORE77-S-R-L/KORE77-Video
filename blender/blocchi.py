"""Reel vetrina: tre blocchi di vetro blu con un contatore d oro (CASSA, MAGAZZINO, SITO). Tutto geometria nostra, nessuna risorsa esterna.
Uso: blender -b --factory-startup -P blender/blocchi.py -- --scena a|b|m --fondo notte|avorio --quadri 0,60 | --da-a 0,120 --campioni 48 --scala 100 --out cartella
a: il Sito e fuori asse e segna 1; b: si riallinea, il contatore passa a 0, l asta d oro li attraversa; m: primissimo piano del contatore."""
import bpy, bmesh, sys, os, math, time, json
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]
def arg(n, d): return A[A.index('--' + n) + 1] if '--' + n in A else d
SCENA, FONDO, OUT = arg('scena', 'a'), arg('fondo', 'notte'), os.path.abspath(arg('out', 'fuori'))
FPS, N = 30, {'a': 96, 'b': 126, 'm': 75}[SCENA]
QUI = os.path.dirname(os.path.abspath(__file__)); os.makedirs(OUT, exist_ok=True)
def lin(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v] + [1]
def dolce(x): x = max(0, min(1, x)); return x * x * x * (x * (6 * x - 15) + 10)
def pesa(x):                                    # un oggetto con peso: si carica all indietro, parte, arriva veloce, batte e si assesta appena
    if x <= 0: return 0.0
    if x < 0.22: return -0.07 * (1 - math.cos(math.pi * x / 0.22)) / 2
    if x < 0.60: return -0.07 + 1.07 * ((x - 0.22) / 0.38) ** 2.2
    u = x - 0.60; return 1 - 0.030 * math.exp(-11 * u) * abs(math.sin(16 * u))
def scatta(x):                                  # arriva deciso, supera di poco e si ferma
    x = max(0, min(1, x)); return 1 - math.exp(-6.5 * x) * math.cos(7.5 * x) * (1 - x)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene

def mat(nome, col, **k):
    m = bpy.data.materials.new(nome); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(col)
    for n, v in k.items(): b.inputs[n.replace('_', ' ')].default_value = v
    return m
def graffi(m, forza, scala):                   # satinatura: la rugosita cambia appena, cosi il metallo non sembra plastica
    t = m.node_tree; n = t.nodes; b = n['Principled BSDF']; c = n.new('ShaderNodeTexCoord'); p = n.new('ShaderNodeMapping'); p.inputs['Scale'].default_value = scala
    r = n.new('ShaderNodeTexNoise'); r.inputs['Scale'].default_value = 6; r.inputs['Detail'].default_value = 4; u = n.new('ShaderNodeMapRange'); base = b.inputs['Roughness'].default_value
    u.inputs[3].default_value, u.inputs[4].default_value = base * (1 - forza), base * (1 + forza)
    t.links.new(c.outputs['Object'], p.inputs[0]); t.links.new(p.outputs[0], r.inputs['Vector']); t.links.new(r.outputs[0], u.inputs[0]); t.links.new(u.outputs[0], b.inputs['Roughness']); return m
ORO = graffi(mat('oro', 'D9B25F', Metallic=1.0, Roughness=0.22), 0.45, (1, 14, 14)); ORO_L = mat('oro_lucido', 'E2BD6B', Metallic=1.0, Roughness=0.09)
PIASTRA = mat('piastra', '1A2B52', Metallic=0.9, Roughness=0.42); SMALTO = mat('smalto', 'FBF3E2', Roughness=0.25); BLU = mat('blu', '0F1E3D', Roughness=0.2); AVORIO = mat('avorio', 'F6EEDD', Roughness=0.35); ROSSO = mat('rosso', 'B3261E', Roughness=0.22); SPENTO = mat('spento', '24365C', Roughness=0.3); UNO_M = mat('uno', 'F6EEDD', Roughness=0.35)
for m_, h_, e_ in ((SMALTO, 'FBF3E2', 0.22), (ROSSO, 'C22A20', 0.35), (AVORIO, 'F6EEDD', 0.25)): m_.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = lin(h_); m_.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = e_   # dentro il vetro la luce arriva poca: i numeri si devono leggere
VETRO = mat('vetro', 'FFFFFF', Roughness=0.0, IOR=1.46); VETRO.node_tree.nodes['Principled BSDF'].inputs['Transmission Weight'].default_value = 1
va = VETRO.node_tree.nodes.new('ShaderNodeVolumeAbsorption'); va.inputs['Color'].default_value = lin('4F86E8'); va.inputs['Density'].default_value = float(arg('tinta', '0.85'))
VETRO.node_tree.links.new(va.outputs[0], VETRO.node_tree.nodes['Material Output'].inputs['Volume'])

def link(o, padre=None): sc.collection.objects.link(o); o.parent = padre; return o
def cubo(nome, w, d, h, m, r, padre=None, pos=(0, 0, 0), seg=5):
    me = bpy.data.meshes.new(nome); b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=(w, d, h), verts=b.verts); b.to_mesh(me); b.free(); me.materials.append(m)
    o = link(bpy.data.objects.new(nome, me), padre); o.location = pos; o.visible_shadow = m is not VETRO; v = o.modifiers.new('b', 'BEVEL'); v.width = r; v.segments = seg; v.harden_normals = True
    for p in me.polygons: p.use_smooth = True
    return o
def prisma(nome, lati, r, lung, m, sm, padre=None, pos=(0, 0, 0), asse='x', liscio=False):
    me = bpy.data.meshes.new(nome); b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=lati, radius1=r, radius2=r, depth=lung); b.to_mesh(me); b.free(); me.materials.append(m)
    from mathutils import Matrix
    if asse == 'x': me.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
    o = link(bpy.data.objects.new(nome, me), padre); o.location = pos; v = o.modifiers.new('b', 'BEVEL'); v.width = sm; v.segments = 3; v.limit_method = 'ANGLE'; v.angle_limit = math.radians(25); v.harden_normals = True
    for p in me.polygons: p.use_smooth = True
    return o
FONT = bpy.data.fonts.load(os.path.join(QUI, '..', 'video', 'font', 'Montserrat-Bold.otf'))
def scritta(testo, alt, m, padre, pos, spess=0.012, centro=True, rot=(math.pi / 2, 0, 0)):
    c = bpy.data.curves.new(testo, 'FONT'); c.body = testo; c.font = FONT; c.size = alt / 0.7; c.extrude = spess; c.bevel_depth = 0.004; c.bevel_resolution = 2; c.align_x = 'CENTER' if centro else 'LEFT'; c.materials.append(m)
    c.space_character = 1.06; o = link(bpy.data.objects.new(testo, c), padre); o.rotation_euler = rot; o.location = pos; return o

# ---------- un blocco: vetro, anima d oro, contatore a sei facce ----------
W, D, H, PASSO, RT, XT = 3.3, 1.5, 1.42, 1.58, 0.62, 1.06
FACCIA = RT * math.cos(math.pi / 6)
def blocco(nome, z, cifre):
    p = link(bpy.data.objects.new('perno_' + nome, None)); p.location = (0, 0, z)
    cubo('vetro_' + nome, W, D, H, VETRO, 0.10, p, seg=6)
    for s in (-1, 1): cubo('guancia', 0.05, 1.12, 1.12, PIASTRA, 0.02, p, (XT + s * 0.48, 0, 0))           # le due piastre che reggono il contatore
    prisma('perno', 32, 0.07, 1.16, ORO_L, 0.01, p, (XT, 0, 0))
    t = link(bpy.data.objects.new('tamburo_' + nome, None), p); t.location = (XT, 0, 0); esa = prisma('esagono', 6, RT, 0.88, ORO, 0.018, t)
    esa.rotation_euler = (0, 0, 0)
    for i, c in enumerate(cifre):                                                                       # una faccia ogni 60 gradi, la prima verso la camera
        f = link(bpy.data.objects.new('faccia', None), t); f.rotation_euler = (math.radians(60 * i), 0, 0)
        rossa = nome == 'SITO' and c == '1'; cubo('smalto', 0.78, 0.02, 0.52, ROSSO if rossa else SMALTO if c != ' ' else SPENTO, 0.03, f, (0, -FACCIA - 0.004, 0), 3); c == ' ' or scritta(c, 0.40, UNO_M if rossa else BLU, f, (0, -FACCIA - 0.022, -0.20), 0.010)
    scritta(nome, 0.224, AVORIO, p, (-1.53, -D / 2 - 0.012, -0.112), 0.014, False)
    return p, t, esa
B = {n: blocco(n, z, c) for n, z, c in (('NEGOZIO', -PASSO, '0     '), ('MAGAZZINO', 0, '0     '), ('SITO', PASSO, '01    '))}
# esagono: con create_cone la prima faccia piatta va portata davanti (-y)
import itertools
me = B['SITO'][2].data
nz = min((p for p in me.polygons if abs(p.normal.x) < 0.1), key=lambda p: p.normal.y).normal; GIRO = math.atan2(nz.z, -nz.y)
for b in B.values(): b[2].rotation_euler = (GIRO, 0, 0)
UNO = math.radians(-60)                          # la faccia 1 davanti
ASTA = prisma('asta', 48, 0.085, 5.2, ORO_L, 0.03, None, (0, 0, 0), 'z'); PUNTA = 2.6
XA = 0.45

# ---------- fondo e luci: tre softbox lunghi, come sul set di un orologio ----------
def piano(nome, w, h, m, pos, rot): bpy.ops.mesh.primitive_plane_add(size=1, location=pos, rotation=rot); o = bpy.context.object; o.scale = (w, h, 1); o.data.materials.append(m); return o
NOTTE = FONDO == 'notte'
bpy.ops.mesh.primitive_grid_add(x_subdivisions=1, y_subdivisions=60, size=1); g = bpy.context.object; g.name = 'limbo'          # fondale curvo continuo
for v in g.data.vertices:
    k = v.co.y + 0.5; x = v.co.x * 90
    if k < 0.45: v.co = (x, -16 + k / 0.45 * 21, -2.42)
    else: a = min(1, (k - 0.45) / 0.3) * math.pi / 2; v.co = (x, 5 + 7 * math.sin(a), -2.42 + 7 * (1 - math.cos(a)) + max(0, k - 0.75) * 90)
for p in g.data.polygons: p.use_smooth = True
g.data.materials.append(mat('fondo', '16233F' if NOTTE else 'EADFC8', Roughness=0.32 if NOTTE else 0.5))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = lin('22345C' if NOTTE else 'F6EEDD'); w.node_tree.nodes['Background'].inputs[1].default_value = 0.10 if NOTTE else 0.5
if '--hdri' in A:                                # solo confronto: luce da studio di Poly Haven al posto del colore pieno del mondo
    e_ = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); e_.image = bpy.data.images.load(os.path.abspath(arg('hdri', ''))); w.node_tree.links.new(e_.outputs[0], w.node_tree.nodes['Background'].inputs[0]); w.node_tree.nodes['Background'].inputs[1].default_value = float(arg('hforza', '0.35'))
def luce(nome, pos, mira, w_, h_, pot, col):
    L = bpy.data.lights.new(nome, 'AREA'); L.shape = 'RECTANGLE'; L.size, L.size_y = w_, h_; L.energy = pot; L.color = lin(col)[:3]; o = link(bpy.data.objects.new(nome, L)); o.location = pos
    o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); return o
F = 1.0 if NOTTE else 0.75
luce('chiave', (-5.5, -5.0, 5.5), (0, 0, 0.4), 2.2, 7.0, 900 * F, 'FFF1DA'); luce('taglio', (5.2, 1.5, 2.0), (0, 0, 0), 0.7, 8.0, 430 * F, 'CFE0FF'); luce('dietro', (-3.6, 4.2, 1.2), (0, 0, 0), 1.0, 7.0, 520 * F, 'FFDFA6')
luce('alto', (0, 0.5, 7.5), (0, 0, 0), 5.0, 2.4, 420 * F, 'FFFFFF'); luce('alone', (0, 3.4, -1.6), (0, 11, 3.2), 5.0, 1.2, 900 if NOTTE else 200, '4F7BD8' if NOTTE else 'FFF4E0')
VIVA = luce('viva', (-3, -4.2, 0), (0, 0, 0), 1.1, 6.5, 0, 'FFE9BF')                                  # la lama di luce che scorre sul vetro

# ---------- movimento ----------
def stato(t):                                    # 1 = tutto fuori asse, 0 = allineato
    if SCENA != 'b': return 1.0
    return 1 - pesa((t - 0.20) / 0.90)            # attesa 0,2 s, carica, colpo a 0,74 s
for f in range(N + 1):
    t = f / FPS; s = stato(t); p, tam, _ = B['SITO']; respiro = 0.012 * math.sin(t * 1.7)
    p.rotation_euler = (0, 0, math.radians(-11 * s)); p.location = (0.30 * s, -0.12 * s, PASSO + 0.40 * s + respiro * s); p.keyframe_insert('location', frame=f); p.keyframe_insert('rotation_euler', frame=f)
    giro = scatta((t - 0.74) / 0.42) if SCENA == 'b' else 0
    tam.rotation_euler = (UNO * (1 - giro), 0, 0); tam.keyframe_insert('rotation_euler', frame=f)
    sp = dolce((t - 1.00) / 0.35) if SCENA == 'b' else 0                                                # girato via, il rosso si spegne: sotto lo zero non resta un 1 deformato
    for m_, h_, e_ in ((ROSSO, 'C22A20', 0.35), (UNO_M, 'F6EEDD', 0.25)):
        b_ = m_.node_tree.nodes['Principled BSDF'].inputs
        for n_, v_ in (('Base Color', [x + (y - x) * sp for x, y in zip(lin(h_), lin('24365C'))]), ('Emission Color', lin(h_)), ('Emission Strength', e_ * (1 - sp))): b_[n_].default_value = v_; b_[n_].keyframe_insert('default_value', frame=f)
    for nome_, forza_ in ('MAGAZZINO', 0.022), ('NEGOZIO', 0.010):                                   # il colpo si sente anche sotto
        if SCENA != 'b': break
        q_ = B[nome_][0]; z_ = q_.get('z0', None)
        if z_ is None: z_ = q_.location.z; q_['z0'] = z_
        u_ = t - 0.74; q_.location.z = z_ - (forza_ * math.exp(-10 * u_) * math.sin(26 * u_) if u_ > 0 else 0); q_.keyframe_insert('location', frame=f)
    su = dolce((t - 1.20) / 0.6) if SCENA == 'b' else 0                                                # l asta sale quando il foro torna in linea
    ASTA.location = (XA, 0.30, PASSO / 2 - 0.02 - PUNTA + su * (PASSO + 0.30)); ASTA.keyframe_insert('location', frame=f)
    k = (t - 1.70) / 1.3 if SCENA == 'b' else (t - 0.5) / 2.2 if SCENA == 'a' else t / 2.4
    VIVA.data.energy = (150 if SCENA == 'b' else 110) * max(0, math.sin(math.pi * max(0, min(1, k)))) ** 1.5; VIVA.data.keyframe_insert('energy', frame=f)
    VIVA.location = (-4.5 + 9 * k, -4.4, 0.4); VIVA.rotation_euler = (Vector((0, 0, 0.2)) - VIVA.location).to_track_quat('-Z', 'Y').to_euler(); VIVA.keyframe_insert('location', frame=f); VIVA.keyframe_insert('rotation_euler', frame=f)

cam = bpy.data.cameras.new('cam'); cam.lens = 70; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.clip_end = 200; co = link(bpy.data.objects.new('cam', cam)); sc.camera = co; co.rotation_mode = 'QUATERNION'
cam.dof.use_dof = True; cam.dof.aperture_fstop = {'a': 0.16, 'b': 0.16, 'm': 0.13}[SCENA]; cam.dof.aperture_blades = 9
def vista(t):                                    # centro, distanza, azimut, alzo, punto a fuoco: sempre in movimento, mai fermo
    k = t / (N / FPS); d = dolce(k) * 0.55 + k * 0.45
    if SCENA == 'm': return Vector((1.05 - 0.22 * d, -0.6, PASSO + 0.40)), 5.4 - 0.7 * d, 26 - 20 * d, 7 + 3 * d, Vector((1.1, -0.95, PASSO + 0.40))
    if SCENA == 'a': j = dolce(t / 2.1); return Vector((0.95 - 0.79 * j, 0, PASSO + 0.30 - 1.26 * j)), 7.6 + 8.0 * j + 0.5 * k, 15 - 9 * j - 2 * k, 9 - 1 * j, Vector((0.9, -0.85, PASSO + 0.35 - 0.9 * j))     # una sola carrellata: dal numero rosso ai tre blocchi
    j = dolce((t - 0.10) / 1.15); return Vector((0.05 + 1.10 * j, 0, 0.62 + 0.74 * j)), 17.6 - 8.7 * j - 0.7 * k, 8 - 11 * j - 5 * k, 8 + 3 * j + 2 * k, Vector((0.4 + 0.6 * j, -0.85, PASSO))     # parte larga, stringe sullo zero mentre scatta, poi avanza piano
for f in range(N + 1):
    c, dist, az, al, fu = vista(f / FPS); az, al = math.radians(az), math.radians(al); dire = Vector((math.sin(az) * math.cos(al), -math.cos(az) * math.cos(al), math.sin(al)))
    co.location = c + dire * dist; co.rotation_quaternion = (-dire).to_track_quat('-Z', 'Y'); cam.dof.focus_distance = (fu - co.location).dot(-dire)
    co.keyframe_insert('location', frame=f); co.keyframe_insert('rotation_quaternion', frame=f); cam.dof.keyframe_insert('focus_distance', frame=f)
for a in bpy.data.actions:
    for c in a.fcurves:
        for k in c.keyframe_points: k.interpolation = 'LINEAR'

# ---------- resa ----------
r = sc.render; r.resolution_x, r.resolution_y, r.fps = 1080, 1920, FPS; r.resolution_percentage = int(arg('scala', '100')); r.use_motion_blur = True; r.motion_blur_shutter = 0.5; r.use_persistent_data = True
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'; r.dither_intensity = 1; r.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = int(arg('campioni', '48')); c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03
c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 12; c.diffuse_bounces = 2; c.glossy_bounces = 5; c.transmission_bounces = 10; c.volume_bounces = 0; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 6
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(arg('esposizione', '0'))
tempi = {}
for f in (list(range(*[int(x) for x in arg('da-a', '').split(',')])) if '--da-a' in A else [int(x) for x in arg('quadri', '0').split(',')]):
    s = time.time(); sc.frame_set(f); r.filepath = os.path.join(OUT, 'q%04d.png' % f); bpy.ops.render.render(write_still=True); tempi[f] = round(time.time() - s, 1); print('TEMPO', SCENA, f, tempi[f], flush=True)
json.dump(tempi, open(os.path.join(OUT, 'tempi.json'), 'w'))
