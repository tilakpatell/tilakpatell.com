"""A comet's nucleus, made in Houdini: a dark, lumpy, pitted body (two lobes
fused, as 67P/Churyumov-Gerasimenko's and 103P/Hartley 2's), its surface
broken by pits and terraces where ice has sublimated away, smooth dust ponds
in its lows, and a cliffed neck. Written as a PLY with per-point normals, and
a JSON of the points its jets rise from (the lit side's active pits).

    hython scripts/houdini/space/rings/comet_nucleus.py --seed 1 --out C:/houdini-space/rings/comet/nucleus-1

The shapes come from SOPs (a fused pair of spheres, a VDB smooth union, ray
cast pits from scattered points, noise for the rubble), not a shader's noise.
"""
import argparse
import json
import math
import os
import random
import struct

import hou

ap = argparse.ArgumentParser()
ap.add_argument('--seed', type=int, default=1)
ap.add_argument('--out', default='C:/houdini-space/rings/comet/nucleus-1')
ap.add_argument('--res', type=float, default=0.004, help='half the voxel size, of the nucleus\'s long radius')
ap.add_argument('--adapt', type=float, default=0.15, help='the VDB mesh\'s adaptivity: fewer faces where it is flat')
a = ap.parse_args()
rnd = random.Random(a.seed)
os.makedirs(os.path.dirname(a.out), exist_ok=True)

obj = hou.node('/obj')
geo = obj.createNode('geo', 'nucleus')

# two lobes, a big one and a smaller one fused at a neck
big = geo.createNode('sphere', 'big')
big.parmTuple('rad').set((1.0, 0.78, 0.72))
big.parm('type').set(2)  # polygon mesh
big.parm('freq').set(40)
small = geo.createNode('sphere', 'small')
small.parmTuple('rad').set((0.62, 0.55, 0.5))
small.parm('type').set(2)
small.parm('freq').set(32)
small.parmTuple('t').set((1.15, 0.12 * rnd.uniform(-1, 1), 0.08))
small.parmTuple('r').set((rnd.uniform(0, 40), rnd.uniform(0, 40), rnd.uniform(0, 40)))
merge = geo.createNode('merge')
merge.setInput(0, big)
merge.setInput(1, small)

# into a level set, the lobes joined with a smooth neck
vdb = geo.createNode('vdbfrompolygons')
vdb.setInput(0, merge)
vdb.parm('voxelsize').set(a.res * 2)
# a band wide enough for the rubble's noise to move the surface inside it (a narrow band cuts it to shreds)
vdb.parm('useworldspaceunits').set(1)
vdb.parm('exteriorband').set(0.3)
vdb.parm('fillinterior').set(1)
smooth = geo.createNode('vdbsmoothsdf')
smooth.setInput(0, vdb)
smooth.parm('iterations').set(4)

# rubble and terraces: a layered noise on the level set (big lumps, then smaller)
noise = geo.createNode('volumewrangle', 'rubble')
noise.setInput(0, smooth)
noise.parm('snippet').set(
    'vector p = @P * 1.3 + set(%f, %f, %f);\n'
    'float n = 0;\n'
    'float amp = 0.16;\n'
    'for (int i = 0; i < 5; i++) {\n'
    '  n += amp * (anoise(p) - 0.5);\n'
    '  p *= 2.13; amp *= 0.48;\n'
    '}\n'
    '// terraces: the surface steps where layers of ice went\n'
    'float t = n * 9.0;\n'
    'n = (floor(t) + smooth(0.0, 1.0, frac(t))) / 9.0;\n'
    '@surface -= n;\n' % (rnd.uniform(0, 99), rnd.uniform(0, 99), rnd.uniform(0, 99))
)
renorm = geo.createNode('vdbrenormalizesdf')
renorm.setInput(0, noise)
noise = renorm

# pits: spheres scattered over the surface carved out (a VDB subtraction), most small, a few wide
surf = geo.createNode('convertvdb', 'surf0')
surf.setInput(0, noise)
surf.parm('conversion').set(2)  # polygons
scat = geo.createNode('scatter')
scat.setInput(0, surf)
scat.parm('npts').set(140)
scat.parm('seed').set(a.seed)
size = geo.createNode('attribwrangle', 'pit_size')
size.setInput(0, scat)
size.parm('snippet').set('float u = rand(@ptnum * 7.31 + %d); @pscale = 0.03 + 0.22 * pow(u, 3.0);' % a.seed)
pits = geo.createNode('copytopoints')
ball = geo.createNode('sphere', 'pit')
ball.parm('type').set(2)
ball.parm('freq').set(10)
pits.setInput(0, ball)
pits.setInput(1, size)
pitvdb = geo.createNode('vdbfrompolygons', 'pitvdb')
pitvdb.setInput(0, pits)
pitvdb.parm('voxelsize').set(a.res * 2)
pitvdb.parm('fillinterior').set(1)
carve = geo.createNode('vdbcombine')
carve.setInput(0, noise)
carve.setInput(1, pitvdb)
carve.parm('operation').set('sdfdifference')
soft = geo.createNode('vdbsmoothsdf', 'soften')
soft.setInput(0, carve)
soft.parm('iterations').set(1)

mesh = geo.createNode('convertvdb', 'mesh')
mesh.setInput(0, soft)
mesh.parm('conversion').set(2)
mesh.parm('adaptivity').set(a.adapt)
tri = geo.createNode('divide', 'triangles')
tri.setInput(0, mesh)
nrm = geo.createNode('normal')
nrm.setInput(0, tri)
nrm.parm('type').set(0)  # points
nrm.setDisplayFlag(True)

g = nrm.geometry()
g.saveToFile(a.out + '.ply')
# and for the page: uint32 points, triangles; float32 x y z a point; int8 normals (×127) a point,
# padded to 4 bytes; uint32 three a triangle (cometBakes.js reads it)
P = g.pointFloatAttribValues('P')
N = g.pointFloatAttribValues('N')
tris = [v.point().number() for prim in g.prims() for v in prim.vertices()]
np_, nt = len(P) // 3, len(tris) // 3
pad = (4 - (np_ * 3) % 4) % 4
with open(a.out + '.mesh.bin', 'wb') as f:
    f.write(struct.pack('<2I', np_, nt))
    f.write(struct.pack('<%df' % len(P), *P))
    f.write(struct.pack('<%db' % len(N), *[max(-127, min(127, round(c * 127))) for c in N]) + b'\0' * pad)
    f.write(struct.pack('<%dI' % len(tris), *tris))
# the jets' roots: the widest pits, as directions out from the middle
roots = []
for p in size.geometry().points():
    s = p.attribValue('pscale')
    if s > 0.12:
        v = p.position()
        roots.append({'at': [round(v[0], 4), round(v[1], 4), round(v[2], 4)], 'r': round(s, 4)})
lo, hi = g.boundingBox().minvec(), g.boundingBox().maxvec()
meta = {'seed': a.seed, 'points': len(g.points()), 'prims': len(g.prims()), 'box': [list(lo), list(hi)], 'jets': roots}
with open(a.out + '.json', 'w') as f:
    json.dump(meta, f, indent=1)
hou.hipFile.save(a.out + '.hipnc')
print(json.dumps({k: meta[k] for k in ('points', 'prims', 'box')}))
