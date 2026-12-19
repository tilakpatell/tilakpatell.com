"""Walls made by joints: the Jundland's cliffs as rock breaks, at any window and cell.

    python walls.py --window X0,Z0,SIZE --cell 0.5 --out DIR --net NET.npz [--recipe land.json]

The layout (layout.py) says where the canyons run and how far each point is,
as a run along the column, from the nearest floor (V). Its walls were that run
read through the column with noise added: evenly spaced flutes that erosion
rounded into curtains. Here the run only says where each hard bed would end if
it broke smoothly. Rock does not: it breaks along joints.

  * Each hard bed has two or three sets of joints (the recipe's directions),
    spaced from a wide, skewed spread whose middle is tied to the bed's
    thickness, so a 48 m caprock breaks into blocks tens of metres across and
    a 4 m ledge into blocks of a few metres.
  * A block of a bed stands whole or is gone: it stands when enough of it lies
    behind the smooth line, so the wall in plan is joint faces and corners.
    Some blocks at the brink are gone, a few stand out. A finer set of joints
    at the brink takes out smaller blocks.
  * Over a bed, the soft beds climb from the foot of the next cliff back as a
    slope at their own angle; where they do not reach down to the bed's brink
    a bench is left: the ledge.
  * Where a joint meets the brink and the rock is weakest a gully starts: a
    slot into the rock and a chute down the slope below, deeper downhill.
  * Rills run straight down the soft slopes, 1 to 6 m apart.
  * Under each wall an apron of fallen rock at 32 to 37 degrees, as high as
    the wall above feeds it, cut by the chutes.

Every distance is Euclidean (scipy's EDT), and the joints run at the recipe's
bearings, so nothing lines up with the grid.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np
import heapq

from numba import njit
from scipy.ndimage import binary_dilation, binary_opening, distance_transform_edt, gaussian_filter, label, maximum_filter, zoom

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import form13 as F13M
import layout as L
from layout import column, fbm, log, provinces
from terrain_lib import smoothstep

HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE_DEFAULT = {
    'joints': [  # bearing of the joint's strike, clockwise from north; spacing as a share of the bed's thickness
        {'bearing': 33.0, 'spacing': 1.0, 'spread': 0.55},
        {'bearing': 118.0, 'spacing': 1.5, 'spread': 0.6},
        {'bearing': 74.0, 'spacing': 2.8, 'spread': 0.7, 'patchy': True},
    ],
    'fineJoints': 0.7,             # the brink's own small blocks, as a share of the thickness
    'standShare': [0.35, 0.9],     # a block stands when this share of it, drawn per block, lies behind the smooth line
    'missingAtBrink': 0.14,        # chance a whole block at the brink is gone
    'fineMissing': 0.12,
    'gullyChance': 0.1,            # chance a joint meeting the brink carries a gully
    'apronDeg': [32.0, 37.0],
    'apronFeed': [0.1, 0.45],      # the apron's height at the wall as a share of the wall above it
    'apronFeedMax': 0.55,          # under a chute too, never more
    'rillDepthM': [0.06, 0.45],
    'floor': {                     # a canyon's floor, by the valley's half-width there (m)
        'channelShare': 0.28, 'channelM': [3.0, 14.0],        # the active channel's width
        'depthShare': 0.06, 'depthM': [0.6, 1.6],            # and how far it is cut
        'bankM': [0.4, 3.0],                                 # a cut bank's width: steep at the outside of a bend, gentle at the inside
        'wanderShare': 0.3, 'wanderM': 150.0,                # how far the channel wanders across the floor, and over what length
        'terraceM': [1.0, 4.0], 'terraceDeg': 33.0,          # older floors left standing, and their scarps
    },
    'gullies': [                   # down the soft slopes: across (m), deepest (m), how fast they deepen (m a metre down), fade (m)
        {'across': 5.0, 'deepest': 0.8, 'rate': 0.12, 'fade': 30.0},
        {'across': 12.0, 'deepest': 3.0, 'rate': 0.08, 'fade': 0.0},
        {'across': 30.0, 'deepest': 6.0, 'rate': 0.05, 'fade': 0.0},
    ],
    'laminaM': [0.12, 2.5],        # the beds within a bed: thinnest, thickest (lognormal about 0.5 m)
    'laminaRecessM': 0.7,          # how far the softest lamina weathers back into a face
    'brinkRoundM': [0.06, 1.0],    # the brink rounds over: share of the bed's thickness, at most this
    'blockDrop': 0.05,             # a brink block sits up to this share of the bed lower: it has settled
    'jointGrooveM': [0.25, 1.6],   # joints open on a bed's top: width, depth at most
    'form13': dict(F13M.DEFAULT),  # the shapes of 1 to 3 m (form13.py): off unless the recipe or --form13 turns them on
}


def disk(r):
    k = int(math.ceil(r))
    y, x = np.mgrid[-k:k + 1, -k:k + 1]
    return x * x + y * y <= r * r + 1e-9


def hash01(a, seed):
    """A uniform 0..1 per integer."""
    with np.errstate(over='ignore'):
        return _hash01(a, seed)


def _hash01(a, seed):
    x = (np.asarray(a, np.uint64) * np.uint64(0x9E3779B97F4A7C15) + np.uint64(seed) * np.uint64(0xBF58476D1CE4E5B9)) & np.uint64(0xFFFFFFFFFFFFFFFF)
    x ^= x >> np.uint64(31)
    x = (x * np.uint64(0x94D049BB133111EB)) & np.uint64(0xFFFFFFFFFFFFFFFF)
    x ^= x >> np.uint64(29)
    return (x & np.uint64(0xFFFFFF)).astype(np.float64) / float(0xFFFFFF)


def joint_set(X, Z, bearing, mean, spread, seed):
    """Which band between two joints of one set each point is in, and how far it is from the nearest joint."""
    t = math.radians(bearing)
    u = X * math.cos(t) - Z * math.sin(t)                  # across the joints
    v = X * math.sin(t) + Z * math.cos(t)                  # along them
    # joints wander a little and step sideways now and then, as real ones do
    u = u + 0.12 * mean * fbm(u * 0.3, v, max(4 * mean, 20), 2, seed + 1) + 0.05 * mean * fbm(u, v, max(mean, 6), 2, seed + 2)
    # the joints are laid across the whole region from a fixed start, so every window, and every tile beside another, has the
    # same ones (laid from the window's own edge, a crop had other joints than the tile it was cut from)
    rng = np.random.default_rng(seed)
    span = 1.5 * L.HALF + 3 * mean
    k = int(2 * span / (mean * 0.5)) + 8
    gaps = mean * np.exp(spread * rng.standard_normal(k) - spread ** 2 / 2)
    lines = -span + rng.uniform(0, mean) + np.cumsum(gaps)
    lines = lines[lines < span]
    i = np.searchsorted(lines, u).clip(1, len(lines) - 1)
    near = np.minimum(np.abs(u - lines[i - 1]), np.abs(lines[i] - u))
    return i, near, np.where(np.abs(u - lines[i - 1]) < np.abs(lines[i] - u), i - 1, i)


def blocks(X, Z, thick, R, seed, scale=1.0):
    """Label every point with its joint block for a bed of this thickness; also each set's distance to a joint and that joint's id."""
    lab = np.zeros(X.shape, np.int64)
    sets = []
    for s, J in enumerate(R['joints']):
        i, near, which = joint_set(X, Z, J['bearing'], max(0.8, J['spacing'] * thick * scale), J['spread'], seed + 37 * s)
        if J.get('patchy'):
            on = fbm(X, Z, max(60.0, 6 * thick), 2, seed + 37 * s + 9) > 0.1
            i = np.where(on, i, 0)
            near = np.where(on, near, 1e9)
        lab = lab * 1000003 + i
        sets.append((near, which + 1000 * s))
    gl, inv = np.unique(lab, return_inverse=True)
    return inv.reshape(X.shape), sets, gl       # gl: each label's id over the whole region, for anything drawn by chance per block


def standing(inside, lab, R, seed, brink_missing, gl):
    """Which blocks stand: enough of each behind the smooth line, a few at the brink gone."""
    count = np.bincount(lab.ravel())
    share = np.bincount(lab.ravel(), weights=inside.ravel().astype(np.float64)) / np.maximum(count, 1)
    ids = np.arange(count.size)
    lo, hi = R['standShare']
    stand = share >= lo + (hi - lo) * hash01(gl[ids], seed)
    brink = stand & (share < 0.999)
    stand &= ~(brink & (hash01(gl[ids], seed + 1) < brink_missing))
    return stand[lab], (brink & stand)[lab]


def signed(om, cell):
    """Metres inside (+) or outside (-) the mask's edge, which lies half a cell past the last cell; softened over a metre so its contours are not the grid's steps."""
    if not om.any():
        return np.full(om.shape, -1e3, np.float32)
    din = distance_transform_edt(om, sampling=cell)
    dout = distance_transform_edt(~om, sampling=cell)
    sd = np.where(om, din - 0.5 * cell, 0.5 * cell - dout).astype(np.float32)
    return gaussian_filter(sd, max(0.8, 1.0 / cell))     # a metre: a joint drawn on the grid is a staircase of the grid's period


def face_profile(b0, b1, sl, seed, R, amp):
    """How far in from the brink line (m) the face stands at each height: the bed's slope, its laminae weathered back by their softness, the brink rounded over.

    Kept rising with height, as a height field must; the meshes near a camera carry the overhangs."""
    T = b1 - b0
    n = max(96, int(T / 0.03))
    y = np.linspace(b0, b1, n)
    rng = np.random.default_rng(seed)
    lo, hi = R['laminaM']
    edges = [b0]
    while edges[-1] < b1:
        edges.append(edges[-1] + float(np.clip(0.5 * math.exp(0.7 * rng.standard_normal()), lo, hi)))
    soft = rng.random(len(edges)) ** 2                    # most laminae hold, a few weather deep
    li = np.searchsorted(np.array(edges), y, 'right') - 1
    rec = R['laminaRecessM'] * soft[li]
    dy = (b1 - b0) / (n - 1)
    from scipy.ndimage import gaussian_filter1d
    rec = gaussian_filter1d(rec, max(0.06 / dy, 0.5))
    rr = min(R['brinkRoundM'][0] * T, R['brinkRoundM'][1])
    t = np.clip((y - (b1 - rr)) / rr, 0, 1)
    rnd = rr * (1 - np.sqrt(1 - t * t))
    out = []
    for a in amp:
        F = (y - b0) / math.tan(math.radians(sl)) + a * rec + rnd
        out.append(np.maximum.accumulate(F))
    return y, out


def gullies(bx, bz, dout, seed, R, cell, first=0):
    """How deep the gullies are cut into a soft slope: straight down the fall line (the noise is read at the cliff-foot point each place
    falls from), small ones near the top that die out downhill into fewer, deeper ones; V-shaped, spurs between."""
    cut = np.zeros(dout.shape, np.float32)
    # the foot points smoothed along the foot, so the blocks of a broken ledge share their gullies and none fans out round one block
    bx, bz = gaussian_filter(bx.astype(np.float32), 8.0 / cell), gaussian_filter(bz.astype(np.float32), 8.0 / cell)
    for i, g in enumerate(R['gullies']):
        if i < first:                      # form13: the smallest are rills below the joints instead, not noise
            continue
        amp = np.minimum(g['rate'] * dout, g['deepest'])
        if g['fade'] > 0:
            amp = amp * np.exp(-dout / g['fade'])
        # where a gully runs wanders with the foot point; its depth varies along the foot
        v = fbm(bx, bz, g['across'], 2, seed + 17 * i, 'ridged') ** 2
        amp = amp * (0.5 + 0.5 * smoothstep(-0.3, 0.4, fbm(bx, bz, 4 * g['across'], 2, seed + 17 * i + 5)))
        cut = np.maximum(cut, (amp * v).astype(np.float32))
    return cut


def canyon_floor(X, Z, SX, SZ, SB, SW, x0, z0, cell, seed, R):
    """A canyon's floor: the channel wanders across it (it follows a warped copy of the stream's line), its banks steep in some
    stretches and gentle in others, gravel bars in it, older floors left standing as terraces with scarps toward it.
    Returns the height (world metres) and the channel, bar and terrace masks."""
    from scipy.ndimage import map_coordinates
    F = R['floor']
    half = np.maximum(SW, 2.0)
    r = np.hypot(X - SX, Z - SZ).astype(np.float32)
    amp = F['wanderShare'] * half
    wx = amp * fbm(X, Z, F['wanderM'], 2, seed + 500)
    wz = amp * fbm(X, Z, F['wanderM'], 2, seed + 501)
    rw = map_coordinates(r, [(Z + wz - z0) / cell, (X + wx - x0) / cell], order=1, mode='nearest').astype(np.float32)
    wc = np.clip(F['channelShare'] * 2 * half, *F['channelM'])
    D = np.clip(F['depthShare'] * 2 * half, *F['depthM'])
    b0, b1 = F['bankM']
    bw = b0 + (b1 - b0) * smoothstep(-0.3, 0.5, fbm(X, Z, 60, 2, seed + 502))
    chan = 1 - smoothstep(wc / 2 - bw / 2, wc / 2 + bw / 2, rw)
    bed = SB + 0.25 * D * np.clip(rw / (wc / 2), 0, 1) ** 2
    h = (SB + D) * (1 - chan) + bed * chan
    bar = chan * smoothstep(0.55, 0.85, fbm(X, Z, 10, 2, seed + 503, 'billow'))
    h = h + 0.35 * D * bar
    # terraces: patches of an older floor, their scarps facing the channel at the angle the gravel stands at
    t0, t1 = F['terraceM']
    patch = smoothstep(0.05, 0.25, fbm(X, Z, 140, 2, seed + 504))
    th = t0 + (t1 - t0) * np.clip(0.5 + 0.6 * fbm(X, Z, 300, 2, seed + 505), 0, 1)
    gap = 2.0 + 6.0 * np.clip(0.5 + 0.5 * fbm(X, Z, 80, 2, seed + 506), 0, 1)
    edge = rw - wc / 2 - bw - gap
    terr = patch * np.minimum(th, np.maximum(edge, 0) * math.tan(math.radians(F['terraceDeg'])))
    h = h + terr + 0.05 * fbm(X, Z, 1.5, 2, seed + 507) + 0.10 * fbm(X, Z, 6, 2, seed + 508)
    return h.astype(np.float32), chan.astype(np.float32), bar.astype(np.float32), (patch * smoothstep(0.5, 1.0, terr)).astype(np.float32)


@njit(cache=True)
def flood(h, seed, eps):
    """Priority flood (Barnes and others, 2014): every cell raised to the lowest level it can drain out at, through the seed cells,
    plus eps for every cell it lies from its outlet. With eps 0 the depth it adds is each closed hollow's depth."""
    n0, n1 = h.shape
    F = h.astype(np.float64)
    done = np.zeros(h.shape, np.bool_)
    heap = [(0.0, np.int64(0))]
    heap.pop()
    for r in range(n0):
        for c in range(n1):
            if seed[r, c]:
                heapq.heappush(heap, (F[r, c], np.int64(r * n1 + c)))
                done[r, c] = True
    while len(heap) > 0:
        v, k = heapq.heappop(heap)
        r, c = k // n1, k % n1
        for q in range(4):
            rr = r + (q == 0) - (q == 1)
            cc = c + (q == 2) - (q == 3)
            if 0 <= rr < n0 and 0 <= cc < n1 and not done[rr, cc]:
                done[rr, cc] = True
                if F[rr, cc] < v + eps:
                    F[rr, cc] = v + eps
                heapq.heappush(heap, (F[rr, cc], np.int64(rr * n1 + cc)))
    return F


def edge_seed(shape):
    s = np.zeros(shape, bool)
    s[0, :] = s[-1, :] = s[:, 0] = s[:, -1] = True
    return s


def keep_small(fill, cell, basin_m2, deeper=1.0, floor=None):
    """Of a flood's fill, only the hollows deeper than `deeper` m and, when basin_m2 is set, smaller than it or lying mostly
    on a canyon's floor: a closed basin of a square kilometre out on the plain is a playa, real in a desert, and filled flat
    it was a featureless plane tens of metres high; a canyon's floor under its own mouth is still a pit to fill."""
    lab, nl = label(fill > 0.05)
    if not nl:
        return fill
    mx = np.zeros(nl + 1, np.float32)
    np.maximum.at(mx, lab.ravel(), fill.ravel())
    ok = mx > deeper
    if basin_m2:
        area = np.bincount(lab.ravel(), minlength=nl + 1)
        small = area * cell * cell < basin_m2
        if floor is not None:
            small |= np.bincount(lab.ravel(), weights=floor.ravel().astype(np.float64), minlength=nl + 1) >= 0.3 * area
        ok &= small
    ok[0] = False
    return np.where(ok[lab], fill, 0).astype(np.float32)


def drain(h, floor, cell, rise=0.01, edge=250.0, basin_m2=None):
    """How far to lift the land so that it all drains: a canyon that reaches the window's edge climbs to the plateau over the last
    `edge` metres (the region's mesh beyond it stands at the plateau), then every hollow deeper than 1 m is filled from its outlet,
    rising `rise` metres in each metre inland. A canyon floor 30 m under its own mouth, as version 1 had, is a pit water never cut."""
    n = h.shape[0]
    k = 8
    T = maximum_filter(h[::k, ::k], size=max(3, int(300 / (k * cell))))
    T = zoom(gaussian_filter(T, 2), k, order=1)[:n, :n]
    T = np.pad(T, ((0, n - T.shape[0]), (0, n - T.shape[1])), mode='edge')
    r, c = np.indices(h.shape)
    de = np.minimum(np.minimum(r, n - 1 - r), np.minimum(c, n - 1 - c)) * cell
    near = gaussian_filter(binary_dilation(floor, iterations=max(1, int(150 / cell))).astype(np.float32), 20 / cell)
    w = smoothstep(edge, 0.0, de) * np.clip(near * 2, 0, 1)
    h2 = h + w * np.maximum(T - h, 0)
    F = flood(h2, edge_seed(h.shape), rise * cell)
    lift = (F - h).astype(np.float32)
    if basin_m2:
        return np.where(w > 0.01, lift, keep_small(lift, cell, basin_m2, floor=floor)).astype(np.float32)
    lab, nl = label(lift > 0.05)
    if nl:
        big = np.zeros(nl + 1, bool)
        mx = np.zeros(nl + 1, np.float32)
        np.maximum.at(mx, lab.ravel(), lift.ravel())
        big[1:] = mx[1:] > 1.0
        lift = np.where(big[lab] | (w > 0.01), lift, 0).astype(np.float32)
    return lift


def despike(a, tall=3.0, passes=2):
    a = a.copy()
    for _ in range(passes):
        nb = np.full_like(a, -np.inf)
        nb[1:, :] = np.maximum(nb[1:, :], a[:-1, :])
        nb[:-1, :] = np.maximum(nb[:-1, :], a[1:, :])
        nb[:, 1:] = np.maximum(nb[:, 1:], a[:, :-1])
        nb[:, :-1] = np.maximum(nb[:, :-1], a[:, 1:])
        a = np.where(a - nb > tall, nb, a)
    return a


def edt(mask, cell):
    """Distance (m) from each point outside `mask` to it, and the nearest point in it (rows, cols)."""
    d, idx = distance_transform_edt(~mask, sampling=cell, return_indices=True)
    return d.astype(np.float32), idx


def walls(x0, z0, n, cell, net, bad, R, seed=L.SEED, lift_from=None):
    t0 = time.time()
    table = column()
    e, W, hardtab, beds = table
    X, Z = np.meshgrid(x0 + np.arange(n) * cell, z0 + np.arange(n) * cell)
    h_base, P, info, net, _ = L.build(x0, z0, n, cell, net, seed, bad)
    log(f'layout at {n}², {cell} m in {time.time() - t0:.0f}s')
    # the smooth run from the floor, as layout.rock makes it, without its flutes and small bites
    U, SX, SZ, SB, SW = L.runs(net, P, X, Z, x0, z0, cell, table)
    start = np.interp(SB + P['tilt'], e, W).astype(np.float32)
    off = np.maximum(U - start, 0)
    on = smoothstep(0, 60, off)
    bite = 75 * (fbm(X, Z, 420, 2, seed + 81, 'billow') - 0.25) + 32 * (fbm(X, Z, 130, 2, seed + 82, 'billow') - 0.25)
    V1 = U - on * bite
    wc1 = float(np.interp(L.CAP1, e, W))
    V = V1 + smoothstep(wc1, wc1 + 60, V1) * (520 * fbm(X, Z, 1900, 3, seed + 87) - 120)
    V = np.maximum(V, np.minimum(V1, wc1 + 2)).astype(np.float32)
    s_smooth = np.interp(V, W, e).astype(np.float32)          # bed elevation of the smooth land
    tilt = P['tilt']
    rock = P['block']
    fl, chan, bar, terrace = canyon_floor(X, Z, SX, SZ, SB, SW, x0, z0, cell, seed, R)
    on_floor = rock | info['floor']
    floor_s = (np.where(on_floor, fl, h_base) + tilt).astype(np.float32)   # floors and plains, in bed elevation

    hard = [(b0, b1, sl, k, name) for (b0, b1, sl, k, name) in beds if k > 0.5]
    out = np.full(X.shape, -1e9, np.float32)
    talus = np.zeros(X.shape, np.float32)
    block_m = np.zeros(X.shape, np.float32)
    ledge = np.zeros(X.shape, np.float32)
    fresh = np.zeros(X.shape, np.float32)
    gully = np.zeros(X.shape, np.float32)
    joint_d = np.full(X.shape, 1e9, np.float32)
    rng_seed = seed + 900
    omega = []
    bedinfo = []
    below = rock.copy()
    for j, (b0, b1, sl, k, name) in enumerate(hard):
        T = b1 - b0
        wb = float(np.interp(b0, e, W))
        lab, sets, gl = blocks(X, Z, T, R, rng_seed + 101 * j)
        smooth_in = V >= wb
        stand, brink = standing(smooth_in, lab, R, rng_seed + 101 * j + 5, R['missingAtBrink'], gl)
        # no block stands out further than half its own size
        reach = R['joints'][0]['spacing'] * T * 0.5
        om = stand & (V >= wb - reach) & below & rock
        # the brink's small blocks: some gone
        flab, _, fgl = blocks(X, Z, T, R, rng_seed + 101 * j + 50, scale=R['fineJoints'])
        din = distance_transform_edt(om, sampling=cell).astype(np.float32)
        band = om & (din < 1.3 * R['fineJoints'] * T + cell)
        ids = np.unique(flab[band])
        gone = np.zeros(flab.max() + 1, bool)
        gone[ids[hash01(fgl[ids], rng_seed + 101 * j + 51) < R['fineMissing']]] = True
        om &= ~(band & gone[flab])
        # gullies: some joints meeting the brink are opened into slots a few metres into the rock
        near_all = np.minimum(sets[0][0], sets[1][0])
        which = np.where(sets[0][0] < sets[1][0], sets[0][1], sets[1][1])
        chosen = hash01(which, rng_seed + 101 * j + 60) < R['gullyChance']
        width = 0.6 + 1.6 * hash01(which, rng_seed + 101 * j + 61) * min(1.0, T / 10)
        depth_in = (0.4 + 1.6 * hash01(which, rng_seed + 101 * j + 62)) * T
        din = distance_transform_edt(om, sampling=cell).astype(np.float32)
        slot = om & chosen & (near_all < width) & (din < depth_in)
        om &= ~slot
        # no sliver of rock thinner than three metres or six tenths of the bed stands alone: it would fall
        om = binary_opening(om, disk(max(1.5, 0.3 * T) / cell))
        # nor a piece smaller than twelve square metres, or than six tenths of the bed across, squared: it would be a pillar on nothing
        lab_o, n_o = label(om)
        if n_o:
            area = np.bincount(lab_o.ravel()) * cell * cell
            small = area < max(12.0, (0.6 * T) ** 2)
            small[0] = False
            om &= ~small[lab_o]
        omega.append(om)
        bedinfo.append((lab, sets, brink, gl))
        joint_d = np.minimum(joint_d, np.where(om & chosen, near_all, 1e9))
        below = om
        fresh += (band & gone[flab]).astype(np.float32)
        log(f'{name}: {T:.0f} m, {np.unique(lab[om]).size} blocks standing, slots {int(slot.sum() * cell * cell)} m²')

    # heights, bed by bed from the bottom. hg is the same land with the hard beds' faces taken out:
    # the ground, the benches and the tops, which the volume near a camera sets the faces on (walls3d.py)
    hs = floor_s.copy()
    hg = floor_s.copy()
    AMP = (0.0, 0.6, 1.2, 1.8)
    near3d = dict(sd=[], cap=[], drop=[], amp=[], profY=[], profF=[])
    lowest = hard[0]
    R13 = R['form13']
    F13 = bool(R13.get('on'))
    cap_s = []
    if F13:
        # the laminae's own joints, a set of lines for each hard bed, and where each point lies between them
        lam_wander = F13M.lamina_wander(X, Z, R13, rng_seed + 2000, fbm)
        lam_lines = [F13M.lamina_lines(R13, rng_seed + 2000 + 101 * j, L.HALF) for j in range(len(hard))]
        lam_ids = [F13M.lamina_ids(X, Z, R13, lam_lines[j], lam_wander) for j in range(len(hard))]
        near3d.update(lamC=[], lamTop=[], lamBare=[])

    def up_joints(j_up):
        """For each point, its distance to the nearest joint of hard bed j_up and that joint's id."""
        sets_up = bedinfo[j_up][1]
        return (np.minimum(sets_up[0][0], sets_up[1][0]),
                np.where(sets_up[0][0] < sets_up[1][0], sets_up[0][1], sets_up[1][1]))

    for j, (b0, b1, sl, k, name) in enumerate(hard):
        om = omega[j]
        T = b1 - b0
        din = distance_transform_edt(om, sampling=cell).astype(np.float32)
        sd = signed(om, cell)
        lab, sets, brink, gl = bedinfo[j]
        # the face: laminae standing out and weathered back, the brink rounded; how strongly varies along the wall
        y, Fs = face_profile(b0, b1, sl, rng_seed + 101 * j + 70, R, AMP)
        a = np.clip(0.9 + 0.9 * fbm(X, Z, 70, 2, seed + 340 + j), 0, AMP[-1])
        hf = [np.interp(sd, F, y, left=-1e9, right=b1) for F in Fs]
        ai = np.clip(np.searchsorted(AMP, a, 'right') - 1, 0, len(AMP) - 2)
        w = (a - np.take(AMP, ai)) / (np.take(AMP, ai + 1) - np.take(AMP, ai))
        hf = np.stack(hf)
        face = np.take_along_axis(hf, ai[None], 0)[0] * (1 - w) + np.take_along_axis(hf, ai[None] + 1, 0)[0] * w
        face = np.where(face < b0 - 1, -1e9, face).astype(np.float32)
        top_from = max(F[-1] for F in Fs)
        # blocks at the brink have settled a little, each its own amount: steps across the top
        ids = np.unique(lab[brink & om]) if (brink & om).any() else np.zeros(0, np.int64)
        drop_of = np.zeros(lab.max() + 1, np.float32)
        drop_of[ids] = R['blockDrop'] * T * hash01(gl[ids], rng_seed + 101 * j + 80) ** 1.5
        drop = drop_of[lab]
        # joints open across the top, wider and deeper toward the brink
        gw, gd = R['jointGrooveM']
        near = np.minimum(sets[0][0], sets[1][0])
        which = np.where(sets[0][0] < sets[1][0], sets[0][1], sets[1][1])
        width = gw * (0.5 + hash01(which, rng_seed + 101 * j + 81)) * min(1.0, 0.3 + T / 20)
        depth = gd * hash01(which, rng_seed + 101 * j + 82) ** 2 * min(1.0, T / 8) * (0.35 + 0.65 * np.exp(-np.maximum(sd, 0) / (1.5 * T)))
        groove = depth * np.exp(-(near / width) ** 2)
        # the soft beds over it climb from the next cliff's foot
        if j + 1 < len(hard):
            nb0 = hard[j + 1][0]
            soft = [b for b in beds if b[0] >= b1 - 1e-6 and b[1] <= nb0 + 1e-6]
            ang = np.mean([b[2] for b in soft]) if soft else 33.0
            dout, idx = edt(omega[j + 1], cell)
            bx, bz = X[idx[0], idx[1]], Z[idx[0], idx[1]]
            slope = nb0 - dout * math.tan(math.radians(ang))
            # rills straight down the slope, deeper downhill
            lo_d, hi_d = R['rillDepthM']
            rill = (0.55 * (fbm(bx, bz, 2.6, 2, seed + 300 + j, 'ridged') - 0.5) + 0.3 * (fbm(bx, bz, 6.0, 2, seed + 310 + j, 'ridged') - 0.5)
                    + 0.15 * (fbm(bx, bz, 1.3, 1, seed + 320 + j, 'ridged') - 0.5))
            amp = lo_d + (hi_d - lo_d) * smoothstep(0, 25, dout) * (0.6 + 0.4 * fbm(bx, bz, 40, 2, seed + 330 + j))
            # chutes below the slots of the bed above: V notches, deeper and wider downhill
            jd = joint_d[idx[0], idx[1]]
            chute = np.exp(-(jd / (1.5 + 0.08 * dout)) ** 2) * np.minimum(0.6 + 0.12 * dout, 0.5 * (nb0 - b1) + 0.5)
            if F13:
                # thin harder interbeds stand out of the soft slope; rills start below the joints of the bed above
                slope, _ = F13M.interbed_steps(slope, ang, lam_ids[j][0], lam_ids[j][1], R13, rng_seed + 3000 + j)
                n_up, w_up = up_joints(j + 1)
                rill_cut = F13M.joint_rills(n_up[idx[0], idx[1]], w_up[idx[0], idx[1]], dout, R13, rng_seed + 3100 + j, hash01)
                soft_s = slope - rill_cut - chute - gullies(bx, bz, dout, seed + 350 + 31 * j, R, cell, first=1)
            else:
                soft_s = slope - amp * rill * 2 - chute - gullies(bx, bz, dout, seed + 350 + 31 * j, R, cell)
            gully = np.maximum(gully, (chute > 0.3) * om * ~omega[j + 1])
            top = np.where(om, np.clip(soft_s, b1, nb0), -1e9)     # under the next bed it is that cliff's foot
            top = np.where(top <= b1 + 0.05, top - groove, top)
            ledge = np.maximum(ledge, (om & ~omega[j + 1] & (soft_s <= b1 + 0.05)).astype(np.float32))
        else:
            top = np.where(om, np.maximum(b1, s_smooth) - groove, -1e9)
            ledge = np.maximum(ledge, (om & (din < 20)).astype(np.float32) * smoothstep(0.3, 0, np.abs(s_smooth - b1)))
        face = np.where(face >= b1 - 1e-4, np.minimum(face, b1) - np.minimum(groove, 0.5 * T), face)
        bed_h = np.maximum(face, np.where(sd >= top_from, top, -1e9)) - drop
        top_g = top
        lower = np.zeros(X.shape, np.float32)
        if F13:
            # the top laminae step back from the brink, each lamina block by its own amount: a stair of square ledges
            C = F13M.lamina_column(R13, rng_seed + 101 * j + 90, T)
            E = F13M.step_backs(lam_ids[j][0], lam_ids[j][1], C.size, R13, rng_seed + 101 * j + 91)
            bare = om & (top <= b1 + 0.05)
            lower = np.where(bare, F13M.stepped_lowering(sd - top_from, E, C), 0).astype(np.float32)
            del E
            bed_h = np.where(bare, np.minimum(bed_h, b1 - lower - drop), bed_h)
            # the volume near a camera draws the stair itself, sharp; its ground stays under it
            top_g = np.where(bare, b1 - C[-1] - 1.0, top)
            near3d['lamC'].append(np.pad(C, (0, R13['stepLaminae'] - C.size), constant_values=C[-1]))
            near3d['lamTop'].append(top_from)
            near3d['lamBare'].append(bare.astype(np.float32))
        hs = np.maximum(hs, np.where(sd > -2 * cell, bed_h, -1e9))
        hg = np.maximum(hg, np.where(sd >= top_from, top_g - drop, -1e9))
        near3d['sd'].append(sd)
        near3d['cap'].append((np.minimum(b1 - np.minimum(groove, 0.5 * T), np.where(sd >= top_from, top, b1)) - drop).astype(np.float32))
        cap_s.append(near3d['cap'][-1] - lower)
        near3d['drop'].append(drop.astype(np.float32))
        near3d['amp'].append(a.astype(np.float32))
        near3d['profY'].append(y)
        near3d['profF'].append(np.stack(Fs))
    # below the lowest hard bed, its soft bed falls to the floor
    soft = [b for b in beds if b[1] <= lowest[0] + 1e-6]
    ang = soft[-1][2] if soft else 31.0
    dout, idx = edt(omega[0], cell)
    bx, bz = X[idx[0], idx[1]], Z[idx[0], idx[1]]
    if F13:
        under_s, _ = F13M.interbed_steps(lowest[0] - dout * math.tan(math.radians(ang)), ang, lam_ids[0][0], lam_ids[0][1], R13, rng_seed + 2999)
        n_up, w_up = up_joints(0)
        under_s = under_s - F13M.joint_rills(n_up[idx[0], idx[1]], w_up[idx[0], idx[1]], dout, R13, rng_seed + 3099, hash01)
        under = np.where(rock, under_s - gullies(bx, bz, dout, seed + 349, R, cell, first=1), -1e9)
    else:
        under = np.where(rock, lowest[0] - dout * math.tan(math.radians(ang)) - gullies(bx, bz, dout, seed + 349, R, cell), -1e9)
    hs = np.maximum(hs, under)
    hg = np.maximum(hg, under)
    pre = hs.copy()

    # aprons of fallen rock under every wall that feeds one
    if F13:
        ap_u = np.full(X.shape, -1.0, np.float32)      # how far down its apron each point lies, 0 at the wall, 1 at the toe
        ap_size = np.zeros(X.shape, np.float32)         # the size of what fell there
        ap_run = np.zeros(X.shape, np.float32)          # past the toe, where the largest roll on: distance over the apron's length
    for j, (b0, b1, sl, k, name) in enumerate(hard):
        om = omega[j]
        dout, idx = edt(om, cell)
        bx, bz = X[idx[0], idx[1]], Z[idx[0], idx[1]]
        wall = (b1 - b0) + (hard[j + 1][0] - b1 if j + 1 < len(hard) else 0) * 0.3
        f0, f1 = R['apronFeed']
        feed = f0 + (f1 - f0) * smoothstep(-0.4, 0.5, fbm(bx, bz, 90, 3, seed + 400 + j))
        feed = np.minimum(feed * (1 + 1.2 * np.exp(-(joint_d[idx[0], idx[1]] / 3.0) ** 2)), R['apronFeedMax'])      # cones under the chutes
        a0, a1 = R['apronDeg']
        ang = a0 + (a1 - a0) * (0.5 + 0.5 * fbm(bx, bz, 60, 2, seed + 410 + j))
        # a concave profile: steepest under the wall, easing toward the toe (about 38 to 26 degrees)
        a_h = np.maximum(feed * wall, 0.3)
        L_ap = 1.3 * a_h / np.tan(np.radians(ang))
        u = np.clip(dout / L_ap, 0, 1)
        apron = np.where(dout < L_ap, b0 + a_h * (1 - u) ** 1.35, -1e9)
        # only on the bench or slope this wall stands on, never over the brink below it, and only joined to the wall's foot:
        # a block of the bed below standing alone out on the slope gets none (it had a spike as tall as the apron)
        cand = (apron > -1e8) & ~om & (pre >= (hard[j - 1][1] - 0.5 if j > 0 else -1e9)) & (apron > pre)
        lab_a, _ = label(cand)
        touch = np.unique(lab_a[binary_dilation(om, iterations=2) & cand])
        valid = np.isin(lab_a, touch[touch > 0])
        # where the bench ends the rubble spills over the brink at its angle of rest, never stops in the air
        # counted from the brink of the bench below, not from any edge of the apron: from an edge the rubble lay as a skin on the slope under it
        if j > 0:
            to_brink = distance_transform_edt(omega[j - 1], sampling=cell).astype(np.float32)
            cap = hard[j - 1][1] + 0.2 + to_brink * np.tan(np.radians(ang))
        else:
            cap = np.full(X.shape, np.inf, np.float32)
        apron = np.where(valid, np.minimum(apron, cap), -1e9)
        # cut by the chutes running on down
        apron = apron - gully * 0.8 - 0.6 * gullies(bx, bz, dout, seed + 440 + j, R, cell)
        # the size of what lies there: a fifth of the bed's blocks at the top, all of it at the toe
        size = np.minimum(R['joints'][0]['spacing'] * (b1 - b0), b1 - b0) * (0.03 + 0.37 * u ** 1.5)
        if not F13:     # form13 sets real blocks on the apron instead of billowed lumps
            lumps = 0.45 * size * ((fbm(X, Z, 1.6, 2, seed + 420 + j, 'billow') - 0.3) * (1 - u) + (fbm(X, Z, 4.5, 2, seed + 430 + j, 'billow') - 0.3) * u)
            apron = apron + lumps * (apron > -1e8)
        add = apron - hs
        hs = np.maximum(hs, apron)
        hg = np.maximum(hg, apron)
        t = smoothstep(0.05, 0.5, add)
        talus = np.maximum(talus, t)
        block_m = np.where(t > 0.05, np.maximum(block_m, size), block_m)
        if F13:
            win = add > 0.05
            ap_u = np.where(win, u, ap_u)
            ap_size = np.where(win, size, ap_size)
            ru = dout / L_ap
            toe = binary_dilation(valid & (u > 0.7), iterations=max(1, int(6 / cell)))
            run = toe & ~om & ~win & (ru >= 1) & (ru < 1 + R13['fallen']['runout']) & (pre < b0 + 1) & (ap_run == 0)
            ap_run = np.where(run, ru, ap_run).astype(np.float32)
            ap_size = np.where(run & (ap_size == 0), np.minimum(R['joints'][0]['spacing'] * (b1 - b0), b1 - b0) * 0.4, ap_size)

    placed = np.zeros((0, 15))
    fallen_over = np.zeros(X.shape, np.float32)
    if F13:
        # blocks fallen from the walls, set on the aprons and past their toes
        cand = F13M.fallen_blocks(x0, z0, n, cell, ap_u, ap_size, ap_run, R13, rng_seed + 4000)
        placed = F13M.place_blocks(cand, hs, x0, z0, cell)
        hs_b, fallen_over = F13M.raster_blocks(hs.astype(np.float32), np.ascontiguousarray(placed), float(x0), float(z0), float(cell))
        block_m = np.where(fallen_over > 0.05, np.maximum(block_m, ap_size), block_m)
        hs = hs_b
        log(f'form13: {placed.shape[0]} fallen blocks, {(fallen_over > 0.05).mean() * 100:.2f}% of the window under one; '
            f'length median {np.median(cand[:, 2]) if cand.size else 0:.2f} m, 90th {np.percentile(cand[:, 2], 90) if cand.size else 0:.2f} m')

    # no single cell stands more than 3 m over all four neighbours: a column a cell wide is left by a face's diagonal edge, never by rock
    hs, hg = despike(hs), despike(hg)
    # the land drains: the canyon's floor out through its mouth, rising inland; a canyon at the window's edge climbs to the plateau
    if lift_from is not None:
        # a finer window inside a tile already drained: the tile's own lift, read here, so both are the same land
        # (drained on its own, a crop's canyons would climb to the plateau at its edges)
        from scipy.ndimage import map_coordinates
        lz = np.load(os.path.join(lift_from, 'layout.npz'))
        lc, lx0, lz0 = float(lz['cell']), float(lz['x0']), float(lz['z0'])
        # the coarse land's fill as a level, not as a lift: added to a finer land whose brinks lie a little otherwise, the
        # coarse lift stood up as a rim of spikes along every edge of a fill (5 m over both sides at 0.25 m, the mouth's fan)
        at = lambda A: map_coordinates(A, [(Z - lz0) / lc, (X - lx0) / lc], order=1, mode='nearest').astype(np.float32)
        cl = np.load(os.path.join(lift_from, 'walls.npz'))['lift']
        filled_c = at((cl > 0.05).astype(np.float32)) > 0.5
        level = at(np.load(os.path.join(lift_from, 'layout.npy')))
        lift = np.where(filled_c, np.maximum(level - (hs - tilt), 0), 0).astype(np.float32)
        # the finer land has its own small hollows the coarse lift does not know (a floor a little lower where the brink runs
        # otherwise): those deeper than 1 m are filled from their outlet here, as drain() does
        h2 = hs - tilt + lift
        more = (flood(h2, edge_seed(h2.shape), 0.01 * cell) - h2).astype(np.float32)
        more = keep_small(more, cell, R.get('basinM2'), floor=info['floor'])
        lift = lift + more
        log(f'lift from {lift_from}; {(more > 0.05).mean() * 100:.2f}% of the window filled more here, at most {more.max():.1f} m')
    else:
        lift = drain(hs - tilt, info['floor'], cell, basin_m2=R.get('basinM2'))
    hs, hg, pre = hs + lift, hg + lift, pre + lift
    if placed.shape[0]:
        # the blocks' centres from bed elevation to world metres, lifted with the land under them
        rr = np.clip(np.round((placed[:, 2] - z0) / cell).astype(np.int64), 0, n - 1)
        cc = np.clip(np.round((placed[:, 0] - x0) / cell).astype(np.int64), 0, n - 1)
        placed[:, 1] += lift[rr, cc] - tilt[rr, cc]
    filled = lift > 0.3
    talus = np.where(filled, 0, talus)
    info['floor'] = info['floor'] | filled
    log(f'drained: {filled.mean() * 100:.1f}% of the window lifted, at most {lift.max():.1f} m')
    # where a hard bed's top is the ground: bare caprock, the surfaces' slickrock
    hard_top = np.zeros(X.shape, np.float32)
    for j in range(len(near3d['sd'])):
        hard_top = np.maximum(hard_top, ((near3d['sd'][j] > 0) & (np.abs(hs - cap_s[j]) < 1.0)).astype(np.float32))
    h = (hs - tilt).astype(np.float32)
    hardness = np.interp(np.clip(hs, e[0], e[-1]), e, hardtab).astype(np.float32)
    log(f'walls built in {time.time() - t0:.0f}s')
    bits = np.zeros(X.shape, np.uint16)
    for j, om in enumerate(omega):
        bits |= (om.astype(np.uint16) << j)
    fields = dict(omega=bits, beds=np.array([[b0, b1, sl, k] for (b0, b1, sl, k, _) in hard], np.float32), tilt=tilt, apron=hs - pre, talus=talus, block=block_m, ledge=ledge, fresh=np.clip(fresh, 0, 1), gully=gully, hard=hardness, bed=hs,
                  wall=(rock & ~info['floor']).astype(np.float32), floor=info['floor'].astype(np.float32),
                  hardTop=hard_top, lift=lift, channel=chan * info['floor'], bar=bar * info['floor'], terrace=terrace * info['floor'])
    # the fans' and washes' own fields (alluvium.py), as allu_<name>
    for k_, v_ in info.get('alluvium', {}).items():
        fields['allu_' + k_] = (v_ * ~rock).astype(np.float32)
    # for the volume near a camera: each hard bed's brink as a signed distance, its face profile, where its top is, how far it settled
    M = max(p.size for p in near3d['profY'])
    pad = lambda p: np.concatenate([p, np.repeat(p[..., -1:], M - p.shape[-1], -1)], -1)
    fields.update(ground=(hg - tilt).astype(np.float32), sd=np.stack(near3d['sd']), cap=np.stack(near3d['cap']), drop=np.stack(near3d['drop']),
                  amp=np.stack(near3d['amp']), profY=np.stack([pad(p) for p in near3d['profY']]).astype(np.float32),
                  profF=np.stack([pad(p) for p in near3d['profF']]).astype(np.float32), profAmp=np.array(AMP, np.float32))
    if F13:
        M2 = max(len(l) for ls in lam_lines for l in ls)
        lines = np.full((len(hard), len(R13['joints']), M2), 1e12)
        for j, ls in enumerate(lam_lines):
            for s, l in enumerate(ls):
                lines[j, s, :l.size] = l
        fields.update(fallen=fallen_over, fallenBlocks=placed, lamC=np.stack(near3d['lamC']).astype(np.float32),
                      lamTop=np.array(near3d['lamTop'], np.float32), lamBare=np.stack(near3d['lamBare']).astype(np.float32),
                      lamLines=lines, lamCount=np.array([[l.size for l in ls] for ls in lam_lines], np.int64),
                      lamBearing=np.array([J['bearing'] for J in R13['joints']], np.float64), lamWander=lam_wander,
                      lamSeed=np.array([rng_seed + 101 * j + 91 for j in range(len(hard))], np.int64), form13=json.dumps(R13))
    return h, P, info, fields


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--window', required=True)
    ap.add_argument('--cell', type=float, default=0.5)
    ap.add_argument('--out', required=True)
    ap.add_argument('--net', required=True, help="the rivers layout.py found (its --net); a '-bad' file beside it is read too")
    ap.add_argument('--recipe')
    ap.add_argument('--form13', action='store_true', help="the shapes of 1 to 3 m (form13.py), as land v3 has them")
    ap.add_argument('--basin-km2', type=float, help="leave closed basins larger than this, off the canyon floors, as they are (playas): the region")
    ap.add_argument('--lift-from', help="a coarser tile's walls.py folder that holds this window: take its drainage lift, do not drain here")
    a = ap.parse_args()
    R = dict(RECIPE_DEFAULT)
    if a.recipe:
        R.update(json.load(open(a.recipe)).get('walls', {}))
    R['form13'] = dict(F13M.DEFAULT, **R.get('form13', {}))
    if a.form13:
        R['form13']['on'] = True
    if a.basin_km2:
        R['basinM2'] = a.basin_km2 * 1e6
    x0, z0, size = (float(v) for v in a.window.split(','))
    n = int(round(size / a.cell)) + 1
    net = dict(np.load(a.net))
    bpath = a.net[:-4] + '-bad.npz'
    bad = dict(np.load(bpath)) if os.path.exists(bpath) else None
    h, P, info, f = walls(x0, z0, n, a.cell, net, bad, R, lift_from=a.lift_from)
    os.makedirs(a.out, exist_ok=True)
    np.save(os.path.join(a.out, 'layout.npy'), h)
    e, Wt, hardt, _ = column()
    np.savez(os.path.join(a.out, 'column.npz'), e=e, W=Wt, hard=hardt)
    np.savez(os.path.join(a.out, 'layout.npz'), x0=x0, z0=z0, cell=a.cell, block=P['block'], floor=info['floor'], flat=info['flat'],
             wash=info['wash'], thread=info['thread'], fan=info['fan'], vary=np.ones_like(h),
             **{q: P[q].astype(np.float32) for q in ('B', 'q', 'erg', 'bad', 'front', 'tilt')})
    np.savez(os.path.join(a.out, 'walls.npz'), **f)
    log(f'height {h.min():.1f} to {h.max():.1f} m written to {a.out}')


if __name__ == '__main__':
    main()
