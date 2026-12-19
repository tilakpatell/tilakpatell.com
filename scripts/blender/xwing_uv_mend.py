"""The X-wing's surfaces that have maps but no texture coordinates, unwrapped (docs/assets/hero-ships.md).

Blender is the unwrapper here and nothing else: scripts/xwing-uvs.mjs reads the hero files, hands this script each
group of triangles (welded world positions and their faces) with the patch of the fuselage's atlas it is to sample,
and writes the texture coordinates back into the files itself. So the files' maps, quantization, compression and
materials never pass through Blender's importer or exporter.

Each group is unwrapped on its own: Smart UV Project (islands split where faces turn more than ANGLE), then the
islands packed into the unit square with any rotation (Blender's concave packer), every island at one scale, none
overlapping. The square is then laid on the group's patch, a square of texels, so a texel is as wide as it is tall.
Two groups may share a patch (the four engines share theirs, as the mirrored wings share their texels); one
group's islands never overlap each other.

    blender -b --factory-startup -P scripts/blender/xwing_uv_mend.py -- <job.json> <out.bin>

job.json: { "blob": <path>, "angle": degrees, "margin": unit-square margin,
            "groups": [{ "name", "rect": [u0, v0, u1, v1], "verts", "tris", "pos": byte offset, "idx": byte offset }] }
  the blob holds each group's positions (float32 x, y, z) and triangles (uint32 a, b, c), little-endian.
out.bin: each group's corners in its triangles' order, float32 u, v in glTF's frame (v down); out.bin.json beside
  it says, a group, its islands, its share of the patch drawn, and its texels a unit of surface on a 2,048 map.
"""
import json
import math
import sys

import bpy
import numpy as np
from bpy_extras import mesh_utils

args = sys.argv[sys.argv.index('--') + 1:]
job_path, out_path = args[0], args[1]
with open(job_path) as f:
    job = json.load(f)
with open(job['blob'], 'rb') as f:
    blob = f.read()

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
out = bytearray()
report = []


def tri_area(p, t):
    a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]
    return 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)


for g in job['groups']:
    pos = np.frombuffer(blob, '<f4', g['verts'] * 3, g['pos']).reshape(-1, 3).astype(np.float64)
    tri = np.frombuffer(blob, '<u4', g['tris'] * 3, g['idx']).reshape(-1, 3).astype(np.int64)
    me = bpy.data.meshes.new(g['name'])
    me.from_pydata(pos.tolist(), [], tri.tolist())
    me.update()
    # (from_pydata keeps the faces and their corners in the order given: the corners come back in that order)
    lv = np.zeros(len(me.loops), np.int64)
    me.loops.foreach_get('vertex_index', lv)
    if len(me.polygons) != len(tri) or not np.array_equal(lv, tri.ravel()):
        raise SystemExit(f"{g['name']}: Blender changed the faces given it")
    ob = bpy.data.objects.new(g['name'], me)
    scene.collection.objects.link(ob)
    for o in scene.objects:
        o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob

    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(job['angle']), margin_method='SCALED', island_margin=job['margin'],
                             area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, rotate_method='ANY', scale=True,
                            merge_overlap=False, margin_method='SCALED', margin=job['margin'], shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')

    uv = np.zeros(len(me.loops) * 2, np.float64)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    lo, hi = uv.min(0), uv.max(0)
    if lo.min() < -1e-4 or hi.max() > 1 + 1e-4:
        raise SystemExit(f"{g['name']}: packed outside the unit square ({lo}, {hi})")
    uv = uv.clip(0, 1)
    # the unit square on the patch: Blender's v runs up, glTF's down
    u0, v0, u1, v1 = g['rect']
    side = min(u1 - u0, v1 - v0)
    gl = np.empty_like(uv)
    gl[:, 0] = u0 + uv[:, 0] * side
    gl[:, 1] = v0 + (1 - uv[:, 1]) * side
    out += gl.astype('<f4').tobytes()

    # what was made: islands, the share of the square drawn, texels a unit on a 2,048 map
    islands = len(mesh_utils.mesh_linked_uv_islands(me))
    t2 = uv.reshape(-1, 3, 2)
    a2 = 0.5 * np.abs((t2[:, 1, 0] - t2[:, 0, 0]) * (t2[:, 2, 1] - t2[:, 0, 1]) - (t2[:, 1, 1] - t2[:, 0, 1]) * (t2[:, 2, 0] - t2[:, 0, 0]))
    a3 = tri_area(pos, tri)
    drawn = float(a2.sum())
    report.append({
        'name': g['name'], 'tris': int(len(tri)), 'islands': islands, 'drawn': round(drawn, 4),
        'texels': round(math.sqrt(drawn * side * side / max(a3.sum(), 1e-12)) * 2048, 1),
    })
    print(f"{g['name']}: {len(tri)} faces, {islands} islands, {drawn:.1%} of its square, "
          f"{report[-1]['texels']} texels a unit on a 2,048 map")

with open(out_path, 'wb') as f:
    f.write(out)
with open(out_path + '.json', 'w') as f:
    json.dump(report, f, indent=1)
