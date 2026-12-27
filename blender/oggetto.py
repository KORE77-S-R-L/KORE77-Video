"""Un oggetto che attraversa il reel (Omnicanalita, richiesta 1043): il cartellino della 41, appeso a un filo d oro, resta nello stesso punto mentre intorno cambia il luogo.
Materiali, luci, fondale e resa sono quelli di blender/blocchi.py (reel vetrina, company-profile), letti da li e non ricopiati.
Uso: blender -b --factory-startup -P blender/oggetto.py -- --luogo 1|2|3 --quadri 0 --campioni 48 --scala 100 --out cartella
1 negozio: davanti alle scatole; 2 cassa: entra nella fessura del blocco di vetro; 3 sito: davanti al telefono, dove la 41 risulta esaurita."""
import os, sys, math
QUI = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(QUI, 'blocchi.py'), encoding='utf8').read()
def pezzo(da, a):
    i = src.index(da) if da else 0; j = src.index(a) if a else len(src); exec(compile(src[i:j], 'blocchi.py', 'exec'), globals())
pezzo('', '# ---------- un blocco'); LUOGO = int(arg('luogo', '1'))
pezzo('# ---------- fondo e luci', '# ---------- movimento')
CARTA = mat('scatola', '1B2C55', Roughness=0.55); COPERCHIO = mat('coperchio', '22366A', Roughness=0.5); SCHERMO = mat('schermo', '0B1732', Roughness=0.12)

# ---------- il cartellino: sempre qui, uguale in tutte le scene ----------
CW, CH, ZF = 1.42, 2.05, 0.80                    # larghezza, altezza, altezza del foro dal centro
def sagoma(nome, w, h, taglio, r, foro, spess, m, padre, y):
    c = bpy.data.curves.new(nome, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = spess; c.bevel_depth = 0.012; c.bevel_resolution = 3; c.materials.append(m)
    def linea(p):
        s = c.splines.new('POLY'); s.points.add(len(p) - 1); s.use_cyclic_u = True
        for q, (x, z) in zip(s.points, p): q.co = (x, z, 0, 1)
    sp = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2 - taglio), (w / 2 - taglio, h / 2), (-w / 2 + taglio, h / 2), (-w / 2, h / 2 - taglio)]; p = []
    for i, v in enumerate(sp):                   # angoli arrotondati
        v = Vector(v); a = (Vector(sp[i - 1]) - v).normalized(); b = (Vector(sp[(i + 1) % 6]) - v).normalized()
        for k in range(9): u = k / 8; p.append(tuple(v + a * r * (1 - u) ** 2 + b * r * u ** 2))
    linea(p); linea([(foro * math.cos(math.tau * k / 40), ZF + foro * math.sin(math.tau * k / 40)) for k in range(40)])
    o = link(bpy.data.objects.new(nome, c), padre); o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, y, 0); return o
TAG = link(bpy.data.objects.new('cartellino', None)); TAG.location = (0, 0, 0.35)
sagoma('bordo', CW, CH, 0.34, 0.09, 0.105, 0.035, ORO, TAG, 0); sagoma('smalto', CW - 0.13, CH - 0.13, 0.30, 0.07, 0.13, 0.012, SMALTO, TAG, -0.048)
bpy.ops.mesh.primitive_torus_add(major_radius=0.125, minor_radius=0.032, major_segments=64, minor_segments=20, location=(0, -0.06, ZF), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.parent = TAG; o.data.materials.append(ORO_L); bpy.ops.object.shade_smooth()
scritta('NUMERO', 0.125, BLU, TAG, (0, -0.075, 0.38), 0.006); scritta('41', 0.72, BLU, TAG, (0, -0.075, -0.60), 0.012)
def filo(punti):
    c = bpy.data.curves.new('filo', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = 0.017; c.bevel_resolution = 4; c.materials.append(ORO_L); s = c.splines.new('BEZIER'); s.bezier_points.add(len(punti) - 1)
    for b, q in zip(s.bezier_points, punti): b.co = q; b.handle_left_type = b.handle_right_type = 'AUTO'
    link(bpy.data.objects.new('filo', c), TAG)
filo([(0, 0.04, ZF - 0.10), (-0.012, -0.09, ZF - 0.02), (0, -0.05, ZF + 0.35), (0, 0, ZF + 1.2), (0, 0, ZF + 6)])
filo([(0, -0.085, ZF - 0.10), (0.02, 0.06, ZF - 0.02), (0.006, 0.03, ZF + 0.35), (0.004, 0, ZF + 1.2)])

# ---------- i tre luoghi ----------
RULLI = []; TARGA = None
if LUOGO == 1:
    for i, (n, x, g) in enumerate((('42', 0.10, 3), ('41', -0.06, -2.5), ('40', 0.04, 1.5))):
        p = link(bpy.data.objects.new('scatola' + n, None)); z = -2.42 + 1.42 * i; p.location = (x, 1.38, z); p.rotation_euler = (0, 0, math.radians(g))
        cubo('corpo', 3.12, 2.2, 1.06, CARTA, 0.025, p, (0, 0, 0.53)); cubo('coperchio', 3.24, 2.32, 0.36, COPERCHIO, 0.03, p, (0, 0, 1.23)); cubo('filetto', 3.26, 2.34, 0.022, ORO, 0.006, p, (0, 0, 1.06))
        if i != 1: cubo('etichetta', 0.50, 0.02, 0.38, SMALTO, 0.009, p, (-1.24, -1.115, 0.52), 3); scritta(n, 0.18, BLU, p, (-1.24, -1.130, 0.43), 0.004)
        if i == 0: scritta('NEGOZIO', 0.224, AVORIO, p, (0.72, -1.115, 0.41), 0.014)
elif LUOGO == 2:
    TOP = -0.86; p = link(bpy.data.objects.new('cassa', None)); p.location = (0, 0, TOP - 0.76)
    cubo('vetro', 3.24, 1.7, 1.52, VETRO, 0.10, p, seg=6)
    for s in (-1, 1): cubo('labbro', 1.72, 0.07, 0.07, ORO_L, 0.02, p, (0, s * 0.135, 0.785)); cubo('testata', 0.07, 0.34, 0.07, ORO_L, 0.02, p, (s * 0.86, 0, 0.785)); RULLI.append(prisma('rullo', 48, 0.10, 1.9, ORO, 0.01, p, (0, s * 0.19, 0.60)))
    for s in (-1, 1): cubo('spalla', 0.05, 0.80, 0.5, PIASTRA, 0.02, p, (s * 0.98, 0, 0.46))
    scritta('CASSA', 0.19, AVORIO, p, (-1.52, -0.862, -0.60), 0.014, False)
else:
    p = link(bpy.data.objects.new('telefono', None)); p.location = (0, 0.30, 0.02)
    cubo('scocca', 2.62, 0.24, 4.82, ORO, 0.11, p, seg=8); cubo('schermo', 2.50, 0.03, 4.70, SCHERMO, 0.012, p, (0, -0.115, 0))
    scritta('SITO', 0.224, AVORIO, p, (-0.93, -0.15, 1.78), 0.008, False); cubo('barra', 0.8, 0.02, 0.035, AVORIO, 0.009, p, (0, -0.137, -2.16))
    cubo('scheda', 1.86, 0.02, 2.52, BLU, 0.009, p, (0, -0.135, 0.30)); TARGA = link(bpy.data.objects.new('targa', None), p); TARGA.location = (0, -0.42, -1.46); cubo('anima', 1.90, 0.05, 0.54, ORO, 0.02, TARGA, (0, 0, 0), 4)
    for g, m, n, testo, c in ((0, ROSSO, 'r', 'DISPONIBILE', AVORIO), (180, SMALTO, 's', 'ESAURITO', BLU)):
        q = link(bpy.data.objects.new('lato_' + n, None), TARGA); q.rotation_euler = (math.radians(g), 0, 0); cubo('smalto_' + n, 1.80, 0.02, 0.44, m, 0.009, q, (0, -0.028, 0), 3); scritta(testo, 0.19, c, q, (0, -0.042, -0.095), 0.006)
    for s in (-1, 1): prisma('perno_t', 24, 0.035, 0.12, ORO_L, 0.006, TARGA, (s * 0.98, 0, 0)); cubo('braccio', 0.06, 0.34, 0.10, ORO, 0.015, p, (s * 1.05, -0.27, -1.46))

# ---------- camera: uguale nelle tre scene, cosi al taglio il cartellino non si sposta ----------
cam = bpy.data.cameras.new('cam'); cam.lens = 70; cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.clip_end = 200; co = link(bpy.data.objects.new('cam', cam)); sc.camera = co; co.rotation_mode = 'QUATERNION'
cam.dof.use_dof = True; cam.dof.aperture_fstop = 0.2; cam.dof.aperture_blades = 9; az, al = math.radians(float(arg('azimut', '9'))), math.radians(7)
dire = Vector((math.sin(az) * math.cos(al), -math.cos(az) * math.cos(al), math.sin(al))); co.location = Vector((0, 0, 0.10)) + dire * 13.6; co.rotation_quaternion = (-dire).to_track_quat('-Z', 'Y')
cam.dof.focus_distance = (Vector((0, -0.06, 0.2)) - co.location).dot(-dire); VIVA.data.energy = 90; VIVA.location = (-1.8, -4.4, 0.8); VIVA.rotation_euler = (Vector((0, 0, 0.4)) - VIVA.location).to_track_quat('-Z', 'Y').to_euler()
# ---------- movimento: uno per scena, il resto e fermo ----------
FINE = {1: 49, 2: 64, 3: 76}[LUOGO]; Z0 = TAG.location.z
def molla(x): x = max(0, min(1, x)); return 1 - math.exp(-4.4 * x) * math.cos(5.4 * x) * (1 - x)
for f in range(-2, FINE + 1):
    if LUOGO == 1:                               # arriva dall alto gia in corsa, supera di poco e si ferma
        k = molla((f + 3) / 23); TAG.location.z = Z0 + 3.4 * (1 - k); TAG.keyframe_insert('location', frame=f)
        TAG.rotation_euler = (0, 0, math.radians(26 * (1 - dolce((f + 3) / 23)))); TAG.keyframe_insert('rotation_euler', frame=f)
    if LUOGO == 2:
        k = dolce((f - 12.5) / 30); TAG.location.z = Z0 - 1.50 * k; TAG.keyframe_insert('location', frame=f)
        for i, u in enumerate(RULLI): u.rotation_euler = ((1 if i else -1) * 1.50 * k / 0.10, 0, 0); u.keyframe_insert('rotation_euler', frame=f)
    if LUOGO == 3: TARGA.rotation_euler = (math.pi * dolce((f - 23.5) / 13), 0, 0); TARGA.keyframe_insert('rotation_euler', frame=f)
# avanzata continua del 3% verso il cartellino, con lo stesso orientamento: il suo centro resta nello stesso punto del quadro
C0 = co.location.copy(); MIRA = Vector((0, 0, Z0))
for f in range(-2, FINE + 1):
    co.location = MIRA + (C0 - MIRA) / (1 + 0.03 * max(-0.05, f / FINE)); co.keyframe_insert('location', frame=f)
    cam.dof.focus_distance = (Vector((0, -0.06, 0.2)) - co.location).dot(-dire); cam.dof.keyframe_insert('focus_distance', frame=f)
for a in bpy.data.actions:
    for c in a.fcurves:
        for k in c.keyframe_points: k.interpolation = 'LINEAR'
pezzo('# ---------- resa', None)
