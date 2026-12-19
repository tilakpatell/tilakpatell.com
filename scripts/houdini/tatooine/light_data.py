"""The light a baked tile holds (the Tatooine lead's spec, #3001 7785197438):
skyVisibility, ao2, ao50, bentNormal and horizon, on the height's own grid,
beside it and named in meta.json's masks.

    python light_data.py TILE_DIR [--region REGION_DIR]
    python light_data.py OUT_DIR --game public/tatooine/land

Plain Python (numpy, numba): no Houdini. `--region` gives a hero tile the
land around it, so its horizons run past its own edge. `--game` takes the
height the game draws (its baked `height.bin`, dunes and all) and makes
OUT_DIR a tile of it, so the shadows land where the game's ground is;
`scripts/tatooine/light.mjs OUT_DIR` then packs the result for the game.

The horizon is exact on the samples, not marched: each direction is a step
(di, dj) of the grid, so its rays run through samples, and one sweep along
each line with a convex hull (Timonen and Westerholm 2010) finds every
point's highest angle out to the region's edge. The eight the scene reads
are the grid's own; the sky's share is summed over 32.

  skyVisibility  the sky view factor (Dozier and Frew 1990): the cosine-weighted
                 share of the sky a point on the slope sees. Open level ground
                 is 1; an open slope of angle b is (1 + cos b) / 2.
  ao2, ao50      occlusion by what stands above the point's own tangent plane
                 within the radius, fading to none at it. An open slope is 1.
                 A grid too coarse for 2 m uses 1.5 cells; meta.json says so.
  bentNormal     the mean direction of the open sky (x east, y north, z up)
  horizon        h0 .. h7, degrees above level, from north clockwise; never below 0
"""
import argparse
import json
import math
import os
import struct
import sys
import time
import zlib

import numpy as np
from numba import njit, prange

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from relief import read_exr
from terrain_lib import bilinear_at, smoothstep, to8, write_exr, write_png


def directions():
    """The 32 steps (di east, dj north) with parts up to 3, by azimuth clockwise from north, and each one's share of the circle."""
    d = [(i, j) for i in range(-3, 4) for j in range(-3, 4) if math.gcd(i, j) == 1]
    d.sort(key=lambda s: math.atan2(s[0], s[1]) % (2 * math.pi))
    az = np.array([math.atan2(i, j) % (2 * math.pi) for i, j in d])
    gap = np.diff(np.concatenate([az, [az[0] + 2 * math.pi]]))
    return d, az, (gap + np.roll(gap, 1)) / 2


@njit(parallel=True, cache=True, fastmath=True)
def horizon_tan(h, di, dj, cell):
    """The tangent of the horizon's angle looking along (di, dj), 0 where nothing stands above level."""
    n0, n1 = h.shape
    out = np.zeros((n0, n1), np.float32)
    step = math.sqrt(di * di + dj * dj) * cell
    longest = max(n0, n1) // max(abs(di), abs(dj)) + 2
    # a line starts at the samples whose next step leaves the grid: |dj| rows and |di| columns
    for s_ in prange(n0):
        s = np.int64(s_)                                             # (prange counts unsigned)
        hull_t = np.empty(longest, np.float64)
        hull_h = np.empty(longest, np.float64)
        for i0 in range(n1):
            if 0 <= s + dj < n0 and 0 <= i0 + di < n1:
                continue
            j, i, t, top = s, i0, 0, 0
            while 0 <= j < n0 and 0 <= i < n1:
                z = float(h[j, i])
                # the hull's nearest point is dropped while the next one stands higher seen from here
                while top >= 2:
                    a = (hull_h[top - 1] - z) / (t - hull_t[top - 1])
                    b = (hull_h[top - 2] - z) / (t - hull_t[top - 2])
                    if b >= a:
                        top -= 1
                    else:
                        break
                if top:
                    v = (hull_h[top - 1] - z) / ((t - hull_t[top - 1]) * step)
                    if v > 0:
                        out[j, i] = v
                hull_t[top] = t
                hull_h[top] = z
                top += 1
                j -= dj
                i -= di
                t += 1
    return out


@njit(parallel=True, cache=True, fastmath=True)
def near_occlusion(h, gx, gz, dis, djs, share, cell, radius):
    """1 is open: the cosine-weighted share left by what rises above the tangent plane within the radius."""
    n0, n1 = h.shape
    out = np.empty((n0, n1), np.float32)
    for j_ in prange(n0):
        j = np.int64(j_)
        for i in range(n1):
            cosb = 1 / math.sqrt(1 + gx[j, i] ** 2 + gz[j, i] ** 2)
            total = 0.0
            for k in range(len(dis)):
                di, dj = dis[k], djs[k]
                step = math.sqrt(di * di + dj * dj) * cell
                rise = (gx[j, i] * di + gz[j, i] * dj) * cell
                best = 0.0
                m = 1
                while m * step <= radius:
                    a, b = j + m * dj, i + m * di
                    if a < 0 or b < 0 or a >= n0 or b >= n1:
                        break
                    up = (h[a, b] - h[j, i] - m * rise) * cosb
                    if up > 0:
                        r = m * step
                        s = up / math.sqrt(up * up + r * r) * (1 - (r / radius) ** 2)
                        if s > best:
                            best = s
                    m += 1
                total += share[k] * (1 - best * best)
            out[j, i] = total
    return out


def sky(h, cell, keep=None):
    """From every horizon: the view factor, the bent normal and the eight tangents. `keep` is the window kept (slices)."""
    keep = keep or (slice(None), slice(None))
    dirs, az, w = directions()
    gz, gx = np.gradient(h, cell)
    gx, gz = gx[keep].astype(np.float32), gz[keep].astype(np.float32)
    cosb = 1 / np.sqrt(1 + gx * gx + gz * gz)
    view = np.zeros(gx.shape, np.float32)
    bent = np.zeros((3,) + gx.shape, np.float32)
    eight = {}
    for (di, dj), a, share in zip(dirs, az, w):
        t = horizon_tan(h, di, dj, cell)[keep]
        if max(abs(di), abs(dj)) == 1:
            eight[int(round(math.degrees(a) / 45)) % 8] = t
        H = math.pi / 2 - np.arctan(t)                              # the horizon, from the zenith
        s2 = np.sin(H) ** 2
        side = H - np.sin(H) * np.cos(H)
        sa, ca = math.sin(a), math.cos(a)
        # cos(b) sin2(H) + sin(b) cos(a - aspect) (H - sin H cos H), the normal's level part being -grad * cos(b)
        view += np.float32(share / (2 * math.pi)) * cosb * (s2 - (gx * sa + gz * ca) * side)
        bent[0] += np.float32(share * sa) * side
        bent[1] += np.float32(share * ca) * side
        bent[2] += np.float32(share) * s2
    bent /= np.maximum(np.sqrt((bent ** 2).sum(0)), 1e-6)
    return np.clip(view, 0, 1), bent, np.stack([np.degrees(np.arctan(eight[k])) for k in range(8)]), (gx, gz)


def write_exr_channels(path, channels, half=True):
    """Named channels, ZIP scanlines, HALF or FLOAT; row 0 is the first row given."""
    names = sorted(channels)
    kind = '<f2' if half else '<f4'
    stack = [np.ascontiguousarray(channels[k], dtype=kind) for k in names]
    rows, cols = stack[0].shape

    def attr(name, typ, data):
        return name.encode() + b'\0' + typ.encode() + b'\0' + struct.pack('<i', len(data)) + data

    chlist = b''.join(k.encode() + b'\0' + struct.pack('<iB3xii', 1 if half else 2, 0, 1, 1) for k in names) + b'\0'
    box = struct.pack('<iiii', 0, 0, cols - 1, rows - 1)
    head = (struct.pack('<ii', 20000630, 2) + attr('channels', 'chlist', chlist) + attr('compression', 'compression', b'\x03')
            + attr('dataWindow', 'box2i', box) + attr('displayWindow', 'box2i', box) + attr('lineOrder', 'lineOrder', b'\0')
            + attr('pixelAspectRatio', 'float', struct.pack('<f', 1)) + attr('screenWindowCenter', 'v2f', struct.pack('<ff', 0, 0))
            + attr('screenWindowWidth', 'float', struct.pack('<f', 1)) + b'\0')

    def block(y):
        raw = np.frombuffer(b''.join(a[r].tobytes() for r in range(y, min(y + 16, rows)) for a in stack), np.uint8)
        d = np.concatenate([raw[0::2], raw[1::2]]).astype(np.int16)
        d[1:] = (d[1:] - d[:-1] + 128) & 255
        packed = zlib.compress(d.astype(np.uint8).tobytes(), 6)
        return packed if len(packed) < raw.size else raw.tobytes()

    from concurrent.futures import ThreadPoolExecutor
    ys = range(0, rows, 16)
    with ThreadPoolExecutor() as pool, open(path, 'wb') as f:
        f.write(head)
        at = f.tell()
        f.write(b'\0' * 8 * len(ys))
        table = []
        for y, data in zip(ys, pool.map(block, ys)):
            table.append(f.tell())
            f.write(struct.pack('<ii', y, len(data)) + data)
        f.seek(at)
        f.write(struct.pack(f'<{len(table)}Q', *table))


def game_tile(land, out):
    """The game's baked height (scripts/tatooine/bake.mjs: n×n uint16, h = lo + v/65535·(hi−lo), row 0 north)
    written as a tile: height.exr, row 0 north, and its meta.json."""
    meta = json.load(open(os.path.join(land, 'land.json'), encoding='utf8'))
    n, lo, hi = int(meta['n']), float(meta['lo']), float(meta['hi'])
    v = np.fromfile(os.path.join(land, 'height.bin'), '<u2')
    if v.size != n * n:
        raise SystemExit(f'height.bin holds {v.size} samples, not land.json\'s {n}²')
    h = (lo + v.reshape(n, n).astype(np.float64) / 65535 * (hi - lo)).astype(np.float32)
    os.makedirs(out, exist_ok=True)
    write_exr(os.path.join(out, 'height.exr'), h)
    tile = {'id': 'tatooine-game-land', 'kind': 'game', 'height': 'height.exr', 'metresPerPixel': float(meta['size']) / (n - 1),
            'n': n, 'rows': 'row 0 north, column 0 west', 'from': os.path.join(land, 'height.bin').replace(os.sep, '/'), 'masks': {}}
    json.dump(tile, open(os.path.join(out, 'meta.json'), 'w'), indent=1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tile')
    ap.add_argument('--region', help='the region round a hero tile')
    ap.add_argument('--pad', type=float, default=1000.0, help="metres of the region's land laid round the tile at its own cell")
    ap.add_argument('--game', help="the game's baked land (public/tatooine/land): its height.bin becomes the tile")
    a = ap.parse_args()
    if a.game:
        game_tile(a.game, a.tile)
    t0 = time.time()
    meta = json.load(open(os.path.join(a.tile, 'meta.json')))
    h = read_exr(os.path.join(a.tile, meta.get('height', 'height.exr')))[::-1].astype(np.float32)     # rows south first
    cell, n = float(meta['metresPerPixel']), h.shape[0]
    keep, far = None, None
    if a.region:
        rm = json.load(open(os.path.join(a.region, 'meta.json')))
        R = read_exr(os.path.join(a.region, rm.get('height', 'height.exr')))[::-1].astype(np.float32)
        rc, w = float(rm['metresPerPixel']), meta['window']
        half = (R.shape[0] - 1) * rc / 2
        p = int(a.pad / cell)
        ax = w['x0'] + (np.arange(-p, n + p)) * cell
        az_ = w['z0'] + (np.arange(-p, n + p)) * cell
        C, Rw = np.meshgrid((ax + half) / rc, (az_ + half) / rc)
        big = bilinear_at(R, Rw, C)
        e = np.minimum(np.arange(n), np.arange(n)[::-1]) * cell
        blend = smoothstep(0, 40, np.minimum.outer(e, e)).astype(np.float32)
        inner = h + float(meta['offsetToRegionM'])
        big[p:-p, p:-p] = big[p:-p, p:-p] * (1 - blend) + inner * blend
        keep = (slice(p, p + n), slice(p, p + n))
        # past the pad, the region's own horizons at its own cell
        _, _, far, _ = sky(R, rc)
        rr, cc = Rw[keep], C[keep]
        far = np.stack([bilinear_at(f, rr, cc) for f in far])
        h = big
    view, bent, horizon, _ = sky(h, cell, keep)
    if far is not None:
        # a horizon past the pad never falls below the region's, less what its coarser ground is out by
        horizon = np.maximum(horizon, far - 1.0)
    print(f'sky over 32 directions at {n}² in {time.time() - t0:.0f}s', flush=True)

    t0 = time.time()
    gz, gx = (g.astype(np.float32) for g in np.gradient(h, cell))
    dirs, _, w = directions()
    dis, djs = np.array([d[0] for d in dirs]), np.array([d[1] for d in dirs])
    share = w / w.sum()
    r2 = max(2.0, 1.5 * cell) * 1.5                                 # the fade reaches 0 at the radius: look half as far again
    eight = [k for k, d in enumerate(dirs) if max(abs(d[0]), abs(d[1])) == 1]
    ao2 = near_occlusion(h, gx, gz, dis[eight], djs[eight], np.full(8, 1 / 8), cell, r2)
    ao50 = near_occlusion(h, gx, gz, dis, djs, share, cell, 75.0)
    if keep:
        ao2, ao50 = ao2[keep], ao50[keep]
    print(f'occlusion in {time.time() - t0:.0f}s', flush=True)

    up = lambda q: np.ascontiguousarray(q[::-1])
    for name, v in (('skyVisibility', view), ('ao2', ao2), ('ao50', ao50)):
        write_png(os.path.join(a.tile, f'{name}.png'), up(to8(v, 0, 1)))
    write_exr_channels(os.path.join(a.tile, 'bentNormal.exr'), {c: up(b) for c, b in zip('RGB', bent)})
    write_exr_channels(os.path.join(a.tile, 'horizon.exr'), {f'h{k}': up(horizon[k]) for k in range(8)})
    meta['masks'].update(skyVisibility='skyVisibility.png', ao2='ao2.png', ao50='ao50.png', bentNormal='bentNormal.exr', horizon='horizon.exr')
    meta['light'] = {
        'script': 'scripts/houdini/tatooine/light_data.py', 'directions': len(dirs),
        'skyVisibility': 'sky view factor, cosine-weighted about the surface normal; an open slope of angle b is (1 + cos b) / 2',
        'ao2RadiusM': round(r2 / 1.5, 2), 'ao50RadiusM': 50, 'horizon': 'degrees above level, h0 north then clockwise by 45, never below 0; half float',
    }
    json.dump(meta, open(os.path.join(a.tile, 'meta.json'), 'w'), indent=1)
    for k, v in (('skyVisibility', view), ('ao2', ao2), ('ao50', ao50)):
        print(f'  {k}: mean {v.mean():.3f}, 1st percentile {np.percentile(v, 1):.3f}')
    print(f'  horizon: mean {horizon.mean():.2f} deg, highest {horizon.max():.1f} deg')


if __name__ == '__main__':
    main()
