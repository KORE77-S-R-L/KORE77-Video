"""Terza ripresa (2026-12-26): rulliera di magazzino, i pacchi arrivano verso chi guarda. Solo oggetti nostri e materiali CC0, nessuna scritta.
--mossa ferma: il primo pacco si ferma, la spia diventa rossa e gli altri si accodano. --mossa passa: tutto scorre, spia verde.
Uso: blender -b --factory-startup -P blender/scena3.py -- --pulita --risorse cartella --out cartella --mossa ferma --quadri 0,45,95"""
import os
QUI = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(QUI, 'scena.py'), encoding='utf8').read().split('with bpy.data.libraries.load(')[0])      # stessi materiali e stessi pacchi dello scaffale
MOSSA, N = arg('mossa', 'ferma'), round(float(arg('durata', '3.2')) * FPS); random.seed(12)
def acciaio(nome, h, ruv, scala):
    m, t, b = mat(nome); n = t.nodes; b.inputs['Metallic'].default_value = 1; b.inputs['Base Color'].default_value = lin(h); co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scala
    r = n.new('ShaderNodeTexNoise'); r.inputs['Scale'].default_value = 40; r.inputs['Detail'].default_value = 5; g = n.new('ShaderNodeMapRange'); g.inputs['To Min'].default_value = ruv - 0.09; g.inputs['To Max'].default_value = ruv + 0.13
    t.links.new(co.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], r.inputs['Vector']); t.links.new(r.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], b.inputs['Roughness']); return m
RULLI = [acciaio('rullo%d' % k, h, q, (1, 7, 7)) for k, (h, q) in enumerate((('9FA3A5', 0.50), ('8F9496', 0.56), ('A8ABAC', 0.46), ('868A8C', 0.60)))]
SPONDA, GOMMA = liscio('sponda', '22344F', 0.42), liscio('gomma', '17181A', 0.6)
def cilindro(nome, r, l, m, asse='X', lati=40):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=lati, radius1=r, radius2=r, depth=l); o = ogg(nome, bm, m)
    for p in o.data.polygons: p.use_smooth = len(p.vertices) == 4
    if asse == 'X': o.rotation_euler = (0, math.pi / 2, 0)
    return o
R, PASSO, LAR, ALTO = 0.025, 0.066, 0.50, 0.80      # raggio, distanza fra i rulli, larghezza utile, quota su cui poggiano i pacchi
Y0, Y1 = -0.95, 8.0; y = Y0
while y < Y1:
    o = cilindro('rullo', R, LAR, random.choice(RULLI)); o.location = (0, y, ALTO - R - random.uniform(0, 0.0012)); o.rotation_euler.x = random.uniform(0, 6.28)
    for x in (-1, 1): p = cilindro('perno', 0.007, 0.05, GOMMA, 'X', 16); p.location = (x * (LAR / 2 + 0.02), y, ALTO - R)
    y += PASSO
for x in (-1, 1):
    s = cubo('sponda', 0.032, Y1 - Y0, 0.13, SPONDA, 0.004); s.location = (x * (LAR / 2 + 0.03), (Y0 + Y1) / 2, ALTO - 0.045)
    b = cubo('bordo', 0.040, Y1 - Y0, 0.008, acciaio('bordo', 'B9BCBE', 0.34, (9, 1, 9)), 0.002); b.location = (x * (LAR / 2 + 0.03), (Y0 + Y1) / 2, ALTO + 0.024)
    y = Y0 + 0.3
    while y < Y1: g = cubo('gamba', 0.05, 0.05, ALTO - 0.1, SPONDA, 0.004); g.location = (x * (LAR / 2 + 0.03), y, (ALTO - 0.1) / 2); y += 1.5
for x in (-1, 1):
    xx = x * (LAR / 2 + 0.03); k = Y0 + 0.1
    while k < 5: v = cilindro('vite', 0.007, 0.006, GOMMA, 'X', 6); v.location = (xx + x * 0.018, k, ALTO - 0.045); k += 0.33
for y in (0.02, 1.3, 2.7): q = cubo('scatoletta', 0.04, 0.12, 0.08, liscio('grigia', '6E7478', 0.5), 0.004); q.location = (LAR / 2 + 0.066, y, ALTO - 0.05)
cv = cilindro('cavo', 0.006, 6.5, GOMMA, 'Z', 12); cv.rotation_euler = (math.pi / 2, 0, 0); cv.location = (LAR / 2 + 0.054, 2.3, ALTO - 0.095)
# spia sulla sponda: spenta, poi rossa (ferma) o verde (passa)
def spia(h):
    m, t, b = mat('spia'); b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = 0.25; b.inputs['Emission Color'].default_value = lin(h); b.inputs['Emission Strength'].default_value = 0; return m, b
SM, SB = spia('D0220F' if MOSSA == 'ferma' else '1FA04B'); XS, YS = -(LAR / 2 + 0.03), 0.30
for h, r, z, m in ((0.17, 0.011, 0.115, SPONDA), (0.014, 0.034, 0.205, GOMMA), (0.062, 0.030, 0.243, SM), (0.010, 0.032, 0.279, GOMMA)): c = cilindro('spia', r, h, m, 'Z'); c.location = (XS, YS, ALTO + z)
SL = bpy.data.lights.new('spia', 'POINT'); SL.color = lin('FF2A12' if MOSSA == 'ferma' else '38E070')[:3]; SL.shadow_soft_size = 0.03; so = bpy.data.objects.new('spia_l', SL); sc.collection.objects.link(so); so.location = (XS + 0.05, YS - 0.05, ALTO + 0.245)

# ---------- pacchi in movimento ----------
from mathutils import noise
noise.seed_set(7); _cubo, SEGNO = cubo, [0]
def cubo(nome, w, d, h, m, sm=0.0):
    if nome != 'pacco': return _cubo(nome, w, d, h, m, sm)
    SEGNO[0] += 3.7; q = SEGNO[0]; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.004, segments=2, profile=0.6, affect='EDGES'); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=14, use_grid_fill=True)
    for v in bm.verts:                       # facce appena bombate, spigoli e angoli un po schiacciati
        x, y, z = v.co.x / w * 2, v.co.y / d * 2, v.co.z / h * 2; bordo = sorted((abs(x), abs(y), abs(z)))[1]; n = noise.noise(Vector((v.co.x * 9 + q, v.co.y * 9, v.co.z * 9)))
        g = 0.0035 * n * (1 - bordo ** 6) - (0.0055 * max(0, noise.noise(Vector((x * 1.3 + q, y * 1.3, z * 1.3))) - 0.1) if bordo > 0.93 else 0)
        if z > -0.97: v.co += Vector((x, y, z)).normalized() * g
    o = ogg(nome, bm, m)
    for p in o.data.polygons: p.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(35)); return o
CART[:] = CART + [liscio('bianco', 'D9D4C8', 0.75, 0.25), liscio('scuro', '8C6640', 0.85, 0.2), CART[0], CART[3]]
def varia(c, i):                             # etichetta e nastro diversi da pacco a pacco
    g = random.Random(40 + i)
    for o in list(c.children):
        if o.name.startswith('eti'): o.location.x *= g.uniform(0.2, 1.0); o.location.z += g.uniform(-0.02, 0.05); o.rotation_euler.y = g.uniform(-0.09, 0.09); s = g.uniform(0.85, 1.15) if i else 1.1; o.scale = (s, 1, s)
        if o.name.startswith('nastro') and i % 3 == 1: o.data.materials[0] = NASTRO2
NASTRO2 = liscio('nastro2', 'D8D2C4', 0.25, 0.6)
def fila():                                  # (larghezza, profondita, altezza, posizione finale del fronte)
    fr, y = [], 0.088
    for w, d, h in ((0.36, 0.30, 0.24), (0.30, 0.34, 0.17), (0.38, 0.28, 0.28), (0.27, 0.30, 0.20), (0.34, 0.32, 0.25), (0.30, 0.30, 0.16), (0.36, 0.3, 0.22), (0.3, 0.3, 0.26), (0.34, 0.3, 0.2), (0.32, 0.32, 0.24)): fr.append((w, d, h, y)); y += d + random.uniform(0.03, 0.11)
    return fr
V, STOP = 0.95, 1.25; PAC = []; RITARDO = 0.13       # metri al secondo; istante in cui il primo si ferma; ogni pacco si appoggia a quello davanti un attimo dopo
for i, (w, d, h, y) in enumerate(fila()):
    prima = len(sc.objects); pacco(random.uniform(-0.03, 0.03), 0, ALTO, w, d, h, 0.010 if i == 0 else random.uniform(-0.06, 0.06), i < 6); c = [o for o in sc.objects if o.name.startswith('pacco') and o.parent is None][-1]; varia(c, i); PAC.append((c, y + d / 2))
def dolce3(x): x = max(0, min(1, x)); return x * x * (3 - 2 * x)
def posto(i, yf, f):
    t = f / FPS
    if MOSSA == 'passa': return yf + 1.05 + i * 0.30 - V * t
    s = STOP + i * RITARDO; q = t - s; fr = 0.16                                  # frenata breve, poi un contraccolpo di pochi millimetri
    if q < -fr: return yf + V * (-q - fr / 2)
    if q < 0: return yf + V * q * q / (2 * fr)
    return yf + 0.006 * math.exp(-9 * q) * math.sin(22 * q)
for f in range(N):
    for i, (c, yf) in enumerate(PAC): c.location.y = posto(i, yf, f); c.keyframe_insert('location', index=1, frame=f)
    k = max(0, min(1, (f / FPS - (STOP + 0.06 if MOSSA == 'ferma' else 0.35)) / 0.07)); SB.inputs['Emission Strength'].default_value = (2.2 if MOSSA == 'ferma' else 2.6) * k; SB.inputs['Emission Strength'].keyframe_insert('default_value', frame=f); SL.energy = 0.9 * k; SL.keyframe_insert('energy', frame=f)

if MOSSA == 'ferma':
    LAMA = _cubo('lama', LAR - 0.06, 0.008, 0.14, liscio('gialla', 'D79A12', 0.5), 0.003)
    for k in range(6): b = _cubo('banda', 0.034, 0.0086, 0.075, GOMMA); b.parent = LAMA; b.location = (-0.19 + k * 0.076, 0, 0.03); b.rotation_euler.y = 0.6
    for f in range(N): k = dolce3((f / FPS - (STOP - 0.55)) / 0.22); LAMA.location = (0, 0.073, ALTO - 0.086 + 0.096 * k); LAMA.keyframe_insert('location', index=2, frame=f)
    for o in [LAMA] + list(LAMA.children): o.visible_shadow = True

# ---------- magazzino dietro, fuori fuoco ----------
def piano(nome, w, h, m, pos, rot): bpy.ops.mesh.primitive_plane_add(size=1, location=pos, rotation=rot); o = bpy.context.object; o.scale = (w, h, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(m); return o
piano('suolo', 14, 14, da_foto('hangar_concrete_floor', 0.45), (0, 3, 0), (0, 0, 0)); piano('muro', 14, 6, da_foto('white_plaster_02', 0.5, 'E9DFCB'), (0, 8.2, 3), (math.pi / 2, 0, 0))
PLAST = [liscio('plast_b', '2C4A73', 0.45), liscio('plast_g', '7A8085', 0.5)]
MONT, TAV = liscio('montante', '1D2A3E', 0.5), liscio('tavola', 'A98458', 0.6)
for lato in (-1, 1):
    for q in range(4):
        y0 = 0.9 + q * 1.85; xs = lato * 1.45
        for dx in (-0.25, 0.25):
            for dy in (0, 1.75): g = cubo('mont', 0.06, 0.06, 3.0, MONT, 0.003); g.location = (xs + dx, y0 + dy, 1.5)
        for liv in range(5):
            z = 0.25 + liv * 0.62; r = cubo('ripiano', 0.56, 1.78, 0.03, TAV, 0.002); r.location = (xs, y0 + 0.875, z); yy = y0 + 0.08
            while yy < y0 + 1.5:
                l = random.choice((0.26, 0.32, 0.38)); a = random.choice((0.2, 0.28, 0.36, 0.42)); wm = random.uniform(0.32, 0.42); b = cubo('merce', wm, l - 0.02, a, random.choice(CART + PLAST if a < 0.3 else CART), 0.003); b.location = (xs + random.uniform(-0.04, 0.04), yy + l / 2, z + 0.015 + a / 2); b.rotation_euler.z = random.uniform(-0.06, 0.06); e = foglio('et_m', 0.12, 0.08, random.choice(ETI)); e.rotation_euler.z = lato * -math.pi / 2; e.location = (b.location.x - lato * (wm / 2 + 0.012), b.location.y + random.uniform(-0.05, 0.05), b.location.z); yy += l + random.choice((0, 0, 0.02, 0.1))

# ---------- luce e camera ----------
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.join(RIS, 'studio_small_08.hdr')); t.links.new(e.outputs[0], t.nodes['Background'].inputs[0]); t.nodes['Background'].inputs[1].default_value = 0.28
def area(pos, mira, pot, lato, col):
    L = bpy.data.lights.new('l', 'AREA'); L.energy = pot; L.size = lato; L.color = lin(col)[:3]; o = bpy.data.objects.new('l', L); sc.collection.objects.link(o); o.visible_camera = False; o.location = pos; o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
area((-1.5, -1.3, 2.6), (0, 0.3, 0.9), 85, 2.2, 'FFF1DC'); area((1.7, -0.9, 1.7), (0, 0.3, 0.9), 22, 1.0, 'DCE6F2'); area((0.5, 2.2, 3.0), (0, 1.0, 0.8), 48, 2.0, 'FFE6BC')
for y in (3.2, 5.6): area((0, y, 3.4), (0, y, 0), 120, 1.6, 'FFE9CC')
cam = bpy.data.cameras.new('cam'); cam.lens = 50; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.shift_y = -0.20; cam.clip_start = 0.05; co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
cam.dof.use_dof = True; cam.dof.aperture_fstop = 4.0; co.rotation_mode = 'QUATERNION'; MIRA = Vector((0.0, 0.18, ALTO + 0.13))
for f in range(N):
    k = f / (N - 1); d = 1.95 - 0.16 * k; az, al = math.radians(17 - 3 * k), math.radians(20)      # avvicinamento lento e costante
    co.location = MIRA + Vector((math.sin(az) * math.cos(al), -math.cos(az) * math.cos(al), math.sin(al))) * d; co.rotation_quaternion = (MIRA - co.location).to_track_quat('-Z', 'Y'); cam.dof.focus_distance = (co.location - Vector((0, 0.10, ALTO + 0.12))).length
    co.keyframe_insert('location', frame=f); co.keyframe_insert('rotation_quaternion', frame=f); cam.dof.keyframe_insert('focus_distance', frame=f)

# ---------- resa ----------
r = sc.render; r.resolution_x, r.resolution_y, r.fps = 1080, 1920, FPS; r.use_motion_blur = True; r.motion_blur_shutter = 0.4; r.resolution_percentage = int(arg('scala', '100')); r.use_persistent_data = True
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'; r.dither_intensity = 1; r.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = int(arg('campioni', '16')); c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03
c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 5; c.diffuse_bounces = 3; c.glossy_bounces = 3; c.caustics_reflective = c.caustics_refractive = False; c.use_animated_seed = False
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(arg('esposizione', '0'))
def px(p): v = world_to_camera_view(sc, co, Vector(p)); return [round(v.x * 1080), round((1 - v.y) * 1920)]
ET = [o for o in PAC[0][0].children if o.name.startswith('eti')][0]; PQ = []
for f in range(N): sc.frame_set(f); bpy.context.view_layer.update(); PQ.append([px(ET.matrix_world @ v.co) for v in ET.data.vertices])      # angoli dell etichetta del primo pacco: li il montaggio puo scrivere
json.dump(PQ, open(os.path.join(OUT, 'posizioni.json'), 'w')); tempi = {}
for f in (list(range(*[int(x) for x in arg('da-a', '').split(',')])) if '--da-a' in A else [min(N - 1, int(x)) for x in arg('quadri', '0').split(',')]):
    s = time.time(); sc.frame_set(f); r.filepath = os.path.join(OUT, 'q%04d.png' % f); bpy.ops.render.render(write_still=True); tempi[f] = round(time.time() - s, 2); print('TEMPO scena3', f, tempi[f], flush=True)
json.dump(tempi, open(os.path.join(OUT, 'tempi.json'), 'w'))
