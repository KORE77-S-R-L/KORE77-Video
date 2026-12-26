"""Seconda scena per i reel (2026-12-26): scatola di scarpe taglia 41 in negozio, il coperchio si alza e dentro c e solo la velina con il cartellino.
Nessun marchio. Uso: blender -b --factory-startup -P blender/scena2.py -- --risorse cartella --out cartella --quadri 0,60"""
import bpy, bmesh, sys, os, math, time, json, random
from mathutils import Vector, noise
from bpy_extras.object_utils import world_to_camera_view
A = sys.argv[sys.argv.index('--') + 1:]
def arg(n, d): return A[A.index('--' + n) + 1] if '--' + n in A else d
RIS, OUT = os.path.abspath(arg('risorse', 'ris')), os.path.abspath(arg('out', 'fuori')); QUI = os.path.dirname(os.path.abspath(__file__))
FPS, DUR = 30, float(arg('durata', '3.4')); N = round(DUR * FPS); APRE, APERTO, CHIUDE, CHIUSO = 0.10, 1.00, float(arg('chiude', '2.25')), float(arg('chiuso', '3.12'))      # il coperchio si alza fra questi secondi
PULITA = '--pulita' in A                     # libreria delle riprese: etichette e cartellino senza scritte
random.seed(41); noise.seed_set(41); os.makedirs(OUT, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def lin(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v] + [1]
def mat(nome): m = bpy.data.materials.new(nome); m.use_nodes = True; return m, m.node_tree, m.node_tree.nodes['Principled BSDF']
def carta(nome, h, ruv=0.55, grana=0.05, scala=900):   # carta da rivestimento: grana fine, appena visibile
    m, t, b = mat(nome); n = t.nodes; b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = ruv; b.inputs['Specular IOR Level'].default_value = 0.35
    co = n.new('ShaderNodeTexCoord'); r = n.new('ShaderNodeTexNoise'); r.inputs['Scale'].default_value = scala; r.inputs['Detail'].default_value = 4; p = n.new('ShaderNodeBump'); p.inputs['Strength'].default_value = grana; p.inputs['Distance'].default_value = 0.001
    t.links.new(co.outputs['Object'], r.inputs['Vector']); t.links.new(r.outputs[0], p.inputs['Height']); t.links.new(p.outputs[0], b.inputs['Normal']); return m
def da_foto(nome, scala, gira=0, tinta=None):
    m, t, b = mat(nome); n = t.nodes; co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scala,) * 3; mp.inputs['Rotation'].default_value = (0, 0, gira); t.links.new(co.outputs['Object'], mp.inputs[0])
    def im(k, dati):
        i = n.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(RIS, nome + '_' + k + '.jpg')); i.projection = 'BOX'; i.projection_blend = 0.1
        if dati: i.image.colorspace_settings.name = 'Non-Color'
        t.links.new(mp.outputs[0], i.inputs[0]); return i.outputs[0]
    c = im('Diffuse', False)
    if tinta: x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; t.links.new(c, x.inputs[6]); x.inputs[7].default_value = lin(tinta); c = x.outputs[2]
    t.links.new(c, b.inputs['Base Color']); t.links.new(im('Rough', True), b.inputs['Roughness'])
    q = n.new('ShaderNodeNormalMap'); q.inputs[0].default_value = 0.5; t.links.new(im('nor_gl', True), q.inputs[1]); t.links.new(q.outputs[0], b.inputs['Normal']); return m
def immagine(nome, file, spec=0.3):
    m, t, b = mat(nome); i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(QUI, 'etichette', file)); t.links.new(i.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.5; b.inputs['Specular IOR Level'].default_value = spec; return m
NOTTE, AVORIO, KRAFT, ORO, CHIARA = carta('notte', '1B2740'), carta('avorio', 'E9E1D0'), carta('kraft', 'B08D62'), carta('oro', 'B9975A', 0.45), carta('interno', 'EFE8DA', 0.7)
def velina():                                # carta velina: sottile, lascia passare un po di luce
    m, t, b = mat('velina'); n = t.nodes; b.inputs['Base Color'].default_value = lin('F6F2EA'); b.inputs['Roughness'].default_value = 0.62; b.inputs['Specular IOR Level'].default_value = 0.3
    tr = n.new('ShaderNodeBsdfTranslucent'); tr.inputs[0].default_value = lin('F6EFE2'); x = n.new('ShaderNodeMixShader'); x.inputs[0].default_value = 0.35; out = n['Material Output']; t.links.new(b.outputs[0], x.inputs[1]); t.links.new(tr.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], out.inputs[0]); return m
VELINA = velina()

# ---------- oggetti ----------
def ogg(nome, bm, m, su=None, pos=(0, 0, 0)):
    me = bpy.data.meshes.new(nome); bm.to_mesh(me); bm.free(); me.materials.append(m); o = bpy.data.objects.new(nome, me); sc.collection.objects.link(o); o.parent = su; o.location = pos; return o
def cubo(nome, w, d, h, m, pos, su=None, sm=0.0008):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(w, d, h), verts=bm.verts)
    if sm: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=sm, segments=2, profile=0.6, affect='EDGES')
    return ogg(nome, bm, m, su, pos)
def foglio(nome, w, h, m, pos, su=None):     # verticale, rivolto verso la camera (-Y)
    bm = bmesh.new(); v = [bm.verts.new((x * w / 2, 0, z * h / 2)) for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; f = bm.faces.new(v); u = bm.loops.layers.uv.new()
    for l, c in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))): l[u].uv = c
    return ogg(nome, bm, m, su, pos)
W, D, H, SP = 0.215, 0.325, 0.118, 0.0022      # scatola da scarpe, lato corto verso chi guarda
cubo('fondo', W, D, SP, NOTTE, (0, 0, SP / 2))
for x in (-1, 1): cubo('lato', SP, D, H, NOTTE, (x * (W - SP) / 2, 0, H / 2)); cubo('fodera', 0.0006, D - 2 * SP, H - 0.001, CHIARA, (x * (W / 2 - SP - 0.0004), 0, H / 2), None, 0)
for y in (-1, 1): cubo('testa', W - 2 * SP, SP, H, NOTTE, (0, y * (D - SP) / 2, H / 2)); cubo('fodera', W - 2 * SP, 0.0006, H - 0.001, CHIARA, (0, y * (D / 2 - SP - 0.0004), H / 2), None, 0)
ET = foglio('taglia', 0.112, 0.070, immagine('taglia', 'x2_41.png' if PULITA else 's2_41.png'), (0, -D / 2 - 0.0006, 0.046))
# coperchio: cerniera sul lato lontano
LW, LD, LH = W + 0.007, D + 0.007, 0.030; per = bpy.data.objects.new('cerniera', None); sc.collection.objects.link(per); per.location = (0, LD / 2, H + 0.0015)
cubo('cop', LW, LD, SP, NOTTE, (0, -LD / 2, 0), per); cubo('cop_in', LW - 2 * SP, LD - 2 * SP, 0.0006, CHIARA, (0, -LD / 2, -SP / 2 - 0.0004), per, 0)
for x in (-1, 1): cubo('cop_l', SP, LD, LH, NOTTE, (x * (LW - SP) / 2, -LD / 2, -LH / 2), per)
cubo('cop_t', LW - 2 * SP, SP, LH, NOTTE, (0, -LD + SP / 2, -LH / 2), per)
cubo('cerniera_c', W - 0.001, 0.012, 0.0012, NOTTE, (0, D / 2 + 0.0015, H - 0.0002))
def molla(x): return 0 if x <= 0 else 1 - math.exp(-5.2 * x) * (math.cos(5.6 * x) + 0.9 * math.sin(5.6 * x)) if x < 4 else 1
def giu(t):                                  # il coperchio si richiude: scende piano e si appoggia, non cade
    x = (t - CHIUDE) / (CHIUSO - CHIUDE)
    if x <= 0: return 1
    return 1 - x * x * (3 - 2 * x) if x < 1 else 0
def sale(t):                                 # parte in dolcezza, arriva svelto, un piccolo rimbalzo quando si ferma
    x = (t - APRE) / (APERTO - APRE)
    if x <= 0: return 0
    if x < 1: return x * x * (2.6 - 1.6 * x) if x < 0.0 else (x * x * (3 - 2 * x))
    s = t - APERTO; return 1 + 0.018 * math.exp(-6 * s) * math.sin(12 * s)
# velina: un foglio che riveste la scatola e sporge dai bordi, con pieghe dritte come la carta vera
NX, NY = 230, 320; PG = [(random.uniform(0, math.pi), random.uniform(0, 1), f, a) for f, a in [(11, .0036)] * 3 + [(23, .0024)] * 5 + [(47, .0013)] * 6]
def tri(x): x = x % 1; return abs(x * 2 - 1) * 2 - 1
def spiega(x, y):
    q = noise.noise_vector(Vector((x * 9, y * 9, 3.3))) * 0.035; x, y = x + q.x, y + q.y
    return sum(a * tri((x * math.cos(g) + y * math.sin(g)) * f + o) * (0.55 + 0.9 * abs(noise.noise(Vector((x * 14 + o * 7, y * 14, f))))) for g, o, f, a in PG)
MX, MY, FO = W / 2 - SP - 0.0015, D / 2 - SP - 0.0015, 0.60
def incavo(x, y):                            # due impronte lunghe, dove stavano le scarpe
    q = 0
    for c in (-0.046, 0.046): d = math.hypot((x - c) / 0.036, max(0, abs(y - 0.02) - 0.085) / 0.036); q = max(q, 1 - min(1, d) ** 2.5)
    return q
LIBERO = 0.092                               # i lembi piegati si fermano prima del cartellino (mezzo cartellino 0.078): se no gli mordono i bordi mentre la scatola si apre e si chiude
def asse(s, mezzo, sporge, aperta):          # fondo, parete, poi il lembo: piegato in dentro a scatola chiusa, aperto in fuori dopo
    k = abs(s); g = 1 if s > 0 else -1; alto = H - 0.052
    if k < FO: return g * k / FO * (mezzo - 0.004), 0.0
    a = (k - FO) / (1 - FO) * (alto + sporge)
    if a < alto: return g * (mezzo - 0.004 + 0.004 * a / alto), a
    f = a - alto
    if not aperta: return g * max(mezzo - 0.004 - f * 0.95, min(mezzo - 0.006, LIBERO)), alto - 0.008
    th = math.radians(28) + min(1, f / 0.03) * math.radians(38); return g * (mezzo + 0.001 + f * math.sin(th)), alto + 0.003 + f * math.cos(th)
def vel(aperta):
    pt = []
    for j in range(NY):
        for i in range(NX):
            s, v = -1 + 2 * i / (NX - 1), -1 + 2 * j / (NY - 1); lx = max(0.006, 0.024 + 0.030 * noise.noise(Vector((v * 1.6, 3.1 + (s > 0) * 4, 1.7)))); ly = max(0.004, 0.016 + 0.024 * noise.noise(Vector((s * 1.4, 8.2 + (v > 0) * 5, 2.7))))
            x, zx = asse(s, MX, lx, aperta); y, zy = asse(v, MY, ly if v < 0 else 0.004, aperta and v < 0); z = 0.052 + max(zx, zy); p = spiega(x, y + zx * 0.8); dentro = 1 - min(1, max(zx, zy) / 0.05)
            z += p * (1.7 if max(zx, zy) < 0.05 else 0.7) - (0.040 if PULITA else 0.030) * incavo(x, y) * dentro; lembo = 0.45 if max(zx, zy) > H - 0.050 else 1; x -= (1 if s > 0 else -1) * abs(p) * 1.1 * (1 - dentro) * lembo; y -= (1 if v > 0 else -1) * abs(p) * 0.9 * (1 - dentro) * lembo
            q = y + 0.022                        # la velina fa da leggio al cartellino: gli sta appoggiata dietro
            if dentro > 0 and not PULITA:                       # davanti e ai lati scende dolce e mossa: niente spigoli dritti che sembrano un blocco
                lento = noise.noise(Vector((x * 17, y * 17, 9.1))); su = 0.0265 if q > 0.024 else q * 1.11 if q > -0.012 else -0.0133 + (q + 0.012) * 0.75
                z = max(z, 0.0830 + su - max(0, q - 0.024) * 0.9 - max(0, abs(x) - 0.050 - 0.014 * lento) * 1.0 + p * 0.5 + (0.008 * lento - 0.004 if q < -0.020 else 0))
            if not aperta: z = min(z, H - 0.004)
            fuori = abs(x) > MX or abs(y) > MY
            if fuori and z < H + 0.0025:
                if z > H - 0.012 and aperta: z = H + 0.0025
                else: x = max(-MX, min(MX, x)); y = max(-MY, min(MY, y))
            pt.append((x, y, max(0.006, z)))
    return pt
P0, P1 = vel(False), vel(True); bm = bmesh.new(); vv = [bm.verts.new(p) for p in P0]
for j in range(NY - 1):
    for i in range(NX - 1): bm.faces.new((vv[j * NX + i], vv[j * NX + i + 1], vv[(j + 1) * NX + i + 1], vv[(j + 1) * NX + i]))
VE = ogg('velina', bm, VELINA); VE.shape_key_add(name='chiusa'); K = VE.shape_key_add(name='aperta')
for i, p in enumerate(P1): K.data[i].co = p
for p in VE.data.polygons: p.use_smooth = True
VE.data.set_sharp_from_angle(angle=math.radians(17))
# cartellino rosso appoggiato sulla velina, inclinato verso chi guarda
CP = bpy.data.objects.new('cp', None); sc.collection.objects.link(CP); CP.location = (0.002, -0.022, 0.090); CP.rotation_euler = (math.radians(-42), math.radians(-3.5), 0)
SCON = arg('cartello', 'rosso') == 'scontrino'; CH = 0.0936 if SCON else 0.068; CZ = 0.012 if SCON else 0      # lo scontrino e piu alto: sale di 12 mm lungo il suo piano
cubo('rosso', 0.156, 0.0004 if SCON else 0.0014, CH, carta('bianca', 'FCFAF5', 0.6) if SCON else carta('rossa', '8A261B', 0.6), (0, 0, CZ), CP, 0.0001 if SCON else 0.0004); RT = foglio('rosso_t', 0.1556, CH - 0.0004, immagine('rosso_t', 's2_scontrino.png' if SCON else 'v2_rosso.png' if PULITA else 's2_rosso.png', 0.05), (0, -0.0009, CZ), CP)
if PULITA:                                   # il cartellino lo mette il montaggio, solo se ha un testo: qui resta il posto nei dati
    for q in CP.children: q.hide_render = True
# piano d appoggio e parete di scatole dietro, fuori fuoco
def piano(nome, w, h, m, pos, rot=(0, 0, 0)): bpy.ops.mesh.primitive_plane_add(size=1, location=pos, rotation=rot); o = bpy.context.object; o.scale = (w, h, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(m); return o
LEGNO = da_foto(tinta='B9AFA6' if PULITA else 'A98F7C', nome=arg('legno', 'walnut_veneer'), scala=4.4 if PULITA else 2.6, gira=math.pi / 2); piano('banco', 3.2, 1.7, LEGNO, (0, -0.25, 0))
YB, ZB = 0.98, -0.42; MIS = [immagine('m%d' % k, ('x2_%d.png' if PULITA else 's2_%d.png') % k) for k in (37, 38, 39, 40, 42, 43)]
piano('dietro', 5, 3, carta('fondo_m', '3A3024', 0.8), (0, YB + 0.42, 0.6), (math.pi / 2, 0, 0))
for r in range(7):
    z = ZB + r * 0.292; cubo('rip', 3.4, 0.40, 0.022, LEGNO, (0, YB + 0.19, z), None, 0.001)
    for c in range(-6, 7):
        for q in range(2):
            if random.random() < 0.05 and q == 1 and abs(c) > 3: continue      # niente vuoti dietro la scatola: da vicino sembrano un buco nero
            x = c * 0.236 + random.uniform(-0.004, 0.004); m = random.choice((AVORIO, AVORIO, NOTTE, KRAFT, AVORIO, NOTTE)); y = YB + 0.17 + random.uniform(-0.012, 0.012); b = z + 0.0115 + q * 0.127
            cubo('s', 0.213, 0.32, 0.092, m, (x, y, b + 0.046), None, 0.001); cubo('sc', 0.220, 0.327, 0.030, m, (x, y, b + 0.108), None, 0.001); foglio('sm', 0.098, 0.061, random.choice(MIS), (x, y - 0.1612, b + 0.046))

# ---------- luce ----------
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.join(RIS, 'studio_small_08.hdr')); t.links.new(e.outputs[0], t.nodes['Background'].inputs[0]); t.nodes['Background'].inputs[1].default_value = 0.20
def area(pos, mira, pot, lato, col):
    L = bpy.data.lights.new('l', 'AREA'); L.energy = pot; L.size = lato; L.color = lin(col)[:3]; o = bpy.data.objects.new('l', L); sc.collection.objects.link(o); o.visible_camera = False; o.location = pos; o.rotation_euler = (Vector(mira) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
area((-1.0, -0.55, 1.35), (0, 0, 0.08), 17, 0.55, 'F4F3EF' if PULITA else 'FFEFD8'); area((1.2, -0.5, 0.8), (0, 0, 0.08), 4.5, 0.8, 'DCE6F2'); area((0.3, 0.55, 1.5), (0, 0, 0.1), 7, 0.4, 'F6F0E4' if PULITA else 'FFE6BC'); area((0, 0.1, 2.1), (0, 1.0, 0.4), 26, 1.4, 'F4F1EA' if PULITA else 'FFE9CC')

# ---------- camera: scende di distanza e sale di altezza, per guardare dentro ----------
cam = bpy.data.cameras.new('cam'); cam.lens = 50; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.shift_y = -0.228; cam.clip_start = 0.03; co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
cam.dof.use_dof = True; cam.dof.aperture_fstop = 5.6; co.rotation_mode = 'QUATERNION'
def dolce(x): x = max(0, min(1, x)); return x * x * x * (x * (6 * x - 15) + 10)
for f in range(N):
    t = f / FPS; k = 0.52 * dolce((t + 0.30) / 1.60) + 0.48 * t / DUR; per.rotation_euler = (-math.radians(107) * sale(t) * giu(t), 0, 0); per.keyframe_insert('rotation_euler', index=0, frame=f)
    K.value = max(0, dolce((sale(t) - 0.18) / 0.82) + (0.05 * math.exp(-5 * (t - APERTO)) * math.sin(11 * (t - APERTO)) if t > APERTO else 0))
    K.value *= 1 - dolce((t - CHIUDE - 0.16) / 0.52); K.keyframe_insert('value', frame=f)      # la velina esce e rientra insieme al coperchio
    pi, dist = math.radians(25 + 14 * k), 0.93 - 0.11 * k; m = Vector((0, 0, 0.085)); gx = math.radians(-11 + 17 * k)
    z = dolce((t - CHIUDE - 0.10) / (DUR - 0.10 - CHIUDE - 0.10)) if CHIUDE < DUR else 0; m = m.lerp(Vector((0, -D / 2, 0.046)), z); gx *= 1 - z; pi += (math.radians(13) - pi) * z; dist += (0.60 - dist) * z      # alla fine l etichetta e dritta e ferma: da li parte il biglietto
    co.location = m + Vector((math.sin(gx) * math.cos(pi), -math.cos(gx) * math.cos(pi), math.sin(pi))) * dist; co.rotation_quaternion = (m - co.location).to_track_quat('-Z', 'Y')
    cam.dof.focus_distance = (co.location - Vector((0, -0.05, 0.09)).lerp(Vector((0, -D / 2, 0.046)), z)).length
    co.keyframe_insert('location', frame=f); co.keyframe_insert('rotation_quaternion', frame=f); cam.dof.keyframe_insert('focus_distance', frame=f)

# ---------- resa ----------
r = sc.render; r.resolution_x, r.resolution_y, r.fps = 1080, 1920, FPS; r.use_motion_blur = True; r.motion_blur_shutter = 0.45; r.resolution_percentage = int(arg('scala', '100')); r.use_persistent_data = True
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'; r.dither_intensity = 1; r.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; r.threads_mode = 'FIXED' if '--fili' in A else 'AUTO'; r.threads = int(arg('fili', '4')); c.samples = int(arg('campioni', '24')); c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03
c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 5; c.diffuse_bounces = 3; c.glossy_bounces = 2; c.transmission_bounces = 3; c.caustics_reflective = c.caustics_refractive = False; c.use_animated_seed = False
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(arg('esposizione', '0.28'))
def px(p): v = world_to_camera_view(sc, co, Vector(p)); return [round(v.x * 1080), round((1 - v.y) * 1920)]
PQ = []
for f in range(N):
    sc.frame_set(f); bpy.context.view_layer.update(); PQ.append([px(o.matrix_world @ v.co) for o in (RT, ET) for v in o.data.vertices] + [px((0, -D / 2, 0)), px((-W / 2, D / 2, H)), px((W / 2, D / 2, H))])
import hashlib; print('VELINA', hashlib.md5(repr([tuple(round(q, 4) for q in p) for p in P0 + P1]).encode()).hexdigest())      # deve essere uguale in ogni pezzo: il seme di noise parte dall ora se non si fissa
json.dump(PQ, open(os.path.join(OUT, 'posizioni.json'), 'w'))
json.dump({'fotogramma': N - 1, 'etichetta': PQ[-1][4:8], 'ferma da': next(f for f in range(N) if all(q[4:8] == PQ[-1][4:8] for q in PQ[f:]))}, open(os.path.join(OUT, 'etichetta.json'), 'w'))
for f in (0, N // 3, N - 1): print('SCAFF px', f, PQ[f])
if '--ritmo' in A:                          # solo per il ritmo: resa veloce senza luci ne ombre morbide
    r.engine = 'BLENDER_WORKBENCH'; sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'TEXTURE'; sh.show_cavity = True; sh.show_shadows = True; r.use_motion_blur = False; sc.view_settings.look = 'None'; sc.view_settings.view_transform = 'Standard'
tempi = {}
for f in (list(range(*[int(x) for x in arg('da-a', '').split(',')])) if '--da-a' in A else [min(N - 1, int(x)) for x in arg('quadri', '0').split(',')]):
    fin = os.path.join(OUT, 'q%04d.png' % f)
    if os.path.exists(fin) and os.path.getsize(fin) > 0: continue
    s = time.time(); sc.frame_set(f); r.filepath = os.path.join(OUT, 'parziale.png'); bpy.ops.render.render(write_still=True); os.replace(r.filepath, fin); tempi[f] = round(time.time() - s, 2); print('TEMPO scena2', f, tempi[f], flush=True)
json.dump(tempi, open(os.path.join(OUT, 'tempi.json'), 'w'))
