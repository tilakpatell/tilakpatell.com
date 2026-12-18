"""Wind-rippled sand, grown by a sand-transport model rather than drawn.

    python ripples.py [--surface wash_sand_rippled] [--planet tatooine] [--small]

The ripples come from Nishimori and Ouchi's model (Phys. Rev. Lett. 71: 197,
1993) on a periodic grid: each step every cell lifts a little sand
(saltation) and drops it a hop downwind, the hop longer from higher ground,
then the bed relaxes by creep. Ripples grow from flat noise at a spacing set
by the hop, with a gentle stoss, a steep lee and the forks and dead ends real
fields have. Their height is then scaled to the recipe's measured height.

On top, at the map's full resolution (recipe `texelsPerM`): a low swell
(10-50 cm band), grains from the scans (millimetres), coarse grains gathered
on the crests, dark heavy minerals in a line along each trough, and a few
granules sitting in the troughs. Writes height, albedo,
roughness, a lit preview and surface.json to the shared surfaces folder.
"""
import argparse
import math
import os
import sys
import time
import zlib

import numpy as np
from numba import njit, prange

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib


@njit(cache=True)
def _saltate_rows(h, out, lift, hop0, hop_h, ux, uy, r0, r1):
    n = h.shape[0]
    for i in range(r0, r1):
        for j in range(n):
            L = hop0 + hop_h * h[i, j]
            if L < 1.0:
                L = 1.0
            fx = j + ux * L
            fy = i + uy * L
            j0 = int(math.floor(fx))
            i0 = int(math.floor(fy))
            tx = fx - j0
            ty = fy - i0
            a = i0 % n
            b = (i0 + 1) % n
            c = j0 % n
            d = (j0 + 1) % n
            out[a, c] += lift * (1 - tx) * (1 - ty)
            out[a, d] += lift * tx * (1 - ty)
            out[b, c] += lift * (1 - tx) * ty
            out[b, d] += lift * tx * ty


@njit(parallel=True, cache=True)
def _saltate(h, out, lift, hop0, hop_h, ux, uy):
    """Every cell lifts `lift` and drops it a hop downwind. Rows go in blocks
    of 64, even blocks then odd ones, so no two threads write the same row
    (a hop crosswind is a few rows at most)."""
    n = h.shape[0]
    for i in prange(n):
        for j in range(n):
            out[i, j] -= lift
    B = 64
    nb = (n + B - 1) // B
    for parity in range(2):
        for k in prange(nb // 2 + 1):
            blk = 2 * k + parity
            if blk < nb:
                _saltate_rows(h, out, lift, hop0, hop_h, ux, uy, blk * B, min(n, blk * B + B))


@njit(parallel=True, cache=True)
def _creep(h, out, D):
    n = h.shape[0]
    for i in prange(n):
        u = (i - 1) % n
        dn = (i + 1) % n
        for j in range(n):
            l = (j - 1) % n
            r = (j + 1) % n
            nn = h[u, j] + h[dn, j] + h[i, l] + h[i, r]
            nnn = h[u, l] + h[u, r] + h[dn, l] + h[dn, r]
            out[i, j] = h[i, j] + D * (nn / 6.0 + nnn / 12.0 - h[i, j])


def grow(n, p, seed, log=print):
    """The model, in units of grid cells and of `lift`. Returns the bed."""
    rng = np.random.default_rng(seed)
    h = (rng.random((n, n)) * 0.5).astype(np.float64)
    seed_amp = p.get('seedStraight', 0.0)
    if seed_amp:
        # a weak train of straight crests across the wind, as ripples arriving from upwind
        # would leave; the model keeps or breaks it, making its own forks and ends
        jj = np.arange(n)[None, :]
        k = max(1, round(n / (p['hopCells'] * 3.5)))
        wob = lib.spectral(n, 1.0, 0.25, 1.0, 1.5, seed=seed + 7) * 0.6
        h += seed_amp * np.sin(2 * math.pi * k * jj / n + wob)
    tmp = np.empty_like(h)
    base = math.radians(p['windDeg'])
    wander = math.radians(p['windWanderDeg'])
    t0 = time.time()
    for s in range(p['steps']):
        a = base + wander * math.sin(s * 0.013 + seed) + wander * 0.3 * rng.standard_normal()
        tmp[:] = h
        _saltate(h, tmp, p['lift'], float(p['hopCells']), p['hopPerHeight'], math.cos(a), -math.sin(a))
        _creep(tmp, h, p['creep'])
        if s % 500 == 0:
            log(f'  step {s} spread {h.std():.3f} ({time.time() - t0:.0f}s)')
    return (h - h.mean()).astype(np.float32)


def wavelength(h, cell):
    """The dominant spacing along the rows, from the power spectrum."""
    F = np.abs(np.fft.rfft(h - h.mean(), axis=1)) ** 2
    P = F.mean(axis=0)
    P[:2] = 0
    k = int(np.argmax(P))
    return h.shape[1] * cell / k


def make(name, s, r, small=False, log=print):
    p = s['ripples']
    tpm = r['texelsPerM']
    tile = r['tileM'] if not small else 1.0
    cell = p['cellM']
    n = int(round(tile / cell))
    log(f'{name}: ripple model {n}x{n} at {cell * 1000:.1f} mm')
    # the model is the slow part: keep its bed, keyed by its numbers, so a change downstream reruns in seconds
    key = '_'.join(str(p[k]) for k in ('cellM', 'windDeg', 'windWanderDeg', 'steps', 'lift', 'hopCells', 'hopPerHeight', 'creep'))
    cache = os.path.join(lib.out_dir(name if not small else name + '_small'), f'model_{n}_{zlib.crc32(key.encode()):08x}.npy')
    if os.path.exists(cache):
        h = np.load(cache)
    else:
        h = grow(n, p, seed=11, log=log)
        np.save(cache, h)
    lam = wavelength(h, cell)
    # crest to trough, measured as the 2nd to 98th percentile, set to the recipe's height
    spread = np.percentile(h, 98) - np.percentile(h, 2)
    h = h * (p['heightM'] / spread)
    log(f'  spacing {lam * 100:.1f} cm (recipe {p["wavelengthM"] * 100:.1f}), height {p["heightM"] * 1000:.1f} mm')

    # to the map's resolution, band-limited so the crests stay sharp and seamless
    up = int(round(tile * tpm / n))
    N = n * up
    px = tile / N
    h = lib.upsample(h, up) if up > 1 else h
    z = (h - h.mean()) / (h.std() + 1e-9)
    crest = lib.smoothstep(0.2, 0.9, z)                                     # where coarse grains gather
    # heavy minerals (dark, dense) left in a thin line along each trough, as wind sorts them
    heavy = lib.smoothstep(-0.9, -1.6, z) * np.clip(1 + 0.6 * lib.spectral(N, tile, 0.05, 1.0, 1.0, seed=23), 0, 2)

    # the swell: wash bedforms and old dune scars under the ripples
    sw = s['swell']
    swell = lib.spectral(N, tile, sw['wavelengthM'][0], min(sw['wavelengthM'][1], tile), 1.6, seed=21)
    h = h + swell * sw['heightM'] / 4

    # grains: the scans' own millimetre relief and colour, three blended so none repeats
    scans = s['scans']
    w = [lib.spectral(N, tile, 0.15, tile, 1.0, seed=31 + k) for k in range(len(scans))]
    wsum = sum(np.exp(2.5 * x) for x in w)
    gh = np.zeros((N, N), np.float32)
    gc = np.zeros((N, N, 3), np.float32)
    for k, asset in enumerate(scans):
        wk = np.exp(2.5 * w[k]) / wsum
        d = lib.read_scan(asset, 'disp', tpm, N)
        c = lib.read_scan(asset, 'diff', tpm, N)
        gh += wk * lib.highpass(d, 1)                        # under half a millimetre: grains, not the scan's clods and humps
        cl = lib.luminance(c)
        gc += wk[..., None] * (lib.highpass(cl, 6) / (cl.mean() + 1e-6))[..., None]
    gh = gh / (gh.std() + 1e-9) * s['grainReliefM']           # grain relief, a fraction of a millimetre
    h = h + gh

    A = s['albedo']
    sand = np.array(A['sand'], np.float32)
    coarse = np.array(A['coarse'], np.float32)
    col = sand[None, None] * (1 - crest[..., None]) + coarse[None, None] * crest[..., None]
    hv = np.clip(heavy * A.get('heavyCover', 0.0), 0, 1)[..., None]
    col = col * (1 - hv) + np.array(A['heavy'], np.float32)[None, None] * hv
    col = col * (1 + 0.55 * gc)                              # grain to grain, as the scans show it
    # grain by grain: a texel (0.5 mm) holds a few grains of quartz, feldspar
    # and dark lithics, so its colour scatters about the mean, with now and
    # then a dark grain or a clear bright one: the salt and pepper of sand in
    # every close photograph
    gs = s.get('grainSpeckle', {'sigma': 0.16, 'dark': 0.03, 'darkTone': 0.45, 'bright': 0.02, 'brightTone': 1.35})
    grng = np.random.default_rng(61)
    sp = np.exp(gs['sigma'] * grng.standard_normal((N, N)).astype(np.float32))
    u = grng.random((N, N), dtype=np.float32)
    sp = np.where(u < gs['dark'], gs['darkTone'], np.where(u > 1 - gs['bright'], gs['brightTone'], sp)).astype(np.float32)
    col = col * sp[..., None]
    del sp, u
    hue = lib.spectral(N, tile, 0.3, tile, 1.2, seed=41)
    col = col * (1 + 0.04 * hue[..., None] * np.array([1.0, 0.6, 0.2], np.float32))

    # granules: a few pebbles of 2-12 mm, mostly in the troughs, half buried
    g = s['granules']
    rng = np.random.default_rng(51)
    count = int(g['perM2'] * tile * tile)
    ys, xs = rng.random(count) * N, rng.random(count) * N
    trough = 1 - crest
    keep = rng.random(count) < (1 - g['inTroughs']) + g['inTroughs'] * trough[ys.astype(int), xs.astype(int)]
    ys, xs = ys[keep], xs[keep]
    sizes = np.exp(rng.uniform(np.log(g['sizeM'][0]), np.log(g['sizeM'][1]), len(xs)))
    tones = np.array(A['granule'], np.float32)
    kinds = rng.integers(0, len(tones), len(xs))
    stamp_granules(h, col, xs, ys, sizes, tones[kinds], px, rng)

    rough = np.full((N, N), np.mean(s['roughness']), np.float32) + (s['roughness'][1] - s['roughness'][0]) * 0.5 * np.clip(gc[..., 0] * 4, -1, 1)
    d = lib.out_dir(name if not small else name + '_small')
    meta = {
        'name': name, 'what': s['what'], 'tileM': tile, 'texelsPerM': N / tile, 'px': N,
        'height': lib.write_height(d, h, 'metres; ripples, swell, grains and granules'),
        'albedo': lib.write_albedo(d, np.clip(col, 0.01, 0.9)),
        'rough': lib.write_rough(d, rough),
        'measured': {'rippleSpacingCm': round(lam * 100, 2), 'rippleHeightMm': p['heightM'] * 1000,
                     'reliefRangeCm': round(float(h.max() - h.min()) * 100, 2), 'meanAlbedo': [round(float(x), 3) for x in col.reshape(-1, 3).mean(0, dtype=np.float64)]},
        'scans': scans, 'recipe': s,
    }
    lib.write_meta(d, meta)
    lib.write_preview(d, col, h, px)
    log(f'  wrote {d}: {N}px over {tile} m, relief {meta["measured"]["reliefRangeCm"]} cm')
    return d


def stamp_granules(h, col, xs, ys, sizes, tones, px, rng):
    N = h.shape[0]
    for x, y, sz, tone in zip(xs, ys, sizes, tones):
        r = sz / 2 / px
        R = int(math.ceil(r * 1.3)) + 1
        ii, jj = np.mgrid[-R:R + 1, -R:R + 1]
        ang = rng.uniform(0, math.pi)
        e = rng.uniform(0.6, 1.0)
        u = (jj * math.cos(ang) + ii * math.sin(ang)) / r
        v = (-jj * math.sin(ang) + ii * math.cos(ang)) / (r * e)
        q = u * u + v * v
        inside = q < 1
        top = np.sqrt(np.clip(1 - q, 0, 1)) * sz * 0.35 * e     # rounded, flattish, half sunk
        rows = (int(y) + ii) % N
        cols = (int(x) + jj) % N
        base = h[int(y) % N, int(x) % N] - sz * 0.12
        new = np.where(inside, np.maximum(h[rows, cols], base + top), h[rows, cols])
        h[rows, cols] = new
        shade = tone * rng.uniform(0.85, 1.15)
        col[rows, cols] = np.where(inside[..., None], shade[None, None], col[rows, cols])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--surface', default='wash_sand_rippled')
    ap.add_argument('--planet', default='tatooine')
    ap.add_argument('--small', action='store_true', help='a 1 m tile, to tune the model fast')
    a = ap.parse_args()
    r = lib.recipe(a.planet)
    make(a.surface, r['surfaces'][a.surface], r, small=a.small)


if __name__ == '__main__':
    main()
