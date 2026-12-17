"""Desert pavement: a mosaic of varnished clasts set in a skin of silt.

    python pavement.py [--surface desert_pavement] [--planet tatooine] [--small]

Built the way a pavement forms, not painted:
- the silt skin: a gently swelling surface with the vesicular millimetre
  relief of a silt scan;
- the clasts: sizes from a log-normal fitted to measured pavements, placed
  largest first, each where it fits without touching another (so the small
  ones fill the gaps between the big ones), until the measured cover is
  reached. Each is an angular convex stone with rounded edges and a flattish
  top, tilted a little, pressed into the silt so only part of it shows;
- its skin: the millimetre relief and grain of a rock scan, a different
  window of a different scan for every stone;
- fines banked against every stone (a collar), and granules of 2-8 mm lying
  on the silt between them;
- colour by kind: old varnish nearly black, young varnish brown, a few
  fresh pale limestone chips and dark chert, and a pale band just above the
  silt line where the stone was buried until lately.
"""
import argparse
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from ripples import stamp_granules


def clast_shape(rng, r_px):
    """A subangular convex outline: the hull of points on a jittered ellipse.
    Returns outward edge normals and offsets, in pixels about the centre."""
    from scipy.spatial import ConvexHull
    k = int(rng.integers(7, 13))
    ang = rng.uniform(0, 2 * math.pi, k)
    e = rng.uniform(0.6, 1.0)
    rot = rng.uniform(0, math.pi)
    rad = r_px * rng.uniform(0.82, 1.0, k)
    vx = rad * np.cos(ang)
    vy = rad * np.sin(ang) * e
    c, s = math.cos(rot), math.sin(rot)
    pts = np.stack([c * vx - s * vy, s * vx + c * vy], 1)
    eq = ConvexHull(pts).equations             # n . x + b <= 0 inside, n outward and unit
    return eq[:, 0], eq[:, 1], -eq[:, 2], e


def make(name, s, r, small=False, log=print):
    p = s['pavement']
    tpm = r['texelsPerM']
    tile = r['tileM'] if not small else 1.0
    N = int(round(tile * tpm))
    px = tile / N
    rng = np.random.default_rng(7)
    t0 = time.time()
    log(f'{name}: {N}x{N} over {tile} m')

    # the silt skin
    silt = lib.spectral(N, tile, 0.5, tile, 1.8, seed=3) * 0.006
    sd = lib.read_scan(s['silt'], 'disp', tpm, N)
    silt += lib.highpass(sd, 24) / (lib.highpass(sd, 24).std() + 1e-9) * 0.0007
    sc = lib.read_scan(s['silt'], 'diff', tpm, N)
    scl = lib.luminance(sc)
    silt_tex = lib.highpass(scl, 30) / (scl.mean() + 1e-6)

    A = s['albedo']
    col = np.array(A['silt'], np.float32)[None, None] * (1 + 0.6 * silt_tex[..., None])
    stone_h = np.full((N, N), -1.0, np.float32)
    stone_id = np.zeros((N, N), np.int32)
    occ = np.zeros((N, N), bool)

    # the rock skins: three scans, full size, read once
    skins = []
    for asset in s['scans']:
        d = lib.read_scan(asset, 'disp', tpm, N)
        d = lib.highpass(d, 30)
        d /= d.std() + 1e-9
        c = lib.luminance(lib.read_scan(asset, 'diff', tpm, N))
        c = lib.highpass(c, 30) / (c.mean() + 1e-6)
        skins.append((d.astype(np.float32), c.astype(np.float32)))
    log(f'  scans read ({time.time() - t0:.0f}s)')

    kinds = list(s['kinds'].keys())
    kp = np.array([s['kinds'][k] for k in kinds])
    kp /= kp.sum()
    tones = {k: np.array(A[k], np.float32) for k in kinds}

    # sizes: draw until their areas reach the cover, then place largest first
    target = p['cover'] * tile * tile
    sizes, area = [], 0.0
    while area < target * 3.0:
        d = math.exp(math.log(p['sizeLogMeanM']) + p['sizeLogSigma'] * rng.standard_normal())
        if p['sizeM'][0] <= d <= p['sizeM'][1]:
            sizes.append(d)
            area += math.pi / 4 * d * d * 0.75
    sizes.sort(reverse=True)
    placed = 0
    covered = 0
    for sid, d in enumerate(sizes, 1):
        rpx = d / 2 / px
        nx, ny, off, e = clast_shape(rng, rpx)
        R = int(math.ceil(rpx)) + 2
        jj, ii = np.meshgrid(np.arange(-R, R + 1), np.arange(-R, R + 1))
        lin = nx[:, None, None] * jj[None] + ny[:, None, None] * ii[None] - off[:, None, None]
        dist = np.max(lin, axis=0)
        # a soft maximum of the edge planes: the same outline, but a top with
        # no creases along the lines where two edges' distances meet
        T = max(1.0, 0.22 * rpx)
        soft = dist + T * np.log(np.sum(np.exp((lin - dist[None]) / T), axis=0))
        inside = dist < 0
        gap = dist < 1.5                       # a hair of silt between stones
        for _ in range(60):
            cy, cx = int(rng.integers(0, N)), int(rng.integers(0, N))
            rows = (cy + ii) % N
            cols = (cx + jj) % N
            if not occ[rows, cols][gap].any():
                break
        else:
            continue
        occ[rows[inside], cols[inside]] = True
        covered += int(inside.sum())
        placed += 1
        # the stone: thickness about half its width, a part of it above the silt
        thick = d * rng.uniform(0.35, 0.6)
        above = float(np.clip(d * rng.uniform(*p['exposed']), p['aboveM'][0], p['aboveM'][1]))
        # a convex top over the whole stone, flatter or rounder by the stone (the rest of it is under the silt)
        inr = max(2.0, float(-soft.min()))
        u = np.clip(-soft / inr, 0, 1)
        prof = 1 - (1 - u) ** rng.uniform(*p['roundness'])
        t = np.clip(-dist / max(2.0, inr * 0.35), 0, 1)     # the rim, where varnish thins
        tilt = rng.normal(0, 0.06, 2)
        top = silt[cy, cx] + above + (tilt[0] * jj + tilt[1] * ii) * px
        k = int(rng.integers(0, len(skins)))
        oy, ox = int(rng.integers(0, N)), int(rng.integers(0, N))
        sk_h = skins[k][0][(rows + oy) % N, (cols + ox) % N]
        sk_c = skins[k][1][(rows + oy) % N, (cols + ox) % N]
        hs = (top - above) + prof * above + sk_h * min(0.0012, d * 0.03) * prof
        old = stone_h[rows, cols]
        stone_h[rows, cols] = np.where(inside, np.maximum(old, hs), old)
        stone_id[rows[inside], cols[inside]] = sid
        kind = kinds[int(rng.choice(len(kinds), p=kp))]
        tone = tones[kind] * rng.uniform(0.8, 1.2)
        if kind.startswith('varnish'):
            # varnish thins toward the edges and is gone just above the silt line
            v = np.clip(t * 1.6, 0, 1)[..., None]
            tone_px = tone[None, None] * v + np.array(A['varnishYoung'], np.float32)[None, None] * 1.25 * (1 - v)
        else:
            tone_px = np.broadcast_to(tone[None, None], inside.shape + (3,))
        cpx = tone_px * (1 + p['skinContrast'] * sk_c[..., None])
        cur = col[rows, cols]
        col[rows, cols] = np.where(inside[..., None], cpx, cur)
        if placed % 4000 == 0:
            log(f'  {placed} stones, cover {covered / N / N:.2f} ({time.time() - t0:.0f}s)')
        if covered / (N * N) >= p['cover']:
            break
    cover = covered / (N * N)
    log(f'  {placed} stones placed, cover {cover:.2f} ({time.time() - t0:.0f}s)')

    # fines banked against the stones, then the surface is the higher of silt and stone
    stone_mask = (stone_h > -0.5).astype(np.float32)
    collar = np.clip(lib.blur(stone_mask, 0.004 / px) * 1.6, 0, 1) * p['collarM']   # fines banked against the stones' feet
    ground = silt + collar
    h = np.maximum(ground, np.where(stone_h > -0.5, stone_h, -1.0))
    on_silt = h <= ground + 1e-6
    col = np.where((on_silt & (stone_mask > 0))[..., None], np.array(A['silt'], np.float32)[None, None] * (1 + 0.6 * silt_tex[..., None]), col)

    # granules on the silt between stones
    f = p['fines']
    cnt = int(f['perM2'] * tile * tile)
    ys, xs = rng.random(cnt) * N, rng.random(cnt) * N
    keep = on_silt[ys.astype(int), xs.astype(int)]
    ys, xs = ys[keep], xs[keep]
    sz = np.exp(rng.uniform(math.log(f['sizeM'][0]), math.log(f['sizeM'][1]), len(xs)))
    gt = np.array([A['varnishYoung'], A['freshLimestone'], A['chert'], A['silt']], np.float32)
    stamp_granules(h, col, xs, ys, sz, gt[rng.integers(0, len(gt), len(xs))] * 1.1, px, rng)

    R_ = s['roughness']
    rough = np.where(stone_mask > 0, R_['varnish'], R_['silt']).astype(np.float32)
    rough = np.where(on_silt, R_['silt'], rough)
    d = lib.out_dir(name if not small else name + '_small')
    meta = {
        'name': name, 'what': s['what'], 'tileM': tile, 'texelsPerM': N / tile, 'px': N,
        'height': lib.write_height(d, h, 'metres; silt skin, clasts, collars, granules'),
        'albedo': lib.write_albedo(d, np.clip(col, 0.01, 0.9)),
        'rough': lib.write_rough(d, rough),
        'measured': {'stones': placed, 'cover': round(cover, 3), 'reliefRangeCm': round(float(h.max() - h.min()) * 100, 2),
                     'meanAlbedo': [round(float(x), 3) for x in col.reshape(-1, 3).mean(0, dtype=np.float64)]},
        'scans': s['scans'] + [s['silt']], 'recipe': s,
    }
    lib.write_meta(d, meta)
    lib.write_preview(d, col, h, px)
    log(f'  wrote {d} ({time.time() - t0:.0f}s)')
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--surface', default='desert_pavement')
    ap.add_argument('--planet', default='tatooine')
    ap.add_argument('--small', action='store_true')
    a = ap.parse_args()
    r = lib.recipe(a.planet)
    make(a.surface, r['surfaces'][a.surface], r, small=a.small)


if __name__ == '__main__':
    main()
