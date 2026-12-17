# The hull kit's trim sheet (#3001, 7799442933, A): twelve strips, each a 4 m run, that
# together fill a 4 by 4 m square, modelled at their true size and baked to one sheet
# (2,048 px a metre at 8K). A piece's long edges map to a strip by its V range, which
# trim-sheet.json lists with each strip's name and height in metres.
#
#   blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/station-kit/trim_sheet.py -- <out dir> [map size] [samples] [scans dir]
#
# Built as a wall looking out down Blender's −Y (+Z in glTF), as the pieces are, so the
# wear's streaks run down the sheet's V. Writes the PNG masters, trim-sheet.json and a
# .blend; scripts/station-kit/webp.mjs cuts the maps.

import bpy, bmesh, json, math, os, random, sys
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit_lib as K

argv = sys.argv[sys.argv.index('--') + 1:]
OUT = os.path.abspath(argv[0])
SIZE = int(argv[1]) if len(argv) > 1 else 8192
SAMPLES = int(argv[2]) if len(argv) > 2 else 64
SCANS = os.path.abspath(argv[3]) if len(argv) > 3 else os.path.abspath('lab/station-kit/scans')
os.makedirs(OUT, exist_ok=True)
K.start('trim-sheet')
rnd = random.Random(7)
X0, X1 = -2.0, 2.0

P = lambda name, **k: K.mat(name, **k)
PAINT = P('paint', color=(0.60, 0.61, 0.60), rough=0.55, chip=0.09, chip_scale=24, grime=0.9)
DARK = P('dark', color=(0.17, 0.18, 0.19), rough=0.55, chip=0.12, chip_scale=30, grime=0.8)
STEEL = P('steel', color=(0.30, 0.31, 0.32), rough=0.45, chip=0.14, chip_scale=40, grime=0.9)
ALLOY = P('alloy', color=(0.62, 0.63, 0.64), rough=0.32, chip=1.0, grime=0.6, metal=True, alloy=(0.62, 0.63, 0.64))
CABLE = P('cable', color=(0.03, 0.03, 0.03), rough=0.7, chip=0.0, grime=0.4, grain=0)
CABLE_R = P('cable_red', color=(0.35, 0.04, 0.03), rough=0.6, chip=0.0, grime=0.4, grain=0)
CABLE_B = P('cable_blue', color=(0.04, 0.10, 0.30), rough=0.6, chip=0.0, grime=0.4, grain=0)
RUBBER = P('rubber', color=(0.04, 0.04, 0.04), rough=0.85, chip=0.0, grime=0.5, grain=0)
HAZARD = P('hazard', color=(0.05, 0.05, 0.05), rough=0.6, chip=0.18, chip_scale=30, grime=0.8, stripes=(0.1, (0.78, 0.55, 0.06)))
WELD = P('weld', color=(0.36, 0.33, 0.30), rough=0.5, chip=1.0, grime=0.8, metal=True, alloy=(0.40, 0.37, 0.34))

def plate(x0, x1, z0, z1, y0, y1, m, bev=0.004):
    return [(K.box_span(x0, x1, y0, y1, z0, z1), m, bev)]

def bolts(xs, z, y, r=0.009, m=STEEL):
    out = []
    for x in xs:
        for bm in K.hexbolt(r, r * 1.5, (x, y, z)): out.append((bm, m, 0))
    return out

def along(z, y, r, segs, m, x0=X0, x1=X1):
    return [(K.cyl(r, x1 - x0, segs, ((x0 + x1) / 2, y, z), 'X'), m, 0)]

def sweep_x(profile_yz, m):
    """A profile in (y, z) swept along the run."""
    return [(K.sweep([(X0, 0, 0), (X1, 0, 0)], [(-y, z) for y, z in profile_yz]), m, 0)]  # (sweep's frame: its x is −Y, its y is Z)

# each strip: (name, height in metres, its low material, a builder giving (bmesh, material, bevel) for z0..z1)
def seam(z0, z1):
    zm = (z0 + z1) / 2
    out = plate(X0, X1, z0, zm - 0.01, -0.012, 0.01, PAINT) + plate(X0, X1, zm + 0.01, z1, -0.012, 0.01, PAINT)
    out += plate(X0, X1, zm - 0.012, zm + 0.012, -0.002, 0.01, DARK, 0)
    xs = [X0 + 0.075 + 0.15 * i for i in range(27)]
    return out + bolts(xs, zm - 0.06, -0.012) + bolts(xs, zm + 0.06, -0.012)

def frame(z0, z1):
    h = z1 - z0; out = []
    for k, (a, b, d) in enumerate(((0.0, 0.3, 0.04), (0.3, 0.62, 0.08), (0.62, 1.0, 0.12))):
        out += plate(X0, X1, z0 + h * a, z0 + h * b, -d, 0.01, DARK if k == 2 else PAINT, 0.008)
    return out

def vents(z0, z1):
    out = plate(X0, X1, z0, z1, -0.005, 0.01, DARK, 0)
    out += plate(X0, X1, z0, z0 + 0.05, -0.04, 0.01, PAINT, 0.006) + plate(X0, X1, z1 - 0.05, z1, -0.04, 0.01, PAINT, 0.006)
    n = 12
    for i in range(n):
        zc = z0 + 0.07 + (z1 - z0 - 0.14) * (i + 0.5) / n
        # a louvre: a slat tipped 35° so the air leaves downward
        prof = [(-0.032, zc + 0.014), (-0.006, zc - 0.012), (-0.002, zc - 0.005), (-0.028, zc + 0.02)]
        out += sweep_x(prof, STEEL)
    for x in (-1.0, 0.0, 1.0):   # (stiffeners across)
        out += [(K.box_span(x - 0.015, x + 0.015, -0.04, 0.0, z0 + 0.05, z1 - 0.05), PAINT, 0.004)]
    return out

def tray(z0, z1):
    out = plate(X0, X1, z0, z1, -0.006, 0.01, PAINT, 0)
    out += plate(X0, X1, z0, z0 + 0.03, -0.11, -0.006, STEEL, 0.004) + plate(X0, X1, z1 - 0.03, z1, -0.11, -0.006, STEEL, 0.004)
    zc = z0 + 0.04; mats = [CABLE, CABLE, CABLE_R, CABLE, CABLE_B, CABLE, CABLE]
    for i, r in enumerate([0.028, 0.022, 0.018, 0.03, 0.016, 0.024, 0.02]):
        zc += r + 0.012 if i else r
        if zc + r > z1 - 0.035: break
        wob = rnd.uniform(-0.004, 0.004)
        out += along(zc, -0.006 - r - 0.002 + wob, r, 24, mats[i])
        zc += r
    for x in [X0 + 0.25 + 0.5 * k for k in range(8)]:   # (ties)
        out += [(K.box_span(x - 0.008, x + 0.008, -0.075, -0.006, z0 + 0.03, z1 - 0.03), RUBBER, 0.002)]
    return out

def rail(z0, z1):
    out = plate(X0, X1, z0, z1, -0.004, 0.01, PAINT, 0)
    zm = (z0 + z1) / 2
    out += along(zm, -0.11, 0.02, 32, STEEL)
    for x in (-1.5, -0.5, 0.5, 1.5):
        out += [(K.cyl(0.012, 0.1, 16, (x, -0.055, zm), 'Y'), STEEL, 0)]
        out += [(K.box_span(x - 0.04, x + 0.04, -0.012, -0.004, zm - 0.04, zm + 0.04), STEEL, 0.003)]
        out += bolts((x - 0.025, x + 0.025), zm, -0.012, 0.005)
    return out

def hatch_edge(z0, z1):
    out = plate(X0, X1, z0, z1, -0.004, 0.01, PAINT, 0)
    out += plate(X0, X1, z0 + 0.03, z0 + 0.13, -0.05, 0.0, DARK, 0.006)            # (the frame's lip)
    out += along(z0 + 0.155, -0.014, 0.014, 24, RUBBER)                             # (the gasket)
    out += plate(X0, X1, z0 + 0.18, z1 - 0.02, -0.03, 0.0, PAINT, 0.006)            # (the door's edge)
    for x in (-1.5, 0.0, 1.5):
        out += [(K.cyl(0.025, 0.16, 24, (x, -0.06, z0 + 0.155), 'X'), STEEL, 0)]   # (hinge knuckles)
    return out

def grille(z0, z1):
    out = plate(X0, X1, z0, z1, 0.0, 0.03, DARK, 0)   # (behind the mesh)
    out += plate(X0, X1, z0, z0 + 0.04, -0.03, 0.01, PAINT, 0.005) + plate(X0, X1, z1 - 0.04, z1, -0.03, 0.01, PAINT, 0.005)
    p = 0.025
    for i in range(int((z1 - z0 - 0.08) / p)):
        z = z0 + 0.04 + p * (i + 0.5)
        out += [(K.box_span(X0, X1, -0.018, -0.012, z - 0.003, z + 0.003), STEEL, 0)]
    for i in range(int((X1 - X0) / p)):
        x = X0 + p * (i + 0.5)
        out += [(K.box_span(x - 0.003, x + 0.003, -0.012, -0.006, z0 + 0.04, z1 - 0.04), STEEL, 0)]
    return out

def pipes(z0, z1):
    out = plate(X0, X1, z0, z1, -0.004, 0.01, PAINT, 0)
    zs = [(z0 + 0.09, 0.06, ALLOY), (z0 + 0.22, 0.045, PAINT), (z0 + 0.32, 0.035, STEEL)]
    for z, r, m in zs:
        out += along(z, -0.004 - r - 0.03, r, 32, m)
        out += [(K.cyl(r + 0.018, 0.04, 32, (0.0, -0.004 - r - 0.03, z), 'X'), STEEL, 0)]   # (a flange)
        for x in (-1.6, -0.8, 0.8, 1.6):   # (clamps)
            out += [(K.box_span(x - 0.02, x + 0.02, -0.004 - 2 * r - 0.04, -0.004, z - r - 0.012, z + r + 0.012), DARK, 0.003)]
    return out

def kick(z0, z1):
    out = plate(X0, X1, z0, z1, -0.012, 0.01, HAZARD, 0.003)
    xs = [X0 + 0.1 + 0.2 * i for i in range(20)]
    for z in (z0 + 0.03, z1 - 0.03):
        for x in xs: out += [(K.cyl(0.008, 0.006, 16, (x, -0.013, z), 'Y', r2=0.005), STEEL, 0)]
    return out

def tread(z0, z1):
    out = plate(X0, X1, z0, z1, -0.006, 0.01, STEEL, 0)
    p = 0.04
    for j in range(int((z1 - z0) / p)):
        for i in range(int((X1 - X0) / p)):
            x, z = X0 + p * (i + 0.5), z0 + p * (j + 0.5)
            bm = K.box(0.026, 0.004, 0.007, (0, 0, 0))
            bmesh.ops.transform(bm, matrix=Matrix.Translation((x, -0.008, z)) @ Matrix.Rotation(math.radians(45 if (i + j) % 2 else -45), 4, 'Y'), verts=bm.verts)
            out.append((bm, STEEL, 0))
    return out

def weld(z0, z1):
    zm = (z0 + z1) / 2
    out = plate(X0, X1, z0, zm - 0.004, -0.014, 0.01, PAINT, 0.002) + plate(X0, X1, zm + 0.004, z1, -0.014, 0.01, PAINT, 0.002)
    # the bead: overlapping ripples, each a flattened sphere
    x = X0
    while x < X1:
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=6, radius=1)
        bmesh.ops.scale(bm, vec=(0.007, 0.006, 0.011), verts=bm.verts)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(x, -0.014, zm + rnd.uniform(-0.0008, 0.0008)))
        out.append((bm, WELD, 0)); x += 0.0045
    return out

def corrugated(z0, z1):
    prof = [(0.0, z0), (0.0, z1)]
    n = 4; ridge = []
    for i in range(n * 12 + 1):
        z = z1 - (z1 - z0) * i / (n * 12)
        ridge.append((-0.012 - 0.01 * math.cos(2 * math.pi * n * (z - z0) / (z1 - z0)) * 0.5 - 0.005, z))
    return sweep_x(prof + ridge, PAINT)

STRIPS = [
    ('seam', 0.25, PAINT, seam), ('frame', 0.40, DARK, frame), ('vents', 0.50, DARK, vents),
    ('cable-tray', 0.50, PAINT, tray), ('handrail', 0.25, PAINT, rail), ('hatch-edge', 0.30, PAINT, hatch_edge),
    ('grille', 0.40, DARK, grille), ('pipes', 0.40, PAINT, pipes), ('kick-strip', 0.25, HAZARD, kick),
    ('tread', 0.35, STEEL, tread), ('weld', 0.20, PAINT, weld), ('corrugated', 0.20, PAINT, corrugated),
]
assert abs(sum(s[1] for s in STRIPS) - 4.0) < 1e-6

def build_high():
    # (the thousands of small shapes are gathered into one mesh per material and bevel before they are objects)
    acc = {}; z = 0.0
    for name, h, _, fn in STRIPS:
        for bm, m, bev in fn(z, z + h):
            tmp = bpy.data.meshes.new('t'); bm.to_mesh(tmp); bm.free()
            acc.setdefault((m.name, bev), bmesh.new()).from_mesh(tmp); bpy.data.meshes.remove(tmp)
        z += h
    parts = []
    for (mn, bev), bm in acc.items():
        ob = K.mesh_obj(mn, bm, K.HI, bpy.data.materials[mn])
        if bev: K.bevel(ob, bev, 2)
        parts.append(ob)
    return K.join(parts, 'high', smooth_angle=40)

def build_low():
    """The sheet: one quad a strip, its material the strip's, its UVs the sheet's (U along the run, V up)."""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap')
    me = bpy.data.meshes.new('low'); ob = bpy.data.objects.new('low', me); K.LO.objects.link(ob)
    z = 0.0
    for i, (name, h, m, _) in enumerate(STRIPS):
        me.materials.append(m) if m.name not in [x.name for x in me.materials] else None
        vs = [bm.verts.new(p) for p in ((X0, 0, z), (X1, 0, z), (X1, 0, z + h), (X0, 0, z + h))]
        f = bm.faces.new(vs); f.material_index = [x.name for x in me.materials].index(m.name)
        for loop in f.loops:
            loop[uv].uv = ((loop.vert.co.x - X0) / 4.0, loop.vert.co.z / 4.0)
        z += h
    bm.normal_update()
    for f in bm.faces:
        if f.normal.y > 0: f.normal_flip()
    bm.to_mesh(me); bm.free()
    return ob

high = build_high()
K.log(f'high: {K.tris(high):,} triangles')
low = build_low()
if SIZE == 0:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'trim-sheet-models.blend')); K.log('models only'); sys.exit(0)
base = K.scan_grain(SCANS, metres=2.0)
IMG = K.bake_all(high, low, SIZE, SAMPLES, base, cage=0.16, reach=0.2)
K.save(IMG, OUT)
z = 0.0; rows = []
for name, h, _, _ in STRIPS:
    rows.append({'strip': name, 'metres': h, 'v': [round(z / 4, 5), round((z + h) / 4, 5)]}); z += h
json.dump({'run': 4.0, 'square': 4.0, 'pxPerMetre': SIZE / 4, 'v_up': True, 'strips': rows}, open(os.path.join(OUT, 'trim-sheet.json'), 'w'), indent=1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'trim-sheet.blend'))
K.log('done')
