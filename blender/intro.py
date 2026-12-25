"""Intro KORE77 di 7 s (prova del 2026-12-25): il logo ufficiale (Full_KORE77.svg, importato com'e) in rilievo su una targa avorio.
Uso: blender -b --factory-startup -P blender/intro.py -- --motore eevee|cycles --campioni 32 --quadri 0,45,90 --out cartella
I colori del logo non dipendono dalla luce scelta: luce ambiente + sole danno in piano esattamente 1, quindi le facce frontali
rendono il colore del vettoriale (vista Standard). Nessun add-on di terzi: l'importatore SVG e quello di Blender."""
from mathutils.geometry import interpolate_bezier
import bpy, sys, os, re, math, time, json, tempfile
from mathutils import Vector, Matrix

A = sys.argv[sys.argv.index('--') + 1:]
def arg(n, d): return A[A.index('--' + n) + 1] if '--' + n in A else d
MOTORE, CAMP, OUT = arg('motore', 'cycles'), int(arg('campioni', '32')), os.path.abspath(arg('out', 'fuori'))
QUI = os.path.dirname(os.path.abspath(__file__))
FPS, DUR, T0 = 30, 6.6, 2.2            # da T0 parte il taglio breve (chiusura dei reel): fermo da T0 + 1,9 s
W, H = 624.2, 138.7                       # viewBox del vettoriale: 1 unita Blender = 1 unita SVG
AVORIO, NOTTE, ORO, ARDESIA = 'F6EEDD', '0F172A', 'C9A962', '3A4A54'
MOV, SV = float(arg('mov', '1.75')), float(arg('svelto', '1'))     # durata del movimento della camera; durata delle entrate di scritta e payoff
LUCE_AMB, SOLE_INC = 0.52, math.radians(38)
os.makedirs(OUT, exist_ok=True)

def lin(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v] + [1]

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
import addon_utils
addon_utils.enable('io_curve_svg')

# ---------- materiali ----------
def spigolo(m, hexc):                       # spigoli arrotondati solo nella luce (nodo Bevel): la sagoma del vettoriale non cambia di un punto
    t = m.node_tree; n = t.nodes; d = next(x for x in n if x.type == 'BSDF_DIFFUSE'); u = next(x for x in n if x.type == 'OUTPUT_MATERIAL')
    b = n.new('ShaderNodeBevel'); b.samples = 8; b.inputs[0].default_value = 1.5; t.links.new(b.outputs[0], d.inputs['Normal'])
    g = n.new('ShaderNodeBsdfAnisotropic'); g.inputs['Color'].default_value = [min(1, x * 1.25 + 0.05) for x in lin(hexc)[:3]] + [1]; g.inputs['Roughness'].default_value = 0.3; t.links.new(b.outputs[0], g.inputs['Normal'])
    v = n.new('ShaderNodeVectorMath'); v.operation = 'DOT_PRODUCT'; ge = n.new('ShaderNodeNewGeometry'); t.links.new(b.outputs[0], v.inputs[0]); t.links.new(ge.outputs['True Normal'], v.inputs[1])
    r = n.new('ShaderNodeMapRange'); r.inputs[1].default_value, r.inputs[2].default_value, r.inputs[3].default_value, r.inputs[4].default_value = 0.995, 0.8, 0, 0.6; t.links.new(v.outputs['Value'], r.inputs[0])
    x = n.new('ShaderNodeMixShader'); t.links.new(r.outputs[0], x.inputs[0]); t.links.new(d.outputs[0], x.inputs[1]); t.links.new(g.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], u.inputs[0]); return m
def opaco(nome, hexc):
    m = bpy.data.materials.new(nome); m.use_nodes = True; n = m.node_tree.nodes; n.clear()
    d = n.new('ShaderNodeBsdfDiffuse'); d.inputs['Color'].default_value = lin(hexc)
    m.node_tree.links.new(d.outputs[0], n.new('ShaderNodeOutputMaterial').inputs[0]); return m
def bordo(nome, hexc, metallo, ruv):      # fianchi e smussi: satinati, prendono la luce
    m = bpy.data.materials.new(nome); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(hexc); b.inputs['Metallic'].default_value = metallo; b.inputs['Roughness'].default_value = ruv; return m
M = {'st0': (opaco('oro', ORO), bordo('oro_b', ORO, 1, 0.35)), 'st1': (opaco('ardesia', ARDESIA), bordo('ardesia_b', ARDESIA, 0.3, 0.4))}
MC = {'st0': spigolo(opaco('oro_c', ORO), ORO), 'st1': spigolo(opaco('ardesia_c', ARDESIA), ARDESIA)}      # facce del cuore
def velato(m, t0, t1):                      # copia del materiale che entra in dissolvenza tra t0 e t1
    m = m.copy(); t = m.node_tree; n = t.nodes; u = next(x for x in n if x.type == "OUTPUT_MATERIAL"); da = u.inputs[0].links[0].from_socket
    x = n.new("ShaderNodeMixShader"); t.links.new(n.new("ShaderNodeBsdfTransparent").outputs[0], x.inputs[1]); t.links.new(da, x.inputs[2]); t.links.new(x.outputs[0], u.inputs[0])
    for q in range(int(DUR * FPS)): x.inputs[0].default_value = dolce((q / FPS - t0) / (t1 - t0)); x.inputs[0].keyframe_insert("default_value", frame=q)
    return m
M_AV, M_NT = opaco('avorio', AVORIO), opaco('notte', NOTTE)

# ---------- logo dal vettoriale ----------
svg = open(os.path.join(QUI, 'Full_KORE77.svg'), encoding='utf8').read()
FILL = {'st0': '#ff0000', 'st1': '#0000ff'}                                   # solo per riconoscere le classi dopo l'import
for c, f in FILL.items(): svg = svg.replace('class="%s"' % c, 'fill="%s"' % f)
svg = re.sub(r'<defs>.*?</defs>', '<rect fill="#00ff00" x="0" y="0" width="%s" height="%s"/>' % (W, H), svg, flags=re.S)   # riferimento per la scala
tmp = os.path.join(tempfile.mkdtemp(), 'logo.svg'); open(tmp, 'w', encoding='utf8').write(svg)
bpy.ops.import_curve.svg(filepath=tmp)
curve = [o for o in bpy.data.objects if o.type == 'CURVE']
def bb(o):
    p = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return min(q.x for q in p), min(q.y for q in p), max(q.x for q in p), max(q.y for q in p)
def colore(o): c = o.data.materials[0].diffuse_color; return max(range(3), key=lambda i: c[i])
bpy.context.view_layer.update()
rif = [o for o in curve if colore(o) == 1]; assert len(rif) == 1, len(rif)
x0, y0, x1, y1 = bb(rif[0]); K = W / (x1 - x0); bpy.data.objects.remove(rif[0])
curve = [o for o in bpy.data.objects if o.type == 'CURVE']; assert len(curve) == 46, 'pezzi del logo: %d' % len(curve)

def area(c, sm=0):                                # area delle curve (contorni pari-dispari: i buchi si tolgono)
    tot, per = [], 0
    for s in c.splines:
        p = [q.co.xy for q in s.points] if s.type == 'POLY' else []
        if s.type == 'BEZIER':
            b = s.bezier_points
            for i in range(len(b)):
                a, d = b[i], b[(i + 1) % len(b)]
                p += [q.xy for q in interpolate_bezier(a.co, a.handle_right, d.handle_left, d.co, 24)][:-1]
        per += sum((p[i] - p[(i + 1) % len(p)]).length for i in range(len(p)))
        tot.append(abs(sum(p[i].x * p[(i + 1) % len(p)].y - p[(i + 1) % len(p)].x * p[i].y for i in range(len(p)))) / 2)
    return 2 * max(tot) - sum(tot) - per * sm if tot else 0        # sm: lo smusso stringe la faccia davanti
pezzi = []
for o in curve:
    if area(o.data) <= 0: bpy.data.objects.remove(o); continue             # il vettoriale ha due tracciati vuoti (un punto solo)
    cl = 'st0' if colore(o) == 0 else 'st1'; b = bb(o)
    cx, cy = ((b[0] + b[2]) / 2 - x0) * K, H - ((b[1] + b[3]) / 2 - y0) * K       # in coordinate SVG
    gr = 'cuore' if cx < 140 else ('scritta' if cy < 95 else 'payoff')
    alt, sm = {'cuore': (7.0, 0), 'scritta': (1.0, 0), 'payoff': (1.0, 0)}[gr]            # nessuno smusso: allargava punte negli angoli vivi, la sagoma viene prima del rilievo
    c = o.data; c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.resolution_u = 24
    for s in c.splines: s.resolution_u = 24
    f = o.matrix_world.to_scale().x * K
    c.extrude = (alt / 2 - sm) / f; c.bevel_depth = sm / f; c.offset = -sm / f; c.bevel_resolution = 3   # offset: la sagoma resta quella del vettoriale
    for ris in (24, 23, 19, 31, 17, 12):    # il riempimento di Blender a volte salta un contorno (la O): si ricampiona finche l area torna
        for s in c.splines: s.resolution_u = ris
        c.resolution_u = ris; bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        fronte = sum(p.area for p in me.polygons if p.normal.z > 0.999); attesa = area(c, sm / f)
        if abs(fronte / attesa - 1) < 0.06: break
        print('RIEMPIMENTO', gr, round(cx), ris, round(fronte / attesa, 3)); bpy.data.meshes.remove(me); me = None
    assert me, 'riempimento fallito: %s %d' % (gr, cx)
    me.transform(o.matrix_world)
    for v in me.vertices: v.co = Vector(((v.co.x - x0) * K, (v.co.y - y0) * K, v.co.z * K + alt / 2))
    me.materials.clear(); me.materials.append(MC[cl] if gr == 'cuore' else M[cl][0]); me.materials.append(M[cl][1]); me.update()
    for p in me.polygons: p.material_index = 0 if p.normal.z > 0.999 else 1; p.use_smooth = False
    n = bpy.data.objects.new('%s_%04d' % (gr, round(cx * 10)), me); sc.collection.objects.link(n)
    pezzi.append((gr, cx, cy, alt, n)); bpy.data.objects.remove(o)

# ---------- targa, filo oro, fondo ----------
def lastra(nome, w, h, z, sp, r, sm, mat):
    c = bpy.data.curves.new(nome, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'
    s = c.splines.new('POLY'); pt = []
    for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(25):
            a = math.pi / 2 * (q + i / 24); pt.append((sx * (w / 2 - r) + r * math.cos(a), sy * (h / 2 - r) + r * math.sin(a), 0, 1))
    s.points.add(len(pt) - 1)
    for p, v in zip(s.points, pt): p.co = v
    s.use_cyclic_u = True; c.extrude = sp / 2 - sm; c.bevel_depth = sm; c.offset = -sm; c.bevel_resolution = 4; c.materials.append(mat)
    o = bpy.data.objects.new(nome, c); o.location = (W / 2, H / 2, z - sp / 2); sc.collection.objects.link(o)
if '--avorio' in A: lastra('piano', 6000, 6000, 0, 12, 26, 1.2, M_AV)       # chiusura dei reel: avorio continuo, come il velo del finale di oggi
else:
    lastra('targa', 768, 936, 0, 12, 26, 1.2, M_AV); lastra('filo', 773, 941, -5, 6, 28.5, 0.6, M['st0'][1])
bpy.ops.mesh.primitive_plane_add(size=9000, location=(W / 2, H / 2, -46)); bpy.context.object.data.materials.append(M_NT)

# ---------- luce: ambiente + sole = 1 in piano ----------
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = LUCE_AMB
L = bpy.data.lights.new('sole', 'SUN'); L.energy = math.pi * (1 - LUCE_AMB) / math.cos(SOLE_INC); L.angle = math.radians(5)
s = bpy.data.objects.new('sole', L); s.rotation_euler = Vector((math.sin(SOLE_INC) * 0.6, -math.sin(SOLE_INC) * 0.8, -math.cos(SOLE_INC))).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(s)

# luce radente che attraversa il cuore una volta e si spegne prima che il logo sia completo
if '--radente' in A:
    La = bpy.data.lights.new('radente', 'AREA'); La.shape = 'RECTANGLE'; La.size, La.size_y = 26, 300; lo = bpy.data.objects.new('radente', La); sc.collection.objects.link(lo); lo.visible_camera = False
    for f in range(int(DUR * FPS)):
        k = max(0, min(1, (f / FPS - T0 - 0.2) / 0.95)); La.energy = 260000 * math.sin(math.pi * k) ** 2; La.keyframe_insert('energy', frame=f)
        lo.location = (-110 + 330 * k, H / 2 + 20, 62); lo.rotation_euler = (0, math.radians(-38 + 40 * k), math.radians(-18)); lo.keyframe_insert('location', frame=f); lo.keyframe_insert('rotation_euler', frame=f)
# ---------- movimento (tempi in secondi) ----------
def largo(t): k = dolce((t - T0) / MOV); return math.exp(math.log(205) * (1 - k) + math.log(864) * k)       # larghezza inquadrata, in unita SVG
def destra(t): return 70 + (W / 2 - 70) * (largo(t) - 205) / 659 + largo(t) / 2
def entra(x):                               # primo istante in cui il pezzo che finisce a x sta tutto nell inquadratura, con margine
    t = T0
    while destra(t) < x + 45: t += 0.01
    return t
def dolce(x): x = max(0, min(1, x)); return x * x * x * (x * (6 * x - 15) + 10)
def posa(o, t0, t1, z0):
    for f in range(int(DUR * FPS)):
        o.location.z = z0 * (1 - dolce((f / FPS - t0) / (t1 - t0))); o.keyframe_insert('location', index=2, frame=f)
T_S = T0 + float(arg('scritta', '0')) if '--scritta' in A else entra(W) - 0.12; print('SCRITTA entra', round(T_S - T0, 2), 'payoff completo', round(T_S - T0 + 0.6 * SV, 2))
VEL = {"s": [velato(m, T_S, T_S + 0.4 * SV) for m in M["st0"]], "p": [velato(m, T_S + 0.2 * SV, T_S + 0.55 * SV) for m in M["st0"]]}
def veste(o, g):
    for i in (0, 1): o.data.materials[i] = VEL[g][i]
n_cuore = sorted((p for p in pezzi if p[0] == 'cuore'), key=lambda p: (p[2], p[1]))
for i, (gr, cx, cy, alt, o) in enumerate(pezzi):
    if gr == 'cuore': posa(o, 0.2, 1.7 + 0.12 * [q[4] for q in n_cuore].index(o), 5 + 2.2 * [q[4] for q in n_cuore].index(o))   # scende sulla targa
    elif gr == 'scritta': posa(o, T_S, T_S + 0.45 * SV, -alt + 0.15); veste(o, "s")       # intera: una lettera alla volta per un attimo si leggeva KO
    else: posa(o, T_S + 0.2 * SV, T_S + 0.6 * SV, -alt + 0.1); veste(o, "p")

cam = bpy.data.cameras.new('cam'); cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = 85; cam.clip_end = 9000; cam.clip_start = 5
co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
co.rotation_mode = 'QUATERNION'
def assi(z):                                # camera senza rollio: la verticale della targa resta verticale
    x = Vector((0, 1, 0)).cross(z).normalized(); return Matrix((x, z.cross(x), z)).transposed().to_quaternion()
def camera(t):
    lar = largo(t)
    kx = dolce((t - T0 - 0.35) / (MOV - 0.35)) if '--centro' in A else (lar - 205) / (864 - 205); mira = Vector((70 + (W / 2 - 70) * kx, H / 2, 3))
    inc = 1 - dolce(t / (T0 + MOV)); ax, ay = math.radians(-17) * inc, math.radians(24) * inc
    dist = lar * cam.lens / 36; dire = Vector((math.sin(ax), -math.sin(ay) * math.cos(ax), math.cos(ay) * math.cos(ax)))
    return mira + dire * dist, assi(dire)
for f in range(int(DUR * FPS)):
    co.location, co.rotation_quaternion = camera(f / FPS)
    co.keyframe_insert('location', frame=f); co.keyframe_insert('rotation_quaternion', frame=f)

# ---------- resa ----------
r = sc.render; r.resolution_x, r.resolution_y, r.fps = 1080, 1920, FPS
r.use_motion_blur = True; r.motion_blur_shutter = 0.4
r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'; r.dither_intensity = 1.0; r.use_persistent_data = True
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
if MOTORE == 'cycles':
    r.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = CAMP; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.02
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 3; c.diffuse_bounces = 2; c.glossy_bounces = 2
    c.caustics_reflective = c.caustics_refractive = False; c.use_animated_seed = False
    if '--veloce' in A: c.denoising_prefilter = 'NONE'; c.denoising_quality = 'FAST'; c.adaptive_threshold = 0.05
else:
    r.engine = 'BLENDER_EEVEE_NEXT'; sc.eevee.taa_render_samples = CAMP; sc.eevee.use_raytracing = '--rt' in A; sc.eevee.use_shadows = True
tempi = {}
for f in (list(range(*[int(x) for x in arg('da-a', '').split(',')])) if '--da-a' in A else [int(x) for x in arg('quadri', '0').split(',')]):
    t = time.time(); sc.frame_set(f); r.filepath = os.path.join(OUT, 'q%04d.png' % f); bpy.ops.render.render(write_still=True); tempi[f] = round(time.time() - t, 2)
    print('TEMPO', MOTORE, CAMP, f, tempi[f], flush=True)
json.dump(tempi, open(os.path.join(OUT, 'tempi.json'), 'w'))
