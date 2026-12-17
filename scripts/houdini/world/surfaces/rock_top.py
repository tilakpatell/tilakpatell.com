"""The top of a hard bed (the limestone cap): jointed slabs, pitted, chipped,
with sand lying in the joints and the pits.

    python rock_top.py [--surface limestone_cap] [--planet tatooine] [--small]

- Joints: a systematic set running the length of the tile, then cross
  joints that stop against them (T-junctions, as in bedded limestone), each
  joint its own width, depth and gentle wander. Their spacing is the
  recipe's measured range.
- Slabs: each block between joints sits a little higher or lower and tilts.
- Edges: rounded by weathering, and broken by chips whose faces are fresh.
- Solution pits: bowls of 1-7 cm on the old surface.
- Relief: a gentle swell, then the rock scans' own centimetre-to-millimetre
  relief, three scans blended so none repeats.
- Sand fills the joints and the pit floors to a level (blend by height:
  the sand is where the rock is low, never faded over it).
Everything is periodic over the tile.
"""
import argparse
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib


def periodic_wobble(rng, n_terms, tile, amp):
    """A smooth periodic function of one coordinate (a joint's wander)."""
    ks = rng.integers(1, 13, n_terms)
    ph = rng.uniform(0, 2 * math.pi, n_terms)
    a = rng.normal(0, amp / math.sqrt(n_terms), n_terms) / ks
    return lambda t: sum(a[i] * np.sin(2 * math.pi * ks[i] * t / tile + ph[i]) for i in range(n_terms))


def spacing_positions(rng, tile, lo, hi):
    """Joint positions across a periodic span, gaps within [lo, hi] scaled to fit."""
    gaps = []
    while sum(gaps) < tile:
        gaps.append(rng.uniform(lo, hi))
    if len(gaps) > 1 and sum(gaps) - tile > gaps[-1] / 2:
        gaps.pop()
    gaps = np.array(gaps) * tile / sum(gaps)
    return np.cumsum(gaps) - gaps[0] * rng.uniform(0, 1)


def wrapdist(a, tile):
    a = np.mod(a, tile)
    return np.minimum(a, tile - a)


def make(name, s, r, small=False, log=print):
    p = s['rock']
    tpm = r['texelsPerM']
    tile = r['tileM'] if not small else 2.0
    N = int(round(tile * tpm))
    px = tile / N
    rng = np.random.default_rng(5)
    t0 = time.time()
    log(f'{name}: {N}x{N} over {tile} m')
    ax = (np.arange(N, dtype=np.float32) + 0.5) * px
    X, Y = np.meshgrid(ax, ax)

    lo, hi = p['jointSpacingM']
    # the systematic set, along y
    xs = spacing_positions(rng, tile, lo, hi)
    dA = np.full((N, N), 1e9, np.float32)
    col_id = np.zeros((N, N), np.int32)
    wA = np.zeros((N, N), np.float32)
    deepA = np.zeros((N, N), np.float32)
    wobs = [periodic_wobble(rng, 8, tile, p.get('jointWanderM', 0.12)) for _ in xs]
    offs = []
    for i, x0 in enumerate(xs):
        d = (X - x0 - wobs[i](Y)).astype(np.float32)
        offs.append(np.mod(d, tile))
        dd = wrapdist(d, tile)
        nearer = dd < dA
        dA = np.where(nearer, dd, dA)
        wA = np.where(nearer, rng.uniform(*p['jointWidthM']), wA)
        deepA = np.where(nearer, rng.uniform(*p['jointDepthM']), deepA)
    # the column each pixel is in: count of joints left of it (wrapped)
    col_id = np.argmin(np.stack(offs), axis=0).astype(np.int32)
    del offs
    log(f'  {len(xs)} systematic joints ({time.time() - t0:.0f}s)')

    # cross joints, each column its own, stopping at the systematic ones
    dB = np.full((N, N), 1e9, np.float32)
    wB = np.zeros((N, N), np.float32)
    deepB = np.zeros((N, N), np.float32)
    slab = np.zeros((N, N), np.int32)
    for c in range(len(xs)):
        m = col_id == c
        ys = spacing_positions(rng, tile, lo * 0.7, hi * 0.9)
        best = np.full(m.sum(), 1e9, np.float32)
        Xm, Ym = X[m], Y[m]
        ids = np.zeros(m.sum(), np.int32)
        offB = []
        xl = np.mod(Xm - xs[c] - wobs[c](Ym), tile)      # from the column's own (wandering) left joint
        for j, y0 in enumerate(ys):
            wob = periodic_wobble(rng, 6, tile, p.get('jointWanderM', 0.12) * 0.7)
            slant = math.tan(math.radians(rng.uniform(-1, 1) * p.get('crossSlantDeg', 20)))
            dy = (Ym - y0 - wob(Xm) - slant * xl).astype(np.float32)
            dd = wrapdist(dy, tile)
            nearer = dd < best
            best = np.where(nearer, dd, best)
            offB.append(np.mod(dy, tile))
        ids = np.argmin(np.stack(offB), axis=0)
        dB[m] = best
        wB[m] = rng.uniform(*p['jointWidthM']) * 0.8
        deepB[m] = rng.uniform(*p['jointDepthM']) * 0.8
        slab[m] = c * 100 + ids
    log(f'  cross joints ({time.time() - t0:.0f}s)')

    useA = dA < dB
    dist = np.where(useA, dA, dB)
    width = np.where(useA, wA, wB) * np.clip(1 + 0.7 * lib.spectral(N, tile, 0.05, 0.8, 1.0, seed=17), 0.25, 2.5)
    depth = np.where(useA, deepA, deepB)

    # each slab: its own level and tilt
    uniq, inv = np.unique(slab, return_inverse=True)
    inv = inv.reshape(N, N)
    lev = rng.normal(0, p['slabStepM'] / 2, len(uniq)).astype(np.float32)
    tx = rng.normal(0, 0.008, len(uniq)).astype(np.float32)
    ty = rng.normal(0, 0.008, len(uniq)).astype(np.float32)
    # tilt about each slab's own middle, measured round the wrap, so the tile stays periodic
    ang = 2 * math.pi / tile
    cnt = np.bincount(inv.ravel()).astype(np.float64)
    cxs = np.arctan2(np.bincount(inv.ravel(), np.sin(X * ang).ravel()), np.bincount(inv.ravel(), np.cos(X * ang).ravel())) / ang
    cys = np.arctan2(np.bincount(inv.ravel(), np.sin(Y * ang).ravel()), np.bincount(inv.ravel(), np.cos(Y * ang).ravel())) / ang
    dx = np.mod(X - cxs[inv] + tile / 2, tile) - tile / 2
    dy = np.mod(Y - cys[inv] + tile / 2, tile) - tile / 2
    # a sine, near straight over a slab, so a slab that spans the whole wrap has no step at it
    h = (lev[inv] + (tx[inv] * np.sin(ang * dx) + ty[inv] * np.sin(ang * dy)) / ang).astype(np.float32)
    del cnt
    h = h + lib.spectral(N, tile, 0.15, tile, 1.8, seed=8) * p['reliefM'] / 3

    # the scans' relief: centimetres to millimetres
    weights = [lib.spectral(N, tile, 0.3, tile, 1.0, seed=60 + k) for k in range(len(s['scans']))]
    wsum = sum(np.exp(2.0 * w) for w in weights)
    sh = np.zeros((N, N), np.float32)
    stex = np.zeros((N, N), np.float32)
    for k, asset in enumerate(s['scans']):
        wk = np.exp(2.0 * weights[k]) / wsum
        d = lib.read_scan(asset, 'disp', tpm, N)
        d = lib.highpass(d, 0.12 / px)
        sh += wk * d / (d.std() + 1e-9)
        c = lib.luminance(lib.read_scan(asset, 'diff', tpm, N))
        stex += wk * lib.highpass(c, 0.05 / px) / (c.mean() + 1e-6)
    h = h + sh * 0.004
    log(f'  scans ({time.time() - t0:.0f}s)')

    # weathered, rounded joint edges, then the open joint itself
    R = p['edgeRoundM']
    top = h.copy()                                      # the slab's top before its edges round: the joints' brim
    e = np.clip((dist - width / 2) / R, 0, 1)
    h = h - R * 0.7 * (1 - np.sqrt(1 - (1 - e) ** 2))
    in_joint = dist < width / 2
    h = np.where(in_joint, h - depth, h)

    # chips off the slab edges: angular pieces gone, their faces fresh and paler
    from pavement import clast_shape
    fresh = np.zeros((N, N), np.float32)
    edge_rows, edge_cols = np.nonzero((dist > width / 2) & (dist < width / 2 + 0.01))
    nchip = int(p.get('chipsPerM', 6) * tile * tile * 1.5)
    for _ in range(nchip):
        k = int(rng.integers(0, len(edge_rows)))
        cy, cx = int(edge_rows[k]), int(edge_cols[k])
        rpx = math.exp(rng.uniform(math.log(0.012), math.log(0.07))) / px
        nx, ny, off, _ = clast_shape(rng, rpx)
        Rr = int(rpx) + 2
        jj, ii = np.meshgrid(np.arange(-Rr, Rr + 1), np.arange(-Rr, Rr + 1))
        dd = np.max(nx[:, None, None] * jj[None] + ny[:, None, None] * ii[None] - off[:, None, None], axis=0)
        inside = dd < 0
        rows, cols = (cy + ii) % N, (cx + jj) % N
        # a fracture face that dips toward the joint
        dep = rng.uniform(0.004, 0.025) * np.clip(-dd / (rpx * 0.5), 0, 1) ** 0.5
        h[rows, cols] = np.where(inside, h[rows, cols] - dep, h[rows, cols])
        fresh[rows, cols] = np.where(inside, np.maximum(fresh[rows, cols], 1.0), fresh[rows, cols])

    # solution pits
    pp = p['pits']
    cnt = int(pp['perM2'] * tile * tile)
    pit_floor = np.zeros((N, N), bool)
    for _ in range(cnt):
        cx, cy = rng.uniform(0, N), rng.uniform(0, N)
        rr = math.exp(rng.uniform(math.log(pp['radiusM'][0]), math.log(pp['radiusM'][1]))) / px
        dp = rng.uniform(*pp['depthM'])
        Rr = int(rr) + 2
        jj, ii = np.meshgrid(np.arange(-Rr, Rr + 1), np.arange(-Rr, Rr + 1))
        th = np.arctan2(ii, jj)
        rad = rr * (1 + sum(rng.uniform(0, 0.25) * np.sin(k * th + rng.uniform(0, 6.3)) for k in (2, 3, 5)))
        q = (jj * jj + ii * ii) / (rad * rad)
        bowl = np.clip((1 - q) * 3, 0, 1) ** 0.5 * dp        # steep sides, a flat floor
        rows, cols = (int(cy) + ii) % N, (int(cx) + jj) % N
        h[rows, cols] -= bowl
        pit_floor[rows, cols] |= q < 0.8
    log(f'  {cnt} pits ({time.time() - t0:.0f}s)')

    # sand in the lows: joints filled to a level, pit floors dusted. By height, never faded.
    local = lib.blur(h, 0.06 / px)
    fill = np.where(in_joint, h + depth * rng.uniform(0.35, 0.8), h)
    # arid caprock joints are packed with sand nearly to the brim: only a finger's depth shows
    brim = rng.uniform(*p.get('jointShowM', [0.005, 0.025]))
    show = brim * np.clip(1 + 0.6 * lib.spectral(N, tile, 0.1, 1.0, 1.0, seed=18), 0.3, 2.0)
    sand_level = np.maximum(h, np.where(in_joint, lib.blur(top, 0.02 / px) - R * 0.7 - show, h))
    del top
    sand_level = np.where(pit_floor & (rng.random() < 2), np.maximum(sand_level, np.minimum(h + 0.006, lib.blur(h, 0.01 / px) - 0.001)), sand_level)
    sand = (sand_level - h) > 0.0005
    grain = lib.spectral(N, tile, 0.001, 0.02, 0.2, seed=14) * 0.0004
    h = np.where(sand, sand_level + grain, h)
    del fill

    # no face steeper than the recipe allows: displacement smears a near-vertical wall into streaks
    t1 = time.time()
    h = lib.limit_slope(h.astype(np.float32), px, p.get('maxSlopeDeg', 65))
    log(f'  slopes limited to {p.get("maxSlopeDeg", 65)} degrees ({time.time() - t1:.0f}s)')

    A = s['albedo']
    weath = np.array(A['weathered'], np.float32)
    fr = np.array(A['fresh'], np.float32)
    sd = np.array(A['sandInJoints'], np.float32)
    patina = lib.smoothstep(-1.5, 1.5, lib.spectral(N, tile, 0.05, 1.5, 1.2, seed=15))
    base = weath[None, None] * (0.7 + 0.6 * patina[..., None])
    # rock varnish in patches on the old, exposed faces: thin, dark brown, glossier
    vc = A.get('varnishCover', 0.0)
    if vc > 0:
        vn = lib.spectral(N, tile, 0.02, 1.0, 1.4, seed=16)
        thr = np.quantile(vn[::16, ::16], 1 - vc)
        varn = lib.smoothstep(thr, thr + 0.6, vn) * (1 - fresh)
        base = base * (1 - varn[..., None]) + np.array(A['varnish'], np.float32)[None, None] * varn[..., None]
    else:
        varn = np.zeros((N, N), np.float32)
    base = base * (1 - fresh[..., None]) + fr[None, None] * fresh[..., None]
    base = base * (1 + 0.8 * stex[..., None])
    col = np.where(sand[..., None], sd[None, None] * (1 + 0.15 * stex[..., None]), base)
    rough = np.where(sand, 0.95, s['roughness'][1] - (s['roughness'][1] - s['roughness'][0]) * np.maximum(fresh, 0.6 * varn)).astype(np.float32)

    d = lib.out_dir(name if not small else name + '_small')
    meta = {
        'name': name, 'what': s['what'], 'tileM': tile, 'texelsPerM': N / tile, 'px': N,
        'height': lib.write_height(d, h, 'metres; slabs, joints, chips, pits, sand fill'),
        'albedo': lib.write_albedo(d, np.clip(col, 0.01, 0.9)),
        'rough': lib.write_rough(d, rough),
        'measured': {'systematicJoints': len(xs), 'reliefRangeCm': round(float(h.max() - h.min()) * 100, 2),
                     'sandCover': round(float(sand.mean()), 3), 'meanAlbedo': [round(float(x), 3) for x in col.reshape(-1, 3).mean(0, dtype=np.float64)]},
        'scans': s['scans'], 'recipe': s,
    }
    lib.write_meta(d, meta)
    lib.write_preview(d, col, h, px)
    log(f'  wrote {d} ({time.time() - t0:.0f}s)')
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--surface', default='limestone_cap')
    ap.add_argument('--planet', default='tatooine')
    ap.add_argument('--small', action='store_true')
    a = ap.parse_args()
    r = lib.recipe(a.planet)
    make(a.surface, r['surfaces'][a.surface], r, small=a.small)


if __name__ == '__main__':
    main()
