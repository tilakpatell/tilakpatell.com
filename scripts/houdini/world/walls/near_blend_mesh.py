"""Blender, data only (run with --disable-autoexec): the scan's mesh as it is in
the author's own .blend, in the glTF frame (y up), to an .npz with P, N, UV, T.

    blender -b --disable-autoexec <scan.blend> --python blend_mesh.py -- <out.npz>
"""
import sys

import bmesh
import bpy
import numpy as np

out = sys.argv[sys.argv.index('--') + 1]
obs = [o for o in bpy.data.objects if o.type == 'MESH']
assert len(obs) == 1, [o.name for o in obs]
o = obs[0]
bm = bmesh.new()
bm.from_mesh(o.data)
bm.transform(o.matrix_world)
bmesh.ops.triangulate(bm, faces=bm.faces[:])
uvl = bm.loops.layers.uv.active
keys, T = {}, []
P, N, UV = [], [], []
for f in bm.faces:
    tri = []
    for l in f.loops:
        uv = l[uvl].uv
        k = (l.vert.index, round(uv.x, 7), round(uv.y, 7))
        i = keys.get(k)
        if i is None:
            i = keys[k] = len(P)
            c = l.vert.co
            n = l.vert.normal
            # Blender z-up to glTF y-up: (x, y, z) -> (x, z, -y)
            P.append((c.x, c.z, -c.y)); N.append((n.x, n.z, -n.y)); UV.append((uv.x, uv.y))
        tri.append(i)
    T.append(tri)
np.savez(out, P=np.array(P), N=np.array(N), UV=np.array(UV), T=np.array(T, np.int64))
print('wrote', out, len(P), len(T))
