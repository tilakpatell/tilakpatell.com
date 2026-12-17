"""Tatooine's land before erosion: the rock, the canyons cut in it, and the
plains round it, at any window and any cell.

    python layout.py --out DIR [--n 8193]                         the region, 24 576 m
    python layout.py --out DIR --window X0,Z0,SIZE --cell 1       a tile of the same land

Plain Python (numpy, numba, scipy); erode.py takes it into Houdini.

How the Jundland is made, the way the plateaus round Tamerza and Mides were:
  * one column of beds (COLUMN), hard cliff formers over soft slope formers,
    dips gently under the whole plateau;
  * a landscape evolution model (stream power, Braun and Willett's implicit
    scheme, 24 m) lets rivers cut back from the plain, so the canyons branch,
    join and narrow upstream as rivers do; their lines are smoothed and swung;
  * every wall is a distance: a point stands as high as the column lets a
    slope climb in the run from the nearest canyon floor or the open plain.
    The run through a hard bed is short (a cliff), through a soft one long (a
    slope at repose), so ledges, benches and the caprock's brink line up from
    wall to wall, and an outlier too narrow to reach the cap ends as a
    pyramid or a fin, not a small mesa.
"""
import argparse
import heapq
import json
import math
import os
import sys
import time

import numpy as np
from numba import njit, prange
from scipy.ndimage import gaussian_filter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from terrain_lib import bilinear_at, smoothstep

SIZE = 24576.0
HALF = SIZE / 2
SEED = 1977
LEM = 1025                       # the evolution model's grid: 24 m
CHOTT = dict(cx=5200.0, cz=-6400.0, rx=4300.0, rz=2600.0, rot=25.0)
PAD = dict(cx=-1600.0, cz=2600.0, r=650.0, blend=350.0)         # Mos Eisley
PIT = dict(cx=3000.0, cz=-3600.0, r=14.0, depth=7.5)            # the homestead

# the beds, from under the plain up: (thickness m, slope the bed stands at, hardness, name)
COLUMN = (
    (130, 31, 0.15, 'lower shale'),
    (30, 33, 0.18, 'grey marl'), (7, 74, 0.75, 'lower ledge'),
    (24, 34, 0.2, 'banded marl'), (14, 79, 0.85, 'middle cliff'), (3, 22, 0.3, 'parting'), (5, 72, 0.7, 'upper ledge'),
    (33, 34, 0.15, 'gypsum marl'), (4, 66, 0.6, 'thin ledge'), (16, 38, 0.25, 'sandy marl'),
    (48, 82, 0.95, 'caprock'),
    (26, 29, 0.2, 'red shale'), (8, 73, 0.75, 'red ledge'), (27, 33, 0.18, 'red marl'),
    (40, 81, 0.95, 'upper caprock'),
)
BASE = -70.0
CAP1 = BASE + sum(b[0] for b in COLUMN[:11])
CAP2 = BASE + sum(b[0] for b in COLUMN)
ESPLANADE = 240.0                # how far the upper tier stands back from the lower one's brink, on average


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)


# ------------------------------------------------------------------ noise
@njit(inline='always')
def _grad(ix, iz, seed, fx, fz):
    h = (np.uint32(ix) * np.uint32(374761393) + np.uint32(iz) * np.uint32(668265263) + np.uint32(seed) * np.uint32(1442695041))
    h = np.uint32(h ^ (h >> np.uint32(13))) * np.uint32(1274126177)
    h = np.uint32(h ^ (h >> np.uint32(16)))
    a = (h & np.uint32(1023)) * (2 * math.pi / 1024)
    return math.cos(a) * fx + math.sin(a) * fz


@njit(inline='always')
def _perlin(x, z, seed):
    x0, z0 = math.floor(x), math.floor(z)
    fx, fz = x - x0, z - z0
    i, j = np.int64(x0), np.int64(z0)
    u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
    v = fz * fz * fz * (fz * (fz * 6 - 15) + 10)
    a = _grad(i, j, seed, fx, fz)
    b = _grad(i + 1, j, seed, fx - 1, fz)
    c = _grad(i, j + 1, seed, fx, fz - 1)
    d = _grad(i + 1, j + 1, seed, fx - 1, fz - 1)
    p, q = a + u * (b - a), c + u * (d - c)
    return (p + v * (q - p)) * 1.414


@njit(inline='always')
def _fbm(x, z, scale, octaves, seed, kind, gain):
    total, amp, norm, f = 0.0, 1.0, 0.0, 1.0 / scale
    for o in range(octaves):
        a = 0.6 + 1.13 * o
        c, s = math.cos(a), math.sin(a)
        n = _perlin((x * c - z * s) * f + 17.3 * o, (x * s + z * c) * f - 31.7 * o, seed + 101 * o)
        if kind == 1:
            n = (1 - abs(n)) ** 2
        elif kind == 2:
            n = abs(n)
        total += amp * n
        norm += amp
        amp *= gain
        f *= 2.03
    return total / norm


@njit(parallel=True, cache=True)
def _field(X, Z, scale, octaves, seed, kind, gain):
    out = np.empty(X.shape, np.float32)
    for j in prange(X.shape[0]):
        for i in range(X.shape[1]):
            out[j, i] = _fbm(X[j, i], Z[j, i], scale, octaves, seed, kind, gain)
    return out


def fbm(X, Z, scale, octaves, seed, kind='plain', gain=0.5):
    """Noise `scale` metres across at world metres. ridged and billow run 0..1, plain about -1..1."""
    X, Z = np.atleast_2d(X), np.atleast_2d(Z)
    return _field(X, Z, float(scale), octaves, seed, {'plain': 0, 'ridged': 1, 'billow': 2}[kind], gain)


# -------------------------------------------------------------- the column
def column():
    """z → the run a wall needs to climb to it, W(z), both tables; and each bed."""
    beds, z = [], BASE
    for t, slope, hard, name in COLUMN:
        beds.append((z, z + t, slope, hard, name))
        z += t
    e = np.arange(BASE, CAP2 + 60.0, 0.25)
    cot = np.full(e.size, 1 / math.tan(math.radians(1.2)))             # above the top bed: the plateau's own gentle rise
    hard = np.full(e.size, 0.3)
    for b0, b1, slope, k, _ in beds:
        m = (e >= b0) & (e < b1)
        # a bed's slope eases toward its foot, as debris gathers there
        u = (e[m] - b0) / (b1 - b0)
        cot[m] = 1 / math.tan(math.radians(slope)) * (1 if k > 0.5 else 1.25 - 0.5 * u)
        hard[m] = k
    W = np.concatenate([[0], np.cumsum(cot[:-1] * 0.25)])
    # the esplanade: the lower caprock's top, stripped bare, before the next slope starts
    at = np.searchsorted(e, CAP1)
    W[at:] += ESPLANADE * np.clip((e[at:] - CAP1) / 2.0, 0, 1)
    return e, W, hard, beds


# ----------------------------------------------------------- the provinces
def provinces(X, Z, seed=SEED):
    """What stands where, from noise alone: the same at any cell."""
    c, s = math.cos(math.radians(CHOTT['rot'])), math.sin(math.radians(CHOTT['rot']))
    dx, dz = X - CHOTT['cx'], Z - CHOTT['cz']
    q = np.hypot((dx * c + dz * s) / CHOTT['rx'], (-dx * s + dz * c) / CHOTT['rz'])
    # the pan's shore: bays and spits, finer toward the water's old edge
    q = q + 0.20 * fbm(X, Z, 2600, 3, seed + 3) + 0.06 * fbm(X, Z, 620, 3, seed + 43) + 0.018 * fbm(X, Z, 150, 3, seed + 44)

    B = 60 + 0.0035 * (X + Z) + 9 * fbm(X, Z, 4200, 3, seed + 1) + 2.2 * fbm(X, Z, 900, 3, seed + 2) + 0.5 * fbm(X, Z, 210, 3, seed + 45)
    basin = 1 - smoothstep(1.15, 2.6, q)
    B = B * (1 - basin) + (17 * smoothstep(0.97, 2.0, q) + 1.1 * fbm(X, Z, 500, 3, seed + 4) * smoothstep(1.0, 1.35, q)) * basin

    # the sand sea's edge: tongues of sand running in with the wind
    d = (-X * 0.85 - Z * 0.5) - 3500 + 1500 * fbm(X, Z, 6000, 3, seed + 5) + 260 * fbm(X * 0.94 + Z * 0.34, (Z * 0.94 - X * 0.34) * 4, 2600, 3, seed + 46)
    erg = smoothstep(0, 2600, d)
    B = B * (1 - erg) + (30 + 9 * fbm(X, Z, 5000, 3, seed + 6)) * erg

    bq = np.hypot(X + 5200, Z - 6400) / 3800 + 0.45 * fbm(X, Z, 1800, 3, seed + 7) + 0.15 * fbm(X, Z, 600, 3, seed + 20)
    bad = (1 - smoothstep(0.62, 0.95, bq)) * (1 - erg)

    sraw = X * 0.72 + Z * 0.69 - 4600
    front = sraw + 1900 * fbm(X, Z, 5200, 3, seed + 10) + 620 * fbm(X, Z, 1500, 3, seed + 11) + 150 * fbm(X, Z, 420, 3, seed + 12)
    keep = smoothstep(1.15, 1.6, q) * (1 - erg) * (1 - bad)
    # outliers: what the retreating front left standing, close and many near it, few and far beyond
    near = smoothstep(-4600, -150, front)
    blob = fbm(X, Z, 1500, 3, seed + 13) + 0.3 * fbm(X, Z, 420, 3, seed + 14)
    away = smoothstep(0, 400, np.hypot(X - PAD['cx'], Z - PAD['cz']) - PAD['r'] - 500) * smoothstep(0, 400, np.hypot(X - PIT['cx'], Z - PIT['cz']) - 900)
    block = (front > 0) | (blob * keep * away > 0.52 - 0.34 * near)
    block &= keep * away > 0.5
    tilt = -0.0013 * sraw + 10 * fbm(X, Z, 7000, 2, seed + 17)           # the beds' dip: bed elevation = height + tilt
    return dict(B=B.astype(np.float32), q=q, basin=basin, erg=erg, bad=bad, front=front, block=block, tilt=tilt.astype(np.float32), sraw=sraw)


# ------------------------------------------------- the rivers cutting back
@njit(cache=True)
def _flood(h, fixed, eps):
    """Priority flood from the fixed cells and the edge: every cell drains. Returns the raised surface and the visiting order."""
    n0, n1 = h.shape
    out = h.astype(np.float64).copy()
    seen = np.zeros(h.shape, np.bool_)
    heap = [(0.0, np.int64(0))]
    heap.pop()
    for j in range(n0):
        for i in range(n1):
            if fixed[j, i] or j == 0 or i == 0 or j == n0 - 1 or i == n1 - 1:
                heapq.heappush(heap, (out[j, i], np.int64(j * n1 + i)))
                seen[j, i] = True
    order = np.empty(n0 * n1, np.int64)
    k = 0
    while heap:
        z, p = heapq.heappop(heap)
        order[k] = p
        k += 1
        j, i = p // n1, p % n1
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                a, b = j + dj, i + di
                if 0 <= a < n0 and 0 <= b < n1 and not seen[a, b]:
                    seen[a, b] = True
                    if out[a, b] <= z:
                        out[a, b] = z + eps
                    heapq.heappush(heap, (out[a, b], np.int64(a * n1 + b)))
    return out, order


@njit(cache=True)
def _receivers(h, jitter, cell):
    """Each cell's steepest way down. The jitter (0.6 to 1.4 a neighbour) breaks the grid's eight directions."""
    n0, n1 = h.shape
    rec = np.empty(n0 * n1, np.int64)
    dist = np.empty(n0 * n1, np.float32)
    for j in range(n0):
        for i in range(n1):
            p = j * n1 + i
            best, at, d = 0.0, p, cell
            k = 0
            for dj in (-1, 0, 1):
                for di in (-1, 0, 1):
                    if dj == 0 and di == 0:
                        continue
                    a, b = j + dj, i + di
                    if 0 <= a < n0 and 0 <= b < n1:
                        L = cell * math.sqrt(dj * dj + di * di)
                        s = (h[j, i] - h[a, b]) / L * jitter[j, i, k]
                        if s > best:
                            best, at, d = s, a * n1 + b, L
                    k += 1
            rec[p], dist[p] = at, d
    return rec, dist


@njit(cache=True)
def _cut(h, fixed, rec, dist, order, kdt, m, cell):
    """One implicit stream-power step: drained area down the tree, then heights up it. kdt is a cell's erodability times the step."""
    area = np.ones(h.size, np.float64)
    for k in range(order.size - 1, -1, -1):
        p = order[k]
        if rec[p] != p:
            area[rec[p]] += area[p]
    z = h.ravel()
    fx = fixed.ravel()
    kf = kdt.ravel()
    for k in range(order.size):
        p = order[k]
        r = rec[p]
        if r == p or fx[p]:
            continue
        f = kf[p] * (area[p] * cell * cell) ** m / dist[p]
        new = (z[p] + f * z[r]) / (1 + f)
        if new < z[p]:
            z[p] = new
    return area


def evolve(h, fixed, erod, cell, steps, dt, seed, m=0.45, uplift=0.0, talus=None, diffuse=0.0):
    """Run the model: returns the surface, the receivers and the drained area (cells) of the last step."""
    rng = np.random.default_rng(seed)
    h = h.astype(np.float64).copy()
    jitter = rng.uniform(0.6, 1.4, h.shape + (9,)).astype(np.float32)
    for k in range(steps):
        if uplift:
            h[~fixed] += uplift * dt
        f, order = _flood(h, fixed, 1e-4)
        rec, dist = _receivers(f, jitter, cell)
        area = _cut(h, fixed, rec, dist, order, erod * dt, m, cell)
        if diffuse:
            lap = (np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1) - 4 * h)
            h = np.where(fixed, h, h + diffuse * lap)
        if talus:
            h = _repose(h, fixed, talus * cell, 4)
    return h, f, rec, area


@njit(parallel=True, cache=True)
def _repose(h, fixed, step, rounds):
    """Nothing stands steeper than `step` a cell: the excess slides to its low neighbours."""
    n0, n1 = h.shape
    for _ in range(rounds):
        g = h.copy()
        for j in prange(1, n0 - 1):
            for i in range(1, n1 - 1):
                d = 0.0
                for dj, di, L in ((0, 1, 1.0), (0, -1, 1.0), (1, 0, 1.0), (-1, 0, 1.0), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414), (-1, -1, 1.414)):
                    s = h[j + dj, i + di] - h[j, i]
                    if s > step * L:
                        d += (s - step * L) * 0.1
                    elif s < -step * L:
                        d += (s + step * L) * 0.1
                if not fixed[j, i]:
                    g[j, i] += d
        h = g
    return h


KBASE, STEPS = 0.045, 36         # how fast the rivers cut back, a step, and for how long
HEAD_KM2 = 0.35                  # the land a river needs above it to be one


def network(seed=SEED):
    """The canyons' lines: nodes (x, z, bed height, drained km², downstream node)."""
    t0 = time.time()
    cell = SIZE / (LEM - 1)
    ax = np.arange(LEM) * cell - HALF
    X, Z = np.meshgrid(ax, ax)
    P = provinces(X, Z, seed)
    plain = ~P['block']
    # the block before the rivers: its top tilts to the front, a little uneven
    top = CAP1 + 22 + 0.010 * np.maximum(P['front'], 0) + 9 * fbm(X, Z, 1700, 4, seed + 60) - P['tilt']
    h = np.where(plain, P['B'], np.maximum(top, P['B'] + 1))
    erod = 10 ** (0.35 * fbm(X, Z, 2400, 3, seed + 61))                  # rock is not even: some rivers cut faster
    h, filled, rec, area = evolve(h, plain, KBASE * erod, cell, STEPS, 1.0, seed + 62, m=0.5, diffuse=0.03)
    area_km2 = area * cell * cell / 1e6
    ids = np.flatnonzero((area_km2 > HEAD_KM2) & ~plain.ravel())
    where = np.full(h.size, -1, np.int64)
    where[ids] = np.arange(ids.size)
    down = where[rec[ids]]
    outlet = down < 0
    x, z = X.ravel()[ids].copy(), Z.ravel()[ids].copy()
    zb, a = h.ravel()[ids].copy(), area_km2[ids]
    # the outlets take the plain's own height at the cell they run onto
    zb[outlet] = P['B'].ravel()[rec[ids[outlet]]]
    # smooth the tree: a node drawn toward the node below it and its largest branch above
    up = np.full(ids.size, -1, np.int64)
    for k in np.argsort(a):
        if down[k] >= 0:
            up[down[k]] = k
    fix = outlet | (up < 0)
    dn = np.where(down < 0, np.arange(ids.size), down)
    u = np.where(up < 0, np.arange(ids.size), up)
    for _ in range(26):
        x, z = (np.where(fix, v, 0.5 * v + 0.25 * (v[dn] + v[u])) for v in (x, z))
    for _ in range(12):
        zb = np.where(outlet, zb, 0.5 * zb + 0.25 * (zb[dn] + zb[u]))
    # incised bends: the whole tree swung by one smooth field, so joins stay joined
    inside = smoothstep(0, 500, P['front'].ravel()[ids])
    x1, z1 = x.copy(), z.copy()
    for scale, amp, sd in ((1500, 170, 70), (620, 75, 72), (260, 22, 74)):
        x1 += inside * amp * fbm(x, z, scale, 2, seed + sd)[0]
        z1 += inside * amp * fbm(x, z, scale, 2, seed + sd + 1)[0]
    # never uphill going down
    for k in np.argsort(-a):
        if down[k] >= 0:
            zb[k] = max(zb[k], zb[down[k]] + 0.05)
    log(f"rivers at {LEM}² in {time.time() - t0:.1f}s: {ids.size} nodes, {int(outlet.sum())} mouths, longest drains {a.max():.1f} km²")
    return dict(x=x1, z=z1, b=zb, a=a, down=down, lem=h, plain=plain, X=X, Z=Z)


# ------------------------------------------------- distance from the floors
@njit(cache=True)
def _seed_lines(x, z, b, a, down, wseed, whalf, x0, z0, cell, S, SX, SZ, SB, SW):
    """Draw each river into the grid: a cell keeps the source that stands lowest for it."""
    n0, n1 = S.shape
    for k in range(x.size):
        d = down[k]
        if d < 0:
            d = k
        L = math.hypot(x[d] - x[k], z[d] - z[k])
        m = max(1, int(L / (cell * 0.7)))
        for t in range(m + 1):
            f = t / m
            px, pz = x[k] + (x[d] - x[k]) * f, z[k] + (z[d] - z[k]) * f
            i, j = int(round((px - x0) / cell)), int(round((pz - z0) / cell))
            if 0 <= i < n1 and 0 <= j < n0:
                w = whalf[k] + (whalf[d] - whalf[k]) * f
                s = wseed[k] + (wseed[d] - wseed[k]) * f - w
                if s < S[j, i]:
                    S[j, i], SX[j, i], SZ[j, i] = s, px, pz
                    SB[j, i], SW[j, i] = b[k] + (b[d] - b[k]) * f, w


@njit(parallel=True, cache=True)
def _relax(S, SX, SZ, SB, SW, U, x0, z0, cell, step):
    """One jump-flood pass: each cell tries the sources of the eight cells `step` away."""
    n0, n1 = S.shape
    nS, nX, nZ, nB, nW = S.copy(), SX.copy(), SZ.copy(), SB.copy(), SW.copy()
    nU = U.copy()
    for j_ in prange(n0):
        j = np.int64(j_)
        pz = z0 + j * cell
        for i in range(n1):
            px = x0 + i * cell
            for dj in (-step, 0, step):
                a = j + dj
                if a < 0 or a >= n0:
                    continue
                for di in (-step, 0, step):
                    b = i + di
                    if b < 0 or b >= n1 or S[a, b] > 1e8:
                        continue
                    u = S[a, b] + math.hypot(SX[a, b] - px, SZ[a, b] - pz)
                    if u < nU[j, i]:
                        nU[j, i], nS[j, i], nX[j, i], nZ[j, i], nB[j, i], nW[j, i] = u, S[a, b], SX[a, b], SZ[a, b], SB[a, b], SW[a, b]
    return nS, nX, nZ, nB, nW, nU


def runs(net, P, X, Z, x0, z0, cell, table):
    """For each cell the least run from a floor: U (the column's own W), the source's place, bed height and half width."""
    e, W, _, _ = table
    n0, n1 = X.shape
    tilt_at = lambda x, z: provinces_tilt(x, z)
    half = channel_half(net)
    ws = np.interp(net['b'] + tilt_at(net['x'], net['z']), e, W)
    S = np.full((n0, n1), 1e9, np.float32)
    SX, SZ, SB, SW = (np.zeros((n0, n1), np.float32) for _ in range(4))
    plain = ~P['block']
    S[plain] = np.interp((P['B'] + P['tilt'])[plain], e, W)
    SX[plain], SZ[plain], SB[plain] = X[plain], Z[plain], P['B'][plain]
    _seed_lines(net['x'], net['z'], net['b'], net['a'], net['down'], ws, half, x0, z0, cell, S, SX, SZ, SB, SW)
    U = S.copy()
    step = 1
    while step * 2 < max(n0, n1):
        step *= 2
    passes = [step]
    while step > 1:
        step //= 2
        passes.append(step)
    for st in passes + [2, 1]:
        S, SX, SZ, SB, SW, U = _relax(S, SX, SZ, SB, SW, U, x0, z0, cell, st)
    return U, SX, SZ, SB, SW


def provinces_tilt(x, z, seed=SEED):
    sraw = x * 0.72 + z * 0.69 - 4600
    return (-0.0013 * sraw + 10 * fbm(x, z, 7000, 2, seed + 17).reshape(np.shape(x)))


def channel_half(net, seed=SEED):
    """Half the floor's width: a few metres in the slots, wide on the trunks, pinching and opening along the way."""
    w = 2.5 + 62 * np.clip(net['a'] / 30, 0, 1.6) ** 0.55
    return w * np.exp(0.55 * fbm(net['x'], net['z'], 480, 3, seed + 80)[0])


def rock(net, P, X, Z, x0, z0, cell, table, seed=SEED):
    """The Jundland's surface, and what it is made of."""
    e, W, hard, beds = table
    U, SX, SZ, SB, SW = runs(net, P, X, Z, x0, z0, cell, table)
    start = np.interp(SB + P['tilt'], e, W).astype(np.float32)
    off = np.maximum(U - start, 0)                                       # metres of run up the wall from the floor's edge
    on = smoothstep(0, 60, off)
    # the rim in plan: rounded alcoves between sharp points, at the sizes rock falls leave
    bite = (75 * (fbm(X, Z, 420, 2, seed + 81, 'billow') - 0.25) + 32 * (fbm(X, Z, 130, 2, seed + 82, 'billow') - 0.25)
            + 11 * (fbm(X, Z, 48, 2, seed + 83, 'billow') - 0.25) + 2.6 * fbm(X, Z, 15, 2, seed + 84))
    # gullies run straight down a wall: the noise is read where its foot is, so it holds the whole way up
    flute = 34 * (fbm(SX, SZ, 150, 2, seed + 85, 'ridged') - 0.5) + 15 * (fbm(SX, SZ, 55, 2, seed + 86, 'ridged') - 0.5)
    # (neighbours on either side of a spur find their feet far apart: the seam is eased over a few metres)
    flute = gaussian_filter(flute.astype(np.float32), max(1.0, 5.0 / cell))
    V1 = U - on * (bite + flute * smoothstep(10, 120, off))
    # the upper tier wanders on its own: in places on the brink, in places a kilometre back
    wc1 = float(np.interp(CAP1, e, W))
    V = V1 + smoothstep(wc1, wc1 + 60, V1) * (520 * fbm(X, Z, 1900, 3, seed + 87) - 120)
    V = np.maximum(V, np.minimum(V1, wc1 + 2))
    s = np.interp(V, W, e).astype(np.float32)
    # the plateaus' own ground: shallow swells and swales on the stripped beds
    flat1 = smoothstep(wc1, wc1 + 25, V) * (1 - smoothstep(wc1 + ESPLANADE - 20, wc1 + ESPLANADE + 60, V))
    wc2 = float(np.interp(CAP2, e, W))
    flat2 = smoothstep(wc2, wc2 + 40, V)
    s = s + (flat1 + flat2) * (1.8 * fbm(X, Z, 260, 4, seed + 88) + 5 * fbm(X, Z, 1100, 3, seed + 89) * flat2)
    h = np.maximum(s - P['tilt'], SB)
    k = np.interp(np.clip(s, e[0], e[-1]), e, hard).astype(np.float32)
    wall = (off > 0.5) & P['block']
    return h.astype(np.float32), dict(sx=SX, sz=SZ, off=off, hard=k, wall=wall, bed=s, floor=(off <= 0.5) & P['block'], half=SW, flat=np.maximum(flat1, flat2))


# ------------------------------------------------------------ the badlands
def badlands(seed=SEED, cell=12.0):
    """The mudstone patch, let run to a steady state: rivers cut as fast as it rises, so every slope ends in a gully. Heights over the plain."""
    t0 = time.time()
    n = 769
    x0, z0 = -5200 - (n - 1) * cell / 2, 6400 - (n - 1) * cell / 2
    X, Z = np.meshgrid(x0 + np.arange(n) * cell, z0 + np.arange(n) * cell)
    P = provinces(X, Z, seed)
    fixed = P['bad'] < 0.06
    erod = 10 ** (0.25 * fbm(X, Z, 900, 3, seed + 110))
    h0 = np.where(fixed, 0, 8 + 5 * fbm(X, Z, 300, 4, seed + 111))
    h, _, _, _ = evolve(h0, fixed, 0.55 * erod.astype(np.float64), cell, 110, 1.0, seed + 112, m=0.42, uplift=9.0, talus=0.75, diffuse=0.015)
    top = np.percentile(h[~fixed], 99)
    h = h * (140 / top)
    log(f"badlands at {n}² in {time.time() - t0:.1f}s")
    return dict(x0=x0, z0=z0, cell=cell, h=h.astype(np.float32))


# ------------------------------------------- what the rivers do past the rock
def washes(net, seed=SEED):
    """From each canyon's mouth a wash runs on down the plain, bending, joining the next, to the pan or the sand. Lines of (x, z, half width)."""
    n = 1025
    cell = SIZE / (n - 1)
    ax = np.arange(n) * cell - HALF
    X, Z = np.meshgrid(ax, ax)
    P = provinces(X, Z, seed)
    g = gaussian_filter(P['B'], 14)
    gz, gx = np.gradient(g, cell)
    wander = [fbm(X, Z, 1300, 3, seed + 120), fbm(X, Z, 1300, 3, seed + 121)]
    out, rng = [], np.random.default_rng(seed)
    mouths = np.flatnonzero(net['down'] < 0)
    for k in mouths[np.argsort(-net['a'][mouths])]:
        a = float(net['a'][k])
        if a < 0.8:
            continue
        x, z, dx, dz, line = float(net['x'][k]), float(net['z'][k]), -0.72, -0.69, []
        w = 16 + 9 * a ** 0.5
        for s in range(900):
            r, c = (z + HALF) / cell, (x + HALF) / cell
            if not (1 < r < n - 2 and 1 < c < n - 2):
                break
            i, j = int(c), int(r)
            if P['q'][j, i] < 1.0 or P['erg'][j, i] > 0.65 or (s > 25 and P['block'][j, i]):
                break
            L = math.hypot(gx[j, i], gz[j, i]) + 1e-5
            tx, tz = -gx[j, i] / L + 1.1 * wander[0][j, i], -gz[j, i] / L + 1.1 * wander[1][j, i]
            dx, dz = 0.9 * dx + 0.1 * tx, 0.9 * dz + 0.1 * tz
            L = math.hypot(dx, dz) + 1e-9
            dx, dz = dx / L, dz / L
            line.append((x, z, w * (1 + s / 500)))
            x, z = x + 20 * dx, z + 20 * dz
        if len(line) > 10:
            out.append(np.array(line, np.float32))
    return out


def plains(net, P, X, Z, h, seed=SEED):
    """The reg's own forms: fans at the canyon mouths, washes with bars between their threads, pans and low swells."""
    from scipy.spatial import cKDTree
    n = 2049
    cell = SIZE / (n - 1)
    x0, x1, z0, z1 = X.min(), X.max(), Z.min(), Z.max()
    lines = washes(net, seed)
    log(f'{len(lines)} washes')
    pts = np.concatenate(lines)
    tree = cKDTree(pts[:, :2])
    # distances on a 12 m grid (or the tile's own when that is finer), read smoothly between
    step = min(cell, (x1 - x0) / 512)
    gx, gz = np.arange(x0 - step, x1 + 2 * step, step), np.arange(z0 - step, z1 + 2 * step, step)
    GX, GZ = np.meshgrid(gx, gz)
    d, i = tree.query(np.stack([GX.ravel(), GZ.ravel()], 1), workers=-1, distance_upper_bound=900)
    far = ~np.isfinite(d)
    i = np.where(far, 0, i)
    d, w = np.where(far, 900, d).reshape(GX.shape).astype(np.float32), pts[i, 2].reshape(GX.shape)
    R, C = (Z - gz[0]) / step, (X - gx[0]) / step
    d, w = bilinear_at(d, R, C), bilinear_at(gaussian_filter(w, 3), R, C)
    open_ = (1 - P['erg']) * smoothstep(0.98, 1.1, P['q']) * (1 - smoothstep(0.02, 0.2, P['bad']))
    edge = d + 0.5 * w * fbm(X, Z, 160, 3, seed + 130) + 0.25 * w * fbm(X, Z, 45, 2, seed + 131)
    tcell = float(X[0, 1] - X[0, 0]) if X.shape[1] > 1 else cell     # the tile's own spacing (cell above is the region's)
    fine = tcell <= 4.0
    if fine:      # at a metre the banks are cut steep in some stretches and gentle in others
        bw = w * (0.04 + 0.26 * smoothstep(-0.3, 0.4, fbm(X, Z, 220, 2, seed + 135)))
        wash = (1 - smoothstep(w - bw, w + bw, edge)) * open_
    else:
        wash = (1 - smoothstep(0.75 * w, 1.25 * w, edge)) * open_
    # threads that part and join round bars: the zero lines of a swirled noise
    braid = np.abs(fbm(X + 30 * fbm(X, Z, 90, 2, seed + 132), Z + 30 * fbm(X, Z, 90, 2, seed + 133), 70, 2, seed + 134))
    thread = 1 - smoothstep(0.05, 0.22, braid)
    bank = 1.2 * wash if fine else 1.5 * wash * (0.55 + 0.45 * thread) + 0.5 * wash * thread

    # the fans: concave cones, each with its old channels spreading from the mouth
    fan = np.zeros(X.shape, np.float32)
    mouths = np.flatnonzero(net['down'] < 0)
    apexes = []
    for k in mouths:
        a = float(net['a'][k])
        if a < 0.5:
            continue
        mx, mz, H, L = float(net['x'][k]), float(net['z'][k]), 7 + 5.5 * a ** 0.45, 260 + 230 * a ** 0.45
        box = (np.abs(X - mx) < 5 * L) & (np.abs(Z - mz) < 5 * L)
        if not box.any():
            continue
        xs, zs = X[box] - mx, Z[box] - mz
        r, t = np.hypot(xs, zs), np.arctan2(zs, xs)
        ribs = 0.0 if fine else fbm(t * 900, r * 0.35 + k * 771.0, 160, 3, seed + 140)[0]
        # the fan opens the way its wash leaves the mouth
        start = [l for l in lines if math.hypot(l[0, 0] - mx, l[0, 1] - mz) < 1.0]
        ax, az = (start[0][min(10, len(start[0]) - 1), :2] - start[0][0, :2]) if start else (-0.72, -0.69)
        la = math.hypot(ax, az) + 1e-9
        apexes.append((mx, mz, L, ax / la, az / la))
        one = H * np.exp(-r / L) * (1 + 0.10 * ribs * smoothstep(60, 400, r)) * (1 - smoothstep(3.2 * L, 5 * L, r))
        fan[box] = np.maximum(fan[box], one)
    fan = fan * open_
    ground = 0.35 * fbm(X, Z, 120, 3, seed + 150) + 0.10 * fbm(X, Z, 28, 2, seed + 151)
    low = P['B'] + fan - bank + ground * open_                            # the plain runs in under the rock's foot
    allu = None
    if fine:      # surfaces of different ages, threads, bars, levees, rills: alluvium.py
        import alluvium
        dh, allu = alluvium.shape(X, Z, tcell, apexes, lines, wash, open_ * ~P['block'], seed + 700)
        low = low + dh
        thread = allu['thread']
    h = np.where(P['block'], np.maximum(h, low), h - P['B'] + low)
    wash, thread = wash * ~P['block'], thread * ~P['block']
    return h.astype(np.float32), wash.astype(np.float32), thread.astype(np.float32), (fan / 12).astype(np.float32), allu


def build(x0, z0, n, cell, net=None, seed=SEED, bad=None):
    """The land on an n² window from (x0, z0): height and what is known of each cell."""
    t0 = time.time()
    table = column()
    net = net or network(seed)
    ax = (x0 + np.arange(n) * cell)
    az = (z0 + np.arange(n) * cell)
    X, Z = np.meshgrid(ax, az)
    P = provinces(X, Z, seed)
    h, info = rock(net, P, X, Z, x0, z0, cell, table, seed)
    h = np.where(P['block'], np.maximum(h, P['B']), P['B']).astype(np.float32)
    # the canyon floors: an inner channel, a low terrace either side of it
    mid = np.hypot(info['sx'] - X, info['sz'] - Z) / np.maximum(info['half'], 1)
    bench = smoothstep(0.35, 0.55, mid + 0.35 * fbm(X, Z, 70, 3, seed + 100))
    inside = info['floor'] * smoothstep(8, 22, info['half'])
    h = h + (inside * (1.9 * bench - 0.5 + 0.35 * fbm(X, Z, 34, 3, seed + 101))).astype(np.float32)
    if bad is not None:
        rows, cols = (Z - bad['z0']) / bad['cell'], (X - bad['x0']) / bad['cell']
        on = (rows > 0) & (cols > 0) & (rows < bad['h'].shape[0] - 1) & (cols < bad['h'].shape[0] - 1)
        if on.any():
            rise = np.where(on, bilinear_at(bad['h'], rows, cols), 0)
            h = (h + rise + smoothstep(5, 30, rise) * (2.5 * fbm(X, Z, 60, 4, seed + 113))).astype(np.float32)
    h, info['wash'], info['thread'], info['fan'], allu = plains(net, P, X, Z, h, seed)
    if allu is not None:
        info['alluvium'] = allu
    log(f"rock at {n}², {cell} m, in {time.time() - t0:.1f}s")
    return h, P, info, net, (X, Z)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--n', type=int, default=8193)
    ap.add_argument('--window', help='x0,z0,size in metres')
    ap.add_argument('--cell', type=float)
    ap.add_argument('--net', help='the rivers, kept here once found (npz)')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    if a.window:
        x0, z0, size = (float(v) for v in a.window.split(','))
        cell = a.cell or 3.0
        n = int(round(size / cell)) + 1
    else:
        x0 = z0 = -HALF
        n, cell = a.n, SIZE / (a.n - 1)
    net = None
    if a.net and os.path.exists(a.net):
        net = dict(np.load(a.net))
    net = net or network()
    if a.net:
        np.savez(a.net, **net)
    beside = a.net and a.net[:-4] + '-bad.npz'
    bad = dict(np.load(beside)) if beside and os.path.exists(beside) else badlands()
    if beside:
        np.savez(beside, **bad)
    h, P, info, net, (X, Z) = build(x0, z0, n, cell, net, bad=bad)
    # rock is not one strength along a bed: joint swarms and cemented stretches, so gullies crowd here and stand apart there
    vary = 10 ** (0.55 * fbm(X, Z, 700, 2, SEED + 160) + 0.55 * fbm(X, Z, 170, 3, SEED + 161))
    e, run, hard, _ = column()
    np.savez(os.path.join(a.out, 'column.npz'), e=e, W=run, hard=hard)
    np.save(os.path.join(a.out, 'layout.npy'), h)
    np.savez(os.path.join(a.out, 'layout.npz'), x0=x0, z0=z0, cell=cell, hard=info['hard'], wall=info['wall'], floor=info['floor'], bed=info['bed'], off=info['off'],
             flat=info['flat'], vary=vary, wash=info['wash'], thread=info['thread'], fan=info['fan'], **{k: P[k].astype(np.float32) for k in ('B', 'q', 'erg', 'bad', 'front', 'tilt')}, block=P['block'])
    log(f"height {h.min():.0f} to {h.max():.0f} m")


if __name__ == '__main__':
    main()
