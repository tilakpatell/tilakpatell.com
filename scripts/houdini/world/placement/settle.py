"""Settle stones with a rigid-body solve (hython, Bullet).

The stones come in where pack.py laid them, a few centimetres up, each turned
as it arrived. Bullet drops them on the ground and on each other until they
sleep: they lean, wedge and leave gaps the way a pile does. What comes out is
each stone's whole transform, and how far its lowest point is from the
ground under it (a stone on the ground is sunk later, one on other stones is
not).

    hython settle.py IN.npz PROTOS_DIR OUT.npz [--frames 72 --substeps 10]

IN.npz holds, in Houdini's frame (x east, y up, z = -north) less `origin`
(a point in that frame) so the solve stays near zero:
  P (n, 3)      the bottom centre of each stone
  orient (n, 4) quaternion (x, y, z, w)
  scale (n,)    uniform
  proto (n,)    index into PROTOS_DIR/protos.json
  ground_H (r, c), ground_x0, ground_z0, ground_cell: the land under them,
                rows south first as Tile stores them, x0 and z0 in the
                region's frame (east, north)
  origin (3,)
  params: JSON string of the recipe's `settle` block

OUT.npz: M (n, 4, 4), each stone's transform (row vectors, Houdini's
convention: p' = p M), still less `origin`; low (n,), the lowest point's
height; ok (n,).
"""
import json
import os
import sys
import time

import hou
import numpy as np


def ground_mesh(geo, H, x0, z0, cell, origin):
    """The land as a triangle mesh, in the local Houdini frame."""
    r, c = H.shape
    xs = x0 + np.arange(c) * cell - origin[0]
    zs = z0 + np.arange(r) * cell
    X, Z = np.meshgrid(xs, zs)
    pts = np.stack([X, H - origin[1], -(Z) - origin[2]], -1).reshape(-1, 3).astype(np.float64)
    geo.createPoints([tuple(p) for p in pts])
    idx = np.arange(r * c).reshape(r, c)
    a = idx[:-1, :-1].ravel(); b = idx[:-1, 1:].ravel(); d = idx[1:, :-1].ravel(); e = idx[1:, 1:].ravel()
    polys = np.concatenate([np.stack([a, d, b], -1), np.stack([b, d, e], -1)])
    geo.createPolygons([tuple(int(i) for i in t) for t in polys])


def main():
    src, protos_dir, out = sys.argv[1:4]
    D = np.load(src, allow_pickle=False)
    prm = json.loads(str(D['params']))
    frames = int(prm.get('frames', 72))
    n = D['P'].shape[0]
    t0 = time.time()

    obj = hou.node('/obj')
    g = obj.createNode('geo', 'settle')

    # the prototypes' proxies
    proxy = g.createNode('file', 'proxy')
    proxy.parm('file').set(os.path.join(protos_dir, 'proxy.bgeo.sc').replace('\\', '/'))

    # the stones as points: copy the proxies onto them, packed
    pts = g.createNode('python', 'stones')
    hou.session.settle_in = dict(P=D['P'], orient=D['orient'], scale=D['scale'], proto=D['proto'])
    pts.parm('python').set('''
import hou, numpy as np
d = hou.session.settle_in
geo = hou.pwd().geometry()
geo.addAttrib(hou.attribType.Point, 'orient', (0.0, 0.0, 0.0, 1.0))
geo.addAttrib(hou.attribType.Point, 'pscale', 1.0)
geo.addAttrib(hou.attribType.Point, 'name', '')
geo.createPoints([tuple(map(float, p)) for p in d['P']])
geo.setPointFloatAttribValues('orient', d['orient'].astype(np.float64).ravel().tolist())
geo.setPointFloatAttribValues('pscale', d['scale'].astype(np.float64).tolist())
geo.setPointStringAttribValues('name', ['p%d' % int(k) for k in d['proto']])
''')
    copy = g.createNode('copytopoints::2.0', 'copy')
    copy.setInput(0, proxy)
    copy.setInput(1, pts)
    copy.parm('pack').set(1)
    copy.parm('pivot').set(0)              # the packed pivot at the model's origin
    copy.parm('useidattrib').set(1)        # each point takes the piece named by its `name`
    copy.parm('idattrib').set('name')
    copy.parm('targetattribs').set(0)
    name = g.createNode('attribwrangle', 'name')
    name.setInput(0, copy)
    name.parm('class').set(1)  # primitives, one a point, in the points' order
    name.parm('snippet').set('s@name = sprintf("s%d", @primnum);')

    # the land
    land = g.createNode('python', 'land')
    hou.session.settle_ground = dict(H=D['ground_H'], x0=float(D['ground_x0']), z0=float(D['ground_z0']),
                                     cell=float(D['ground_cell']), origin=D['origin'])
    land.parm('python').set('''
import hou, sys
sys.path.insert(0, %r)
from settle import ground_mesh
d = hou.session.settle_ground
ground_mesh(hou.pwd().geometry(), d['H'], d['x0'], d['z0'], d['cell'], d['origin'])
''' % os.path.dirname(os.path.abspath(__file__)).replace('\\', '/'))

    solver = g.createNode('rbdbulletsolver', 'solve')
    solver.setInput(0, name)
    solver.setInput(3, land)
    solver.parm('substeps').set(int(prm.get('substeps', 10)))
    solver.parm('density').set(float(prm.get('densityKgM3', 2300)))
    solver.parm('friction').set(float(prm.get('friction', 0.8)))
    solver.parm('bounce').set(float(prm.get('bounce', 0.05)))
    solver.parm('margin').set(float(prm.get('marginM', 0.005)))
    solver.parm('collision_bullet_georep').set('concave')
    solver.parm('collision_friction').set(float(prm.get('friction', 0.8)))
    solver.parm('collision_bounce').set(float(prm.get('bounce', 0.05)))
    solver.parm('collision_margin').set(float(prm.get('marginM', 0.005)))
    solver.parm('sleepingtime').set(float(prm.get('sleepS', 0.5)))

    print('setup', round(time.time() - t0, 1), 's;', n, 'stones', flush=True)
    for f in range(1, frames + 1):
        hou.setFrame(f)
        solver.geometry()
        if f % 12 == 0:
            print('frame', f, round(time.time() - t0, 1), 's', flush=True)
    geo = solver.geometry()
    M = np.zeros((n, 4, 4), np.float64)
    low = np.full(n, np.nan)
    ok = np.zeros(n, bool)
    sid = geo.findPrimAttrib('name')
    for prim in geo.prims():
        s = int(prim.attribValue('name')[1:])
        m = prim.fullTransform()
        M[s] = np.array(m.asTuple()).reshape(4, 4)
        low[s] = prim.boundingBox().minvec()[1]
        ok[s] = True
    np.savez(out, M=M, low=low, ok=ok)
    print('done', round(time.time() - t0, 1), 's;', int(ok.sum()), 'of', n, flush=True)


if __name__ == '__main__':
    main()
