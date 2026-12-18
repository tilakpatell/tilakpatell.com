# The RV's tunnel: a handful of blue crystal clusters, in metres, for the still and then the game
# (brief-rv-tunnel.md: big clear facets, cloudy hearts, chipped edges, small growth between the large ones).
#
#   blender -b -t 1 --factory-startup -P scripts/blender/rv_crystals.py -- --out DIR [--count 5] [--seed 7]
#
# Each cluster is grown on a rock foot a few metres across: one to three large crystals (up to 4.5 m, as tall as
# the RV is long over two; Naica's grow to 12, which would not fit a tunnel some 10 m across), a ring of middle ones
# leaning out, and many small ones at their feet. A crystal is a six-sided prism a little out of true, with a pointed
# end, chipped by a few flat cuts near its tip and edges, its edges barely bevelled so they catch light. Inside each
# large and middle one, a smaller copy is its cloudy heart, a material of its own. Written beside each other:
# cluster-N.glb (materials 'crystal', 'heart', 'rock'), clusters.blend, clusters.json (sizes, triangles, seed).

import bpy
import bmesh
import json
import math
import os
import random
import sys
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default):
    return type(default)(argv[argv.index(name) + 1]) if name in argv else default

OUT = arg('--out', 'C:/houdini-ships/rv-tunnel/clusters')
COUNT = arg('--count', 5)
SEED = arg('--seed', 7)
os.makedirs(OUT, exist_ok=True)


def material(name, colour, rough, transmission, ior=1.52):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*colour, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['IOR'].default_value = ior
    b.inputs['Transmission Weight'].default_value = transmission
    return m


# (Blue Sky's crystal: a clear cyan blue; the heart a milky paler blue; the foot a dusty desert rock)
LOOKS = {'crystal': ((0.32, 0.72, 0.95), 0.04, 0.95), 'heart': ((0.62, 0.86, 1.0), 0.6, 0.35), 'rock': ((0.36, 0.27, 0.2), 0.9, 0.0)}
MATS = {}


def chip(bm, rng, length, radius, cuts):
    # flat cuts across the tip and the upper edges: a chipped crystal, its cut faces filled
    for _ in range(cuts):
        h = rng.uniform(0.55, 1.0) * length
        a = rng.uniform(0, math.tau)
        out = Vector((math.cos(a), math.sin(a), 0))
        n = (out * rng.uniform(0.6, 1.4) + Vector((0, 0, rng.uniform(0.4, 1.2)))).normalized()
        co = Vector((0, 0, h)) + out * radius * rng.uniform(0.55, 0.9)
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        r = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=n, clear_outer=True)
        cut = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        if cut:
            bmesh.ops.holes_fill(bm, edges=cut, sides=0)


def crystal(rng, length, radius, chips):
    # a six-sided prism a little out of true along +Z from below the foot, with a pointed end
    bm = bmesh.new()
    sides = 6
    twist = rng.uniform(0, math.tau)
    rim = [radius * rng.uniform(0.82, 1.18) for _ in range(sides)]
    tip = radius * rng.uniform(0.9, 1.7)
    body = max(length - tip, radius)
    rings = []
    for z, k in ((-0.4 * radius, 1.0), (body, rng.uniform(0.9, 1.05))):
        rings.append([bm.verts.new((math.cos(twist + i * math.tau / sides) * rim[i] * k, math.sin(twist + i * math.tau / sides) * rim[i] * k, z)) for i in range(sides)])
    top = bm.verts.new((rng.uniform(-0.12, 0.12) * radius, rng.uniform(-0.12, 0.12) * radius, body + tip))
    bm.faces.new(list(reversed(rings[0])))
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i]))
        bm.faces.new((rings[1][i], rings[1][j], top))
    chip(bm, rng, body + tip, radius, chips)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm, body + tip


def place(bm, mat_index, at, lean_dir, lean, spin, out_bm):
    m = Matrix.Translation(at) @ Matrix.Rotation(lean, 4, lean_dir) @ Matrix.Rotation(spin, 4, 'Z')
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    for f in bm.faces:
        f.material_index = mat_index
    me = bpy.data.meshes.new('tmp')
    bm.to_mesh(me)
    out_bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    bm.free()


def cluster(n, rng):
    out = bmesh.new()
    foot = rng.uniform(1.6, 2.6)
    # the rock foot: a flattened, roughened ball
    rock = bmesh.new()
    bmesh.ops.create_icosphere(rock, subdivisions=3, radius=foot)
    for v in rock.verts:
        v.co.z *= 0.35
        v.co *= rng.uniform(0.85, 1.12)
    place(rock, 2, Vector((0, 0, -0.25)), Vector((1, 0, 0)), 0, 0, out)
    made = []

    def grow(length, radius, ring, lean_most, chips, heart):
        a = rng.uniform(0, math.tau)
        d = ring * foot * math.sqrt(rng.random())
        at = Vector((math.cos(a) * d, math.sin(a) * d, 0.0))
        lean_dir = Vector((-math.sin(a), math.cos(a), 0))  # (leaning out from the middle)
        lean = lean_most * (d / foot + 0.25) * rng.uniform(0.6, 1.0)
        spin = rng.uniform(0, math.tau)
        bm, tall = crystal(rng, length, radius, chips)
        if heart:
            hb = bm.copy()
            bmesh.ops.scale(hb, vec=(0.5, 0.5, 0.78), verts=hb.verts)
            bmesh.ops.translate(hb, vec=(0, 0, 0.06 * tall), verts=hb.verts)
            place(hb, 1, at, lean_dir, lean, spin, out)
        place(bm, 0, at, lean_dir, lean, spin, out)
        made.append(round(tall, 3))

    for _ in range(rng.randint(1, 3)):
        grow(rng.uniform(2.6, 4.5), rng.uniform(0.35, 0.6), 0.35, 0.35, rng.randint(1, 3), True)
    for _ in range(rng.randint(5, 9)):
        grow(rng.uniform(0.9, 2.2), rng.uniform(0.14, 0.3), 0.85, 0.8, rng.randint(0, 2), True)
    for _ in range(rng.randint(14, 26)):
        grow(rng.uniform(0.15, 0.6), rng.uniform(0.03, 0.09), 1.0, 1.1, rng.randint(0, 1), False)

    me = bpy.data.meshes.new(f'cluster-{n}')
    out.to_mesh(me)
    out.free()
    for m in ('crystal', 'heart', 'rock'):
        me.materials.append(MATS[m])
    ob = bpy.data.objects.new(f'cluster-{n}', me)
    bpy.context.collection.objects.link(ob)
    # (edges barely bevelled, so they catch the light; the cut faces and the tips kept sharp otherwise)
    bev = ob.modifiers.new('edges', 'BEVEL')
    bev.width = 0.008
    bev.segments = 1
    bev.limit_method = 'ANGLE'
    bev.angle_limit = math.radians(30)
    return ob, foot, made


bpy.ops.wm.read_factory_settings(use_empty=True)
for k, look in LOOKS.items():
    MATS[k] = material(k, *look)

meta = {'seed': SEED, 'units': 'metres', 'clusters': []}
for n in range(COUNT):
    rng = random.Random(SEED * 1000 + n)
    ob, foot, made = cluster(n, rng)
    ob.location.x = n * 7.0
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg).to_mesh()
    tris = sum(len(p.vertices) - 2 for p in ev.polygons)
    ob.evaluated_get(dg).to_mesh_clear()
    meta['clusters'].append({'name': ob.name, 'foot': round(foot, 3), 'crystals': len(made), 'tallest': max(made), 'triangles': tris})
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    loc = ob.location.copy()
    ob.location = (0, 0, 0)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{ob.name}.glb'), use_selection=True, export_apply=True, export_yup=True)
    ob.location = loc

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'clusters.blend'))
with open(os.path.join(OUT, 'clusters.json'), 'w') as f:
    json.dump(meta, f, indent=1)
print('rv-crystals:', json.dumps(meta))
