"""The ground in front of a shot: 40 x 40 m of the land's final height at
5 mm a sample, with its colour and roughness, from the land's tile and masks
and the surfaces' tiles.

    python ground.py walk ground wall          [--size 40] [--cell 0.005] [--ahead 18]
    python ground.py ground --size 4 --out DIR  (a quick patch)

For each shot, its camera (stage/cameras.usda) stands over the land; the
patch is centred `ahead` metres in front of it along the ground and aligned
to the land's grid (x east, north). Each sample:

1. The land's height (land/<tile>/height.npy, 1 m) by a cubic spline.
2. Each surface's tile, laid as one tiling turned to its own angle (sand to
   the patch's mean wind, its ripple crests across it) and bent by its own
   smooth warp (0.35 m over metres), so a 4 m tile never repeats in rows.
   One smooth mapping, not hexagons: the material can then add back the
   tile's finest detail exactly where the patch laid it (below).
3. The surfaces blended by height: each one's own height plus a lift from
   its mask (the land's masks, made finer by noise between 8 cm and 6 m), the
   highest one showing, over a few millimetres. Sand fills the lows between
   pavement stones where both are allowed.
4. Height = the land's + the blend's; colour and roughness the same blend.

Writes surfaces/ground/<shot>/: height.npy (float32 metres, the region datum,
row 0 north, column 0 west, corner-aligned), albedo.png (sRGB), rough.png,
which.png (the winning surface: R sand, G pavement, B cap), surfaces.npy
(the surfaces' own relief, float16, the land taken off) and ground.json
(the window, the cell, what each surface is, how it is laid).

The patch holds each tile blurred by 0.75 of a cell (3.75 mm), so 5 mm
samples hold it without aliasing. What the blur took off is written once per
tile, surfaces/<name>/detail/ (detail_h.png: 16-bit height, detail_alb.png:
linear albedo, both added), and each surface's tile coordinate at every 2 cm
mesh vertex, st_<name>.npy. `ground_usd.py` (hython) turns them into a mesh
whose material adds the detail back at the tiles' own 2,048 texels a metre.
"""
import argparse
import json
import math
import os
import re
import time

import numpy as np
from numba import njit, prange
from PIL import Image
from scipy import ndimage

import lib

Image.MAX_IMAGE_PIXELS = None

# which tile stands for which of the land's masks, for now
SURFACES = [
    # name, masks that call it, the angle of its tiling in degrees ('wind': the patch's mean wind)
    ('wash_sand_rippled', ('sand', 'silt'), 'wind'),
    # near the cameras the pavement is the fine one: stones of 15 mm and more are placement's
    ('desert_pavement_fine', ('pavement',), 23.0),
    ('limestone_cap', ('rock', 'ledge', 'talus'), 61.0),
    # the wash's gravel from a scan (scan_tile.py): its own pebbles and relief; it and the fine pavement
    # meet by height where both masks hold, so pebbles stand out of the pavement and sand fills the lows
    ('wash_gravel', ('gravel', 'deposit'), 107.0),
]
CHANNELS = 'RGBA'            # which.png: R sand, G pavement, B cap, A gravel
DETAIL_CELLS = 0.75          # the patch keeps the tiles blurred by this many cells; the material adds the rest
WARP_M = 0.35                # each tiling's bend, metres
SWELL_SIGMA_M = 0.3          # a tile's swell over about a metre is taken off (a few modes over 4 m repeat with the tile)
SWELL_M = (0.8, 8.0)         # and put back by noise over the land (periodic over 256 m), the same rms


def cameras(path):
    """Shot cameras from tat-scene's cameras.usda: name -> (position, forward), USD (east, up, -north)."""
    txt = open(path, encoding='utf-8').read()
    out = {}
    for m in re.finditer(r'def Camera "(\w+)".*?xformOp:transform = \((.*?)\)\n', txt, re.S):
        nums = [float(v) for v in re.findall(r'-?\d+\.?\d*(?:e-?\d+)?', m.group(2))]
        M = np.array(nums).reshape(4, 4)
        out[m.group(1)] = (M[3, :3], -M[2, :3])         # a USD camera looks down its -z
    return out


def land(shared, tile='mouth'):
    """A land version's finest tile: its folder (where height.npy and the masks lie), meta and window.
    Versioned lands (current.json) name their tiles' files in heights.json, finest first."""
    d = os.path.join(shared, 'land', tile)
    hj = json.load(open(os.path.join(d, 'heights.json'), encoding='utf-8'))['tiles'][0]
    d = os.path.join(d, os.path.dirname(hj.get('file', 'height.npy')))
    meta = json.load(open(os.path.join(d, 'meta.json'), encoding='utf-8'))
    return d, meta, hj


def window(pos, fwd, size, ahead):
    """The patch's south-west corner (east, north) on a 5 cm grid, centred
    `ahead` metres in front of the camera along the ground."""
    f = np.array([fwd[0], -fwd[2]])
    f /= max(np.linalg.norm(f), 1e-9)
    cx, cn = pos[0] + f[0] * ahead, -pos[2] + f[1] * ahead
    snap = lambda v: round(v / 0.05) * 0.05
    return snap(cx - size / 2), snap(cn - size / 2)


def land_sample(a, hj, E, N, order):
    """A land grid (row 0 north, corner-aligned 1 m) at points east E, north N."""
    cell = hj['size'] / (hj.get('samples', hj['size'] + 1) - 1)        # 1 m on the tile, 0.25 m on a near tile
    c = (E - hj['x0']) / cell
    r = ((hj['z0'] + hj['size']) - N) / cell
    return ndimage.map_coordinates(a, [r.ravel(), c.ravel()], order=order, mode='nearest').reshape(E.shape).astype(np.float32)


def write_detail(d, dh, da, sigma_m, src):
    """What the blur takes off a tile, written once: detail_h.png (16-bit,
    -range..+range metres) and detail_alb.png (8-bit, linear albedo (c - 0.5) / 2),
    in a folder named by the tile's time: Karma keeps a .rat copy beside each
    texture and goes on using it when the texture is replaced, so a new tile's
    detail gets new paths."""
    dd = os.path.join(d, f'detail-{src}')
    js = os.path.join(dd, 'detail.json')
    if os.path.exists(js):
        info = json.load(open(js, encoding='utf-8'))
        if info.get('sigmaM') == sigma_m and info.get('source') == src:
            return dict(info, dir=dd)
    os.makedirs(dd, exist_ok=True)
    R = float(np.percentile(np.abs(dh[::4, ::4]), 99.99)) * 1.05 + 1e-6
    q = (np.clip((dh / R + 1) * 0.5, 0, 1) * 65535 + 0.5).astype(np.uint16)
    Image.fromarray(q).save(os.path.join(dd, 'detail_h.tmp.png'))
    os.replace(os.path.join(dd, 'detail_h.tmp.png'), os.path.join(dd, 'detail_h.png'))
    c = (np.clip(0.5 + 2 * da, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(c).save(os.path.join(dd, 'detail_alb.tmp.png'))
    os.replace(os.path.join(dd, 'detail_alb.tmp.png'), os.path.join(dd, 'detail_alb.png'))
    info = {'sigmaM': sigma_m, 'source': src, 'heightRangeM': R,
            'height': 'detail_h.png: 16-bit, metres = (c * 2 - 1) * heightRangeM, added to the patch',
            'albedo': 'detail_alb.png: 8-bit raw, linear albedo (c - 0.5) / 2, added to the patch',
            'clippedAlbedo': round(float((np.abs(da[::4, ::4]) > 0.25).mean()), 5)}
    json.dump(info, open(js + '.tmp', 'w', encoding='utf-8'), indent=1)
    os.replace(js + '.tmp', js)
    return dict(info, dir=dd)


def load_surface(name, sigma_m):
    """A tile blurred by sigma_m (what the patch lays), its detail written beside it."""
    d = lib.out_dir(name)
    meta = json.load(open(os.path.join(d, 'surface.json'), encoding='utf-8'))
    h16 = np.asarray(Image.open(os.path.join(d, 'height.png')), np.float32) / 65535.0
    h = h16 * (meta['height']['maxM'] - meta['height']['minM']) + meta['height']['minM']
    del h16
    h -= np.median(h[::8, ::8])                          # each tile's typical ground at 0
    # the swell over about a metre: a few modes of a 4 m tile, which repeat with it; ground.py puts back its own
    k = 8
    sw = ndimage.gaussian_filter(h[::k, ::k], SWELL_SIGMA_M / (meta['tileM'] / h.shape[0]) / k, mode='wrap')
    sw = ndimage.zoom(sw, k, order=1, mode='grid-wrap', grid_mode=True)[:h.shape[0], :h.shape[1]]
    swell_rms = float(sw.std())
    h -= sw
    del sw
    alb = lib.srgb_to_linear(np.asarray(Image.open(os.path.join(d, 'albedo.png')).convert('RGB'), np.float32) / 255.0)
    rough = np.asarray(Image.open(os.path.join(d, 'rough.png')).convert('L'), np.float32) / 255.0
    sp = sigma_m / (meta['tileM'] / h.shape[0])
    lo_h = ndimage.gaussian_filter(h, sp, mode='wrap')
    lo_a = np.stack([ndimage.gaussian_filter(alb[..., k], sp, mode='wrap') for k in range(3)], -1)
    src = f"{os.path.getmtime(os.path.join(d, 'height.png')):.0f}"
    det = write_detail(d, h - lo_h, alb - lo_a, sigma_m, src)
    del h, alb
    rough = ndimage.gaussian_filter(rough, sp, mode='wrap')
    return {'h': np.ascontiguousarray(lo_h, np.float32), 'alb': np.ascontiguousarray(lo_a, np.float32),
            'rough': np.ascontiguousarray(rough, np.float32), 'tileM': meta['tileM'], 'px': lo_h.shape[0],
            'detail': det, 'dir': d, 'detailDir': det['dir'], 'swellRmsM': swell_rms}


@njit(cache=True, inline='always')
def _bilerp(a, u, v, n):
    u = u - math.floor(u / n) * n
    v = v - math.floor(v / n) * n
    i0 = int(u)
    j0 = int(v)
    fu = u - i0
    fv = v - j0
    i1 = (i0 + 1) % n
    j1 = (j0 + 1) % n
    i0 = i0 % n
    j0 = j0 % n
    return (a[j0, i0] * (1 - fu) * (1 - fv) + a[j0, i1] * fu * (1 - fv)
            + a[j1, i0] * (1 - fu) * fv + a[j1, i1] * fu * fv)


@njit(cache=True, parallel=True)
def _lay(E, N, theta, WE, WN, tpm, H, A, R, out_h, out_a, out_r):
    """A surface's tile laid over the points as one tiling turned by theta
    and bent by the warp (WE, WN, metres)."""
    n = H.shape[0]
    rows, cols = E.shape
    ca = math.cos(theta)
    sa = math.sin(theta)
    for r in prange(rows):
        for c in range(cols):
            ew = E[r, c] + WE[r, c]
            nw = N[r, c] + WN[r, c]
            u = (ew * ca + nw * sa) * tpm
            v = -(-ew * sa + nw * ca) * tpm
            out_h[r, c] = _bilerp(H, u, v, n)
            for k in range(3):
                out_a[r, c, k] = _bilerp(A[:, :, k], u, v, n)
            out_r[r, c] = _bilerp(R, u, v, n)


def tile_st(E, N, theta, WE, WN, tile, n):
    """The same mapping as a texture coordinate: s along the tile's columns,
    t = 1 at its top row, texel centres at (i + 0.5) / n; unwrapped, less a
    whole number so float32 keeps a hundredth of a texel."""
    E = E.astype(np.float64) + WE
    N = N.astype(np.float64) + WN
    ca, sa = math.cos(theta), math.sin(theta)
    s = (E * ca + N * sa) / tile + 0.5 / n
    t = 1.0 + (-E * sa + N * ca) / tile - 0.5 / n
    return np.stack([s - math.floor(s.min()), t - math.floor(t.min())], -1).astype(np.float32)

def contact(shared, E, N):
    """The placement lane's contact maps (placement/contact/*.npy: 5 cm,
    rows south first, the box's south-west sample at x0, z0) at the points:
    collar, lee, mound, scour, each 0..1, zero where no map reaches."""
    out = {k: np.zeros(E.shape, np.float32) for k in ('collar', 'lee', 'mound', 'scour')}
    d = os.path.join(shared, 'placement', 'contact')
    if not os.path.isdir(d):
        return out, []
    used = []
    e0, e1, n0, n1 = float(E.min()), float(E.max()), float(N.min()), float(N.max())
    for fn in sorted(os.listdir(d)):
        if not fn.endswith('.json'):
            continue
        j = json.load(open(os.path.join(d, fn), encoding='utf-8'))
        x0, z0, size = j['box']
        if x0 > e1 or x0 + size < e0 or z0 > n1 or z0 + size < n0:
            continue
        arr = np.load(os.path.join(d, fn[:-5] + '.npy'), mmap_mode='r')
        cell = j['cellM']
        r = (N - z0) / cell
        c = (E - x0) / cell
        inside = (r >= 0) & (r <= arr.shape[1] - 1) & (c >= 0) & (c <= arr.shape[2] - 1)
        for k, name in enumerate(j['channels']):
            if name in out:
                v = ndimage.map_coordinates(np.asarray(arr[k], np.float32), [r.ravel(), c.ravel()], order=1, mode='constant').reshape(E.shape)
                np.maximum(out[name], np.where(inside, v, 0), out=out[name])
        used.append(fn[:-5])
    return out, used


def mask_fine(m, size, cell, seed):
    """A 1 m mask made finer: noise from 8 cm to 6 m moves its edges."""
    n = m.shape[0]
    rng = np.random.default_rng(seed)
    out = np.empty_like(m)
    # noise on a coarser grid (2 cm), upsampled: edges finer than 8 cm are not wanted
    k = max(1, int(round(0.02 / cell)))
    nc = int(math.ceil(n / k))
    z = np.zeros((nc, nc), np.float32)
    for lam, amp in ((6.0, 0.35), (2.0, 0.25), (0.6, 0.2), (0.2, 0.12), (0.08, 0.08)):
        f = rng.standard_normal((nc, nc)).astype(np.float32)
        f = ndimage.gaussian_filter(f, lam / (k * cell) / 4, mode='wrap')
        f /= f.std() + 1e-9
        z += amp * f
    z = np.repeat(np.repeat(z, k, 0), k, 1)[:n, :n]
    out[:] = np.clip(m + 0.35 * z * (m * (1 - m) * 4 + 0.15), 0, 1)
    return out


def make(shot, cam, a, shared):
    t0 = time.time()
    d, meta, hj = land(shared, a.tile)
    pos, fwd = cam
    e0, n0 = window(pos, fwd, a.size, a.ahead)
    n = int(round(a.size / a.cell)) + 1
    print(f'{shot}: window east {e0:.2f}, north {n0:.2f}, {a.size} m, {n} x {n} at {a.cell * 1000:.1f} mm', flush=True)
    cols = (e0 + np.arange(n) * a.cell).astype(np.float64)
    rows = (n0 + a.size - np.arange(n) * a.cell).astype(np.float64)          # row 0 north
    E, N = np.meshgrid(cols, rows)
    E = E.astype(np.float32)
    N = N.astype(np.float32)
    height = np.load(os.path.join(d, 'height.npy')).astype(np.float32)
    base = land_sample(height, hj, E.astype(np.float64), N.astype(np.float64), 3)
    wind = np.load(os.path.join(d, 'wind.npy')).astype(np.float32)                  # [2, n, n]: east, north m/s
    we = land_sample(wind[0], hj, E, N, 1)
    wn = land_sample(wind[1], hj, E, N, 1)
    theta = np.arctan2(wn, we).astype(np.float32)
    def warp_for(seed):
        """Each tiling's own bend: twelve sine waves over the land (6-25 m, any
        direction), so it is the same wherever two shots' patches overlap."""
        rng = np.random.default_rng(seed)
        k = 40
        nc = (n - 2) // k + 2
        ce = e0 - hj['x0'] + np.arange(nc) * k * a.cell
        cn = n0 + a.size - hj['z0'] - np.arange(nc) * k * a.cell              # rows north first
        CE, CN = np.meshgrid(ce, cn)
        out = []
        for _ in range(2):
            f = np.zeros_like(CE)
            for _ in range(12):
                lam = math.exp(rng.uniform(math.log(6.0), math.log(25.0)))
                ang = rng.uniform(0, 2 * math.pi)
                f += np.sin(2 * math.pi * (CE * math.cos(ang) + CN * math.sin(ang)) / lam + rng.uniform(0, 2 * math.pi))
            f *= WARP_M / math.sqrt(6.0)
            z = ndimage.zoom(f, ((nc - 1) * k + 1) / nc, order=3, grid_mode=False)     # coarse sample i lands on fine k * i
            out.append(np.ascontiguousarray(z[:n, :n], np.float32))
        return out
    def swell_for(seed, rms):
        """A surface's swell: noise (SWELL_M, amplitude ~ k^-1.8) periodic over
        256 m and fixed to the land's grid, its tile's rms. Sine waves would
        repeat; 256 m is far past what any shot sees of a metre's swell."""
        span, cells = 256.0, 1280
        F = lib.spectral(cells, span, SWELL_M[0], SWELL_M[1], 1.8, seed)
        k = 8
        nc = (n - 2) // k + 2
        ce = (e0 - hj['x0'] + np.arange(nc) * k * a.cell) / (span / cells) - 0.5
        cn = (n0 + a.size - hj['z0'] - np.arange(nc) * k * a.cell) / (span / cells) - 0.5
        CE, CN = np.meshgrid(ce, cn)
        f = ndimage.map_coordinates(F, [np.mod(CN, cells).ravel(), np.mod(CE, cells).ravel()], order=3, mode='grid-wrap').reshape(CE.shape)
        f *= rms / (F.std() + 1e-12)
        z = ndimage.zoom(f, ((nc - 1) * k + 1) / nc, order=3, grid_mode=False)
        return np.ascontiguousarray(z[:n, :n], np.float32)

    wind_mean = np.float32(math.atan2(float(wn.mean()), float(we.mean())))
    masks = {}
    for i, (name, ms, _) in enumerate(SURFACES):
        m = sum(np.load(os.path.join(d, f'{k}.npy')).astype(np.float32) for k in ms)
        masks[name] = mask_fine(np.clip(land_sample(np.clip(m, 0, 1), hj, E, N, 3), 0, 1), a.size, a.cell, 100 + i)
    # the placed stones' and shrubs' marks: fines at their feet, sand tails in their lee, mounds, flood scours
    con, con_used = contact(shared, E, N) if not a.no_contact else ({k: np.zeros(E.shape, np.float32) for k in ('collar', 'lee', 'mound', 'scour')}, [])
    sand = 'wash_sand_rippled'
    masks[sand] = np.maximum(masks[sand], np.clip(np.maximum(np.maximum(con['lee'], con['mound']), 0.7 * con['collar']), 0, 1))
    base += con['mound'] * 0.06 + con['lee'] * 0.008 - con['scour'] * 0.03
    print(f'  land and masks, contact maps {con_used} ({time.time() - t0:.0f}s)', flush=True)

    sts = []
    lift = 0.03                                         # a full mask lifts its surface 3 cm over another's
    sharp = 0.002
    acc_w = np.zeros((n, n), np.float32)
    acc_h = np.zeros((n, n), np.float32)
    acc_a = np.zeros((n, n, 3), np.float32)
    acc_r = np.zeros((n, n), np.float32)
    which = np.zeros((n, n, len(CHANNELS)), np.float32)
    score_max = np.full((n, n), -1e9, np.float32)
    layers = []
    layout = []
    sigma = DETAIL_CELLS * a.cell
    Er, Nr = E - np.float32(hj['x0']), N - np.float32(hj['z0'])        # from the land tile's corner: two shots' patches agree
    for i, (name, _, turn) in enumerate(SURFACES):
        if masks[name].max() < 0.02:
            continue
        s = load_surface(name, sigma)
        oh = np.empty((n, n), np.float32)
        oa = np.empty((n, n, 3), np.float32)
        orr = np.empty((n, n), np.float32)
        th = float(wind_mean) if turn == 'wind' else math.radians(turn)
        WE, WN = warp_for(17 + i)
        _lay(Er, Nr, np.float32(th), WE, WN, np.float32(s['px'] / s['tileM']), s['h'], s['alb'], s['rough'], oh, oa, orr)
        oh += swell_for(53 + i, s['swellRmsM'])
        st_name = f'st_{name}.npy'
        layout.append({'name': name, 'thetaDeg': round(math.degrees(th), 2), 'tileM': s['tileM'], 'texels': s['px'],
                       'st': st_name, 'detail': os.path.relpath(s['detailDir'], shared).replace('\\', '/'),
                       'detailHeightRangeM': s['detail']['heightRangeM'], 'swellRmsM': round(s['swellRmsM'], 5), 'channel': CHANNELS[[L[0] for L in SURFACES].index(name)]})
        sts.append((st_name, tile_st(Er[::4, ::4], Nr[::4, ::4], th, WE[::4, ::4].astype(np.float64), WN[::4, ::4].astype(np.float64), s['tileM'], s['px'])))
        del WE, WN
        sc = oh + lift * (masks[name] - 0.5) * 2
        sc[masks[name] < 0.01] = -1e9
        layers.append((name, sc, oh, oa, orr))
        np.maximum(score_max, sc, out=score_max)
        del s
        print(f'  {name} laid ({time.time() - t0:.0f}s)', flush=True)
    for i, (name, sc, oh, oa, orr) in enumerate(layers):
        w = np.exp(np.clip((sc - score_max) / sharp, -60, 0)).astype(np.float32)
        acc_w += w
        acc_h += w * oh
        acc_a += w[..., None] * oa
        acc_r += w * orr
        which[..., [L[0] for L in SURFACES].index(name)] += w
    acc_w = np.maximum(acc_w, 1e-12)
    h = base + acc_h / acc_w
    alb = acc_a / acc_w[..., None]
    rough = acc_r / acc_w
    which /= acc_w[..., None]

    out = a.out.format(shot=shot) if a.out else os.path.join(shared, 'surfaces', 'ground', shot)
    os.makedirs(out, exist_ok=True)
    np.save(os.path.join(out, 'height.npy'), h.astype(np.float32))
    np.save(os.path.join(out, 'surfaces.npy'), (acc_h / acc_w).astype(np.float16))     # the surfaces alone, the land taken off: for proofs
    for st_name, st in sts:
        np.save(os.path.join(out, st_name), st)                  # each surface's tile coordinate at every 2 cm mesh vertex
    lib.write_albedo(out, np.clip(alb, 0, 1))
    lib.write_rough(out, rough)
    lib.commit()                                                # albedo and roughness, published together
    wq = (np.clip(which, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(np.ascontiguousarray(wq[..., :3])).save(os.path.join(out, 'which.png'))
    # the fourth surface in a file of its own (red): a PNG's alpha is premultiplied by the texture reader
    Image.fromarray(np.ascontiguousarray(np.repeat(wq[..., 3:4], 3, -1))).save(os.path.join(out, 'which_b.png'))
    share = {L[0]: round(float(which[..., k].mean()), 3) for k, L in enumerate(SURFACES)}
    info = {'shot': shot, 'tile': a.tile, 'eastM': e0, 'northM': n0, 'sizeM': a.size, 'cellM': a.cell, 'samples': n,
            'grid': 'row 0 north, column 0 west, corner-aligned; heights in metres, the region datum',
            'camera': {'pos': [float(v) for v in pos], 'ahead': a.ahead}, 'windDeg': round(math.degrees(float(wind_mean)), 1),
            'surfaces': [{'name': L[0], 'masks': list(L[1]), 'turn': L[2]} for L in SURFACES], 'share': share,
            'contact': con_used, 'layout': layout, 'detailSigmaM': sigma,
            'mesh': 'every 4th sample: st_<surface>.npy are at those vertices, rows north first', 'relief': {'p1M': float(np.percentile(h - base, 1)), 'p99M': float(np.percentile(h - base, 99))},
            'seconds': round(time.time() - t0)}
    json.dump(info, open(os.path.join(out, 'ground.json'), 'w', encoding='utf-8'), indent=1)
    lib.write_preview(out, np.clip(alb, 0, 1), h - base, a.cell)
    print(f'  wrote {out}: {share} ({time.time() - t0:.0f}s)', flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('shots', nargs='+')
    ap.add_argument('--tile', default='mouth')
    ap.add_argument('--size', type=float, default=40.0)
    ap.add_argument('--cell', type=float, default=0.005)
    ap.add_argument('--ahead', type=float, default=18.0)
    ap.add_argument('--out', default=None, help='the folder to write; {shot} is replaced by the shot')
    ap.add_argument('--no-contact', action='store_true', help="leave out placement's contact maps (made on another land)")
    a = ap.parse_args()
    shared = lib.SHARED
    cams = cameras(os.path.join(shared, 'stage', 'cameras.usda'))
    for shot in a.shots:
        make(shot, cams[shot], a, shared)


if __name__ == '__main__':
    main()
