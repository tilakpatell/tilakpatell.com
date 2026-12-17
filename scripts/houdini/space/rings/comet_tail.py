"""A comet's dust tail, solved in Houdini: grains let go from the nucleus over
the last weeks, each pushed by the star's light as much as its size says (the
ratio of radiation pressure to gravity, beta: the smallest grains near 1, the
biggest near nought), flown under the star's gravity less that push until now.
Grains of one size lie on a syndyne, grains let go at one moment on a
synchrone; the tail is the broad curved fan between, and the outbursts' grains
lie along synchrones as its faint stripes (Finson and Probstein 1968).

    hython scripts/houdini/space/rings/comet_tail.py --seed 1 --out C:/houdini-space/rings/comet/tail-1

Writes <out>.bin (float32 per grain: x, y, z, weight, beta, age) and <out>.json:
x away from the star, y behind the comet's motion in its orbit's plane, z
square to both, all in AU with the nucleus at nought; weight the light the
grain stands for (its cross-section, its share of the dust let go then, over
how likely it was drawn); age days since it was let go. The game scales and
turns it to its own comet. And <out>.hipnc, the solve to open in Houdini.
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
ap.add_argument('--out', default='C:/houdini-space/rings/comet/tail-1')
ap.add_argument('--grains', type=int, default=400000)
ap.add_argument('--days', type=float, default=40.0, help='how far back grains are let go')
ap.add_argument('--q', type=float, default=0.7, help='perihelion, AU')
ap.add_argument('--e', type=float, default=0.995)
ap.add_argument('--nu', type=float, default=35.0, help='true anomaly now, degrees (past perihelion)')
ap.add_argument('--outbursts', type=int, default=7)
a = ap.parse_args()
rnd = random.Random(a.seed)
os.makedirs(os.path.dirname(a.out), exist_ok=True)

MU = 2.9591220828559115e-4  # the sun's GM, AU^3/day^2
KMS = 5.775e-4  # 1 km/s in AU/day

# the comet's own path, back from now (RK4, Python): its state every STEP days
p = a.q * (1 + a.e)
nu = math.radians(a.nu)
r = p / (1 + a.e * math.cos(nu))
pos = [r * math.cos(nu), r * math.sin(nu), 0.0]
vel = [math.sqrt(MU / p) * -math.sin(nu), math.sqrt(MU / p) * (a.e + math.cos(nu)), 0.0]


def acc(x):
    d = math.sqrt(x[0] ** 2 + x[1] ** 2 + x[2] ** 2)
    k = -MU / d ** 3
    return [k * x[0], k * x[1], k * x[2]]


def rk4(x, v, h):
    def f(x, v):
        return v, acc(x)
    k1x, k1v = f(x, v)
    k2x, k2v = f([x[i] + h / 2 * k1x[i] for i in range(3)], [v[i] + h / 2 * k1v[i] for i in range(3)])
    k3x, k3v = f([x[i] + h / 2 * k2x[i] for i in range(3)], [v[i] + h / 2 * k2v[i] for i in range(3)])
    k4x, k4v = f([x[i] + h * k3x[i] for i in range(3)], [v[i] + h * k3v[i] for i in range(3)])
    return ([x[i] + h / 6 * (k1x[i] + 2 * k2x[i] + 2 * k3x[i] + k4x[i]) for i in range(3)],
            [v[i] + h / 6 * (k1v[i] + 2 * k2v[i] + 2 * k3v[i] + k4v[i]) for i in range(3)])


STEP = 0.05
n = int(math.ceil(a.days / STEP)) + 2
path = []  # path[i]: the comet i·STEP days ago
x, v = pos[:], vel[:]
for i in range(n):
    path.append((x[:], v[:]))
    for _ in range(5):
        x, v = rk4(x, v, -STEP / 5)

# outbursts: moments the nucleus let go far more dust, each a stripe
# (age, width and gain: days of the steady dust let go at once; a few faint stripes, not bars)
bursts = [(rnd.uniform(1.5, a.days * 0.9), rnd.uniform(0.15, 0.5), rnd.uniform(0.3, 1.2)) for _ in range(a.outbursts)]

obj = hou.node('/obj')
geo = obj.createNode('geo', 'dust_tail')
grid = geo.createNode('grid')
side = int(math.ceil(math.sqrt(a.grains)))
grid.parm('rows').set(side)
grid.parm('cols').set(side)

solve = geo.createNode('attribwrangle', 'solve')
solve.setInput(0, grid)
# (the path and the outbursts handed to VEX as detail arrays)
flat_x = [c for s in path for c in s[0]]
flat_v = [c for s in path for c in s[1]]
solve.parm('snippet').set('''
float px[] = {%(px)s};
float pv[] = {%(pv)s};
float bt[] = {%(bt)s};
float bw[] = {%(bw)s};
float ba[] = {%(ba)s};
int id = @ptnum;
float u0 = rand(id * 1.731 + %(seed)d), u1 = rand(id * 2.917 + 17.3), u2 = rand(id * 4.113 + 31.1);
float u3 = rand(id * 5.371 + 47.9), u4 = rand(id * 6.257 + 59.3), u5 = rand(id * 7.919 + 71.7);
// size: beta log-uniform from 0.002 to 1; the light per log beta goes as beta^0.3 (a size
// distribution near n(s) ~ s^-3.7 with the cross-section s^2): the weight carries it
float lb = log(0.002) + u0 * (log(1.0) - log(0.002));
float beta = exp(lb);
float w = pow(beta, 0.3);
// when: most drawn young (age ~ u^2, so the head is fine-grained), the weight undoing the draw;
// a share from the outbursts, their own stripes
// (the steady dust is 1 over the whole span; an outburst lets go `gain` days of it at once.
// Each sample's weight is the dust it stands for over how likely its draw was)
float age;
if (u1 < 0.3) {
  int k = int(floor(u2 * %(nb)d));
  age = ba[k] + bw[k] * sqrt(-2 * log(max(u3, 1e-6))) * cos(6.2831853 * u4);
  age = clamp(age, 0.02, %(days)f);
  w *= bt[k] * %(nb)d / (0.3 * %(days)f);
} else {
  float t = u2;
  age = max(0.02, %(days)f * t * t);
  w *= 2 * t / 0.7;  // (drawn with density 1/(2 days t))
}
// the comet then: between path samples
float fi = age / %(step)f;
int i0 = int(floor(fi)); float k = fi - i0;
int i1 = min(i0 + 1, %(n)d - 1);
vector x = lerp(set(px[i0*3], px[i0*3+1], px[i0*3+2]), set(px[i1*3], px[i1*3+1], px[i1*3+2]), k);
vector v = lerp(set(pv[i0*3], pv[i0*3+1], pv[i0*3+2]), set(pv[i1*3], pv[i1*3+1], pv[i1*3+2]), k);
float rh = length(x);
// activity then, as 1/r^2 from the star
w *= pow(%(rnow)f / rh, 2.0);
// let go from the lit side: a cone round the way to the star, faster the smaller (v ~ sqrt(beta)/sqrt(r))
vector sun = -normalize(x);
float u6 = rand(id * 8.513 + 83.1), u7 = rand(id * 9.377 + 97.3);
vector d = sample_direction_cone(sun, radians(70.0), set(u6, u7));
float speed = 0.6 * %(kms)f * sqrt(beta) / sqrt(rh) * (0.5 + u5);
v += d * speed;
// flown under the star's gravity less the light's push: leapfrog, steps no longer than 0.1 day
float mu = %(mu)f * (1.0 - beta);
int steps = max(4, int(ceil(age / 0.1)));
float h = age / steps;
vector a = -mu * x / pow(length(x), 3.0);
for (int s = 0; s < steps; s++) {
  v += a * (h * 0.5);
  x += v * h;
  a = -mu * x / pow(length(x), 3.0);
  v += a * (h * 0.5);
}
@P = x;
f@weight = w;
f@beta = beta;
f@age = age;
''' % {
    'px': ','.join('%.9g' % c for c in flat_x), 'pv': ','.join('%.9g' % c for c in flat_v),
    'bt': ','.join('%.6g' % b[2] for b in bursts), 'bw': ','.join('%.6g' % b[1] for b in bursts),
    'ba': ','.join('%.6g' % b[0] for b in bursts), 'nb': len(bursts), 'seed': a.seed, 'days': a.days, 'step': STEP, 'n': n, 'rnow': r, 'kms': KMS, 'mu': MU,
})
solve.setDisplayFlag(True)

g = solve.geometry()
# into the comet's frame now: x away from the star, y behind its motion, z square to both
X = [pos[i] / r for i in range(3)]
vv = vel[:]
dot = sum(vv[i] * X[i] for i in range(3))
T = [-(vv[i] - dot * X[i]) for i in range(3)]
tl = math.sqrt(sum(c * c for c in T))
Y = [c / tl for c in T]
Z = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]]
P = g.pointFloatAttribValues('P')
W = g.pointFloatAttribValues('weight')
B = g.pointFloatAttribValues('beta')
A = g.pointFloatAttribValues('age')
count = len(W)
buf = bytearray(count * 24)
reach = []
for j in range(count):
    d = [P[j * 3] - pos[0], P[j * 3 + 1] - pos[1], P[j * 3 + 2] - pos[2]]
    fx = d[0] * X[0] + d[1] * X[1] + d[2] * X[2]
    fy = d[0] * Y[0] + d[1] * Y[1] + d[2] * Y[2]
    fz = d[0] * Z[0] + d[1] * Z[1] + d[2] * Z[2]
    struct.pack_into('<6f', buf, j * 24, fx, fy, fz, W[j], B[j], A[j])
    reach.append((math.sqrt(fx * fx + fy * fy + fz * fz), W[j]))
with open(a.out + '.bin', 'wb') as f:
    f.write(buf)
# (how far the tail's light reaches: the distance holding 95% of it)
reach.sort()
tot = sum(w for _, w in reach)
acc_w, r95 = 0.0, 0.0
for dist, w in reach:
    acc_w += w
    if acc_w >= 0.95 * tot:
        r95 = dist
        break
meta = {
    'seed': a.seed, 'grains': count, 'days': a.days, 'q': a.q, 'e': a.e, 'nu': a.nu, 'r': r,
    'reach95': r95, 'bursts': [{'age': b[0], 'width': b[1], 'gain': b[2]} for b in bursts],
    'layout': 'float32 x, y, z, weight, beta, age per grain; AU; x from the star, y behind the motion',
}
with open(a.out + '.json', 'w') as f:
    json.dump(meta, f, indent=1)
hou.hipFile.save(a.out + '.hipnc')
print(json.dumps({k: meta[k] for k in ('grains', 'r', 'reach95')}))
