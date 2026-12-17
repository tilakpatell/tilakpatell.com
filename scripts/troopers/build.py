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
REFINE = 0.0015          # the edge length a feature is cut at (m)
said = {'kind': KIND}


# ── the sources, one mesh on one armature ──
def load():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    arm = None
    for name in SPEC['sources']:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=f'{EXTRACT}/web/models/{name}.glb')
        new = set(bpy.data.objects) - before
        for o in new:
            if o.type == 'ARMATURE':
                if arm is None:
                    arm = o
                else:
                    bpy.data.objects.remove(o)
        for o in [o for o in new if o.name in bpy.data.objects and o.type == 'MESH']:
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

    def region():
        return [f for f in bm.faces if f.material_index == mi and in_boxes(*uv_of(f, uv), boxes, 0.01)]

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
        white = 0
        for f in isl:
            u, v = uv_of(f, uv)
            white += m.at(u, v, m.lum) > 0.35 and m.at(u, v, m.gloss) > 0.28
        out.append((isl, white / len(isl) > 0.6))
    return out


def main():
    arm, ob = load()
    me = ob.data
    mats = [m.name for m in me.materials]
    maps = {k: Map(f'{MASTERS}/{p}') for k, p in SPEC['maps'].items()}
    said['source_triangles'] = sum(len(p.vertices) - 2 for p in me.polygons)
    glass = bpy.data.materials.new('Lens_Glass')
    recess = bpy.data.materials.new('Recess_Dark')
    me.materials.append(glass)
    me.materials.append(recess)
    glass_mi, recess_mi = len(me.materials) - 2, len(me.materials) - 1

    bm = bmesh.new()
    bm.from_mesh(me)
    uv = bm.loops.layers.uv.active
    said['features'] = {}
    for feat in SPEC['features']:
        mi = mats.index(feat['material'])
        said['features'][feat['name']] = cut(bm, uv, mi, feat, maps[feat['material']], glass_mi, recess_mi)

    # ── 2. plastic held to one bone ──
    deform = bm.verts.layers.deform.active
    names = {g.index: g.name for g in ob.vertex_groups}
    index = {g.name: g.index for g in ob.vertex_groups}
    bend = set(SPEC.get('bend', []))
    plate_faces, rigid, bent = set(), 0, 0
    for isl, plastic in islands(bm, uv, maps, mats):
        if not plastic:
            continue
        plate_faces.update(isl)
        verts = {v for f in isl for v in f.verts}
        total = {}
        for v in verts:
            for gi, w in v[deform].items():
                total[gi] = total.get(gi, 0) + w
        top = max(total, key=total.get)
        if names[top] in bend:
            bent += 1
            continue
        for v in verts:
            v[deform].clear()
            v[deform][top] = 1.0
        rigid += 1
    said['plates'] = {'islands': rigid + bent, 'held_to_one_bone': rigid, 'left_to_bend': bent}
    plastic_tag = bm.faces.layers.int.new('plastic')
    for f in bm.faces:
        f[plastic_tag] = 1 if f in plate_faces else 0
    bm.to_mesh(me)
    bm.free()

    # ── 3 and 4: the plates apart, the helmet smoothed, each given thickness ──
    helmet_mi = mats.index(SPEC['helmet'])
    tag = me.attributes['plastic'].data
    for p in me.polygons:
        p.select = bool(tag[p.index].value)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    plates = [o for o in bpy.context.selected_objects if o is not ob][0]
    pm = plates.data
    for p in pm.polygons:
        p.select = p.material_index == helmet_mi
    bpy.context.view_layer.objects.active = plates
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    helmet = [o for o in bpy.context.selected_objects if o not in (ob, plates)][0]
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
    dec.ratio = SPEC.get('helmet_ratio', 0.45)
    # (a plate is a shell with a rim, no second skin inside it: its inside is drawn from both sides, and the
    # rim is what shows its thickness; a second skin would double the plates for what is never seen)
    for o, rim_only in ((plates, True), (helmet, True)):
        so = o.modifiers.new('thick', 'SOLIDIFY')
        so.thickness = SPEC['plates']['thickness']
        so.offset = -1
        so.use_rim = True
        so.use_rim_only = rim_only
        so.use_even_offset = True
        so.use_quality_normals = True
        # (the rim's two edges are square; a plate's own creases are under 60°: the rim alone is bevelled)
        bv = o.modifiers.new('edge', 'BEVEL')
        bv.width = SPEC['plates']['bevel']
        bv.segments = 1
        bv.limit_method = 'ANGLE'
        bv.angle_limit = math.radians(60)
        # (the armature after the shape: the modifiers are applied, the skin kept)
        for m in list(o.modifiers):
            if m.type == 'ARMATURE':
                o.modifiers.move(o.modifiers.find(m.name), len(o.modifiers) - 1)
        bpy.context.view_layer.objects.active = o
        for name in [m.name for m in o.modifiers if m.type != 'ARMATURE']:
            bpy.ops.object.modifier_apply(modifier=name)
            if os.environ.get('TROOPER_DEBUG'):
                print('APPLIED', o.name, name, sum(len(p.vertices) - 2 for p in o.data.polygons), flush=True)
    said['helmet_triangles'] = {'before': before, 'after': sum(len(p.vertices) - 2 for p in helmet.data.polygons)}
    bpy.ops.object.select_all(action='DESELECT')
    for o in (ob, plates, helmet):
        o.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join()

    # ── 5. plastic and the rest, each of the game's materials in two ──
    me = ob.data
    tag = me.attributes['plastic'].data
    coat = {}
    for i, name in enumerate(mats):
        m = bpy.data.materials.new(name + '_Plastic')
        me.materials.append(m)
        coat[i] = len(me.materials) - 1
    for p in me.polygons:
        if tag[p.index].value and p.material_index in coat:
            p.material_index = coat[p.material_index]
    said['triangles'] = sum(len(p.vertices) - 2 for p in me.polygons)
    said['over_budget'] = said['triangles'] > SPEC['budget']
    zs = [ob.matrix_world @ v.co for v in me.vertices]
    said['height_m'] = round(max(z.z for z in zs) - min(z.z for z in zs), 3)
    said['joints'] = len(arm.data.bones)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_skins=True, export_animations=False, export_yup=True, export_materials='PLACEHOLDER', export_attributes=False)
    print('BUILD ' + json.dumps(said), flush=True)


main()
