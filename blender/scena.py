"""Scena di prova per i reel (2026-12-25): scaffale di magazzino con i pacchi pronti e un posto vuoto. Nessun marchio, nessun testo:
le scritte si aggiungono dopo, sulla camera ferma. Uso: blender -b --factory-startup -P blender/scena.py -- --risorse cartella --out cartella --quadri 0,60"""
import bpy, bmesh, sys, os, math, time, json, random
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
A = sys.argv[sys.argv.index('--') + 1:]
def arg(n, d): return A[A.index('--' + n) + 1] if '--' + n in A else d
RIS, OUT = os.path.abspath(arg('risorse', 'ris')), os.path.abspath(arg('out', 'fuori'))
FPS, DUR, FERMA = 30, float(arg('durata', '3')), float(arg('ferma', '2.3'))      # la camera si ferma a FERMA secondi
random.seed(77); os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def lin(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v] + [1]
def mat(nome): m = bpy.data.materials.new(nome); m.use_nodes = True; return m, m.node_tree, m.node_tree.nodes['Principled BSDF']

# ---------- materiali ----------
def da_foto(nome, scala, tinta=None):
    m, t, b = mat(nome); n = t.nodes; co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scala,) * 3
    t.links.new(co.outputs['Object'], mp.inputs[0])
    def im(k, dati):
        i = n.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(RIS, nome + '_' + k + '.jpg'))
        if dati: i.image.colorspace_settings.name = 'Non-Color'
        t.links.new(mp.outputs[0], i.inputs[0]); return i.outputs[0]
    c = im('Diffuse', False)
    if tinta:
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; t.links.new(c, x.inputs[6]); x.inputs[7].default_value = lin(tinta); c = x.outputs[2]
    t.links.new(c, b.inputs['Base Color']); t.links.new(im('Rough', True), b.inputs['Roughness'])
    q = n.new('ShaderNodeNormalMap'); q.inputs[0].default_value = 0.6; t.links.new(im('nor_gl', True), q.inputs[1]); t.links.new(q.outputs[0], b.inputs['Normal']); return m
def cartone(k):                              # cartone nuovo: fibra fine, onda appena visibile, tono un po diverso da scatola a scatola
    m, t, b = mat('cartone%d' % k); n = t.nodes; co = n.new('ShaderNodeTexCoord')
    r = n.new('ShaderNodeTexNoise'); r.inputs['Scale'].default_value = 120; r.inputs['Detail'].default_value = 6; r.inputs['Roughness'].default_value = 0.72
    s = n.new('ShaderNodeMapping'); s.inputs['Scale'].default_value = (1, 1, 1.7); t.links.new(co.outputs['Object'], s.inputs[0]); t.links.new(s.outputs[0], r.inputs['Vector'])
    f = n.new('ShaderNodeValToRGB'); base = random.uniform(0.92, 1.08); e = f.color_ramp.elements
    c0, c1 = lin('AE8759'), lin('BC966A'); e[0].position, e[1].position = 0.25, 0.75
    e[0].color = [min(1, x * base) for x in c0[:3]] + [1]; e[1].color = [min(1, x * base) for x in c1[:3]] + [1]
    t.links.new(r.outputs[0], f.inputs[0]); t.links.new(f.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.82; b.inputs['Specular IOR Level'].default_value = 0.25
    w = n.new('ShaderNodeTexWave'); w.bands_direction = 'X'; w.inputs['Scale'].default_value = 52; t.links.new(co.outputs['Object'], w.inputs['Vector'])
    x = n.new('ShaderNodeMath'); x.operation = 'MULTIPLY_ADD'; x.inputs[1].default_value = 0.25; t.links.new(w.outputs[1], x.inputs[0]); t.links.new(r.outputs[0], x.inputs[2])
    p = n.new('ShaderNodeBump'); p.inputs['Strength'].default_value = 0.1; p.inputs['Distance'].default_value = 0.002; t.links.new(x.outputs[0], p.inputs['Height']); t.links.new(p.outputs[0], b.inputs['Normal']); return m
CART = [cartone(k) for k in range(6)]
def liscio(nome, h, ruv, spec=0.4): m, t, b = mat(nome); b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = ruv; b.inputs['Specular IOR Level'].default_value = spec; return m
NASTRO, FESSURA, CARTA, ORO = liscio('nastro', 'B58F5F', 0.28, 0.5), liscio('fessura', '2A1D10', 1, 0), liscio('carta', 'F4EFE4', 0.6), liscio('oro', 'C9A962', 0.45)
def etichetta(k):                            # etichetta di spedizione senza parole: righe grigie e un codice a barre inventato
    W, H = 300, 200; R = random.Random(k); px = [0.93] * (W * H)
    def rett(x, y, w, h, v):
        for j in range(y, y + h):
            for i in range(x, min(x + w, W)): px[j * W + i] = v
    x = 20
    while x < 190: s = R.choice((2, 3, 5)); rett(x, 18, s, 62, 0.04); x += s + R.choice((2, 3, 4))
    for i, l in enumerate((R.randint(110, 170), R.randint(80, 150), R.randint(100, 160))): rett(20, 164 - i * 24, l, 9, 0.3)
    q0, q1 = 212, 112                        # codice quadrato inventato, 17 moduli: non e leggibile
    for a in range(17):
        for b in range(17):
            if R.random() < 0.5: rett(q0 + a * 4, q1 + b * 4, 4, 4, 0.08)
    for a, b in ((0, 0), (0, 10), (10, 10)):
        rett(q0 + a * 4, q1 + b * 4, 28, 28, 0.08); rett(q0 + a * 4 + 4, q1 + b * 4 + 4, 20, 20, 0.93); rett(q0 + a * 4 + 8, q1 + b * 4 + 8, 12, 12, 0.08)
    im = bpy.data.images.new('et%d' % k, W, H); im.pixels = [v for p in px for v in (p, p, p * 0.98, 1)]; im.pack()
    m, t, b = mat('et%d' % k); i = t.nodes.new('ShaderNodeTexImage'); i.image = im; t.links.new(i.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.5; return m
ETI = [etichetta(k) for k in range(8)]

# ---------- oggetti ----------
def ogg(nome, bm, m):
    me = bpy.data.meshes.new(nome); bm.to_mesh(me); bm.free(); me.materials.append(m); o = bpy.data.objects.new(nome, me); sc.collection.objects.link(o); return o
def cubo(nome, w, d, h, m, sm=0.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    if sm: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=sm, segments=3, profile=0.6, affect='EDGES')
    return ogg(nome, bm, m)
def foglio(nome, w, h, m):                   # rettangolo verticale rivolto verso la camera (-Y), con le coordinate dell immagine
    bm = bmesh.new(); v = [bm.verts.new((x * w / 2, 0, z * h / 2)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; f = bm.faces.new(v); u = bm.loops.layers.uv.new()
    for l, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[u].uv = c
    return ogg(nome, bm, m)
def pacco(x, y, z, w, d, h, gira, eti=True):
    c = cubo('pacco', w, d, h, random.choice(CART), 0.0035); c.location = (x, y, z + h / 2 + 0.0005); c.rotation_euler.z = gira
    def su(o, p): o.parent = c; o.location = p
    su(cubo('fessura', 0.0022, d * 0.985, 0.0008, FESSURA), (0, 0, h / 2)); su(cubo('nastro', 0.05, d + 0.0008, 0.0006, NASTRO), (0, 0, h / 2 + 0.0004))
    su(cubo('nastro', 0.05, 0.0006, min(0.055, h * 0.3), NASTRO), (0, -d / 2 - 0.0003, h / 2 - min(0.055, h * 0.3) / 2))
    if eti: lw = min(0.12, w * 0.5); e = foglio('eti', lw, lw * 2 / 3, random.choice(ETI)); su(e, (random.choice((-1, 1)) * (w / 2 - lw / 2 - 0.02), -d / 2 - 0.0008, -h * 0.12)); e.rotation_euler.y = random.uniform(-0.03, 0.03)
with bpy.data.libraries.load(os.path.join(RIS, 'steel_frame_shelves_01', 'steel_frame_shelves_01.blend')) as (da, a): a.objects = da.objects
pezzi = [o for o in a.objects if o and o.type == 'MESH']; mat_inv = []
for o in pezzi: sc.collection.objects.link(o)
bpy.context.view_layer.update()
pt = [o.matrix_world @ Vector(v) for o in pezzi for v in o.bound_box]; mn = Vector([min(p[i] for p in pt) for i in range(3)]); mx = Vector([max(p[i] for p in pt) for i in range(3)]); dim = mx - mn
print('SCAFFALE', [round(x, 3) for x in dim], len(pezzi))
quote = {}                                   # altezze dei ripiani: facce orizzontali rivolte in su, raggruppate per quota
for o in pezzi:
    for p in o.data.polygons:
        if (o.matrix_world.to_3x3() @ p.normal).normalized().z > 0.99: q = round((o.matrix_world @ p.center).z - mn.z, 2); quote[q] = quote.get(q, 0) + p.area
rip = sorted(q for q, ar in quote.items() if ar > 0.15 * max(quote.values())); fini = []
for q in rip:
    if fini and q - fini[-1] < 0.08: fini[-1] = q
    else: fini.append(q)
print('RIPIANI', fini)
PASSO = dim.x + 0.03; radici = [o for o in pezzi if o.parent not in pezzi]
for k in (-2, -1, 1, 2):
    for o in pezzi: c = o.copy(); sc.collection.objects.link(c); c.parent = None; c.matrix_world = o.matrix_world.copy(); c.location.x += k * PASSO
cx, cy = (mn.x + mx.x) / 2, (mn.y + mx.y) / 2; utile, prof = dim.x - 0.12, dim.y
CEN = min(range(1, len(fini) - 1), key=lambda i: abs(fini[i] - 1.2)); VUOTO = 0.34; luce_h = fini[CEN + 1] - fini[CEN] - 0.05
for k in range(-2, 3):
    for i, z in enumerate(fini[:-1]):
        lim = fini[i + 1] - z - 0.06; x0, x1 = cx + k * PASSO - utile / 2, cx + k * PASSO + utile / 2; x = x0
        while x < x1 - 0.17:
            w = min(random.choice((0.2, 0.24, 0.28, 0.33)), x1 - x); h = min(random.choice((0.16, 0.2, 0.25, 0.3)), lim)
            if k == 0 and i == CEN:
                if x < cx - VUOTO / 2 and x + w > cx - VUOTO / 2 - 0.12: w = cx - VUOTO / 2 - x
                if abs(x + 0.001 - (cx - VUOTO / 2)) < 0.01: x = cx + VUOTO / 2; continue
                if w < 0.14: x += w; continue
            d = random.uniform(0.28, 0.36); y = cy - prof / 2 + d / 2 + random.uniform(0.035, 0.06)
            pacco(x + w / 2, y, mn.z + z, w - 0.014, d, h, random.uniform(-0.025, 0.025))
            if h < lim * 0.45 and random.random() < 0.55: pacco(x + w / 2, y + 0.01, mn.z + z + h, w * 0.8, d * 0.9, min(0.13, lim - h), random.uniform(-0.05, 0.05), False)
            x += w
targa = cubo('targa', 0.21, 0.003, 0.054, CARTA, 0.001); targa.location = (cx, cy - prof / 2 - 0.006, mn.z + fini[CEN] - 0.022)
filo = cubo('filo', 0.216, 0.002, 0.060, ORO, 0.0006); filo.location = targa.location + Vector((0, 0.002, 0))
def piano(nome, w, h, m, pos, rot): bpy.ops.mesh.primitive_plane_add(size=1, location=pos, rotation=rot); o = bpy.context.object; o.scale = (w, h, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(m)
piano('suolo', 14, 10, da_foto('hangar_concrete_floor', 0.45), (cx, cy - 2, mn.z), (0, 0, 0)); piano('muro', 14, 6, da_foto('white_plaster_02', 0.5, 'E9DFCB'), (cx, cy + prof / 2 + 0.12, mn.z + 3), (math.pi / 2, 0, 0))

# ---------- luce ----------
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.join(RIS, 'studio_small_08.hdr'))
t.links.new(e.outputs[0], t.nodes['Background'].inputs[0]); t.nodes['Background'].inputs[1].default_value = 0.35
MIRA = Vector((cx, cy - prof / 2 + 0.1, mn.z + fini[CEN] + luce_h * 0.45))
def area(pos, mira, pot, lato, col):
    L = bpy.data.lights.new('l', 'AREA'); L.energy = pot; L.size = lato; L.color = lin(col)[:3]; o = bpy.data.objects.new('l', L); sc.collection.objects.link(o); o.location = pos; o.rotation_euler = (mira - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
area((cx - 1.9, cy - 2.6, mn.z + 3.1), MIRA, 135, 1.3, 'FFF1DC'); area((cx + 2.4, cy - 2.2, mn.z + 1.6), MIRA, 28, 2.2, 'DCE6F2')
area((cx, cy - prof / 2 - 0.35, mn.z + fini[CEN] + luce_h + 0.75), MIRA + Vector((0, 0.08, -0.15)), 6, 0.25, 'FFE6BC')      # luce raccolta sul posto vuoto

# ---------- camera ----------
cam = bpy.data.cameras.new('cam'); cam.lens = 50; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.shift_y = -0.195;   # il soggetto sta tra y 250 e 950, sotto c e il titolo
cam.clip_start = 0.05; co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
cam.dof.use_dof = True; cam.dof.aperture_fstop = 4.0; co.rotation_mode = 'QUATERNION'
def dolce(x): x = max(0, min(1, x)); return x * x * x * (x * (6 * x - 15) + 10)
N = round(DUR * FPS)
for f in range(N):
    k = dolce((f / FPS + 0.5) / (FERMA + 0.5)); m = MIRA + Vector((-0.17 * (1 - k), 0, 0.03 * (1 - k)))   # il posto vuoto si vede gia dal primo fotogramma
    co.location = MIRA + Vector((-0.62 * (1 - k), -2.62 * (1 - k) - 2.0 * k, 0.22 * (1 - k) + 0.10 * k)); co.rotation_quaternion = (m - co.location).to_track_quat('-Z', 'Y'); cam.dof.focus_distance = (m - co.location).length
    co.keyframe_insert('location', frame=f); co.keyframe_insert('rotation_quaternion', frame=f); cam.dof.keyframe_insert('focus_distance', frame=f)

# ---------- resa ----------
r = sc.render; r.resolution_x, r.resolution_y, r.fps = 1080, 1920, FPS; r.use_motion_blur = True; r.motion_blur_shutter = 0.45; r.use_persistent_data = True
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'; r.dither_intensity = 1; r.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = int(arg('campioni', '48')); c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03
c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 5; c.diffuse_bounces = 3; c.glossy_bounces = 2; c.caustics_reflective = c.caustics_refractive = False; c.use_animated_seed = False
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(arg('esposizione', '0'))
sc.frame_set(N - 1); bpy.context.view_layer.update()
def px(p): v = world_to_camera_view(sc, co, Vector(p)); return [round(v.x * 1080), round((1 - v.y) * 1920)]
z0, y0 = mn.z + fini[CEN], cy - prof / 2
json.dump({'vuoto': [px((cx - VUOTO / 2, y0, z0 + luce_h)), px((cx + VUOTO / 2, y0, z0))], 'targa': [px(targa.location + Vector((-0.105, 0, 0.027))), px(targa.location + Vector((0.105, 0, -0.027)))], 'ferma': round(FERMA * FPS)}, open(os.path.join(OUT, 'posizioni.json'), 'w'))
tempi = {}
for f in (list(range(*[int(x) for x in arg('da-a', '').split(',')])) if '--da-a' in A else [min(N - 1, int(x)) for x in arg('quadri', '0').split(',')]):
    s = time.time(); sc.frame_set(f); r.filepath = os.path.join(OUT, 'q%04d.png' % f); bpy.ops.render.render(write_still=True); tempi[f] = round(time.time() - s, 2); print('TEMPO scena', f, tempi[f], flush=True)
json.dump(tempi, open(os.path.join(OUT, 'tempi.json'), 'w'))
