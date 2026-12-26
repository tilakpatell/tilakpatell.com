# The hull kit's three lamps (#3001, 7799442933, B), at the boxes stationKitSizes.js's
# PART gives:
#   nav    a navigation light 0.4 m: its lamp, a glass dome 0.25 m across, in a guard,
#          on a housing bolted to the hull. Its lens is white; the game tints it red,
#          green or white.
#   flood  a floodlight: a head 0.8 by 0.5 by 0.4 m with a lens, fins on its back, in
#          a yoke on a post of its own height (0.5 m).
#   bar    an approach bar 5 m long and 0.3 m square, on two brackets: a lamp at each
#          end and a row of amber segments between them that a mouth runs in turn.
# Origins: nav and flood stand on the hull as on the ground (the middle of their foot,
# out from the hull is +Y up; the flood's head looks down +Z). The bar mounts on a
# wall: the middle of its mounting face, out down +Z, its length along X.
#
#   blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/station-kit/lamps.py -- <nav|flood|bar> <out dir> [map size] [samples] [scans dir]

import bpy, math, os, sys
from mathutils import Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit_lib as K

argv = sys.argv[sys.argv.index('--') + 1:]
KIND = argv[0]
OUT = os.path.abspath(argv[1])
SIZE = int(argv[2]) if len(argv) > 2 else {'nav': 1024, 'flood': 1024, 'bar': 2048}[KIND]
SAMPLES = int(argv[3]) if len(argv) > 3 else 64
SCANS = os.path.abspath(argv[4]) if len(argv) > 4 else os.path.abspath('lab/station-kit/scans')
os.makedirs(OUT, exist_ok=True)
K.start(f'lamp-{KIND}')
BUDGET = {'nav': (2000, 800, 150), 'flood': (4000, 1500, 300), 'bar': (5000, 2000, 400)}[KIND]

M_BODY = K.mat('body', color=(0.58, 0.58, 0.57), rough=0.55, chip=0.06, chip_scale=30, grime=0.8)
M_DARK = K.mat('dark', color=(0.13, 0.135, 0.14), rough=0.5, chip=0.08, chip_scale=40, grime=0.7)
M_STEEL = K.mat('steel', color=(0.30, 0.31, 0.32), rough=0.45, chip=0.10, chip_scale=40, grime=0.9)
M_LENS = K.mat('lens', color=(0.80, 0.80, 0.78), rough=0.08, chip=0.0, grime=0.25, grain=0, glow=(1.0, 0.97, 0.9))
M_AMBER = K.mat('amber', color=(0.55, 0.32, 0.05), rough=0.1, chip=0.0, grime=0.3, grain=0, glow=(1.0, 0.55, 0.1))

def disc(r, h, segs, z, mat_, coll, parts, hi, bev=0.0, r2=None):
    ob = K.mesh_obj('d', K.cyl(r, h, segs, (0, 0, z + h / 2), 'Z', r2=r2), coll, mat_)
    if bev: K.bevel(ob, bev, 2 if hi else 1)
    parts.append(ob); return ob

def dome(r, z, segs, rings, coll, mat_):
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -1e-4], context='VERTS')
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, z))
    return K.mesh_obj('dome', bm, coll, mat_)

def build(hi):
    coll = K.HI if hi else K.LO
    parts = []
    def add(bm, m, bev=0.0):
        ob = K.mesh_obj('p', bm, coll, m)
        if bev: K.bevel(ob, bev, 2 if hi else 1)
        parts.append(ob); return ob
    s = 32 if hi else 12
    if KIND == 'nav':
        add(K.box(0.4, 0.4, 0.05, (0, 0, 0.025)), M_BODY, 0.012)              # (the foot plate)
        if hi:
            for dx in (-0.15, 0.15):
                for dy in (-0.15, 0.15):
                    for bm in K.hexbolt(0.012, 0.02, (dx, dy, 0.05), 'Z', 1): add(bm, M_STEEL)
        disc(0.09, 0.07, s, 0.05, M_DARK, coll, parts, hi, 0.01)              # (the neck)
        disc(0.17, 0.11, s, 0.12, M_BODY, coll, parts, hi, 0.015, r2=0.15)   # (the housing)
        disc(0.135, 0.02, s, 0.23, M_DARK, coll, parts, hi)                  # (the bezel)
        parts.append(dome(0.125, 0.25, s, 16 if hi else 6, coll, M_LENS))
        # the guard: three hoops over the dome
        for k in range(3):
            a = math.pi * k / 3
            pts = [(0.15 * math.cos(t) * math.cos(a), 0.15 * math.cos(t) * math.sin(a), 0.24 + 0.15 * math.sin(t)) for t in [math.pi * i / (24 if hi else 8) for i in range((24 if hi else 8) + 1)]]
            add(K.sweep(pts, K.circle(0.008, 8 if hi else 4)), M_STEEL)
    elif KIND == 'flood':
        # the post and its foot, 0.5 m to the yoke's pivot
        add(K.box(0.3, 0.3, 0.04, (0, 0, 0.02)), M_BODY, 0.01)
        if hi:
            for dx in (-0.11, 0.11):
                for dy in (-0.11, 0.11):
                    for bm in K.hexbolt(0.01, 0.018, (dx, dy, 0.04), 'Z', 1): add(bm, M_STEEL)
        disc(0.05, 0.42, s, 0.04, M_STEEL, coll, parts, hi)
        disc(0.075, 0.04, s, 0.42, M_DARK, coll, parts, hi, 0.008)            # (the swivel)
        pz = 0.5 + 0.25                                                    # (the head's middle)
        # the yoke: a bar under the head and an arm up each side to the pivots
        add(K.box_span(-0.48, 0.48, -0.04, 0.04, 0.46, 0.5), M_DARK, 0.01)
        for sx in (-1, 1):
            add(K.box_span(sx * 0.44 - 0.025, sx * 0.44 + 0.025, -0.04, 0.04, 0.46, pz + 0.04), M_DARK, 0.01)
            add(K.cyl(0.04, 0.05, s, (sx * 0.425, 0, pz), 'X'), M_STEEL)
        # the head, tilted down 15° (out of the face's plane it lights)
        head = []
        hob = K.mesh_obj('head', K.box_span(-0.4, 0.4, -0.2, 0.2, pz - 0.25, pz + 0.25), coll, M_BODY); K.bevel(hob, 0.03, 3 if hi else 1); head.append(hob)
        head.append(K.mesh_obj('lens', K.box_span(-0.34, 0.34, -0.215, -0.19, pz - 0.19, pz + 0.19), coll, M_LENS))
        head.append(K.mesh_obj('bezel', K.frame_xz(-0.37, 0.37, pz - 0.22, pz + 0.22, -0.34, 0.34, pz - 0.19, pz + 0.19, -0.23, -0.19), coll, M_DARK))
        for k in range(9 if hi else 3):                                     # (fins on its back)
            z = pz - 0.2 + 0.4 * (k + 0.5) / (9 if hi else 3)
            fob = K.mesh_obj('fin', K.box_span(-0.36, 0.36, 0.2, 0.26, z - 0.012, z + 0.012), coll, M_DARK); head.append(fob)
        if hi:
            for x in (-0.3, -0.1, 0.1, 0.3):                                 # (the lens's clamps)
                for z in (pz - 0.205, pz + 0.205):
                    for bm in K.hexbolt(0.008, 0.012, (x, -0.23, z)): head.append(K.mesh_obj('b', bm, coll, M_STEEL))
        for ob in head:
            K.apply_all(ob)
            ob.data.transform(Matrix.Translation((0, 0, pz)) @ Matrix.Rotation(math.radians(15), 4, 'X') @ Matrix.Translation((0, 0, -pz)))
            parts.append(ob)
    else:  # bar
        Lb = 5.0
        # two brackets on the wall, the bar on them; its front is 0.3 m out
        for x in (-1.6, 1.6):
            add(K.box_span(x - 0.12, x + 0.12, -0.08, 0, -0.14, 0.14), M_BODY, 0.01)
            add(K.box_span(x - 0.04, x + 0.04, -0.16, -0.06, -0.1, 0.1), M_DARK, 0.008)
            if hi:
                for dz in (-0.09, 0.09):
                    for bm in K.hexbolt(0.01, 0.016, (x, -0.08, dz)): add(bm, M_STEEL)
        add(K.box_span(-Lb / 2 + 0.3, Lb / 2 - 0.3, -0.28, -0.16, -0.1, 0.1), M_BODY, 0.015)   # (the bar)
        add(K.box_span(-Lb / 2 + 0.32, Lb / 2 - 0.32, -0.29, -0.275, -0.05, 0.05), M_DARK, 0.004)   # (the strip the segments sit in)
        n = 16
        for k in range(n):
            x = -Lb / 2 + 0.45 + (Lb - 0.9) * (k + 0.5) / n
            add(K.box_span(x - 0.09, x + 0.09, -0.3, -0.285, -0.035, 0.035), M_AMBER)
        for sx in (-1, 1):   # (the end lamps: a housing 0.3 m square with a domed lens looking out, all within the 0.3 m)
            cx = sx * (Lb / 2 - 0.15)
            add(K.box_span(cx - 0.15, cx + 0.15, -0.2, 0, -0.15, 0.15), M_BODY, 0.02)
            add(K.cyl(0.1, 0.03, s, (cx, -0.2, 0), 'Y'), M_DARK)
            lens = dome(0.085, 0, s, 12 if hi else 5, coll, M_LENS)
            lens.data.transform(Matrix.Translation((cx, -0.215, 0)) @ Matrix.Rotation(math.radians(90), 4, 'X'))
            parts.append(lens)
    return K.join(parts, 'high' if hi else 'low', smooth_angle=40)

high = build(True)
K.log(f'high: {K.tris(high):,} triangles')
low = build(False)
K.log(f'low: {K.tris(low):,} triangles')
K.unwrap(low, margin=0.006)
if SIZE == 0:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f'lamp-{KIND}-models.blend'))
    K.log('models only: saved'); sys.exit(0)

base = K.scan_grain(SCANS, metres=1.0)
IMG = K.bake_all(high, low, SIZE, SAMPLES, base, cage=0.01, reach=0.03)
K.save(IMG, OUT)
K.final_material(low, IMG, glow=True)
K.log('done', K.cuts(high, low, OUT, BUDGET))
