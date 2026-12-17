"""The ground in front of a shot: 40 x 40 m of the land's final height at
5 mm a sample, with its colour and roughness, from the land's tile and masks
and the surfaces' tiles.

    python ground.py walk ground wall          [--size 40] [--cell 0.005] [--ahead 18]
    python ground.py ground --size 4 --out DIR  (a quick patch)

For each shot, its camera (stage/cameras.usda) stands over the land; the
patch is centred `ahead` metres in front of it along the ground and aligned
to the land's grid (x east, north). Each sample:

1. The land's height (land/<tile>/height.npy, 1 m) by a cubic spline.
2. Each surface's tile, laid by random hexagons (2 m) that turn and slide,
   blended at their edges by height, so relief is never averaged flat. Sand
   turns only with the land's wind (its ripple crests lie across it); stone
   turns freely; the hard cap is laid plainly, as its joints would show cut.
3. The surfaces blended by height: each one's own height plus a lift from
   its mask (the land's masks, made finer by noise between 8 cm and 6 m), the
   highest one showing, over a few millimetres. Sand fills the lows between
   pavement stones where both are allowed.
4. Height = the land's + the blend's; colour and roughness the same blend.

Writes surfaces/ground/<shot>/: height.npy (float32 metres, the region datum,
row 0 north, column 0 west, corner-aligned), albedo.png (sRGB), rough.png,
which.png (the winning surface: R sand, G pavement, B cap), and ground.json
(the window, the cell, what each surface is). `ground_usd.py` (hython) turns
them into EXRs and a mesh bound to them.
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
    # name, masks that call it, how it is laid: 'wind' one tiling turned to the
    # patch's mean wind and bent gently (hexagons cut ripple crests in straight
    # lines), 'free' hexagons turned freely, 'plain' one tiling bent gently
    ('wash_sand_rippled', ('sand', 'silt'), 'wind'),
    # near the cameras the pavement is the fine one: stones of 15 mm and more are placement's
    ('desert_pavement_fine', ('pavement', 'gravel', 'deposit'), 'free'),
    ('limestone_cap', ('rock', 'ledge', 'talus'), 'plain'),
]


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
    d = os.path.join(shared, 'land', tile)
    meta = json.load(open(os.path.join(d, 'meta.json'), encoding='utf-8'))
    hj = json.load(open(os.path.join(d, 'heights.json'), encoding='utf-8'))['tiles'][0]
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
    c = E - hj['x0']
    r = (hj['z0'] + hj['size']) - N
    return ndimage.map_coordinates(a, [r.ravel(), c.ravel()], order=order, mode='nearest').reshape(E.shape).astype(np.float32)


def load_surface(name, flatten=False):
    d = lib.out_dir(name)
    meta = json.load(open(os.path.join(d, 'surface.json'), encoding='utf-8'))
    h16 = np.asarray(Image.open(os.path.join(d, 'height.png')), np.float32) / 65535.0
    h = h16 * (meta['height']['maxM'] - meta['height']['minM']) + meta['height']['minM']
    h -= np.median(h[::8, ::8])                          # each tile's typical ground at 0
    if flatten:
        # laid in hexagons, a tile's swell over a metre shows each hexagon at
        # its own level, outlined; the land and the bend carry that size
        k = 16
        lo = ndimage.gaussian_filter(h[::k, ::k], 0.35 * h.shape[0] / meta['tileM'] / k, mode='wrap')
        h -= ndimage.zoom(lo, k, order=1, mode='grid-wrap', grid_mode=True)[:h.shape[0], :h.shape[1]]
    alb = lib.srgb_to_linear(np.asarray(Image.open(os.path.join(d, 'albedo.png')).convert('RGB'), np.float32) / 255.0)
    rough = np.asarray(Image.open(os.path.join(d, 'rough.png')).convert('L'), np.float32) / 255.0
    return {'h': np.ascontiguousarray(h, np.float32), 'alb': np.ascontiguousarray(alb, np.float32),
            'rough': np.ascontiguousarray(rough, np.float32), 'tileM': meta['tileM'], 'px': h.shape[0]}


@njit(cache=True, inline='always')
def _hash(i, j, k):
    v = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791)
    v = (v ^ (v >> 13)) * 1274126177
    v = v ^ (v >> 16)
    return (v & 0xFFFFFF) / 16777216.0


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


@njit(parallel=True, cache=True)
def _lay(E, N, theta, WE, WN, mode, rot_jit, hex_m, tpm, H, A, R, seed, sharp, out_h, out_a, out_r):
    """A surface's tile laid over the points: mode 0 one tiling turned by
    theta[0, 0] and bent by the warp (WE, WN, metres), 1 hexagons that turn by
    theta (+- rot_jit), 2 hexagons that turn freely. Hexagons blend by their
    own height (the highest shows), over `sharp` metres."""
    n = H.shape[0]
    s3 = math.sqrt(3.0)
    rows, cols = E.shape
    for r in prange(rows):
        hs = np.empty(3)
        ws = np.empty(3)
        aa = np.empty((3, 3))
        rr = np.empty(3)
        sc = np.empty(3)
        for c in range(cols):
            e = E[r, c]
            no = N[r, c]
            if mode == 0:
                ca = math.cos(theta[0, 0])
                sa = math.sin(theta[0, 0])
                ew = e + WE[r, c]
                nw = no + WN[r, c]
                u = (ew * ca + nw * sa) * tpm
                v = -(-ew * sa + nw * ca) * tpm
                out_h[r, c] = _bilerp(H, u, v, n)
                for k in range(3):
                    out_a[r, c, k] = _bilerp(A[:, :, k], u, v, n)
                out_r[r, c] = _bilerp(R, u, v, n)
                continue
            # the triangle of hexagon centres around the point
            gu = (e - no / s3) / hex_m
            gv = (2.0 * no / s3) / hex_m
            bu = math.floor(gu)
            bv = math.floor(gv)
            fu = gu - bu
            fv = gv - bv
            if fu + fv < 1.0:
                vi = (bu, bu + 1, bu)
                vj = (bv, bv, bv + 1)
                wb = (1 - fu - fv, fu, fv)
            else:
                vi = (bu + 1, bu, bu + 1)
                vj = (bv + 1, bv + 1, bv)
                wb = (fu + fv - 1, 1 - fu, 1 - fv)
            for t in range(3):
                i = int(vi[t])
                j = int(vj[t])
                ce = (i + j * 0.5) * hex_m
                cn = j * hex_m * s3 * 0.5
                if mode == 1:
                    ang = theta[r, c] + (2 * _hash(i, j, seed) - 1) * rot_jit
                else:
                    ang = 2 * math.pi * _hash(i, j, seed)
                ca = math.cos(ang)
                sa = math.sin(ang)
                de = e - ce
                dn = no - cn
                # into the tile's frame: its +x along ang
                x = de * ca + dn * sa
                y = -de * sa + dn * ca
                ou = _hash(i, j, seed + 1) * n
                ov = _hash(i, j, seed + 2) * n
                u = x * tpm + ou
                v = -y * tpm + ov
                hs[t] = _bilerp(H, u, v, n)
                for k in range(3):
                    aa[t, k] = _bilerp(A[:, :, k], u, v, n)
                rr[t] = _bilerp(R, u, v, n)
                ws[t] = wb[t]
            # height blend in a narrow band: the barycentric weight lifts a
            # hexagon toward its middle (10 cm across it), so most of a hexagon
            # is its own, and only near the edges does the higher one show
            for t in range(3):
                sc[t] = hs[t] + ws[t] * 0.1
            m = max(sc[0], max(sc[1], sc[2]))
            tot = 0.0
            for t in range(3):
                ws[t] = math.exp((sc[t] - m) / sharp)
                tot += ws[t]
            hh = 0.0
            a0 = 0.0
            a1 = 0.0
            a2 = 0.0
            ro = 0.0
            for t in range(3):
                w = ws[t] / tot
                hh += w * hs[t]
                a0 += w * aa[t, 0]
                a1 += w * aa[t, 1]
                a2 += w * aa[t, 2]
                ro += w * rr[t]
            out_h[r, c] = hh
            out_a[r, c, 0] = a0
            out_a[r, c, 1] = a1
            out_a[r, c, 2] = a2
            out_r[r, c] = ro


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
    # a gentle bend for the tilings laid whole: 0.25 m over 3-12 m, so a 4 m tile does not repeat in rows
    rng = np.random.default_rng(7)
    k = 40
    nc = n // k + 2
    warp = []
    for _ in range(2):
        f = ndimage.gaussian_filter(rng.standard_normal((nc, nc)).astype(np.float32), 5.0 / (k * a.cell) / 2)
        f *= 0.25 / (f.std() + 1e-9)
        warp.append(ndimage.zoom(f, k, order=3)[:n, :n].astype(np.float32))
    wind_mean = np.float32(math.atan2(float(wn.mean()), float(we.mean())))
    masks = {}
    for i, (name, ms, _) in enumerate(SURFACES):
        m = sum(np.load(os.path.join(d, f'{k}.npy')).astype(np.float32) for k in ms)
        masks[name] = mask_fine(np.clip(land_sample(np.clip(m, 0, 1), hj, E, N, 3), 0, 1), a.size, a.cell, 100 + i)
    # the placed stones' and shrubs' marks: fines at their feet, sand tails in their lee, mounds, flood scours
    con, con_used = contact(shared, E, N)
    sand = 'wash_sand_rippled'
    masks[sand] = np.maximum(masks[sand], np.clip(np.maximum(np.maximum(con['lee'], con['mound']), 0.7 * con['collar']), 0, 1))
    base += con['mound'] * 0.06 + con['lee'] * 0.008 - con['scour'] * 0.03
    print(f'  land and masks, contact maps {con_used} ({time.time() - t0:.0f}s)', flush=True)

    best = None
    lift = 0.03                                         # a full mask lifts its surface 3 cm over another's
    sharp = 0.002
    acc_w = np.zeros((n, n), np.float32)
    acc_h = np.zeros((n, n), np.float32)
    acc_a = np.zeros((n, n, 3), np.float32)
    acc_r = np.zeros((n, n), np.float32)
    which = np.zeros((n, n, 3), np.float32)
    score_max = np.full((n, n), -1e9, np.float32)
    layers = []
    for i, (name, _, turn) in enumerate(SURFACES):
        if masks[name].max() < 0.02:
            continue
        s = load_surface(name, flatten=(turn == 'free'))
        oh = np.empty((n, n), np.float32)
        oa = np.empty((n, n, 3), np.float32)
        orr = np.empty((n, n), np.float32)
        mode = {'plain': 0, 'wind': 0, 'free': 2}[turn]
        th = np.full((1, 1), wind_mean if turn == 'wind' else 0.0, np.float32) if mode == 0 else theta
        # hexagons fixed to the land's tile, so the patches of two shots agree where they overlap
        _lay(E - np.float32(hj['x0']), N - np.float32(hj['z0']), th, warp[0], warp[1], mode, math.radians(8), 2.0, s['px'] / s['tileM'], s['h'], s['alb'], s['rough'], 17 + i, 0.001, oh, oa, orr)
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

    out = a.out or os.path.join(shared, 'surfaces', 'ground', shot)
    os.makedirs(out, exist_ok=True)
    np.save(os.path.join(out, 'height.npy'), h.astype(np.float32))
    lib.write_albedo(out, np.clip(alb, 0, 1))
    lib.write_rough(out, rough)
    Image.fromarray((np.clip(which, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, 'which.png'))
    share = {L[0]: round(float(which[..., k].mean()), 3) for k, L in enumerate(SURFACES)}
    info = {'shot': shot, 'tile': a.tile, 'eastM': e0, 'northM': n0, 'sizeM': a.size, 'cellM': a.cell, 'samples': n,
            'grid': 'row 0 north, column 0 west, corner-aligned; heights in metres, the region datum',
            'camera': {'pos': [float(v) for v in pos], 'ahead': a.ahead}, 'windDeg': round(math.degrees(float(wind_mean)), 1),
            'surfaces': [{'name': L[0], 'masks': list(L[1]), 'turn': L[2]} for L in SURFACES], 'share': share,
            'contact': con_used, 'relief': {'p1M': float(np.percentile(h - base, 1)), 'p99M': float(np.percentile(h - base, 99))},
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
    ap.add_argument('--out', default=None)
    a = ap.parse_args()
    shared = lib.SHARED
    cams = cameras(os.path.join(shared, 'stage', 'cameras.usda'))
    for shot in a.shots:
        make(shot, cams[shot], a, shared)


if __name__ == '__main__':
    main()
