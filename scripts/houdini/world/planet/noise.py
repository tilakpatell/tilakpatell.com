"""Noise on the sphere: gradient noise in 3D, read at unit directions, so it has no seam at a face's edge.

fbm(d, freq, octaves, seed) and ridged(d, ...) take (M, 3) float directions and return (M,) float32.
`freq` is in cycles across the sphere's radius: a feature's size is about radius / freq.
"""
import numpy as np
from numba import njit, prange


@njit(cache=True, inline="always")
def _hash(x, y, z, seed):
    h = (x * 374761393 + y * 668265263 + z * 1274126177 + seed * 1442695041) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return h ^ (h >> 16)


@njit(cache=True, inline="always")
def _grad(h, x, y, z):
    k = h & 15
    u = x if k < 8 else y
    v = y if k < 4 else (x if (k == 12 or k == 14) else z)
    return (u if (k & 1) == 0 else -u) + (v if (k & 2) == 0 else -v)


@njit(cache=True, inline="always")
def _fade(t):
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


@njit(cache=True)
def gnoise(x, y, z, seed):
    xi = int(np.floor(x)); yi = int(np.floor(y)); zi = int(np.floor(z))
    xf = x - xi; yf = y - yi; zf = z - zi
    u = _fade(xf); v = _fade(yf); w = _fade(zf)
    acc = 0.0
    for dz in range(2):
        for dy in range(2):
            for dx in range(2):
                g = _grad(_hash(xi + dx, yi + dy, zi + dz, seed), xf - dx, yf - dy, zf - dz)
                wx = u if dx else 1.0 - u
                wy = v if dy else 1.0 - v
                wz = w if dz else 1.0 - w
                acc += g * wx * wy * wz
    return acc  # about -1..1


@njit(cache=True, parallel=True)
def fbm(d, freq, octaves, seed, gain=0.5, lac=2.03):
    n = d.shape[0]
    out = np.empty(n, dtype=np.float32)
    for k in prange(n):
        x = d[k, 0]; y = d[k, 1]; z = d[k, 2]
        f = freq; a = 1.0; s = 0.0; norm = 0.0
        for o in range(octaves):
            s += a * gnoise(x * f + 17.3 * o, y * f - 9.1 * o, z * f + 3.7 * o, seed + o)
            norm += a
            a *= gain
            f *= lac
        out[k] = s / norm
    return out


@njit(cache=True, parallel=True)
def ridged(d, freq, octaves, seed, gain=0.5, lac=2.03):
    """1 on the ridge lines, falling to 0: sharp crests, as an old range's spurs."""
    n = d.shape[0]
    out = np.empty(n, dtype=np.float32)
    for k in prange(n):
        x = d[k, 0]; y = d[k, 1]; z = d[k, 2]
        f = freq; a = 1.0; s = 0.0; norm = 0.0; prev = 1.0
        for o in range(octaves):
            r = 1.0 - abs(gnoise(x * f + 5.1 * o, y * f + 11.9 * o, z * f - 7.3 * o, seed + 31 + o))
            r = r * r * prev
            prev = r
            s += a * r
            norm += a
            a *= gain
            f *= lac
        out[k] = s / norm
    return out


@njit(cache=True, parallel=True)
def warp(d, freq, amount, seed):
    """Directions pushed by a smooth field: domain warping, so no shape lines up with the noise's lattice."""
    n = d.shape[0]
    out = np.empty_like(d)
    for k in prange(n):
        x = d[k, 0]; y = d[k, 1]; z = d[k, 2]
        wx = gnoise(x * freq + 1.7, y * freq, z * freq, seed + 101)
        wy = gnoise(x * freq, y * freq + 2.9, z * freq, seed + 102)
        wz = gnoise(x * freq, y * freq, z * freq + 4.3, seed + 103)
        px = x + amount * wx; py = y + amount * wy; pz = z + amount * wz
        l = np.sqrt(px * px + py * py + pz * pz)
        out[k, 0] = px / l; out[k, 1] = py / l; out[k, 2] = pz / l
    return out
