"""Close-packed desert pavement of small stones: the ground under the
placement lane's larger stones near the cameras.

    python pavement_dense.py [--surface desert_pavement_fine] [--small]

Placed one by one, stones jam at about 55 % cover; real pavement reaches 60
to 95 % because the stones settled together as the silt grew under them. So
here the stones are the cells of a relaxed Voronoi diagram (points thinned to
the local stone size, then moved once toward their cells' middles), each cell
shrunk to the cover its patch asks for:

- patches: the recipe's classes (a size and a cover each), laid by noise
  whose edges are a few centimetres wide, so dense fine pavement, coarser
  pavement and bare silt meet as they do in the photographs;
- each stone: its cell shrunk by g = r (1 - sqrt(cover)), its top convex
  over its whole width from a soft minimum of the distances to its edges (no
  creases), standing a share of its width above the silt, tilted a little,
  its skin a window of one of the rock scans;
- the cell edges are bent by fine noise, so stones are not plain polygons;
- colour and roughness by kind, as `pavement.py`: varnish thinning toward
  the rim, a few pale fresh stones.

No stone is larger than the recipe's largest (15 mm near the cameras: the
placement lane instances the larger ones).
"""
import argparse
import math
import time

import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

import lib


def wrapd(a, n):
    return (a + n / 2) % n - n / 2


def make(name, s, r, small=False, log=print):
    p = s['pavement']
    tpm = r['texelsPerM']
    tile = r['tileM'] if not small else 1.0
    N = int(round(tile * tpm))
    px = tile / N
    rng = np.random.default_rng(11)
    t0 = time.time()
    log(f'{name}: {N}x{N} over {tile} m')

    # patches: each class a size and a cover; noise picks the class, edges a few cm wide
    cls = p['classes']
    shares = np.array([c['share'] for c in cls], np.float64)
    shares /= shares.sum()
    z = lib.spectral(N, tile, 0.08, min(2.0, tile), 1.2, seed=21)
    q = np.argsort(np.argsort(z.ravel())).reshape(N, N) / (N * N)            # uniform 0..1 by rank
    bounds = np.cumsum(shares)[:-1]
    patch = np.searchsorted(bounds, q).astype(np.int8)
    size_f = np.array([c['sizeM'] for c in cls], np.float32)[patch]
    cover_f = np.array([c['cover'] for c in cls], np.float32)[patch]
    edge_px = 0.03 / px
    size_f = lib.blur(size_f, edge_px)
    cover_f = lib.blur(cover_f, edge_px)
    log(f'  patches: {[(c["name"], round(float((patch == i).mean()), 2)) for i, c in enumerate(cls)]} ({time.time() - t0:.0f}s)')

    # seeds: dart throwing at the local size, on a coarse grid for speed
    cand = int(tile * tile / (min(c["sizeM"] for c in cls) ** 2) * 1.5)
    P = rng.random((cand, 2)) * N                                           # (row, col) pixels
    D = size_f[P[:, 0].astype(int), P[:, 1].astype(int)] / px               # local stone size, px
    D *= np.exp(p.get('sizeSigma', 0.35) * rng.standard_normal(cand))       # each stone its own size, lognormal about it
    D = np.minimum(D, p['largestM'] / px / 0.85)
    order = np.argsort(-D + rng.random(cand) * 0.2 * D)                     # larger first, loosely
    P, D = P[order], D[order]
    tree = cKDTree(P, boxsize=N)
    keep = np.ones(cand, bool)
    # greedy thinning: a point removes later points within 0.8 of its size
    pairs = tree.query_pairs(r=float(D.max()) * 0.8, output_type='ndarray')
    pairs = pairs[np.sqrt(((wrapd(P[pairs[:, 0]] - P[pairs[:, 1]], N)) ** 2).sum(1)) < 0.4 * (D[pairs[:, 0]] + D[pairs[:, 1]])]
    pairs.sort(1)
    pairs = pairs[np.argsort(pairs[:, 0])]
    first = np.searchsorted(pairs[:, 0], np.arange(cand))
    last = np.searchsorted(pairs[:, 0], np.arange(cand), side='right')
    for i in range(cand):
        if keep[i] and first[i] < last[i]:
            keep[pairs[first[i]:last[i], 1]] = False
    S = P[keep]
    W = (0.5 * D[keep]) ** 2                                                # power weights: a larger stone takes more of its neighbours' room
    log(f'  {len(S)} stones from {cand} candidates ({time.time() - t0:.0f}s)')

    # one Lloyd step on a coarse grid: cells grow even, not regular
    k = 4
    g = np.stack(np.meshgrid(np.arange(0, N, k) + k / 2, np.arange(0, N, k) + k / 2, indexing='ij'), -1).reshape(-1, 2)
    _, lab = cKDTree(S, boxsize=N).query(g, workers=4)
    off = wrapd(g - S[lab], N)
    cnt = np.bincount(lab, minlength=len(S))
    mv = np.stack([np.bincount(lab, off[:, i], minlength=len(S)) for i in range(2)], -1) / np.maximum(cnt, 1)[:, None]
    S = (S + 0.3 * mv) % N                                                 # a little: a full step makes them all alike
    log(f'  relaxed ({time.time() - t0:.0f}s)')

    # every pixel: its stone, and its distance to that stone's edges (soft minimum over the neighbours' bisectors)
    tree = cKDTree(S, boxsize=N)
    sid = np.empty((N, N), np.int32)
    edge = np.empty((N, N), np.float32)
    wob = [lib.spectral(N, tile, 0.003, 0.02, 1.0, seed=31 + i) * (0.0005 / px) for i in range(2)]
    rows_per = 256
    for r0 in range(0, N, rows_per):
        rr, cc = np.mgrid[r0:min(N, r0 + rows_per), 0:N]
        Q = np.stack([(rr + wob[0][r0:r0 + rows_per]) % N, (cc + wob[1][r0:r0 + rows_per]) % N], -1).reshape(-1, 2)
        dist, idx = tree.query(Q, k=10, workers=4)
        pw = dist ** 2 - W[idx]                                             # power distance
        o = np.argsort(pw, 1)
        pw = np.take_along_axis(pw, o, 1)
        idx = np.take_along_axis(idx, o, 1)
        s0 = S[idx[:, 0]]
        e = []
        for j in range(1, 6):
            sj = S[idx[:, j]]
            dv = wrapd(sj - s0, N)
            L = np.sqrt((dv ** 2).sum(1)) + 1e-6
            e.append((pw[:, j] - pw[:, 0]) / (2 * L))
        e = np.stack(e, 1)
        T = np.maximum(0.12 * e.min(1, keepdims=True), 0.5)                # soft corners
        soft = -T[:, 0] * np.log(np.exp(-(e - e.min(1, keepdims=True)) / T).sum(1)) + e.min(1)
        sid[r0:r0 + rows_per] = idx[:, 0].reshape(rr.shape)
        edge[r0:r0 + rows_per] = soft.reshape(rr.shape)
    n_s = len(S)
    inr = ndimage.maximum(edge, sid, index=np.arange(n_s)).astype(np.float32)
    inr = np.maximum(inr, 1.0)
    log(f'  cells ({time.time() - t0:.0f}s)')

    # each stone shrunk to its patch's cover; a convex top; its height a share of its width
    sr, sc_ = S[:, 0].astype(int) % N, S[:, 1].astype(int) % N
    cov = np.clip(1 - (1 - cover_f[sr, sc_]) * rng.uniform(0.5, 1.5, n_s), 0.05, 0.995)    # gaps vary stone by stone, about the patch's
    gap = inr * (1 - np.sqrt(cov))
    gap = np.maximum(gap, inr - 0.5 * p['largestM'] / px)                  # none over the largest: those are placement's
    width = 2 * (inr - gap) * px                                             # metres, across
    above = np.clip(width * rng.uniform(*p['exposed'], n_s), p['aboveM'][0], p['aboveM'][1]).astype(np.float32)
    rnd = rng.uniform(*p['roundness'], n_s).astype(np.float32)
    tilt = rng.normal(0, 0.06, (n_s, 2)).astype(np.float32)
    u = np.clip((edge - gap[sid]) / np.maximum(inr - gap, 1.0)[sid], 0, 1)
    stone = u > 0
    log(f'  cells shrunk: cover {float(stone.mean()):.2f}, by patch {[round(float(stone[patch == i].mean()), 2) for i in range(len(cls))]}, asked {[c["cover"] for c in cls]}')
    prof = 1 - (1 - u) ** rnd[sid]
    rr, cc = np.mgrid[0:N, 0:N]
    dr = wrapd(rr - S[sid, 0], N).astype(np.float32)
    dc = wrapd(cc - S[sid, 1], N).astype(np.float32)
    del rr, cc

    # the silt between, and the rock skins
    silt = lib.spectral(N, tile, 0.3, tile, 1.8, seed=3) * 0.003
    sd = lib.read_scan(s['silt'], 'disp', tpm, N)
    silt += lib.highpass(sd, 24) / (lib.highpass(sd, 24).std() + 1e-9) * 0.0005
    scol = lib.read_scan(s['silt'], 'diff', tpm, N)
    silt_tex = lib.highpass(lib.luminance(scol), 30) / (lib.luminance(scol).mean() + 1e-6)
    del sd, scol
    skin_h = np.zeros((N, N), np.float32)
    skin_c = np.zeros((N, N), np.float32)
    which = rng.integers(0, len(s['scans']), n_s)[sid]
    for i, asset in enumerate(s['scans']):
        d = lib.highpass(lib.read_scan(asset, 'disp', tpm, N), 20)
        c = lib.luminance(lib.read_scan(asset, 'diff', tpm, N))
        c = lib.highpass(c, 20) / (c.mean() + 1e-6)
        m = which == i
        skin_h[m] = (d / (d.std() + 1e-9))[m]
        skin_c[m] = c[m]
        del d, c
    log(f'  scans ({time.time() - t0:.0f}s)')

    # each stone meets the silt at its rim (its buried part is below), its top `above` over it
    hs = silt + 0.0002 + prof * above[sid] + (tilt[sid, 0] * dr + tilt[sid, 1] * dc) * px + skin_h * np.minimum(0.0006, above[sid] * 0.15) * prof
    # fines banked at each stone's foot: full in the gaps, gone a little way up the stone
    # (uneven: a noise sets how much each gap holds, so no even ring outlines the stones)
    fill = np.clip(0.5 + 0.5 * lib.spectral(N, tile, 0.01, 0.2, 1.0, seed=41), 0, 1)
    collar = np.clip(lib.blur(stone.astype(np.float32), 0.0015 / px) * 1.4, 0, 1) * p['collarM'] * fill * (~stone)              # only in the gaps: on a stone's rim it would bury it
    ground = silt + collar
    h = np.where(stone, np.maximum(hs, ground), ground).astype(np.float32)
    on_stone = stone & (hs > ground)
    log(f'  heights ({time.time() - t0:.0f}s)')

    A = s['albedo']
    kinds = list(s['kinds'].keys())
    kp = np.array([s['kinds'][k] for k in kinds], np.float64)
    kp /= kp.sum()
    kind = rng.choice(len(kinds), n_s, p=kp)
    tone = np.array([A[k] for k in kinds], np.float32)[kind] * rng.uniform(0.8, 1.2, (n_s, 1)).astype(np.float32)
    young = np.array(A['varnishYoung'], np.float32)
    is_varn = np.array([k.startswith('varnish') for k in kinds])[kind]
    v = np.clip(u / 0.35 * 1.6, 0, 1)                                        # varnish thins toward the rim
    t_px = tone[sid]
    vv = np.where(is_varn[sid], v, 1.0)[..., None]
    t_px = t_px * vv + young[None, None] * 1.25 * (1 - vv)
    col = t_px * (1 + p['skinContrast'] * skin_c[..., None])
    silt_col = np.array(A['silt'], np.float32)[None, None] * (1 + 0.6 * silt_tex[..., None])
    col = np.where(on_stone[..., None], col, silt_col)
    R_ = s['roughness']
    rough = np.where(on_stone, np.where(is_varn[sid], R_['varnish'], R_['stone']), R_['silt']).astype(np.float32)

    cover = float(on_stone.mean())
    d = lib.out_dir(name if not small else name + '_small')
    meta = {
        'name': name, 'what': s['what'], 'tileM': tile, 'texelsPerM': N / tile, 'px': N,
        'height': lib.write_height(d, h, 'metres; silt skin, close-packed clasts, collars'),
        'albedo': lib.write_albedo(d, np.clip(col, 0.01, 0.9)),
        'rough': lib.write_rough(d, rough),
        'measured': {'stones': n_s, 'cover': round(cover, 3),
                     'coverByPatch': {c['name']: round(float(on_stone[patch == i].mean()), 3) for i, c in enumerate(cls)},
                     'largestM': round(float(width.max()), 4), 'medianM': round(float(np.median(width)), 4),
                     'reliefRangeCm': round(float(h.max() - h.min()) * 100, 2),
                     'meanAlbedo': [round(float(x), 3) for x in col.reshape(-1, 3).mean(0, dtype=np.float64)]},
        'scans': s['scans'] + [s['silt']], 'recipe': s,
    }
    lib.write_meta(d, meta)
    lib.write_preview(d, col, h, px)
    log(f'  {n_s} stones, cover {cover:.2f}, by patch {meta["measured"]["coverByPatch"]}, median {np.median(width) * 1000:.1f} mm, largest {width.max() * 1000:.1f} mm')
    log(f'  wrote {d} ({time.time() - t0:.0f}s)')
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--surface', default='desert_pavement_fine')
    ap.add_argument('--planet', default='tatooine')
    ap.add_argument('--small', action='store_true')
    a = ap.parse_args()
    r = lib.recipe(a.planet)
    make(a.surface, r['surfaces'][a.surface], r, small=a.small)


if __name__ == '__main__':
    main()
