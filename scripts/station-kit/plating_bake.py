# The hull kit's platings, step 1 of 2 (#3001, 7799442933, A1 to A3): one
# tile 10 × 10 m of a station's skin, its plates 2 to 3 m, modelled as real
# geometry (plates with chamfered edges in seams, fasteners, rivets, weld
# beads, access panels, grilles) and baked onto a flat 10 m square at 8,192²
# (819 pixels a metre): height, normal, occlusion, each plate's own random
# number, and a mask of what each pixel is. The layout repeats exactly at
# 10 m, and everything within a metre of an edge is modelled on the far side
# too, so the bakes tile with no seam. scripts/station-kit/plating_compose.py
# then makes colour, roughness and metalness from these and a CC0 scan.
#
#   blender -b -t 4 --factory-startup --python-exit-code 1 -P scripts/station-kit/plating_bake.py -- <skin|alloy|steel> <out dir> [size] [samples]
#
# Three styles, each its own layout from its own seed:
#   skin   painted composite skin: plates in staggered columns, rounded corners,
#          countersunk screws along every edge, access panels, small grilles
#   alloy  bare weathered alloy: lapped sheets, each a step proud of the next,
#          domed rivets in double rows
#   steel  dark structural steel: heavy plates with welded seams (beads), bolted
#          splice plates at some joints, hex bolt groups
# Writes <out>/{height,pid,ao}.npy (float16, one channel) and {normal,kind}.npy
# (three), top row first. Masks (kind, red/green/blue): fasteners, grilles and vents (the sources of
# streaks), access panels and splice plates. Height is 0 at the seam floor and
# 1 at 60 mm.

import bpy, bmesh, math, os, random, sys, time
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
STYLE = argv[0]
OUT = os.path.abspath(argv[1])
SIZE = int(argv[2]) if len(argv) > 2 else 8192
SAMPLES = int(argv[3]) if len(argv) > 3 else 64
TILE = 10.0
TOP = 0.06   # the height map's 1
os.makedirs(OUT, exist_ok=True)
T0 = time.time()
def log(*a): print(f'[plating {STYLE} {time.time() - T0:6.1f}s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = random.Random({'skin': 11, 'alloy': 23, 'steel': 37}[STYLE])

# ── the layout: cells of a 10 m square, in metres ──
def columns(widths_from):
    """Widths that sum to the tile, each from the set given."""
    while True:
        ws, total = [], 0.0
        while total < TILE - 1e-6:
            w = rnd.choice(widths_from); ws.append(w); total += w
        if abs(total - TILE) < 1e-6: return ws

def plates():
    """(x0, y0, x1, y1) of every plate: columns, each cut into rows at its own offsets (a stagger)."""
    out = []
    x = 0.0
    for w in columns({'skin': [2.0, 2.5, 3.0], 'alloy': [2.0, 2.5], 'steel': [2.5, 3.0, 2.0]}[STYLE]):
        hs = columns({'skin': [2.0, 2.5, 3.0], 'alloy': [2.5, 3.0, 2.0], 'steel': [2.5, 3.0, 2.0]}[STYLE])
        shift = rnd.choice([0.0, 0.5, 1.0, 1.5])
        y = shift
        for h in hs:
            out.append((x, y, x + w, y + h)); y += h
        x += w
    return out

PLATES = plates()
log(f'{len(PLATES)} plates')

# ── geometry: everything in one bmesh, with a face layer for the plate's number and one for its kind ──
bm = bmesh.new()
PID = bm.faces.layers.float.new('pid')
KIND = bm.faces.layers.int.new('kind')   # 0 plate, 1 fastener, 2 grille or vent, 3 access panel or splice plate, 4 weld

def tag(faces, pid, kind):
    for f in faces:
        f[PID] = pid; f[KIND] = kind

def rounded_rect(x0, y0, x1, y1, r, n=6):
    pts = []
    for cx, cy, a0 in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def slab(outline, z0, z1, chamfer, pid, kind):
    """A flat piece: its outline extruded from z0 to z1, the top edge chamfered."""
    vs = [bm.verts.new((x, y, z0)) for x, y in outline]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    top = [e for e in r['geom'] if isinstance(e, bmesh.types.BMFace)]
    bmesh.ops.translate(bm, verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0, z1 - z0))
    tag([f] + top + [lf for v in f.verts for lf in v.link_faces], pid, kind)
    if chamfer > 0:
        ins = bmesh.ops.inset_region(bm, faces=top, thickness=chamfer, depth=-chamfer * 0.6)
        tag(ins['faces'] + top, pid, kind)
    bmesh.ops.reverse_faces(bm, faces=[f])
    return top

def disc(x, y, z, r, h, segs, pid, kind, dome=False):
    m = Matrix.Translation((x, y, z + h / 2))
    if dome:
        g = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=max(4, segs // 2), radius=r, matrix=Matrix.Translation((x, y, z)) @ Matrix.Diagonal((1, 1, h / r, 1)))
    else:
        g = bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r * 0.92, depth=h, matrix=m)
    tag(list({f for v in g['verts'] for f in v.link_faces}), pid, kind)

def bar(x0, y0, x1, y1, z0, h, w, pid, kind, segs=6):
    """A weld bead or a rib: a half-round along a line."""
    d = Vector((x1 - x0, y1 - y0, 0)); L = d.length; d.normalize()
    rot = Matrix(((d.x, -d.y, 0, 0), (d.y, d.x, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
    g = bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=w / 2, radius2=w / 2, depth=L,
                              matrix=Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, z0)) @ rot @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Diagonal((h / (w / 2), 1, 1, 1)))
    tag(list({f for v in g['verts'] for f in v.link_faces}), pid, kind)

def along(x0, y0, x1, y1, step, inset):
    """Points along a plate's edge loop, `inset` in from it, every `step`."""
    pts = []
    for (ax, ay), (bx, by) in (((x0 + inset, y0 + inset), (x1 - inset, y0 + inset)), ((x1 - inset, y0 + inset), (x1 - inset, y1 - inset)),
                               ((x1 - inset, y1 - inset), (x0 + inset, y1 - inset)), ((x0 + inset, y1 - inset), (x0 + inset, y0 + inset))):
        L = math.hypot(bx - ax, by - ay); n = max(1, round(L / step))
        for i in range(n):
            t = i / n; pts.append((ax + (bx - ax) * t, ay + (by - ay) * t))
    return pts

# a floor under every seam, so occlusion and height see the gap's bottom
def floor(ox, oy):
    g = bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=TILE / 2 + 1.2, matrix=Matrix.Translation((ox + TILE / 2, oy + TILE / 2, 0)))
    tag(list({f for v in g['verts'] for f in v.link_faces}), 0.0, 0)

def element_ok(x0, y0, x1, y1, ox, oy):
    return x1 + ox > -1.0 and x0 + ox < TILE + 1.0 and y1 + oy > -1.0 and y0 + oy < TILE + 1.0

def build(ox, oy):
    r2 = random.Random(5)  # (the same details in every copy of the tile)
    for i, (x0, y0, x1, y1) in enumerate(PLATES):
        pid = (i * 0.618034) % 1.0
        X0, Y0, X1, Y1 = x0 + ox, y0 + oy, x1 + ox, y1 + oy
        rr = random.Random(1000 + i)
        if not element_ok(x0, y0, x1, y1, ox, oy):
            continue
        if STYLE == 'skin':
            g = 0.008  # half the seam: 16 mm
            slab(rounded_rect(X0 + g, Y0 + g, X1 - g, Y1 - g, 0.06), 0.0, 0.018, 0.004, pid, 0)
            for x, y in along(X0, Y0, X1, Y1, 0.15, 0.03):
                disc(x, y, 0.018, 0.009, 0.0015, 10, pid, 1)
            # one access panel in about half the plates, a small grille in about a third
            if rr.random() < 0.55:
                w, h = rr.choice([(0.6, 0.4), (0.45, 0.45), (0.8, 0.3)])
                cx, cy = X0 + rr.uniform(0.5, (X1 - X0) - 0.5), Y0 + rr.uniform(0.5, (Y1 - Y0) - 0.5)
                slab(rounded_rect(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, 0.03), 0.018, 0.021, 0.0015, pid, 3)
                for x, y in along(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, 0.2, 0.025):
                    disc(x, y, 0.021, 0.007, 0.0015, 8, pid, 1)
            if rr.random() < 0.35:
                cx, cy = X0 + rr.uniform(0.4, (X1 - X0) - 0.4), Y0 + rr.uniform(0.6, (Y1 - Y0) - 0.4)
                slab(rounded_rect(cx - 0.18, cy - 0.12, cx + 0.18, cy + 0.12, 0.02), 0.018, 0.024, 0.002, pid, 2)
                for k in range(7):
                    yy = cy - 0.09 + k * 0.03
                    bar(cx - 0.14, yy, cx + 0.14, yy, 0.024, 0.004, 0.012, pid, 2)
        elif STYLE == 'alloy':
            # lapped: each sheet's lower and left edges overlap its neighbours by 30 mm, a step of 2 mm
            step = 0.002 * (1 + (i % 3))
            slab(rounded_rect(X0 - 0.015, Y0 - 0.015, X1 + 0.015, Y1 + 0.015, 0.02), 0.0, 0.012 + step, 0.0015, pid, 0)
            for inset in (0.012, 0.032):
                for x, y in along(X0 - 0.015, Y0 - 0.015, X1 + 0.015, Y1 + 0.015, 0.055, inset):
                    disc(x, y, 0.012 + step, 0.0055, 0.003, 8, pid, 1, dome=True)
            if rr.random() < 0.3:  # a doubler plate where something was mounted
                cx, cy = X0 + rr.uniform(0.5, (X1 - X0) - 0.5), Y0 + rr.uniform(0.5, (Y1 - Y0) - 0.5)
                slab(rounded_rect(cx - 0.3, cy - 0.2, cx + 0.3, cy + 0.2, 0.04), 0.012 + step, 0.015 + step, 0.001, pid, 3)
                for x, y in along(cx - 0.3, cy - 0.2, cx + 0.3, cy + 0.2, 0.05, 0.015):
                    disc(x, y, 0.015 + step, 0.005, 0.0025, 8, pid, 1, dome=True)
        else:  # steel
            g = 0.004
            slab(rounded_rect(X0 + g, Y0 + g, X1 - g, Y1 - g, 0.01), 0.0, 0.025, 0.003, pid, 0)
            # weld beads in the seams: the bottom and left edges of every plate (the others are its neighbours')
            bar(X0, Y0, X1, Y0, 0.022, 0.006, 0.02, pid, 4, segs=8)
            bar(X0, Y0, X0, Y1, 0.022, 0.006, 0.02, pid, 4, segs=8)
            if rr.random() < 0.4:  # a bolted splice plate across a joint
                cx = X0 + rr.uniform(0.6, (X1 - X0) - 0.6)
                slab(rounded_rect(cx - 0.25, Y0 - 0.3, cx + 0.25, Y0 + 0.3, 0.015), 0.025, 0.04, 0.003, pid, 3)
                for bx in (-0.15, 0, 0.15):
                    for by in (-0.2, -0.08, 0.08, 0.2):
                        disc(cx + bx, Y0 + by, 0.04, 0.016, 0.012, 6, pid, 1)
            for _ in range(rr.randint(0, 2)):  # stand-off bolt groups where brackets were
                cx, cy = X0 + rr.uniform(0.4, (X1 - X0) - 0.4), Y0 + rr.uniform(0.4, (Y1 - Y0) - 0.4)
                for bx in (-0.07, 0.07):
                    for by in (-0.07, 0.07):
                        disc(cx + bx, cy + by, 0.025, 0.014, 0.01, 6, pid, 1)
            if rr.random() < 0.25:  # a vent: slots in a raised frame
                cx, cy = X0 + rr.uniform(0.5, (X1 - X0) - 0.5), Y0 + rr.uniform(0.6, (Y1 - Y0) - 0.5)
                slab(rounded_rect(cx - 0.3, cy - 0.15, cx + 0.3, cy + 0.15, 0.02), 0.025, 0.035, 0.003, pid, 2)
                for k in range(6):
                    bar(cx - 0.24, cy - 0.1 + k * 0.04, cx + 0.24, cy - 0.1 + k * 0.04, 0.035, 0.004, 0.016, pid, 2)

for ox in (-TILE, 0.0, TILE):
    for oy in (-TILE, 0.0, TILE):
        build(ox, oy)
floor(0, 0)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new('high'); bm.to_mesh(me); bm.free()

sc = bpy.context.scene
high = bpy.data.objects.new('high', me); sc.collection.objects.link(high)
for p in me.polygons: p.use_smooth = False
log(f'high: x {min(v.co.x for v in me.vertices):.2f}..{max(v.co.x for v in me.vertices):.2f}, z top {max(v.co.z for v in me.vertices):.3f}')
log(f'high: {sum(len(p.vertices) - 2 for p in me.polygons):,} triangles')

# the low: the tile's square, UV 0..1
lm = bpy.data.meshes.new('low')
lb = bmesh.new()
bmesh.ops.create_grid(lb, x_segments=1, y_segments=1, size=TILE / 2, matrix=Matrix.Translation((TILE / 2, TILE / 2, 0)))
uv = lb.loops.layers.uv.new('UVMap')
for f in lb.faces:
    for l in f.loops:
        l[uv].uv = (l.vert.co.x / TILE, l.vert.co.y / TILE)
lb.to_mesh(lm); lb.free()
low = bpy.data.objects.new('low', lm); sc.collection.objects.link(low)

# the high's material: emission of what is asked for (height, plate number or kind)
hm = bpy.data.materials.new('high'); hm.use_nodes = True; me.materials.append(hm)
N, L = hm.node_tree.nodes, hm.node_tree.links
for n in list(N): N.remove(n)
out = N.new('ShaderNodeOutputMaterial'); em = N.new('ShaderNodeEmission'); L.new(em.outputs[0], out.inputs['Surface'])
geo = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])
hz = N.new('ShaderNodeMath'); hz.operation = 'DIVIDE'; hz.inputs[1].default_value = TOP; hz.use_clamp = True; L.new(sep.outputs['Z'], hz.inputs[0])
ap = N.new('ShaderNodeAttribute'); ap.attribute_name = 'pid'; ap.attribute_type = 'GEOMETRY'
ak = N.new('ShaderNodeAttribute'); ak.attribute_name = 'kind'; ak.attribute_type = 'GEOMETRY'
# kind → red fasteners, green grilles and vents, blue access and splice plates (welds count as fasteners' streak sources at half)
def eq(v):
    c = N.new('ShaderNodeMath'); c.operation = 'COMPARE'; c.inputs[1].default_value = v; c.inputs[2].default_value = 0.5
    L.new(ak.outputs['Fac'], c.inputs[0]); return c
k1, k2, k3, k4 = eq(1), eq(2), eq(3), eq(4)
w4 = N.new('ShaderNodeMath'); w4.operation = 'MULTIPLY_ADD'; L.new(k4.outputs[0], w4.inputs[0]); w4.inputs[1].default_value = 0.5; L.new(k1.outputs[0], w4.inputs[2])
comb = N.new('ShaderNodeCombineColor'); L.new(w4.outputs[0], comb.inputs[0]); L.new(k2.outputs[0], comb.inputs[1]); L.new(k3.outputs[0], comb.inputs[2])
SRC = {'height': hz.outputs[0], 'pid': ap.outputs['Fac'], 'kind': comb.outputs[0]}

lmat = bpy.data.materials.new('low'); lmat.use_nodes = True; lm.materials.append(lmat)

sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
for kind in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = kind; prefs.get_devices()
        if any(d.type == kind for d in prefs.devices): break
    except Exception: pass
for d in prefs.devices: d.use = d.type == prefs.compute_device_type
sc.cycles.device = 'GPU'
sc.render.bake.use_selected_to_active = True
sc.render.bake.cage_extrusion = TOP + 0.02
sc.render.bake.max_ray_distance = TOP + 0.05
sc.render.bake.margin = 0
sc.view_settings.view_transform = 'Standard'
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGB'

def bake(name, kind, samples, colour=False, **kw):
    im = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=not colour)
    im.colorspace_settings.name = 'Non-Color'
    n = lmat.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; lmat.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); high.select_set(True); low.select_set(True); bpy.context.view_layer.objects.active = low
    sc.cycles.samples = samples
    t = time.time(); bpy.ops.object.bake(type=kind, **kw)
    # (as float16 arrays, top row first: numpy reads them at once, where a 16-bit PNG would need decoding by hand)
    px = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(px)
    px = np.flipud(px.reshape(SIZE, SIZE, 4))
    np.save(os.path.join(OUT, f'{name}.npy'), (px[..., :3] if name in ('normal', 'kind') else px[..., 0]).astype(np.float16))
    del px
    log(f'baked {name} in {time.time() - t:.1f}s')
    bpy.data.images.remove(im)

for name in ('height', 'pid', 'kind'):
    L.new(SRC[name], em.inputs['Color'])
    bake(name, 'EMIT', 4)
bake('normal', 'NORMAL', 4, normal_space='TANGENT')
bake('ao', 'AO', SAMPLES)
log('done')
