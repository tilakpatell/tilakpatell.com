"""Set into the ground: how deep each stone sinks, and the contact map.

A stone that lies on the ground has sunk into it by a share of its height
that depends on what it lies on: deep in sand, less in gravel and talus,
hardly at all on bare rock. A stone that rests on other stones sinks with
them. Around every stone on the ground, sand and dust gather: a collar at its
foot, and a tail on the side away from the wind (the lee, where the air
slows and drops what it carries). The contact map holds both, for the
surfaces lane: it is where fine stuff piles against stones.

Pure numpy (numba when it is there).
"""
import math

import numpy as np

try:
    from numba import njit
except ImportError:
    def njit(*a, **k):
        return (lambda f: f) if not a or not callable(a[0]) else a[0]


def substrate_share(tile, x, z, E):
    """The share of a stone's height it sinks by, from what it lies on:
    a blend of the recipe's shares by the land's masks."""
    m = tile.m
    sand = np.clip(tile.mask('sand', x, z) / max(E['sandFullM'], 1e-6), 0, 1) if 'sand' in m else 0.0
    rock = np.clip(tile.mask('rock', x, z), 0, 1) if 'rock' in m else 0.0
    talus = np.clip(tile.mask('talus', x, z), 0, 1) if 'talus' in m else 0.0
    gravel = np.clip(tile.mask('deposit', x, z), 0, 1) if 'deposit' in m else 0.0
    if 'gravel' in m:
        gravel = np.maximum(gravel, np.clip(tile.mask('gravel', x, z), 0, 1))
    w_rock = rock * (1 - sand)
    w_sand = sand
    w_talus = talus * (1 - sand) * (1 - rock)
    w_grav = gravel * (1 - sand) * (1 - rock) * (1 - talus)
    w_soil = np.clip(1 - w_rock - w_sand - w_talus - w_grav, 0, 1)
    tot = w_rock + w_sand + w_talus + w_grav + w_soil
    return (w_rock * E['rock'] + w_sand * E['sand'] + w_talus * E['talus'] + w_grav * E['gravel']
            + w_soil * E['soil']) / tot


def sink_settled(tile, x, z, low, top, D, height, E, rng):
    """Sinks (metres) for settled stones. low/top: the lowest and highest
    point of each (absolute heights). A stone whose lowest point is within
    `touchM` of the land lies on it; the rest rest on stones and sink as much
    as the deepest-sunk stone under them."""
    g = tile.height(x, z)
    on = (low - g) < E['touchM']
    share = substrate_share(tile, x, z, E) * np.exp(rng.normal(0, E['spread'], x.size))
    sink = np.where(on, share * height, 0.0)
    # stones on stones: sink with whatever holds them up (two passes reach a stone on a stone on a stone)
    from scipy.spatial import cKDTree
    tr = cKDTree(np.stack([x, z], -1))
    for _ in range(2):
        for i in np.nonzero(~on)[0]:
            near = tr.query_ball_point((x[i], z[i]), 0.5 * D[i] + 0.5 * D.max())
            best = 0.0
            for j in near:
                if j != i and top[j] >= low[i] - 0.05 and top[j] <= low[i] + 0.5 * height[i] \
                        and math.hypot(x[j] - x[i], z[j] - z[i]) < 0.5 * (D[i] + D[j]):
                    best = max(best, sink[j])
            sink[i] = best
    return sink, on


def sink_loose(tile, x, z, height, E, rng):
    share = substrate_share(tile, x, z, E) * np.exp(rng.normal(0, E['spread'], x.size))
    return share * height


@njit(cache=True)
def _contact(C, L, x0, z0, cell, xs, zs, r, h, wx, wz, collar, tail):
    ny, nx = C.shape
    for k in range(xs.size):
        R = r[k] * (1.0 + collar)
        Lt = tail * h[k]
        reach = R + Lt
        c0 = max(int((xs[k] - reach - x0) / cell), 0)
        c1 = min(int((xs[k] + reach - x0) / cell) + 1, nx - 1)
        r0 = max(int((zs[k] - reach - z0) / cell), 0)
        r1 = min(int((zs[k] + reach - z0) / cell) + 1, ny - 1)
        for rr in range(r0, r1 + 1):
            for cc in range(c0, c1 + 1):
                dx = x0 + cc * cell - xs[k]
                dz = z0 + rr * cell - zs[k]
                d = math.sqrt(dx * dx + dz * dz)
                if d < r[k] * 0.85:
                    continue  # under the stone itself
                # the collar at the foot
                if d < R:
                    v = 1.0 - (d - r[k] * 0.85) / (R - r[k] * 0.85 + 1e-9)
                    if v > C[rr, cc]:
                        C[rr, cc] = v
                # the lee tail: downwind of the stone, narrowing
                a = dx * wx[k] + dz * wz[k]
                if a > 0 and Lt > 0:
                    b = abs(-dx * wz[k] + dz * wx[k])
                    half = r[k] * (1.0 - 0.7 * a / (R + Lt))
                    if a < R + Lt and b < half:
                        v = (1.0 - a / (R + Lt)) * (1.0 - b / (half + 1e-9))
                        if v > L[rr, cc]:
                            L[rr, cc] = v


def contact_map(tile, x, z, D, height, box, cell, E):
    """Two rasters over box (x0, z0, size): `collar` (fine stuff at the feet
    of stones) and `lee` (the sand tail downwind), each 0..1, rows south
    first."""
    x0, z0, size = box
    n = int(size / cell) + 1
    C = np.zeros((n, n), np.float32)
    L = np.zeros((n, n), np.float32)
    w = tile.mask('wind', x, z) if 'wind' in tile.m else np.tile([1.0, 0.0], (x.size, 1))
    sp = np.linalg.norm(w, axis=-1, keepdims=True) + 1e-9
    w = w / sp
    _contact(C, L, x0, z0, cell, x.astype(np.float64), z.astype(np.float64), (0.5 * D).astype(np.float64),
             height.astype(np.float64), w[:, 0].astype(np.float64), w[:, 1].astype(np.float64),
             float(E['collar']), float(E['tail']))
    return C, L
