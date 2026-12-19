"""Small numpy tools every trace uses: hashed noise, Voronoi edges, blurs.

Every random number comes from the recipe's seed and the place in metres
(PLAN.md, "The frame"), never from a row number, so two tiles of the same
ground agree where they meet, whatever their size or order.
"""
import numpy as np

_M = np.uint64(0x9E3779B97F4A7C15)


def hash2(ix, iz, seed):
    """Integer lattice -> uniform [0, 1). ix, iz: int arrays."""
    with np.errstate(over="ignore"):
        h = (np.asarray(ix, np.int64).astype(np.uint64) * np.uint64(0x8DA6B343)
             ^ np.asarray(iz, np.int64).astype(np.uint64) * np.uint64(0xD8163841)
             ^ np.uint64(seed) * np.uint64(0xCB1AB31F))
        h ^= h >> np.uint64(33)
        h *= _M
        h ^= h >> np.uint64(29)
        h *= np.uint64(0xBF58476D1CE4E5B9)
        h ^= h >> np.uint64(32)
    return (h >> np.uint64(11)).astype(np.float64) / float(1 << 53)


def rand(key, seed, n=1):
    """n numbers in [0, 1) for a thing named by an integer key."""
    k = np.arange(n) + int(key) * 7919
    return hash2(k, int(key) ^ 0x5bd1e995, seed)


def noise(x, z, scale, seed):
    """Value noise, smooth, [-1, 1], features about `scale` metres across."""
    u, v = x / scale, z / scale
    i, j = np.floor(u), np.floor(v)
    fu, fv = u - i, v - j
    fu = fu * fu * (3 - 2 * fu)
    fv = fv * fv * (3 - 2 * fv)
    i = i.astype(np.int64)
    j = j.astype(np.int64)
    a = hash2(i, j, seed)
    b = hash2(i + 1, j, seed)
    c = hash2(i, j + 1, seed)
    d = hash2(i + 1, j + 1, seed)
    return 2.0 * (a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv) - 1.0


def fbm(x, z, scale, seed, octaves=4, gain=0.5):
    out = np.zeros(np.broadcast(x, z).shape)
    amp, total = 1.0, 0.0
    for o in range(octaves):
        out += amp * noise(x, z, scale / 2 ** o, seed + 101 * o)
        total += amp
        amp *= gain
    return out / total


def voronoi_edge(x, z, cell, seed, jitter=0.9):
    """Distance in metres to the nearest Voronoi edge (F2 - F1 halved, an
    estimate good near edges), and a random [0, 1) per cell."""
    u, v = x / cell, z / cell
    i0, j0 = np.floor(u).astype(np.int64), np.floor(v).astype(np.int64)
    f1 = np.full(u.shape, 1e9)
    f2 = np.full(u.shape, 1e9)
    idv = np.zeros(u.shape)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            ii, jj = i0 + di, j0 + dj
            px = ii + 0.5 + jitter * (hash2(ii, jj, seed) - 0.5)
            pz = jj + 0.5 + jitter * (hash2(ii, jj, seed + 1) - 0.5)
            d = np.hypot(u - px, v - pz)
            closer = d < f1
            f2 = np.where(closer, f1, np.minimum(f2, d))
            idv = np.where(closer, hash2(ii, jj, seed + 2), idv)
            f1 = np.where(closer, d, f1)
    return 0.5 * (f2 - f1) * cell, idv


def box_blur(a, r):
    """Box blur of radius r samples along both axes, edges clamped."""
    r = int(r)
    if r < 1:
        return a
    for axis in (0, 1):
        pad = [(0, 0), (0, 0)]
        pad[axis] = (r + 1, r)
        p = np.pad(a, pad, mode="edge")
        c = np.cumsum(p, axis=axis, dtype=np.float64)
        hi = np.take(c, np.arange(2 * r + 1, c.shape[axis]), axis=axis)
        lo = np.take(c, np.arange(0, c.shape[axis] - 2 * r - 1), axis=axis)
        a = ((hi - lo) / (2 * r + 1)).astype(a.dtype)
    return a


def blur(a, radius_samples):
    """About Gaussian: three box blurs whose sum has this standard deviation."""
    s = float(radius_samples)
    if s < 0.6:
        return a
    r = max(1, int(round((np.sqrt(4 * s * s + 1) - 1) / 2)))
    for _ in range(3):
        a = box_blur(a, r)
    return a


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)
