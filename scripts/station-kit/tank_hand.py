# The hand third of the hull kit's three-way tank (#3001, 7799442933, C): a
# spherical tank 12 m across on its cradle saddle, with its pipes, modelled in
# Blender from the same reference picture and words Meshy and Tripo were given
# (scripts/station-kit/tank-meshy.mjs's WORDS). A high model (weld beads, a
# girth ring, a bolted manway, beams with real flanges, valves) is baked onto
# a low one: normal and occlusion from the high, then colour, roughness and
# metalness from a material whose wear follows cause (grime in the occlusion,
# chips on the paint, streaks down from the valves). Then the cuts.
#
#   blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/station-kit/tank_hand.py -- <out dir> [map size] [samples]
#
# Writes <out>/tank-hand.blend, <out>/tank-hand{.hq,,.lo}.glb and the maps
# (PNG masters, which scripts/station-kit/webp.mjs cuts to WebP). Blender is
# Z up; the glTF exporter turns it to +Y up. Metres throughout; the tank
# stands on z = 0 at the middle of its footprint (docs/health/SCALE.md).

import bpy, bmesh, math, os, sys, time
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'lab/station-kit/tank/hand')
SIZE = int(argv[1]) if len(argv) > 1 else 4096
SAMPLES = int(argv[2]) if len(argv) > 2 else 64
os.makedirs(OUT, exist_ok=True)
T0 = time.time()

R = 6.0          # the sphere's radius: 12 m across
C = 8.0          # its centre's height over the ground
ARM_X = 3.4      # the two cradle arms' planes
BASE_TOP = 0.65  # the base frame's top

def log(*a):
    print(f'[tank {time.time() - T0:6.1f}s]', *a, flush=True)

# ── scene ──
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.unit_settings.system = 'METRIC'
sc.unit_settings.scale_length = 1.0

def link(ob, coll):
    coll.objects.link(ob)
    return ob

HI = bpy.data.collections.new('high'); sc.collection.children.link(HI)
LO = bpy.data.collections.new('low'); sc.collection.children.link(LO)

def mesh_obj(name, bm, coll, mat=None):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    link(ob, coll)
    if mat: me.materials.append(mat)
    return ob

def shade(ob):
    for p in ob.data.polygons: p.use_smooth = True

def bevel(ob, width, segs=3, limit=40):
    m = ob.modifiers.new('bevel', 'BEVEL')
    m.width = width; m.segments = segs; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(limit)
    m.harden_normals = True
    return m

def apply_all(ob):
    bpy.context.view_layer.objects.active = ob
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)

# materials, one a kind; each bakes to the one atlas
def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    return m
M_TANK, M_STEEL, M_PIPE, M_METAL = mat('tank_paint'), mat('saddle_paint'), mat('pipe_lagging'), mat('bare_metal')

# ── shapes ──
def sphere(segs, rings, r=R, z=C):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, z))
    return bm

def cyl(r, depth, segs, at=(0, 0, 0), axis='Z', cap=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=segs, radius1=r, radius2=r, depth=depth)
    rot = {'Z': Matrix.Identity(4), 'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
    bmesh.ops.transform(bm, matrix=Matrix.Translation(at) @ rot, verts=bm.verts)
    return bm

def box(sx, sy, sz, at):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, verts=bm.verts, vec=at)
    return bm

def torus(R_, r, segs, ring, at=(0, 0, 0), axis='Z'):
    bm = bmesh.new()
    verts = []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        row = []
        for j in range(ring):
            b = 2 * math.pi * j / ring
            p = Vector(((R_ + r * math.cos(b)) * math.cos(a), (R_ + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
            row.append(bm.verts.new(p))
        verts.append(row)
    for i in range(segs):
        for j in range(ring):
            bm.faces.new((verts[i][j], verts[(i + 1) % segs][j], verts[(i + 1) % segs][(j + 1) % ring], verts[i][(j + 1) % ring]))
    rot = {'Z': Matrix.Identity(4), 'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X')}[axis]
    bmesh.ops.transform(bm, matrix=Matrix.Translation(at) @ rot, verts=bm.verts)
    return bm

def sweep(points, profile, closed=False, name='sweep'):
    """A profile (2D points, closed loop, in the local x/y of the path's frame) swept along a polyline."""
    bm = bmesh.new()
    rings = []
    n = len(points)
    up_prev = None
    for i, p in enumerate(points):
        p = Vector(p)
        t = (Vector(points[min(i + 1, n - 1)]) - Vector(points[max(i - 1, 0)])).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.95 else Vector((1, 0, 0))
        if up_prev is not None and up.dot(up_prev) < 0: up = -up
        x = t.cross(up).normalized(); y = x.cross(t).normalized()
        up_prev = up
        rings.append([bm.verts.new(p + x * a + y * b) for a, b in profile])
    k = len(profile)
    for i in range(n if closed else n - 1):
        for j in range(k):
            bm.faces.new((rings[i][j], rings[i][(j + 1) % k], rings[(i + 1) % n][(j + 1) % k], rings[(i + 1) % n][j]))
    if not closed:
        bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm

def rect(w, h):
    return [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]

def ibeam(w, h, tf, tw):
    """An I-section: flanges w wide and tf thick, a web tw thick, h tall."""
    a, b = w / 2, h / 2
    c = tw / 2
    return [(-a, -b), (a, -b), (a, -b + tf), (c, -b + tf), (c, b - tf), (a, b - tf), (a, b), (-a, b), (-a, b - tf), (-c, b - tf), (-c, -b + tf), (-a, -b + tf)]

def circle(r, n):
    return [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]

def fillet(points, radius, steps):
    """A polyline's corners rounded, as a pipe is bent."""
    pts = [Vector(p) for p in points]
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]
        d1, d2 = (a - b), (c - b)
        r = min(radius, d1.length / 2.2, d2.length / 2.2)
        p1, p2 = b + d1.normalized() * r, b + d2.normalized() * r
        for s in range(steps + 1):
            t = s / steps
            out.append((1 - t) ** 2 * p1 + 2 * (1 - t) * t * b + t * t * p2)
    out.append(pts[-1])
    return [tuple(p) for p in out]

def arc(cx, cz, r, a0, a1, n, x):
    return [(x, cx + r * math.cos(a), cz + r * math.sin(a)) for a in [a0 + (a1 - a0) * i / (n - 1) for i in range(n)]]

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        apply_all(o); o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    # (smooth inside an angle, flat beyond it: a beam's faces stay flat, a sphere round)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    return objs[0]

# ── the tank, high (hi=True) or low ──
def build(hi):
    coll = HI if hi else LO
    q = (lambda h, l: h if hi else l)
    parts = []
    # the sphere: gores welded on 8 meridians, polar caps, a girth ring
    s = mesh_obj('sphere', sphere(q(384, 192), q(192, 96)), coll, M_TANK); shade(s); parts.append(s)
    ring = mesh_obj('girth', sweep([(R * 1.0 * math.cos(a), R * 1.0 * math.sin(a), C) for a in [2 * math.pi * i / q(256, 72) for i in range(q(256, 128))]],
                                   [(0.0, -0.18), (0.16, -0.14), (0.16, 0.14), (0.0, 0.18)], closed=True), coll, M_TANK)
    # (the ring's profile in the path frame: x outward, y up)
    parts.append(ring)
    if hi:
        for k in range(8):
            phi = 2 * math.pi * k / 8 + math.pi / 8
            pts = [((R + 0.005) * math.cos(t) * math.cos(phi), (R + 0.005) * math.cos(t) * math.sin(phi), C + (R + 0.005) * math.sin(t))
                   for t in [math.radians(-68 + 136 * i / 120) for i in range(121)]]
            parts.append(mesh_obj(f'weld{k}', sweep(pts, circle(0.035, 8)), coll, M_TANK))
        for lat in (68, -68):
            rr = (R + 0.005) * math.cos(math.radians(lat)); zz = C + (R + 0.005) * math.sin(math.radians(lat))
            pts = [(rr * math.cos(a), rr * math.sin(a), zz) for a in [2 * math.pi * i / 160 for i in range(160)]]
            parts.append(mesh_obj(f'cap{lat}', sweep(pts, circle(0.035, 8), closed=True), coll, M_TANK))
    # the manway on top: a neck, a flange, a blind lid bolted to it, two lifting handles
    top = C + R
    parts.append(mesh_obj('neck', cyl(0.72, 0.7, q(96, 32), (0, 0, top - 0.05)), coll, M_TANK))
    fl = mesh_obj('flange', cyl(0.95, 0.12, q(128, 40), (0, 0, top + 0.31)), coll, M_TANK)
    lid = mesh_obj('lid', cyl(0.95, 0.10, q(128, 40), (0, 0, top + 0.43)), coll, M_TANK)
    if hi: bevel(fl, 0.015, 2); bevel(lid, 0.015, 2)
    parts += [fl, lid]
    if hi:
        for i in range(24):
            a = 2 * math.pi * i / 24
            parts.append(mesh_obj('bolt', cyl(0.035, 0.08, 6, (0.84 * math.cos(a), 0.84 * math.sin(a), top + 0.52)), coll, M_METAL))
    for sx in (-1, 1):
        h = [(sx * 0.35, -0.18, top + 0.48), (sx * 0.35, -0.18, top + 0.66), (sx * 0.35, 0.18, top + 0.66), (sx * 0.35, 0.18, top + 0.48)]
        parts.append(mesh_obj('handle', sweep(fillet(h, 0.06, q(6, 2)), circle(0.022, q(10, 6))), coll, M_METAL))
    # the cradle: two arms of an I-section (the low keeps the section: a box's sides would bake the web as a hole) in the planes x = ±ARM_X
    sec = math.sqrt(R * R - ARM_X * ARM_X)
    ra = sec + 0.32
    for sx in (-1, 1):
        pts = arc(0, C, ra, math.radians(-172), math.radians(-8), q(96, 28), sx * ARM_X)
        a = mesh_obj('arm', sweep(pts, ibeam(0.42, 0.62, 0.05, 0.04)), coll, M_STEEL)
        if hi: bevel(a, 0.01, 2)
        parts.append(a)
        # a liner pad between the arm and the shell
        pts2 = arc(0, C, sec + 0.02, math.radians(-160), math.radians(-20), q(80, 22), sx * ARM_X)
        parts.append(mesh_obj('pad', sweep(pts2, rect(0.5, 0.06)), coll, M_STEEL))
        # legs: from the arm down to the base frame, flared at the foot
        for ang in (-150, -30, -90):
            a_ = math.radians(ang)
            y0, z0 = ra * math.cos(a_), C + ra * math.sin(a_) - 0.31
            leg = mesh_obj('leg', sweep([(sx * ARM_X, y0, BASE_TOP), (sx * ARM_X, y0, z0)], ibeam(0.4, 0.4, 0.04, 0.03)), coll, M_STEEL)
            parts.append(leg)
            if hi:
                for gy in (-1, 1):  # gusset plates at the foot
                    g = bmesh.new()
                    v = [g.verts.new((sx * ARM_X - 0.012, y0 + gy * 0.2, BASE_TOP)), g.verts.new((sx * ARM_X - 0.012, y0 + gy * 0.65, BASE_TOP)),
                         g.verts.new((sx * ARM_X - 0.012, y0 + gy * 0.2, BASE_TOP + 0.6)),
                         g.verts.new((sx * ARM_X + 0.012, y0 + gy * 0.2, BASE_TOP)), g.verts.new((sx * ARM_X + 0.012, y0 + gy * 0.65, BASE_TOP)),
                         g.verts.new((sx * ARM_X + 0.012, y0 + gy * 0.2, BASE_TOP + 0.6))]
                    g.faces.new((v[0], v[1], v[2])); g.faces.new((v[3], v[5], v[4])); g.faces.new((v[0], v[3], v[4], v[1])); g.faces.new((v[1], v[4], v[5], v[2])); g.faces.new((v[2], v[5], v[3], v[0]))
                    parts.append(mesh_obj('gusset', g, coll, M_STEEL))
    # the base frame: I-beams round a 7.6 × 11 m rectangle and two cross members, on bolted feet
    BX, BY, H = ARM_X, 5.5, BASE_TOP - 0.05
    beams = [((-BX, -BY), (-BX, BY)), ((BX, -BY), (BX, BY)), ((-BX, -BY), (BX, -BY)), ((-BX, BY), (BX, BY)), ((-BX, 0), (BX, 0))]
    for (x0, y0), (x1, y1) in beams:
        z = 0.05 + H / 2
        b = mesh_obj('beam', sweep([(x0, y0, z), (x1, y1, z)], ibeam(H, 0.36, 0.04, 0.03)), coll, M_STEEL)
        parts.append(b)
    for fx in (-BX, BX):
        for fy in (-BY, BY, 0):
            parts.append(mesh_obj('foot', box(0.9, 0.9, 0.05, (fx, fy, 0.025)), coll, M_STEEL))
            if hi:
                for bx in (-0.35, 0.35):
                    for by in (-0.35, 0.35):
                        parts.append(mesh_obj('footbolt', cyl(0.03, 0.06, 6, (fx + bx, fy + by, 0.08)), coll, M_METAL))
    # the pipes: from a nozzle under the sphere, down, out across the frame to its edge; lagged, banded, with valves
    bottom = C - R
    runs = [
        [(0.0, -0.6, bottom + 0.05), (0.0, -0.6, 1.3), (0.0, -2.8, 1.3), (-2.2, -2.8, 1.3), (-2.2, -5.9, 1.3)],
        [(0.6, 0.3, bottom + 0.1), (0.6, 0.3, 1.0), (2.4, 0.3, 1.0), (2.4, 4.0, 1.0), (2.4, 4.0, 0.9), (2.4, 5.9, 0.9)],
        [(-0.6, 0.4, bottom + 0.1), (-0.6, 0.4, 1.6), (-0.6, 3.0, 1.6), (-2.6, 3.0, 1.6), (-2.6, 5.9, 1.6)],
    ]
    for k, run in enumerate(runs):
        path = fillet(run, 0.45, q(10, 4))
        parts.append(mesh_obj('pipe', sweep(path, circle(0.16, q(24, 10))), coll, M_PIPE))
        if hi:  # bands on the lagging every metre or so
            dist = 0.0
            for i in range(1, len(path)):
                a, b = Vector(path[i - 1]), Vector(path[i])
                seg = (b - a).length; d = b - a
                while dist + 1.1 < seg and seg > 0.3:
                    dist += 1.1
                    p = a + d.normalized() * dist
                    tq = d.normalized()
                    bm = torus(0.168, 0.012, 24, 6)
                    rot = tq.to_track_quat('Z', 'Y').to_matrix().to_4x4()
                    bmesh.ops.transform(bm, matrix=Matrix.Translation(p) @ rot, verts=bm.verts)
                    parts.append(mesh_obj('band', bm, coll, M_METAL))
                dist -= seg
                dist = max(dist, -0.4)
        # a valve on each horizontal run's second leg: two flanges, a body, a stem and a handwheel
        a, b = Vector(run[2]), Vector(run[3])
        mid = (a + b) / 2; d = (b - a).normalized()
        rot = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        for off in (-0.28, 0.28):
            bm = cyl(0.25, 0.06, q(32, 12)); bmesh.ops.transform(bm, matrix=Matrix.Translation(mid + d * off) @ rot, verts=bm.verts)
            parts.append(mesh_obj('vflange', bm, coll, M_METAL))
            if hi:
                for i in range(8):
                    ang = 2 * math.pi * i / 8
                    bb = cyl(0.018, 0.12, 6); local = Vector((0.205 * math.cos(ang), 0.205 * math.sin(ang), 0))
                    bmesh.ops.transform(bb, matrix=Matrix.Translation(mid + d * off) @ rot @ Matrix.Translation(local), verts=bb.verts)
                    parts.append(mesh_obj('vbolt', bb, coll, M_METAL))
        bm = cyl(0.2, 0.5, q(32, 12)); bmesh.ops.transform(bm, matrix=Matrix.Translation(mid) @ rot, verts=bm.verts)
        parts.append(mesh_obj('vbody', bm, coll, M_METAL))
        parts.append(mesh_obj('vstem', cyl(0.035, 0.5, q(12, 6), tuple(mid + Vector((0, 0, 0.42)))), coll, M_METAL))
        parts.append(mesh_obj('wheel', torus(0.26, 0.025, q(48, 16), q(8, 4), tuple(mid + Vector((0, 0, 0.68)))), coll, M_METAL))
        for i in range(q(4, 2)):
            ang = math.pi * i / q(4, 2)
            sp = box(0.5, 0.03, 0.025, (0, 0, 0)); bmesh.ops.transform(sp, matrix=Matrix.Translation(mid + Vector((0, 0, 0.68))) @ Matrix.Rotation(ang, 4, 'Z'), verts=sp.verts)
            parts.append(mesh_obj('spoke', sp, coll, M_METAL))
    return join(parts, 'tank_high' if hi else 'tank_low')

log('building the high model')
high = build(True)
log(f'high: {sum(len(p.vertices) - 2 for p in high.data.polygons):,} triangles')
log('building the low model')
low = build(False)
low_tris = sum(len(p.vertices) - 2 for p in low.data.polygons)
log(f'low: {low_tris:,} triangles')

# ── unwrap the low ──
bpy.ops.object.select_all(action='DESELECT')
low.select_set(True); bpy.context.view_layer.objects.active = low
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0.002, area_weight=0.0, scale_to_bounds=False)
bpy.ops.uv.pack_islands(margin=0.002, rotate=True)
bpy.ops.object.mode_set(mode='OBJECT')

# ── Cycles on the card ──
sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = kind; prefs.get_devices()
        if any(d.type == kind for d in prefs.devices): break
    except Exception: pass
for d in prefs.devices: d.use = d.type == prefs.compute_device_type
sc.cycles.device = 'GPU'
log('devices:', [d.name for d in prefs.devices if d.use])

def image(name, colour=False):
    im = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=not colour)
    im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    return im

IMG = {k: image(f'tank-hand-{k}', k == 'color') for k in ('normal', 'ao', 'color', 'roughness', 'metalness')}

def target(im):
    """The image every low material's active node bakes into."""
    for m in low.data.materials:
        nt = m.node_tree
        n = nt.nodes.get('bake') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'bake'
        n.image = im; nt.nodes.active = n

def bake(kind, im, selected, **kw):
    target(im)
    bpy.ops.object.select_all(action='DESELECT')
    if selected: high.select_set(True)
    low.select_set(True); bpy.context.view_layer.objects.active = low
    sc.render.bake.use_selected_to_active = selected
    sc.render.bake.cage_extrusion = 0.12
    sc.render.bake.max_ray_distance = 0.3
    sc.render.bake.margin = 16
    t = time.time()
    bpy.ops.object.bake(type=kind, **kw)
    log(f'baked {im.name} in {time.time() - t:.1f}s')

# the high's materials need nothing for normal and occlusion
sc.cycles.samples = 1
bake('NORMAL', IMG['normal'], True, normal_space='TANGENT')
sc.cycles.samples = SAMPLES
bake('AO', IMG['ao'], True)

# ── the low's material, wear by cause, baked to colour, roughness and metalness ──
def wear(m, paint, paint_rough, chip_scale, chip_amount, grime):
    nt = m.node_tree; N = nt.nodes; L = nt.links
    for n in list(N):
        if n.name != 'bake': N.remove(n)
    out = N.new('ShaderNodeOutputMaterial')
    geo = N.new('ShaderNodeNewGeometry')
    ao = N.new('ShaderNodeTexImage'); ao.image = IMG['ao']
    uv = N.new('ShaderNodeUVMap'); L.new(uv.outputs['UV'], ao.inputs['Vector'])
    # chips: a fine noise in object space, thresholded, more where the occlusion is open (an edge that is knocked)
    tc = N.new('ShaderNodeTexCoord')
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = chip_scale; nz.inputs['Detail'].default_value = 12; nz.inputs['Roughness'].default_value = 0.65
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    big = N.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 0.35; big.inputs['Detail'].default_value = 4
    L.new(tc.outputs['Object'], big.inputs['Vector'])
    mixc = N.new('ShaderNodeMath'); mixc.operation = 'MULTIPLY_ADD'
    L.new(big.outputs['Fac'], mixc.inputs[0]); mixc.inputs[1].default_value = 0.35; L.new(nz.outputs['Fac'], mixc.inputs[2])
    chip = N.new('ShaderNodeMapRange'); chip.inputs['From Min'].default_value = 0.98 - chip_amount; chip.inputs['From Max'].default_value = 1.0 - chip_amount
    L.new(mixc.outputs[0], chip.inputs['Value'])
    # grime: where the occlusion closes, and streaks running down (object z stretched)
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (6, 6, 0.35)
    L.new(tc.outputs['Object'], mp.inputs['Vector'])
    st = N.new('ShaderNodeTexNoise'); st.inputs['Scale'].default_value = 3.0; st.inputs['Detail'].default_value = 6
    L.new(mp.outputs['Vector'], st.inputs['Vector'])
    stv = N.new('ShaderNodeMapRange'); stv.inputs['From Min'].default_value = 0.5; stv.inputs['From Max'].default_value = 0.75; stv.inputs['To Max'].default_value = 0.5
    L.new(st.outputs['Fac'], stv.inputs['Value'])
    cav = N.new('ShaderNodeMapRange'); cav.inputs['From Min'].default_value = 0.95; cav.inputs['From Max'].default_value = 0.45
    L.new(ao.outputs['Color'], cav.inputs['Value'])
    dirt = N.new('ShaderNodeMath'); dirt.operation = 'MAXIMUM'; dirt.use_clamp = True
    L.new(cav.outputs['Result'], dirt.inputs[0]); L.new(stv.outputs['Result'], dirt.inputs[1])
    dirtk = N.new('ShaderNodeMath'); dirtk.operation = 'MULTIPLY'; dirtk.inputs[1].default_value = grime
    L.new(dirt.outputs[0], dirtk.inputs[0])
    # colour: paint, over it grime, and where chipped the bare alloy
    paint_c = N.new('ShaderNodeRGB'); paint_c.outputs[0].default_value = (*paint, 1)
    grime_c = N.new('ShaderNodeRGB'); grime_c.outputs[0].default_value = (0.09, 0.085, 0.08, 1)
    alloy_c = N.new('ShaderNodeRGB'); alloy_c.outputs[0].default_value = (0.56, 0.57, 0.58, 1)
    m1 = N.new('ShaderNodeMix'); m1.data_type = 'RGBA'; L.new(dirtk.outputs[0], m1.inputs['Factor']); L.new(paint_c.outputs[0], m1.inputs['A']); L.new(grime_c.outputs[0], m1.inputs['B'])
    m2 = N.new('ShaderNodeMix'); m2.data_type = 'RGBA'; L.new(chip.outputs['Result'], m2.inputs['Factor']); L.new(m1.outputs['Result'], m2.inputs['A']); L.new(alloy_c.outputs[0], m2.inputs['B'])
    # roughness: paint's, a little rougher with grime; the alloy smoother
    r1 = N.new('ShaderNodeMath'); r1.operation = 'MULTIPLY_ADD'; L.new(dirtk.outputs[0], r1.inputs[0]); r1.inputs[1].default_value = 0.25; r1.inputs[2].default_value = paint_rough
    r2 = N.new('ShaderNodeMix'); r2.data_type = 'FLOAT'; L.new(chip.outputs['Result'], r2.inputs['Factor']); L.new(r1.outputs[0], r2.inputs['A']); r2.inputs['B'].default_value = 0.32
    # metalness: paint is not metal; the chips are
    nodes = {'color': m2.outputs['Result'], 'roughness': r2.outputs['Result'], 'metalness': chip.outputs['Result']}
    em = N.new('ShaderNodeEmission')
    L.new(em.outputs[0], out.inputs['Surface'])
    m['_channels'] = list(nodes)
    return em, nodes

EMIT = {}
EMIT[M_TANK.name] = wear(M_TANK, (0.80, 0.80, 0.78), 0.55, 9, 0.10, 0.9)
EMIT[M_STEEL.name] = wear(M_STEEL, (0.30, 0.32, 0.33), 0.62, 7, 0.16, 1.0)
EMIT[M_PIPE.name] = wear(M_PIPE, (0.74, 0.74, 0.72), 0.75, 12, 0.02, 0.8)
EMIT[M_METAL.name] = wear(M_METAL, (0.45, 0.46, 0.47), 0.40, 9, 1.0, 0.7)  # bare: chip everywhere

sc.cycles.samples = 4
for ch in ('color', 'roughness', 'metalness'):
    for m in low.data.materials:
        em, nodes = EMIT[m.name]
        m.node_tree.links.new(nodes[ch], em.inputs['Color'])
    bake('EMIT', IMG[ch], False)

# (saved as the bake left them: no view transform; data at 16 bits)
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
sc.render.image_settings.file_format = 'PNG'
for k, im in IMG.items():
    sc.render.image_settings.color_depth = '8' if k == 'color' else '16'
    sc.render.image_settings.color_mode = 'RGB'
    im.save_render(os.path.join(OUT, f'tank-hand-{k}.png'), scene=sc)
    im.filepath = os.path.join(OUT, f'tank-hand-{k}.png'); im.source = 'FILE'
    im.reload()
log('maps saved')

# ── the final material: image maps, glTF's occlusion ──
fin = bpy.data.materials.new('tank_hand'); fin.use_nodes = True
nt = fin.node_tree; N = nt.nodes; L = nt.links
bsdf = N['Principled BSDF']
def tex(k):
    n = N.new('ShaderNodeTexImage'); n.image = IMG[k]; return n
L.new(tex('color').outputs['Color'], bsdf.inputs['Base Color'])
L.new(tex('roughness').outputs['Color'], bsdf.inputs['Roughness'])
L.new(tex('metalness').outputs['Color'], bsdf.inputs['Metallic'])
nm = N.new('ShaderNodeNormalMap'); L.new(tex('normal').outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
grp = bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
if not grp.interface.items_tree:
    grp.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
g = N.new('ShaderNodeGroup'); g.node_tree = grp
L.new(tex('ao').outputs['Color'], g.inputs['Occlusion'])
low.data.materials.clear(); low.data.materials.append(fin)

# ── the cuts: .hq is the low as made (the bake's target); plain and .lo decimated from it, UVs kept ──
def export(ob, path):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_yup=True, export_apply=True,
                              export_image_format='WEBP', export_image_quality=92, export_tangents=False)
    log(f'wrote {os.path.basename(path)} {os.path.getsize(path) / 1e6:.1f} MB')

HIDE = [high]
for o in HIDE: o.hide_set(True); o.hide_render = True
export(low, os.path.join(OUT, 'tank-hand.hq.glb'))
for name, ratio in (('', 18000 / low_tris), ('.lo', 4000 / low_tris)):
    c = low.copy(); c.data = low.data.copy(); LO.objects.link(c)
    d = c.modifiers.new('dec', 'DECIMATE'); d.ratio = min(1.0, ratio); d.use_collapse_triangulate = True
    apply_all(c)
    log(f'cut{name or " plain"}: {sum(len(p.vertices) - 2 for p in c.data.polygons):,} triangles')
    export(c, os.path.join(OUT, f'tank-hand{name}.glb'))
    bpy.data.objects.remove(c)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'tank-hand.blend'))
log('done')
