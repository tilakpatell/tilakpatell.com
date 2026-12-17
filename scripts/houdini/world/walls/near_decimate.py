"""Blender: the mid version of a prepared piece, about 40,000 faces, uvs kept.

    blender -b --disable-autoexec --python decimate.py -- <prep.npz> <mid.npz> [faces]
"""
import sys

import bmesh
import bpy
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
src, out = args[0], args[1]
target = int(args[2]) if len(args) > 2 else 40000
z = np.load(src)
P, T, UV = z['P'], z['T'], z['UV']
# weld points split at uv seams so that the collapse sees one surface
q = np.round(P / 1e-6).astype(np.int64)
_, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
inv = inv.ravel()
me = bpy.data.meshes.new('m')
me.from_pydata(P[first].tolist(), [], inv[T].tolist())
uvl = me.uv_layers.new(name='uv')
loops_uv = UV[T].reshape(-1, 2)
uvl.data.foreach_set('uv', loops_uv.ravel().astype(np.float32))
ob = bpy.data.objects.new('m', me)
bpy.context.scene.collection.objects.link(ob)
if len(T) > target:
    mod = ob.modifiers.new('d', 'DECIMATE')
    mod.decimate_type = 'COLLAPSE'
    mod.ratio = target / len(T)
    mod.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    me2 = ob.evaluated_get(dg).to_mesh()
else:
    me2 = me
uvd = me2.uv_layers.active.data
keys, P2, UV2, T2 = {}, [], [], []
for poly in me2.polygons:
    tri = []
    for li in poly.loop_indices:
        vi = me2.loops[li].vertex_index
        uv = uvd[li].uv
        k = (vi, round(uv[0], 6), round(uv[1], 6))
        i = keys.get(k)
        if i is None:
            i = keys[k] = len(P2)
            P2.append(tuple(me2.vertices[vi].co)); UV2.append((uv[0], uv[1]))
        tri.append(i)
    T2.append(tri)
np.savez(out, P=np.array(P2), UV=np.array(UV2), T=np.array(T2, np.int64))
print('decimated', len(T), '->', len(T2))
