"""Scena di prova per i reel (2026-12-25): scaffale di magazzino con i pacchi pronti e un posto vuoto. Nessun marchio, nessun testo:
le scritte si aggiungono dopo, sulla camera ferma. Uso: blender -b --factory-startup -P blender/scena.py -- --risorse cartella --out cartella --quadri 0,60"""
import bpy, bmesh, sys, os, math, time, json, random
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
A = sys.argv[sys.argv.index('--') + 1:]
def arg(n, d): return A[A.index('--' + n) + 1] if '--' + n in A else d
RIS, OUT = os.path.abspath(arg('risorse', 'ris')), os.path.abspath(arg('out', 'fuori'))
PULITA = '--pulita' in A                     # libreria delle riprese: niente scritte, niente targhetta, niente cartello, luce costante
FPS, DUR, FERMA = 30, float(arg('durata', '5.734')), float(arg('ferma', '2.3'))      # la camera si ferma a FERMA secondi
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
    c0, c1 = [lin(q) for q in (('A98A66', 'B79B78'), ('9C7D5B', 'AB8E6B'), ('B79C7A', 'C4AC8C'), ('8F6F4E', '9D7F5E'), ('AD9272', 'BBA384'), ('A2866A', 'B09779'))[k % 6]] if PULITA else (lin('AE8759'), lin('BC966A')); e[0].position, e[1].position = 0.25, 0.75
    e[0].color = [min(1, x * base) for x in c0[:3]] + [1]; e[1].color = [min(1, x * base) for x in c1[:3]] + [1]
    t.links.new(r.outputs[0], f.inputs[0]); t.links.new(f.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.82; b.inputs['Specular IOR Level'].default_value = 0.25
    w = n.new('ShaderNodeTexWave'); w.bands_direction = 'X'; w.inputs['Scale'].default_value = 52; t.links.new(co.outputs['Object'], w.inputs['Vector'])
    x = n.new('ShaderNodeMath'); x.operation = 'MULTIPLY_ADD'; x.inputs[1].default_value = 0.25; t.links.new(w.outputs[1], x.inputs[0]); t.links.new(r.outputs[0], x.inputs[2])
    p = n.new('ShaderNodeBump'); p.inputs['Strength'].default_value = 0.1; p.inputs['Distance'].default_value = 0.002; t.links.new(x.outputs[0], p.inputs['Height']); t.links.new(p.outputs[0], b.inputs['Normal']); return m
CART = [cartone(k) for k in range(6)]
RN = random.Random(5)                       # sorteggio a parte: la disposizione dei pacchi non cambia
def liscio(nome, h, ruv, spec=0.4): m, t, b = mat(nome); b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = ruv; b.inputs['Specular IOR Level'].default_value = spec; return m
def nastro():                                 # nastro da pacchi: lucido, con pieghe appena accennate
    m, t, b = mat('nastro'); n = t.nodes; b.inputs['Base Color'].default_value = lin('A9804C'); b.inputs['Roughness'].default_value = 0.16; b.inputs['Specular IOR Level'].default_value = 0.7
    co = n.new('ShaderNodeTexCoord'); r = n.new('ShaderNodeTexNoise'); r.inputs['Scale'].default_value = 34; r.inputs['Detail'].default_value = 3; p = n.new('ShaderNodeBump'); p.inputs['Strength'].default_value = 0.35; p.inputs['Distance'].default_value = 0.003
    t.links.new(co.outputs['Object'], r.inputs['Vector']); t.links.new(r.outputs[0], p.inputs['Height']); t.links.new(p.outputs[0], b.inputs['Normal']); return m
NASTRO, FESSURA, CARTA, ORO = nastro(), liscio('fessura', '2A1D10', 1, 0), liscio('carta', 'F4EFE4', 0.6), liscio('oro', 'C9A962', 0.45)
def immagine(nome, file, spec=0.5):                            # etichette inventate (ordine, capo, taglia, quantita); i codici non si leggono: provati con un lettore
    m, t, b = mat(nome); i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'etichette', file))
    t.links.new(i.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.5; b.inputs['Specular IOR Level'].default_value = spec; return m
ETI = [immagine('et%d' % k, ('w%02d.png' if PULITA else 'e%02d.png') % k) for k in range(16)]; random.shuffle(ETI); GIRO = [0]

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
def segno(nome):                             # simbolo stampato: inchiostro consumato, trasparente dove non c e
    m, t, b = mat(nome); i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'etichette', nome + '.png')); t.links.new(i.outputs[0], b.inputs['Base Color']); t.links.new(i.outputs[1], b.inputs['Alpha']); b.inputs['Roughness'].default_value = 0.85; return m
if PULITA:
    from mathutils import noise
    noise.seed_set(7); _cubo, SEGNO, RS = cubo, [0], random.Random(31); SEGNI = [segno('segno_alto'), segno('segno_fragile')]
    def cubo(nome, w, d, h, m, sm=0.0):      # pacchi segnati: facce appena incavate, spigoli e angoli schiacciati
        if nome != 'pacco': return _cubo(nome, w, d, h, m, sm)
        SEGNO[0] += 3.7; q = SEGNO[0]; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.004, segments=2, profile=0.6, affect='EDGES'); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=14, use_grid_fill=True)
        for v in bm.verts:
            x, y, z = v.co.x / w * 2, v.co.y / d * 2, v.co.z / h * 2; bordo = sorted((abs(x), abs(y), abs(z)))[1]; n = noise.noise(Vector((v.co.x * 9 + q, v.co.y * 9, v.co.z * 9)))
            g = -0.0016 * abs(n) * (1 - bordo ** 6) - (0.009 * max(0, noise.noise(Vector((x * 1.3 + q, y * 1.3, z * 1.3))) - 0.05) if bordo > 0.93 else 0)
            if z > -0.97: v.co += Vector((x, y, z)).normalized() * g
        o = ogg(nome, bm, m)
        for f in o.data.polygons: f.use_smooth = True
        o.data.set_sharp_from_angle(angle=math.radians(35)); return o
def mano(co, f, forza=1.0):                  # camera tenuta a mano: movimento minimo e lento, mai a scatti
    t = f / FPS * 0.9; n = [noise.noise(Vector((t, 7.7 * k, 3.1))) for k in range(5)]; co.location += Vector((n[0], n[1] * 0.4, n[2])) * 0.0045 * forza
    from mathutils import Euler
    co.rotation_quaternion = co.rotation_quaternion @ Euler((n[3] * 0.0032 * forza, n[4] * 0.0032 * forza, n[0] * 0.0022 * forza)).to_quaternion()
def pacco(x, y, z, w, d, h, gira, eti=True):
    c = cubo('pacco', w, d, h, random.choice(CART), 0.0035); c.location = (x, y, z + h / 2 + 0.0005); c.rotation_euler.z = gira
    def su(o, p): o.parent = c; o.location = p
    su(cubo('fessura', 0.0022, d * 0.985, 0.0008, FESSURA), (0, 0, h / 2)); su(cubo('nastro', 0.05, d + 0.0008, 0.0006, NASTRO), (0, 0, h / 2 + 0.0004))
    giu = min(RN.uniform(0.06, 0.1), h * 0.42); su(cubo('nastro', 0.05, 0.0006, giu, NASTRO), (RN.uniform(-0.002, 0.002), -d / 2 - 0.0003, h / 2 - giu / 2))
    if eti: lw = min(0.135, w * 0.62); GIRO[0] += 1; e = foglio('eti', lw, lw * 2 / 3, ETI[GIRO[0] % 16]); su(e, (random.choice((-1, 1)) * (w / 2 - lw / 2 - 0.02), -d / 2 - 0.0008, -h * 0.12)); e.rotation_euler.y = random.uniform(-0.03, 0.03)
    if PULITA and h > 0.15 and w > 0.2 and RS.random() < 0.6: q = foglio('segno', 0.062, 0.062, RS.choice(SEGNI)); su(q, ((-1 if not eti or e.location.x > 0 else 1) * (w / 2 - 0.055), -d / 2 - 0.0007, h / 2 - 0.055 - RS.uniform(0, 0.02)))
    if PULITA and eti: s = RS.uniform(0.78, 1.12); e.scale = (s, 1, s); e.rotation_euler.y = RS.uniform(-0.07, 0.07); e.location.z += RS.uniform(-0.01, 0.03)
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
            d = random.uniform(0.28, 0.36); y = cy - prof / 2 + d / 2 + (random.uniform(0.02, 0.11) if PULITA else random.uniform(0.035, 0.06))
            pacco(x + w / 2, y, mn.z + z, w - 0.014, d, h, random.uniform(-0.025, 0.025))
            if h < lim * 0.45 and random.random() < 0.55: pacco(x + w / 2, y + 0.01, mn.z + z + h, w * 0.8, d * 0.9, min(0.13, lim - h), random.uniform(-0.05, 0.05), False)
            x += w
targa = cubo('targa', 0.21, 0.003, 0.054, CARTA, 0.001); targa.location = (cx, cy - prof / 2 - 0.006, mn.z + fini[CEN] - 0.022)
scritta = foglio('scritta', 0.206, 0.053, immagine('cartellino', 'cartellino.png')); scritta.location = targa.location + Vector((0, -0.0017, 0))
filo = cubo('filo', 0.216, 0.002, 0.060, ORO, 0.0006); filo.location = targa.location + Vector((0, 0.002, 0))
# etichetta rossa appesa a un filo: a CADE secondi scende da dietro il ripiano di sopra, si ferma e dondola piano
CADE, LUN = 2.05, luce_h * 0.26; perno = bpy.data.objects.new('perno', None); sc.collection.objects.link(perno); PERNO = Vector((cx, cy - prof / 2 + 0.07, mn.z + fini[CEN] + luce_h + 0.02)); perno.location = PERNO
appesi = [cubo('rossa', 0.294, 0.0022, 0.109, liscio('rosso', '9A2A1E', 0.55), 0.0008), foglio('rossa_t', 0.2925, 0.1085, immagine('rosso_t', 'rosso.png', 0.05)), cubo('spago', 0.0022, 0.0022, LUN, liscio('spago', 'D8C7A4', 0.9))]
for o, p in zip(appesi, ((0, 0, -LUN - 0.0545), (0, -0.0013, -LUN - 0.0545), (0, 0, -LUN / 2))): o.parent = perno; o.location = p
for f in range(round(DUR * FPS)):
    t = f / FPS - CADE; alto = LUN + 0.146; g = 4.6; ta = math.sqrt(2 * alto / g); s = t - ta
    z = alto if t < 0 else (alto - g * t * t / 2 if s < 0 else 0.022 * math.exp(-7 * s) * abs(math.sin(13 * s)))
    a = 0 if t < 0 else math.radians(7.5) * (min(1, t / ta) if s < 0 else math.exp(-0.75 * s) * math.cos(5.4 * s)); b = 0 if s < 0 else math.radians(9) * math.exp(-0.7 * s) * math.sin(3.1 * s)
    perno.location.z = PERNO.z + z; perno.rotation_euler = (0, a, b); perno.keyframe_insert('location', index=2, frame=f); perno.keyframe_insert('rotation_euler', frame=f)
    for o in appesi: o.hide_render = PULITA or t < 0.200; o.keyframe_insert('hide_render', frame=f)
gancio = cubo('gancio', 0.016, 0.016, 0.010, liscio('gancio', '2B2B2B', 0.4), 0.002); gancio.location = PERNO + Vector((0, 0.014, -0.012))
if PULITA:
    for o in (targa, scritta, filo, gancio): o.hide_render = True
def piano(nome, w, h, m, pos, rot): bpy.ops.mesh.primitive_plane_add(size=1, location=pos, rotation=rot); o = bpy.context.object; o.scale = (w, h, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(m)
piano('suolo', 14, 10, da_foto('hangar_concrete_floor', 0.45), (cx, cy - 2, mn.z), (0, 0, 0)); piano('muro', 14, 6, da_foto('white_plaster_02', 0.5, 'E9DFCB'), (cx, cy + prof / 2 + 0.12, mn.z + 3), (math.pi / 2, 0, 0))

MURO = bpy.context.object
if PULITA:
    for q in MURO.data.materials[0].node_tree.nodes:
        if q.type == 'NORMAL_MAP': q.inputs[0].default_value = 0.12
        if q.type == 'MIX': q.inputs[7].default_value = lin('B9BFC2')
# ---------- luce ----------
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.join(RIS, 'studio_small_08.hdr'))
t.links.new(e.outputs[0], t.nodes['Background'].inputs[0]); t.nodes['Background'].inputs[1].default_value = 0.35
MIRA = Vector((cx, cy - prof / 2 + 0.1, mn.z + fini[CEN] + luce_h * 0.45))
LUCI = []
def area(pos, mira, pot, lato, col, vista=True):
    L = bpy.data.lights.new('l', 'AREA'); L.energy = pot; L.size = lato; L.color = lin({'FFF1DC': 'F1F4F6', 'FFE6BC': 'F6F1E8', 'FFEBCB': 'F1F1EE', 'FFEFD6': 'F3F1EC'}.get(col, col) if PULITA else col)[:3]; LUCI.append((L, pot)); o = bpy.data.objects.new('l', L); sc.collection.objects.link(o); o.visible_camera = vista; o.location = pos; o.rotation_euler = (mira - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
area((cx - 1.9, cy - 2.6, mn.z + 3.1), MIRA, 135, 2.4, 'FFF1DC'); area((cx + 2.4, cy - 2.2, mn.z + 1.6), MIRA, 28, 2.2, 'DCE6F2')
area((cx, cy - prof / 2 - 0.35, mn.z + fini[CEN] + luce_h + 0.75), MIRA + Vector((0, 0.08, -0.15)), 6, 0.25, 'FFE6BC')      # luce raccolta sul posto vuoto

area((cx, cy - 0.02, mn.z + fini[CEN] + luce_h - 0.005), Vector((cx, cy + prof / 2 + 0.12, mn.z + fini[CEN] + 0.14)), 1.1, 0.30, 'FFEBCB', False)   # schiarisce il muro nel posto vuoto: l ombra sembrava una macchia

area((cx - 0.27, cy - prof / 2 - 1.0, mn.z + fini[CEN] + luce_h * 0.72), Vector((cx, cy, mn.z + fini[CEN] + luce_h * 0.5)), 9, 0.06, 'FFEFD6', False)      # luce piccola, solo sul muro: da l ombra dell etichetta
CM = bpy.data.collections.new('solo_muro'); CM.objects.link(MURO); SOLO = [o for o in sc.objects if o.type == 'LIGHT'][-1]; SOLO.light_linking.receiver_collection = CM
print('SCAFF luce solo muro:', SOLO.data.energy, SOLO.light_linking.receiver_collection.name)
# da 2,9 a 4,7 s la luce si stringe sul posto vuoto: calano ambiente e luci grandi, cresce poco quella raccolta
# ---------- camera ----------
cam = bpy.data.cameras.new('cam'); cam.lens = 50; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.shift_y = -0.195;   # il soggetto sta tra y 250 e 950, sotto c e il titolo
cam.clip_start = 0.05; co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
cam.dof.use_dof = True; cam.dof.aperture_fstop = 4.0; co.rotation_mode = 'QUATERNION'
def dolce(x): x = max(0, min(1, x)); return x * x * x * (x * (6 * x - 15) + 10)
N = round(DUR * FPS)
def deriva(t):                              # dopo l arrivo la camera non si ferma: avvicinamento lento e costante, avviato in dolcezza tra 1,3 e 2,5 s
    x = max(0, min(1, (t - 1.3) / 1.2)); return 1.2 * (x ** 3 - x ** 4 / 2) + max(0, t - 2.5)
for f in range(N):
    k = 0 if PULITA else dolce((f / FPS - 2.9) / 1.8)
    for i, (L, pot) in enumerate(LUCI): L.energy = pot * (1 + (0.35 if i == 2 else 0.1 if i > 2 else -0.72) * k); L.keyframe_insert('energy', frame=f)
    b = w.node_tree.nodes['Background'].inputs[1]; b.default_value = 0.35 * (1 - 0.72 * k); b.keyframe_insert('default_value', frame=f)
for f in range(N):
    k = dolce((f / FPS + 0.5) / (FERMA + 0.5)); m = MIRA + Vector((-0.17 * (1 - k), 0, 0.03 * (1 - k)))   # il posto vuoto si vede gia dal primo fotogramma
    q = deriva(f / FPS); giu = Vector((0, 0, -0.0135 * q)); m += giu; co.location = MIRA + giu + Vector((0.03 * q, 0.105 * q, -0.004 * q)) + Vector((-0.62 * (1 - k), -2.62 * (1 - k) - 2.05 * k, 0.22 * (1 - k) + 0.10 * k)); co.rotation_quaternion = (m - co.location).to_track_quat('-Z', 'Y'); cam.dof.focus_distance = (m - co.location).length
    if PULITA: co.location += Vector((-0.78, 0.13, 0.05)); co.rotation_quaternion = (m - co.location).to_track_quat('-Z', 'Y'); cam.dof.focus_distance = (m - co.location).length; cam.dof.aperture_fstop = 2.4; mano(co, f)      # di tre quarti, con poca profondita di campo
    co.keyframe_insert('location', frame=f); co.keyframe_insert('rotation_quaternion', frame=f); cam.dof.keyframe_insert('focus_distance', frame=f)

# ---------- resa ----------
r = sc.render; r.resolution_x, r.resolution_y, r.fps = 1080, 1920, FPS; r.use_motion_blur = True; r.motion_blur_shutter = 0.22; r.resolution_percentage = int(arg('scala', '100')); r.use_persistent_data = True
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'; r.dither_intensity = 1; r.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = int(arg('campioni', '48')); c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03
c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 5; c.diffuse_bounces = 3; c.glossy_bounces = 2; c.caustics_reflective = c.caustics_refractive = False; c.use_animated_seed = False
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(arg('esposizione', '0'))
sc.frame_set(N - 1); bpy.context.view_layer.update()
def px(p): v = world_to_camera_view(sc, co, Vector(p)); return [round(v.x * 1080), round((1 - v.y) * 1920)]
z0, y0 = mn.z + fini[CEN], cy - prof / 2
PQ = []                                     # posto vuoto e cartellino in ogni fotogramma: le scritte aggiunte dopo li seguono
for f in range(N):
    sc.frame_set(f); bpy.context.view_layer.update(); PQ.append(px((cx - VUOTO / 2, y0, z0 + luce_h)) + px((cx + VUOTO / 2, y0, z0)) + px(targa.location))
json.dump({'vuoto': [px((cx - VUOTO / 2, y0, z0 + luce_h)), px((cx + VUOTO / 2, y0, z0))], 'targa': [px(targa.location + Vector((-0.105, 0, 0.027))), px(targa.location + Vector((0.105, 0, -0.027)))], 'ferma': round(FERMA * FPS), 'quadri': PQ}, open(os.path.join(OUT, 'posizioni.json'), 'w'))
tempi = {}
for f in (list(range(*[int(x) for x in arg('da-a', '').split(',')])) if '--da-a' in A else [min(N - 1, int(x)) for x in arg('quadri', '0').split(',')]):
    s = time.time(); sc.frame_set(f); r.filepath = os.path.join(OUT, 'q%04d.png' % f); bpy.ops.render.render(write_still=True); tempi[f] = round(time.time() - s, 2); print('TEMPO scena', f, tempi[f], flush=True)
json.dump(tempi, open(os.path.join(OUT, 'tempi.json'), 'w'))
