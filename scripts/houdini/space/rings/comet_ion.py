"""A comet's gas (ion) tail, its shape made in Houdini: ions picked up by the
star's wind are swept straight away from the star along its magnetic field,
which drapes round the coma and folds in behind it. So the tail is streamers
that start wide round the head, fold onto the axis within its first tenth,
and run on as a narrow braided bundle, wandering more the further they go
(the wind's turbulence). The knots that run down it and the kinks that whip
across it are the shader's, moving along these streamers in time.

    hython scripts/houdini/space/rings/comet_ion.py --seed 1 --out C:/houdini-space/rings/comet/ion-1

Writes <out>.bin (float32 per point: x, y, z, s, weight) and <out>.json: x away
from the star, the tail's length 1; s how far down the tail (0 … 1), weight
the light the point stands for. And <out>.hipnc.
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
ap.add_argument('--out', default='C:/houdini-space/rings/comet/ion-1')
ap.add_argument('--streamers', type=int, default=72)
ap.add_argument('--points', type=int, default=2400, help='points a streamer')
ap.add_argument('--fold', type=float, default=0.06, help='how far down (of the length) the streamers fold onto the axis')
ap.add_argument('--width', type=float, default=0.012, help='the bundle\'s radius once folded, of the length')
a = ap.parse_args()
rnd = random.Random(a.seed)
os.makedirs(os.path.dirname(a.out), exist_ok=True)

obj = hou.node('/obj')
geo = obj.createNode('geo', 'ion_tail')
# a line a streamer: points from the head (0) down the tail (1), spaced closer near the head
lines = geo.createNode('attribwrangle', 'streamers')
lines.parm('class').set(0)  # detail: runs once
lines.parm('snippet').set('''
int m = %(m)d, n = %(n)d;
for (int j = 0; j < m; j++) {
  float ang = 6.2831853 * (j + 0.5 * rand(j * 3.1 + %(seed)d)) / m;
  // (each starts on the coma's ionopause, sunward of the head or beside it, a few wider)
  float r0 = 0.02 * (0.7 + 0.6 * rand(j * 5.7 + %(seed)d));
  float x0 = -0.008 * rand(j * 7.3 + %(seed)d);
  int prim = addprim(0, "polyline");
  for (int i = 0; i < n; i++) {
    float s = pow(float(i) / (n - 1), 1.6);
    int p = addpoint(0, set(x0 + s, 0, 0));
    setpointattrib(0, "s", p, s);
    setpointattrib(0, "ang", p, ang);
    setpointattrib(0, "r0", p, r0);
    setpointattrib(0, "id", p, j);
    addvertex(0, prim, p);
  }
}
''' % {'m': a.streamers, 'n': a.points, 'seed': a.seed})

shape = geo.createNode('attribwrangle', 'fold_and_braid')
shape.setInput(0, lines)
shape.parm('snippet').set('''
float s = f@s;
// folding onto the axis: wide round the head, the bundle's width once folded
float fold = exp(-s / %(fold)f);
float r = f@r0 * fold + %(width)f * (1 - fold) * (0.6 + 0.4 * rand(i@id * 1.7));
// braided: each streamer turns slowly round the axis, the bundle wandering more down the tail
float turn = f@ang + 1.4 * s * (rand(i@id * 9.1) - 0.5);
vector off = set(0, r * cos(turn), r * sin(turn));
vector q = set(s * 6.0, i@id * 0.37, %(seed)d * 1.3);
vector wander = curlnoise(q) * (0.004 + 0.03 * s * s);
// (the whole bundle wandering together too, more than any one streamer)
vector all = curlnoise(set(s * 2.2, 0, %(seed)d * 2.9)) * 0.02 * s;
@P += off + set(0, wander.y + all.y, wander.z + all.z);
// its light: the wind's ions are densest near the head, thinning down the tail; a few streamers brighter
f@weight = (0.4 + 1.2 * rand(i@id * 4.3 + %(seed)d)) * exp(-1.8 * s) * (1 - exp(-s / 0.01));
''' % {'fold': a.fold, 'width': a.width, 'seed': a.seed})
shape.setDisplayFlag(True)

g = shape.geometry()
P = g.pointFloatAttribValues('P')
S = g.pointFloatAttribValues('s')
W = g.pointFloatAttribValues('weight')
n = len(S)
tot = sum(W) or 1.0
buf = bytearray(n * 20)
for j in range(n):
    struct.pack_into('<5f', buf, j * 20, P[j * 3], P[j * 3 + 1], P[j * 3 + 2], S[j], W[j] / tot)
with open(a.out + '.bin', 'wb') as f:
    f.write(buf)
meta = {'seed': a.seed, 'points': n, 'streamers': a.streamers, 'fold': a.fold, 'width': a.width,
        'layout': 'float32 x, y, z, s, weight per point; the tail\'s length 1, x from the star'}
with open(a.out + '.json', 'w') as f:
    json.dump(meta, f, indent=1)
hou.hipFile.save(a.out + '.hipnc')
print(json.dumps({'points': n}))
