"""Mends a soldier's mesh from the 2017 game's own files, to the photoreal bar (docs/assets/characters.md).

    blender -b --factory-startup --python scripts/troopers/build.py -- <kind> <out.glb> [extract] [masters]

    kind     a key of models.json, beside this file
    out      the mended mesh, skinned to the game's joints by name (graft.mjs puts it back on the game's own skeleton)
    extract  the export (C:/Users/tilak/Downloads/BF2_Extract), whose web/models/<name>.glb are the sources
    masters  the full-size maps (D:/BF2_Assets/masters), read to find what the maps only paint

What it does, in order, on the game's mesh and nothing new:
  1. each feature models.json names (a lens, a grille, a vent) is cut out of the shell along the line its map paints:
     the faces there are made small, every edge the painted line crosses is split where it crosses, and the dark
     side is opened (a lens, with dark glass set behind the opening) or pushed in (a recess, with walls);
  2. every white plate (an island of the mesh whose map is white and glossy) is held to the one bone that moves it
     most, unless that bone is one that models.json lets bend (a boot);
  3. the helmet is smoothed once (Catmull-Clark on its plates, the sharp edges creased) and brought back near its
     own count, so its outline has no corner at arm's length;
  4. every plate is given its thickness inward, with a bevelled rim, so the under-suit passes beneath a real edge;
  5. each of the game's materials is split in two, plastic (a clear coat) and the rest, sharing its maps.
It prints one JSON line, the build's numbers.
"""
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[sys.argv.index('--') + 1:]
KIND, OUT = ARGS[0], ARGS[1]
EXTRACT = ARGS[2] if len(ARGS) > 2 else 'C:/Users/tilak/Downloads/BF2_Extract'
MASTERS = ARGS[3] if len(ARGS) > 3 else 'D:/BF2_Assets/masters'
SPEC = json.load(open(os.path.join(HERE, 'models.json'), encoding='utf8'))[KIND]
REFINE = 0.002           # the edge length a feature is cut at (m)
said = {'kind': KIND}


# ── the sources, one mesh on one armature ──
def graft(arm, other, tag, meshes):
    """A part's skeleton is the body's and its own few: the procedural helpers each file numbers from nought
    (PROC_Bone0 is the helmet's carrier in one file, a shoulder's twist in the next) and any bone the body
    lacks (a backpack's swing). Those are set into the body's skeleton, as the part stands them and under their
    own parents, a PROC_ bone renamed for its part, and the part's weights renamed with them. Returns the
    bones grafted."""
    have = set(arm.data.bones.keys())
    need = [b for b in other.data.bones if b.name.startswith('PROC_') or b.name not in have]
    if not need:
        return []
    assert (arm.matrix_world.inverted() @ other.matrix_world).is_identity or \
        max(abs(x) for r in (arm.matrix_world - other.matrix_world) for x in r) < 1e-6, 'a part on a moved skeleton'
    ren = {b.name: (f'{b.name}_{tag}' if b.name in have else b.name) for b in need}
    rest = [(ren[b.name], b.matrix_local.copy(), b.length, b.parent.name if b.parent else None) for b in need]
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones
    for nm, m, length, _ in rest:
        e = eb.new(nm)
        e.head = (0, 0, 0)
        e.tail = (0, length or 0.01, 0)
        e.matrix = m
    for nm, _, _, parent in rest:
        if parent:
            eb[nm].parent = eb.get(ren.get(parent, parent))
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in meshes:
        for vg in o.vertex_groups:
            if vg.name in ren:
                vg.name = ren[vg.name]
    return [r[0] for r in rest]


def load():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm = None
    for name in SPEC['sources']:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=f'{EXTRACT}/web/models/{name}.glb')
        new = set(bpy.data.objects) - before
        meshes = [o for o in new if o.type == 'MESH']
        for o in [o for o in new if o.type == 'ARMATURE']:
            if arm is None:
                arm = o
            else:                                   # (a part's own copy of the skeleton: the first one serves)
                said.setdefault('grafted', {})[name.rsplit('/', 1)[-1]] = graft(arm, o, len(said.get('grafted', {})) + 1, meshes)
                bpy.data.objects.remove(o)
        for o in meshes:
            if len(o.data.vertices) < 100 and not o.vertex_groups:       # (a bone's display shape)
                bpy.data.objects.remove(o)
                continue
            o.parent = arm
            for m in o.modifiers:
                if m.type == 'ARMATURE':
                    m.object = arm
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    return arm, bpy.context.view_layer.objects.active


# ── the maps, to read what they paint ──
class Map:
    def __init__(self, path):
        img = bpy.data.images.load(path)
        w, h = img.size
        px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1]     # (top row first)
        self.w, self.h = w, h
        lum = 0.2126 * px[:, :, 0] + 0.7152 * px[:, :, 1] + 0.0722 * px[:, :, 2]
        # (a little blur, five texels square: the line, not its noise)
        pad = np.pad(lum, 2, mode='edge')
        lum = sum(pad[i:i + h, 2:2 + w] for i in range(5)) / 5
        pad = np.pad(lum, 2, mode='edge')
        self.lum = sum(pad[2:2 + h, i:i + w] for i in range(5)) / 5
        self.gloss = px[:, :, 3]

    def at(self, u, v, layer):
        x = min(max((u % 1) * self.w - 0.5, 0), self.w - 1.001)
        y = min(max((1 - v % 1) * self.h - 0.5, 0), self.h - 1.001)
        x0, y0 = int(x), int(y)
        fx, fy = x - x0, y - y0
        a = layer[y0:y0 + 2, x0:x0 + 2]
        return (a[0, 0] * (1 - fx) + a[0, 1] * fx) * (1 - fy) + (a[1, 0] * (1 - fx) + a[1, 1] * fx) * fy


def uv_of(face, uv):
    n = len(face.loops)
    return sum(l[uv].uv.x for l in face.loops) / n, sum(l[uv].uv.y for l in face.loops) / n


def in_boxes(u, v, boxes, pad=0.0):
    return any(b[0] - pad <= u <= b[1] + pad and b[2] - pad <= 1 - v <= b[3] + pad for b in boxes)


# ── 1. a feature cut along its painted line ──
def cut(bm, uv, mi, feat, the_map, glass_mi, recess_mi):
    boxes = feat['boxes']
    # (the face's features are on its front, -Y here; the back of the helmet shares some of their place in the
    # map, and was cut with them: two grey windows behind the head)
    helmet = [v.co.y for f in bm.faces if f.material_index == mi for v in f.verts]
    middle = sum(helmet) / len(helmet)

    def region():
        return [f for f in bm.faces if f.material_index == mi and f.calc_center_median().y < middle
                and in_boxes(*uv_of(f, uv), boxes, 0.01)]

    def values(faces):
        out = {}
        for f in faces:
            for l in f.loops:
                out.setdefault(l.vert, the_map.at(l[uv].uv.x, l[uv].uv.y, the_map.lum) - feat['below'])
        return out

    # (only the faces the line crosses are made small: the rest keep the game's own)
    bmesh.ops.triangulate(bm, faces=region())
    for _ in range(3):          # (three halvings: the game's 5 to 9 mm down to the 1.5 mm the line is cut at)
        faces = region()
        value = values(faces)
        crossed = [f for f in faces if min(value[v] for v in f.verts) < 0 < max(value[v] for v in f.verts)]
        long = list({e for f in crossed for e in f.edges if e.calc_length() > REFINE})
        if os.environ.get('TROOPER_DEBUG'):
            print('REFINE', feat['name'], len(faces), len(crossed), len(long), flush=True)
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=region())
    faces = region()
    value = values(faces)
    on_line = set()
    for e in list({e for f in faces for e in f.edges}):
        a, b = value.get(e.verts[0]), value.get(e.verts[1])
        if a is None or b is None or (a < 0) == (b < 0) or abs(a - b) < 1e-6:
            continue
        v0 = e.verts[0]
        _, nv = bmesh.utils.edge_split(e, v0, a / (a - b))
        on_line.add(nv)
    for f in region():
        mid = [v for v in f.verts if v in on_line]
        if len(mid) == 2 and not any(e for e in mid[0].link_edges if e.other_vert(mid[0]) is mid[1]):
            bmesh.ops.connect_verts(bm, verts=mid)
    bmesh.ops.triangulate(bm, faces=region())
    inside = [f for f in region() if the_map.at(*uv_of(f, uv), the_map.lum) < feat['below']]
    if not inside:
        said.setdefault('empty', []).append(feat['name'])
        return 0
    n = sum((f.normal * f.calc_area() for f in inside), inside[0].normal * 0)
    n.normalize()
    if feat['make'] == 'open':
        dup = bmesh.ops.duplicate(bm, geom=inside)
        glass = [g for g in dup['geom'] if isinstance(g, bmesh.types.BMFace)]
        for v in {v for f in glass for v in f.verts}:
            v.co -= n * feat['behind']
        for f in glass:
            f.material_index = glass_mi
        bmesh.ops.delete(bm, geom=inside, context='FACES')
    else:
        ext = bmesh.ops.extrude_face_region(bm, geom=inside)
        moved = {g for g in ext['geom'] if isinstance(g, bmesh.types.BMVert)}
        for v in moved:
            v.co -= n * feat['depth']
        for f in inside:
            f.material_index = recess_mi
    return len(inside)


# ── what is plastic: an island whose map is mostly white and glossy ──
def islands(bm, uv, maps, mats):
    seen, out = set(), []
    for f0 in bm.faces:
        if f0 in seen:
            continue
        stack, isl = [f0], []
        seen.add(f0)
        while stack:
            f = stack.pop()
            isl.append(f)
            for e in f.edges:
                for g in e.link_faces:
                    if g not in seen and g.material_index == f0.material_index:
                        seen.add(g)
                        stack.append(g)
        m = maps.get(mats[f0.material_index]) if f0.material_index < len(mats) else None
        if m is None:
            out.append((isl, False))
            continue
        # (by area: the many small faces along a cut line must not outvote the shell they are cut in)
        white = area = 0
        for f in isl:
            u, v = uv_of(f, uv)
            a = f.calc_area()
            area += a
            white += a * (m.at(u, v, m.lum) > 0.35 and m.at(u, v, m.gloss) > 0.28)
        out.append((isl, white / max(area, 1e-12) > 0.5))
    return out


# where a soldier kneels, leans and grips: how dirty each bone's surface gets (0 to 1)
DIRTY = {'Foot': 1.0, 'ToeBase': 1.0, 'Leg': 0.75, 'UpLeg': 0.3, 'Hand': 0.6, 'ForeArm': 0.35, 'Hips': 0.15}


def dirt(bm, uv, ob, mats):
    """Writes <out>.dirt.json: each material's UV triangles (v from the top) with how dirty its bone gets."""
    deform = bm.verts.layers.deform.active
    names = {g.index: g.name for g in ob.vertex_groups}
    out = {m: [] for m in mats}
    for f in bm.faces:
        total = {}
        for v in f.verts:
            for gi, w in v[deform].items():
                total[gi] = total.get(gi, 0) + w
        if not total:
            continue
        bone = names[max(total, key=total.get)]
        level = next((d for k, d in DIRTY.items() if bone.endswith(k) and not bone.endswith('Phys_01')), 0)
        if level:
            pts = [(round(l[uv].uv.x, 5), round(1 - l[uv].uv.y, 5)) for l in f.loops]
            for i in range(1, len(pts) - 1):
                out[mats[f.material_index]].append([pts[0], pts[i], pts[i + 1], level])
    json.dump(out, open(OUT.replace('.glb', '.dirt.json'), 'w'))


def select_faces(me, want):
    """Selects exactly the faces `want(poly)` says, their edges and vertices with them, and nothing else."""
    for v in me.vertices:
        v.select = False
    for e in me.edges:
        e.select = False
    for p in me.polygons:
        p.select = bool(want(p))
        if p.select:
            for i in p.vertices:
                me.vertices[i].select = True
    keys = {k for p in me.polygons if p.select for k in p.edge_keys}
    for e in me.edges:
        e.select = e.key in keys


def apply_all(o):
    """Applies every modifier but the armature, in order, the armature kept last."""
    for m in list(o.modifiers):
        if m.type == 'ARMATURE':
            o.modifiers.move(o.modifiers.find(m.name), len(o.modifiers) - 1)
    bpy.context.view_layer.objects.active = o
    for name in [m.name for m in o.modifiers if m.type != 'ARMATURE']:
        bpy.ops.object.modifier_apply(modifier=name)
        if os.environ.get('TROOPER_DEBUG'):
            print('APPLIED', o.name, name, sum(len(p.vertices) - 2 for p in o.data.polygons), flush=True)


def split_off(o, want):
    """Moves the faces `want(poly)` says into an object of their own, and returns it."""
    select_faces(o.data, want)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    return [x for x in bpy.context.selected_objects if x is not o][0]


def join(into, others):
    bpy.ops.object.select_all(action='DESELECT')
    for o in (into, *others):
        o.select_set(True)
    bpy.context.view_layer.objects.active = into
    bpy.ops.object.join()


def round_helmet(ob, helmet_mi):
    """3. The helmet smoothed once on the game's own mesh (its sharp edges creased), brought back near its count."""
    helmet = split_off(ob, lambda p: p.material_index == helmet_mi)
    before = sum(len(p.vertices) - 2 for p in helmet.data.polygons)
    hb = bmesh.new()
    hb.from_mesh(helmet.data)
    crease = hb.edges.layers.float.get('crease_edge') or hb.edges.layers.float.new('crease_edge')
    for e in hb.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(50):
            e[crease] = 1.0
    hb.to_mesh(helmet.data)
    hb.free()
    sub = helmet.modifiers.new('round', 'SUBSURF')
    sub.levels = sub.render_levels = 1
    sub.boundary_smooth = 'PRESERVE_CORNERS'
    sub.uv_smooth = 'PRESERVE_BOUNDARIES'
    dec = helmet.modifiers.new('back', 'DECIMATE')
    dec.ratio = SPEC.get('helmet_ratio', 0.34)
    apply_all(helmet)
    said['helmet_triangles'] = {'before': before, 'after': sum(len(p.vertices) - 2 for p in helmet.data.polygons)}
    join(ob, [helmet])


def weld(me, dist=1e-5, same=0.02):
    """The export splits a surface wherever its map is cut (each corner once per side of the seam). Each
    material's coincident corners are joined again, so a plate is one surface: one rim, not a wall at every
    seam. The map's seams stay (a corner keeps both sides' map positions). Two pieces that only touch (a
    flap over the cloth beneath it) are told apart by their weights: corners are joined only where the
    bones hold them alike. Returns the corners joined."""
    bm = bmesh.new()
    bm.from_mesh(me)
    deform = bm.verts.layers.deform.verify()
    q = 1 / dist
    target = {}
    for mi in range(len(me.materials)):
        at = {}
        for v in {v for f in bm.faces if f.material_index == mi for v in f.verts}:
            at.setdefault((round(v.co.x * q), round(v.co.y * q), round(v.co.z * q)), []).append(v)
        for group in at.values():
            for i, v in enumerate(group):
                if v in target:
                    continue
                wv = dict(v[deform].items())
                for o in group[i + 1:]:
                    if o in target or o is v:
                        continue
                    wo = dict(o[deform].items())
                    if all(abs(wv.get(g, 0) - wo.get(g, 0)) <= same for g in set(wv) | set(wo)):
                        target[o] = v
    bmesh.ops.weld_verts(bm, targetmap=target)
    bm.to_mesh(me)
    bm.free()
    return len(target)


def real_groups(ob):
    arm = next(m.object for m in ob.modifiers if m.type == 'ARMATURE')
    return {g.index for g in ob.vertex_groups if g.name in arm.data.bones}


def fill_weights(bm, deform, real):
    """A vertex a cut made (an edge split along a painted line) takes its neighbours' weights; one with no
    weighted neighbour, the nearest weighted vertex's. Returns how many it filled."""
    from mathutils.kdtree import KDTree

    def held(v):                                    # (weight on a group that names a bone)
        return sum(w for gi, w in v[deform].items() if gi in real) > 1e-4

    for v in bm.verts:                              # (what is not a bone's, the exporter would drop)
        for gi in [gi for gi, _ in v[deform].items() if gi not in real]:
            del v[deform][gi]
    empty = [v for v in bm.verts if not held(v)]
    filled = len(empty)
    for _ in range(30):
        left = []
        for v in empty:
            nb = [e.other_vert(v) for e in v.link_edges if held(e.other_vert(v))]
            if not nb:
                left.append(v)
                continue
            acc = {}
            for n in nb:
                for gi, w in n[deform].items():
                    acc[gi] = acc.get(gi, 0) + w / len(nb)
            for gi, w in acc.items():
                v[deform][gi] = w
        if not left or len(left) == len(empty):
            empty = left
            break
        empty = left
    if empty:
        done = [v for v in bm.verts if held(v)]
        kd = KDTree(len(done))
        for i, v in enumerate(done):
            kd.insert(v.co, i)
        kd.balance()
        for v in empty:
            _, i, _ = kd.find(v.co)
            for gi, w in done[i][deform].items():
                v[deform][gi] = w
    return filled


def main():
    arm, ob = load()
    me = ob.data
    mats = [m.name for m in me.materials]
    said['source_triangles'] = sum(len(p.vertices) - 2 for p in me.polygons)
    said['welded'] = weld(me)
    round_helmet(ob, mats.index(SPEC['helmet']))
    me = ob.data
    maps = {k: Map(f'{MASTERS}/{p["color"]}') for k, p in SPEC['maps'].items()}
    glass = bpy.data.materials.new('Lens_Glass')
    recess = bpy.data.materials.new('Recess_Dark')
    me.materials.append(glass)
    me.materials.append(recess)
    glass_mi, recess_mi = len(me.materials) - 2, len(me.materials) - 1

    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv.active
    dirt(bm, uv, ob, mats)
    said['features'] = {}
    for feat in SPEC['features']:
        mi = mats.index(feat['material'])
        # (a feature may read its line off another map of the same mesh: the sandtrooper's helmet is the
        # stormtrooper's, its lenses unpainted in its own map)
        line = Map(f'{MASTERS}/{feat["mask"]}') if 'mask' in feat else maps[feat['material']]
        said['features'][feat['name']] = cut(bm, uv, mi, feat, line, glass_mi, recess_mi)

    # ── 2. plastic held to one bone ──
    deform = bm.verts.layers.deform.active
    said['weights_filled'] = fill_weights(bm, deform, real_groups(ob))
    names = {g.index: g.name for g in ob.vertex_groups}
    index = {g.name: g.index for g in ob.vertex_groups}
    bend = set(SPEC.get('bend', []))
    plate_faces, bent_faces, rigid, bent, spread = set(), set(), 0, 0, []
    bm.faces.index_update()
    for isl, plastic in islands(bm, uv, maps, mats):
        hard = isl[0].material_index in (glass_mi, recess_mi)          # (the glass and a recess's floor and walls)
        if not plastic and not hard:
            continue
        if plastic:
            plate_faces.update(f.index for f in isl)
        verts = {v for f in isl for v in f.verts}
        total = {}
        for v in verts:
            for gi, w in v[deform].items():
                total[gi] = total.get(gi, 0) + w
        top = max(total, key=total.get)
        share = total[top] / sum(total.values())
        spread.append((round(share, 3), names[top], len(isl), sorted(((round(w / sum(total.values()), 2), names[g]) for g, w in total.items()), reverse=True)[:4]))
        if names[top] in bend:
            bent += 1
            bent_faces.update(f.index for f in isl)
            continue
        for v in verts:
            v[deform].clear()
            v[deform][top] = 1.0
        rigid += 1
    said['plates'] = {'islands': rigid + bent, 'held_to_one_bone': rigid, 'left_to_bend': bent}
    said['spread'] = sorted(spread)[:12]               # (the islands the game spread widest)
    plastic_tag = bm.faces.layers.int.new('plastic')
    for f in bm.faces:
        f[plastic_tag] = (2 if f.index in bent_faces else 1) if f.index in plate_faces else 0    # (2: a plate left to bend)
    bm.to_mesh(me)
    bm.free()

    # ── 4. the plates apart, each given its thickness: a shell with a bevelled rim ──
    # (no second skin inside a plate: its inside is drawn from both sides, and the rim is what shows its
    # thickness; a second skin would double the plates for what is never seen)
    tag = me.attributes['plastic'].data
    plates = split_off(ob, lambda p: tag[p.index].value)
    so = plates.modifiers.new('thick', 'SOLIDIFY')
    so.thickness = SPEC['plates']['thickness']
    so.offset = -1
    so.use_rim = True
    so.use_rim_only = True
    so.use_even_offset = True
    so.use_quality_normals = True
    # (the rim's two edges are square; a plate's own creases are under 60°: the rim alone is bevelled)
    bv = plates.modifiers.new('edge', 'BEVEL')
    bv.width = SPEC['plates']['bevel']
    bv.segments = 1
    bv.limit_method = 'ANGLE'
    bv.angle_limit = math.radians(60)
    apply_all(plates)
    # ── 5. plastic and the rest: the plates wear a plastic copy of their game material (a clear coat), on its maps ──
    plastic_of = {}
    for o in (plates,):
        slots = o.data.materials
        ptag = o.data.attributes['plastic'].data
        for p in o.data.polygons:
            base = slots[p.material_index]
            if base is None or '_Plastic' in base.name or base.name in ('Lens_Glass', 'Recess_Dark'):
                continue
            name = base.name + ('_Plastic_Bend' if ptag[p.index].value == 2 else '_Plastic')
            if name not in plastic_of:
                plastic_of[name] = bpy.data.materials.new(name)
            want = plastic_of[name]
            if slots.find(want.name) < 0:
                slots.append(want)
            p.material_index = slots.find(want.name)
    join(ob, [plates])
    me = ob.data
    # (a bevel's new rim corner can come out with no weight; the exporter would bind it to a bone of its own
    # that nothing moves, and the plate would tear there)
    bm = bmesh.new()
    bm.from_mesh(me)
    said['weights_filled'] += fill_weights(bm, bm.verts.layers.deform.verify(), real_groups(ob))
    bm.to_mesh(me)
    bm.free()
    said['triangles'] = sum(len(p.vertices) - 2 for p in me.polygons)
    per = {}
    for p in me.polygons:
        k = me.materials[p.material_index].name
        per[k] = per.get(k, 0) + len(p.vertices) - 2
    said['by_material'] = per
    said['over_budget'] = said['triangles'] > SPEC['budget']
    zs = [ob.matrix_world @ v.co for v in me.vertices]
    said['height_m'] = round(max(z.z for z in zs) - min(z.z for z in zs), 3)
    said['joints'] = len(arm.data.bones)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_skins=True, export_animations=False, export_yup=True, export_materials='EXPORT', export_image_format='NONE', export_attributes=False)
    print('BUILD ' + json.dumps(said), flush=True)


main()
