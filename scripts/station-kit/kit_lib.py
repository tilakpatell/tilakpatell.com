# The hull kit's pieces share this: a scene, the shapes they are modelled from, a
# high model baked onto a low one in Cycles on the card, a material whose wear
# follows its cause, and the three cuts. Each piece's script imports it
# (scripts/station-kit/<piece>.py) and supplies only its high and low models
# and its paints. Learnt from tank_hand.py, which made the hand third of the
# three-way tank.
#
# Blender is Z up and the glTF exporter turns it to +Y up, so a piece looking
# out down glTF's +Z looks down Blender's −Y. Metres throughout.

import bpy, bmesh, math, os, time
from mathutils import Vector, Matrix

T0 = time.time()
NAME = 'piece'

def log(*a):
    print(f'[{NAME} {time.time() - T0:6.1f}s]', *a, flush=True)

def start(name):
    """A clean scene in metres, with a high and a low collection."""
    global NAME, sc, HI, LO
    NAME = name
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'; sc.unit_settings.scale_length = 1.0
    HI = bpy.data.collections.new('high'); sc.collection.children.link(HI)
    LO = bpy.data.collections.new('low'); sc.collection.children.link(LO)
    return sc

# ── objects ──
def mesh_obj(name, bm, coll, mat=None):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    if mat: me.materials.append(mat)
    return ob

def bevel(ob, width, segs=3, limit=40):
    m = ob.modifiers.new('bevel', 'BEVEL')
    m.width = width; m.segments = segs; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(limit)
    m.harden_normals = True
    return ob

def apply_all(ob):
    bpy.context.view_layer.objects.active = ob
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)

def join(objs, name, smooth_angle=35):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        apply_all(o); o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = objs[0]; ob.name = name
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle))
    return ob

def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)

def mat(name, **paint):
    """A material of one kind; its paint is read by wear() when the colour is baked."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    m['paint'] = paint
    return m

# ── shapes (each a fresh bmesh) ──
def box(sx, sy, sz, at=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, verts=bm.verts, vec=at)
    return bm

def box_span(x0, x1, y0, y1, z0, z1):
    return box(x1 - x0, y1 - y0, z1 - z0, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))

ROT = {'Z': Matrix.Identity(4), 'X': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'Y': Matrix.Rotation(math.pi / 2, 4, 'X')}

def cyl(r, depth, segs, at=(0, 0, 0), axis='Z', cap=True, r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=depth)
    bmesh.ops.transform(bm, matrix=Matrix.Translation(at) @ ROT[axis], verts=bm.verts)
    return bm

def hexbolt(r, h, at, axis='Y', sign=-1):
    """A hex bolt head with its washer, standing out from a face along ±axis."""
    out = []
    v = Vector({'X': (1, 0, 0), 'Y': (0, 1, 0), 'Z': (0, 0, 1)}[axis]) * sign
    out.append(cyl(r * 1.45, h * 0.25, 16, Vector(at) + v * h * 0.125, axis))
    out.append(cyl(r, h * 0.75, 6, Vector(at) + v * (h * 0.25 + h * 0.375), axis))
    return out

def sweep(points, profile, closed=False):
    """A closed 2D profile swept along a polyline."""
    bm = bmesh.new(); rings = []; n = len(points); up_prev = None
    for i, p in enumerate(points):
        p = Vector(p)
        t = (Vector(points[min(i + 1, n - 1)]) - Vector(points[max(i - 1, 0)])).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.95 else Vector((1, 0, 0))
        if up_prev is not None and up.dot(up_prev) < 0: up = -up
        x = t.cross(up).normalized(); y = x.cross(t).normalized(); up_prev = up
        rings.append([bm.verts.new(p + x * a + y * b) for a, b in profile])
    k = len(profile)
    for i in range(n if closed else n - 1):
        for j in range(k):
            bm.faces.new((rings[i][j], rings[i][(j + 1) % k], rings[(i + 1) % n][(j + 1) % k], rings[(i + 1) % n][j]))
    if not closed:
        bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    return bm

def rect(w, h):
    return [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]

def circle(r, n):
    return [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n)) for i in range(n)]

def ibeam(w, h, tf, tw):
    a, b, c = w / 2, h / 2, tw / 2
    return [(-a, -b), (a, -b), (a, -b + tf), (c, -b + tf), (c, b - tf), (a, b - tf), (a, b), (-a, b), (-a, b - tf), (-c, b - tf), (-c, -b + tf), (-a, -b + tf)]

def frame_xz(x0, x1, z0, z1, ix0, ix1, iz0, iz1, y0, y1):
    """A rectangular ring in the x/z plane (outer x0..x1, z0..z1; hole ix0..ix1, iz0..iz1) from y0 to y1."""
    bm = bmesh.new()
    def ring(y):
        o = [bm.verts.new(p) for p in ((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))]
        i = [bm.verts.new(p) for p in ((ix0, y, iz0), (ix1, y, iz0), (ix1, y, iz1), (ix0, y, iz1))]
        return o, i
    (fo, fi), (bo, bi) = ring(y0), ring(y1)
    for k in range(4):
        a, b = k, (k + 1) % 4
        bm.faces.new((fo[a], fo[b], fi[b], fi[a]))      # front
        bm.faces.new((bo[b], bo[a], bi[a], bi[b]))      # back
        bm.faces.new((fo[b], fo[a], bo[a], bo[b]))      # outer side
        bm.faces.new((fi[a], fi[b], bi[b], bi[a]))      # inner side (the reveal)
    return bm

def chamfered_frame(w, h, cw, y0, y1, hole_w, hole_h, chamfer):
    """A ring like frame_xz centred on x = 0, z = 0, the hole's corners cut at 45° by chamfer."""
    bm = bmesh.new()
    def loop(y, ww, hh, c):
        a, b = ww / 2, hh / 2
        pts = [(-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c)]
        return [bm.verts.new((x, y, z)) for x, z in pts]
    def outer(y):
        a, b = w / 2, h / 2
        pts = [(-a, -b), (0, -b), (a, -b), (a, 0), (a, b), (0, b), (-a, b), (-a, 0)]
        return [bm.verts.new((x, y, z)) for x, z in pts]
    # (eight points out and in, so the ring bridges quad to quad)
    fo, fi, bo, bi = outer(y0), loop(y0, hole_w, hole_h, chamfer), outer(y1), loop(y1, hole_w, hole_h, chamfer)
    for k in range(8):
        a, b = k, (k + 1) % 8
        bm.faces.new((fo[a], fo[b], fi[b], fi[a]))
        bm.faces.new((bo[b], bo[a], bi[a], bi[b]))
        bm.faces.new((fo[b], fo[a], bo[a], bo[b]))
        bm.faces.new((fi[a], fi[b], bi[b], bi[a]))
    return bm

# ── the bake ──
def unwrap(low, margin=0.002, angle=50):
    bpy.ops.object.select_all(action='DESELECT')
    low.select_set(True); bpy.context.view_layer.objects.active = low
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=margin, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')

def gpu():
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

CHANNELS = ('normal', 'ao', 'color', 'roughness', 'metalness', 'emission')

def images(size):
    out = {}
    for k in CHANNELS:
        colour = k in ('color', 'emission')
        im = bpy.data.images.new(f'{NAME}-{k}', size, size, alpha=False, float_buffer=not colour)
        im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
        out[k] = im
    return out

def bake(high, low, kind, im, selected, cage=0.08, reach=0.2, **kw):
    for m in low.data.materials:
        nt = m.node_tree
        n = nt.nodes.get('bake') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'bake'
        n.image = im; nt.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT')
    if selected: high.select_set(True)
    low.select_set(True); bpy.context.view_layer.objects.active = low
    sc.render.bake.use_selected_to_active = selected
    sc.render.bake.cage_extrusion = cage
    sc.render.bake.max_ray_distance = reach
    sc.render.bake.margin = 16
    # (the low is hidden from the high's rays, so it never shades the high's occlusion)
    rays = ('visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow', 'visible_volume_scatter')
    for a in rays: setattr(low, a, not selected)
    t = time.time()
    bpy.ops.object.bake(type=kind, **kw)
    for a in rays: setattr(low, a, True)
    log(f'baked {im.name} in {time.time() - t:.1f}s')

def wear(m, ao_img, base=None, live_ao=False):
    """A low material's colour, roughness, metalness and emission, each to be baked as emission.

    The paint (m['paint']): color, rough, chip (how chipped: 0 none, 1 bare everywhere), chip_scale,
    grime, metal (the paint is itself metal: bare alloy), glow (an emissive colour: a lamp's lens),
    stripes ((width in metres, colour): hazard bands across x + z), base (use the plating maps).
    Wear by cause: chips where the occlusion is open (an edge a thing knocks), grime where it closes
    and in streaks running down; a big slow tone over all.
    """
    p = dict(m['paint'])
    nt = m.node_tree; N = nt.nodes; L = nt.links
    for n in list(N):
        if n.name != 'bake': N.remove(n)
    out = N.new('ShaderNodeOutputMaterial')
    tc = N.new('ShaderNodeTexCoord')
    uv = N.new('ShaderNodeUVMap')
    if live_ao:   # (baking the high's colour onto the low: the high has no UVs, so its occlusion is traced as it shades)
        ao = N.new('ShaderNodeAmbientOcclusion'); ao.samples = 16; ao.only_local = True; ao.inputs['Distance'].default_value = p.get('ao_dist', 0.15)
    else:
        ao = N.new('ShaderNodeTexImage'); ao.image = ao_img; L.new(uv.outputs['UV'], ao.inputs['Vector'])
    def node(kind, **kw):
        n = N.new(kind)
        for k, v in kw.items(): setattr(n, k, v)
        return n
    def math_(op, a, b=None, c=None, clamp=False):
        n = node('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[0]
    def noise(scale, detail=8, rough=0.6, vec=None):
        n = node('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
        L.new(vec or tc.outputs['Object'], n.inputs['Vector'])
        return n.outputs['Fac']
    def ramp(v, a, b, lo=0.0, hi=1.0):
        n = node('ShaderNodeMapRange'); n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b
        n.inputs['To Min'].default_value = lo; n.inputs['To Max'].default_value = hi
        L.new(v, n.inputs['Value']); return n.outputs['Result']
    def rgb(c):
        n = node('ShaderNodeRGB'); n.outputs[0].default_value = (*c, 1); return n.outputs[0]
    def mix(f, a, b, kind='RGBA'):
        # (the Mix node's sockets by index: factor 0; A, B 2, 3 for a float, 6, 7 for a colour; out 0 or 2)
        n = node('ShaderNodeMix', data_type=kind)
        ia, ib, io = (6, 7, 2) if kind == 'RGBA' else (2, 3, 0)
        L.new(f, n.inputs[0])
        for i, v in zip((ia, ib), (a, b)):
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L.new(v, n.inputs[i])
        return n.outputs[io]

    # chips: a fine noise, broken by a big one, thresholded; more where the occlusion is open
    open_ = ramp(ao.outputs['Color'], 0.75, 1.0)
    chipn = math_('MULTIPLY_ADD', noise(0.3, 3), 0.35, None)
    L.new(noise(p.get('chip_scale', 9), 12, 0.65), chipn.node.inputs[2])
    chipn = math_('ADD', chipn, math_('MULTIPLY', open_, 0.12))
    amt = p.get('chip', 0.1)
    chip = ramp(chipn, 0.98 - amt, 1.0 - amt) if amt < 1 else rgb((1, 1, 1))
    # grime: in closing occlusion, and streaks down (object z stretched)
    mp = node('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (5, 5, 0.3)
    L.new(tc.outputs['Object'], mp.inputs['Vector'])
    streak = ramp(noise(2.5, 6, 0.6, mp.outputs['Vector']), 0.52, 0.78, 0, 0.45)
    cav = ramp(ao.outputs['Color'], 0.95, 0.4)
    grime = math_('MULTIPLY', math_('MAXIMUM', cav, streak, clamp=True), p.get('grime', 0.9))
    tone = ramp(noise(0.08, 3, 0.5), 0.35, 0.65, 0.93, 1.05)

    paint_c = rgb(p['color']); paint_r = None; paint_m = None
    if base and p.get('grain', 1) > 0:
        # a scan's grain at its true size, by box projection: its brightness about its mean scales the
        # paint, its roughness about its mean moves the paint's (the scan's own hue is not used)
        mpb = node('ShaderNodeMapping'); s = 1 / base['metres']; mpb.inputs['Scale'].default_value = (s, s, s)
        L.new(tc.outputs['Object'], mpb.inputs['Vector'])
        def boxtex(img):
            n = node('ShaderNodeTexImage', projection='BOX', projection_blend=0.2); n.image = img
            L.new(mpb.outputs['Vector'], n.inputs['Vector']); return n.outputs['Color']
        k = p.get('grain', 1)
        g = math_('MULTIPLY_ADD', math_('MULTIPLY', boxtex(base['grain']), k / base['mean']), 1.0, 1 - k)  # (k·g/mean + 1 − k)
        gm = node('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); gm.inputs['Factor'].default_value = 1.0
        L.new(paint_c, gm.inputs[6]); L.new(g, gm.inputs[7])
        paint_c = gm.outputs[2]
        paint_r = math_('MULTIPLY_ADD', math_('SUBTRACT', boxtex(base['rough']), base['rmean']), 0.7 * k, p.get('rough', 0.55))
    paint_c = mix(math_('SUBTRACT', 1.0, tone), paint_c, rgb((0, 0, 0)))  # (a darker tone where the noise is low)
    # hazard stripes: bands at 45° across x + z, every width
    stripes = p.get('stripes')
    if stripes:
        w, sc2 = stripes
        sep = node('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sep.inputs['Vector'])
        diag = math_('ADD', sep.outputs['X'], sep.outputs['Z'])
        band = math_('GREATER_THAN', math_('PINGPONG', diag, w), w / 2)
        paint_c = mix(band, paint_c, rgb(sc2))
    c = mix(grime, paint_c, rgb((0.075, 0.07, 0.065)))
    alloy = rgb(p.get('alloy', (0.55, 0.56, 0.57)))
    c = mix(chip, c, alloy)
    r0 = paint_r if paint_r is not None else p.get('rough', 0.55)
    r = math_('MULTIPLY_ADD', grime, 0.22, r0)
    r = mix(chip, r, p.get('chip_rough', 0.3), 'FLOAT')
    metal_base = 1.0 if p.get('metal') else (paint_m if paint_m is not None else 0.0)
    metal = math_('MAXIMUM', chip, metal_base)
    glow = rgb(p.get('glow', (0, 0, 0)))
    em = N.new('ShaderNodeEmission'); L.new(em.outputs[0], out.inputs['Surface'])
    return em, {'color': c, 'roughness': r, 'metalness': metal, 'emission': glow}

def scan_grain(scans, name='PaintedMetal004_4K-PNG', metres=2.0):
    """A CC0 scan's colour and roughness, for wear()'s grain, with their means; None if it is not on disk."""
    import numpy as np
    d = os.path.join(scans, name)
    if not os.path.isdir(d): log(f'no scan at {d}: no grain'); return None
    def load(k):
        im = bpy.data.images.load(os.path.join(d, f'{name}_{k}.png')); im.colorspace_settings.name = 'Non-Color'
        a = np.empty(len(im.pixels), np.float32); im.pixels.foreach_get(a)
        return im, float(a.reshape(-1, 4)[::97, :3].mean())
    (g, gm), (r, rm) = load('Color'), load('Roughness')
    log(f'grain: {name} at {metres} m, mean {gm:.3f}, roughness mean {rm:.3f}')
    return dict(grain=g, rough=r, metres=metres, mean=gm, rmean=rm)

def bake_all(high, low, size, samples=64, base=None, cage=0.08, reach=0.2, colour_from='high'):
    """Normal and occlusion from the high, then the wear material's channels; the maps saved as PNG masters.

    colour_from 'high': the high's own materials are baked across (a bolt in steel, a cable black, a lens lit,
    though the low has none), their occlusion traced as they shade; 'low': the low's materials, by its baked
    occlusion. The high and low share their materials."""
    gpu()
    IMG = images(size)
    sc.cycles.samples = 1
    bake(high, low, 'NORMAL', IMG['normal'], True, cage, reach, normal_space='TANGENT')
    sc.cycles.samples = samples
    bake(high, low, 'AO', IMG['ao'], True, cage, reach)
    across = colour_from == 'high'
    mats = {m.name: m for o in (low, high) for m in o.data.materials}
    EMIT = {n: wear(m, IMG['ao'], base, live_ao=across) for n, m in mats.items()}
    sc.cycles.samples = 16 if across else 4
    for ch in ('color', 'roughness', 'metalness', 'emission'):
        for n, m in mats.items():
            em, nodes = EMIT[n]
            m.node_tree.links.new(nodes[ch], em.inputs['Color'])
        bake(high, low, 'EMIT', IMG[ch], across, cage, reach)
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    sc.render.image_settings.file_format = 'PNG'
    return IMG

def save(IMG, out):
    for k, im in IMG.items():
        sc.render.image_settings.color_depth = '8' if k in ('color', 'emission', 'normal') else '16'
        sc.render.image_settings.color_mode = 'RGB'
        path = os.path.join(out, f'{NAME}-{k}.png')
        im.save_render(path, scene=sc)
        im.filepath = path; im.source = 'FILE'; im.reload()
    log('maps saved')

def final_material(low, IMG, glow=False):
    fin = bpy.data.materials.new(NAME); fin.use_nodes = True
    nt = fin.node_tree; N = nt.nodes; L = nt.links
    bsdf = N['Principled BSDF']
    def tex(k):
        n = N.new('ShaderNodeTexImage'); n.image = IMG[k]; return n
    L.new(tex('color').outputs['Color'], bsdf.inputs['Base Color'])
    L.new(tex('roughness').outputs['Color'], bsdf.inputs['Roughness'])
    L.new(tex('metalness').outputs['Color'], bsdf.inputs['Metallic'])
    nm = N.new('ShaderNodeNormalMap'); L.new(tex('normal').outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if glow:
        L.new(tex('emission').outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = 1.0
    grp = bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    if not grp.interface.items_tree:
        grp.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    g = N.new('ShaderNodeGroup'); g.node_tree = grp
    L.new(tex('ao').outputs['Color'], g.inputs['Occlusion'])
    low.data.materials.clear(); low.data.materials.append(fin)

def export(ob, path):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_yup=True, export_apply=True,
                              export_image_format='WEBP', export_image_quality=92, export_tangents=False)
    log(f'wrote {os.path.basename(path)} {os.path.getsize(path) / 1e6:.1f} MB')

def cuts(high, low, out, budget):
    """.hq is the low as made (the bake's target); plain and .lo come from it by collapse, UVs kept."""
    high.hide_set(True); high.hide_render = True
    n = tris(low)
    log(f'.hq: {n:,} triangles (budget {budget[0]:,})')
    export(low, os.path.join(out, f'{NAME}.hq.glb'))
    made = {'hq': n}
    for name, b in (('', budget[1]), ('.lo', budget[2])):
        c = low.copy(); c.data = low.data.copy(); LO.objects.link(c)
        d = c.modifiers.new('dec', 'DECIMATE'); d.ratio = min(1.0, b / n); d.use_collapse_triangulate = True
        apply_all(c)
        made[name.strip('.') or 'plain'] = tris(c)
        log(f'cut {name or "plain"}: {tris(c):,} triangles (budget {b:,})')
        export(c, os.path.join(out, f'{NAME}{name}.glb'))
        bpy.data.objects.remove(c)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out, f'{NAME}.blend'))
    return made
