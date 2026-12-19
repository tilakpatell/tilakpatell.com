"""A close-range tile: a window of the eroded region at 1 m, with what 3 m
cannot hold put in, ready for erode.py and finish.py again.

    python detail.py REGION_WORK --window X0,Z0,SIZE --out DIR [--cell 1]
    hython erode.py DIR --rounds 3 --scale 2 --ledges 0
    python finish.py DIR --out OUT --id tatooine-hero-<name>
    python scatter.py OUT

REGION_WORK is the folder erode.py finished (layout.npz, eroded.npz), so a
tile is always the same land as the region round it: it meets the region's
own heights at its edge.

What it adds, each to the rock or ground it belongs to: thin beds (0.4 to
2.4 m) standing as ledges in every wall; joints, two sets crossing, opened
in the hard beds and closed in the marls; blocks and hollows on bare rock;
rubble on the scree; bars, cobble ribs and pavement on the floors; ripples
of blown sand; the chott's polygons.
"""
import argparse
import os
import shutil
import sys

import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
from layout import fbm, log, provinces
from render_views import bicubic
from terrain_lib import bilinear_at, slope_deg, smoothstep

FIELDS = ('flat', 'wash', 'thread', 'fan', 'vary', 'floor')


def thin_beds(seed, lo, hi, de=0.05):
    """A step function of height: near 0 on average, steep through the hard laminae, flat over them."""
    rng = np.random.default_rng(seed)
    e = np.arange(lo, hi, de)
    rate = np.empty(e.size)
    z, hard = lo, False
    while z < hi:
        t = float(rng.uniform(0.4, 1.5) if hard else rng.uniform(0.5, 2.4))
        a, b = int((z - lo) / de), int((z + t - lo) / de)
        rate[a:b] = rng.uniform(2.2, 4.0) if hard else rng.uniform(0.25, 0.6)
        z, hard = z + t, not hard
    step = np.cumsum(rate / rate.mean() - 1) * de
    return e, step - gaussian_filter(step, 8 / de)


def joints(X, Z, seed):
    """Cracks in two crossing sets, spaced 4 to 14 m, none of them quite straight: 1 in the crack."""
    out = np.zeros(X.shape, np.float32)
    for k, (bearing, gap) in enumerate(((28, 9.0), (112, 13.0), (64, 5.0))):
        a = np.radians(bearing)
        u = (X * np.cos(a) + Z * np.sin(a) + 3.5 * fbm(X, Z, 60, 3, seed + k)) / gap
        u = u + 0.45 * fbm(X, Z, 34, 2, seed + 10 + k)
        near = np.abs(u - np.round(u)) * gap                              # metres from the crack
        live = smoothstep(-0.15, 0.25, fbm(X, Z, 48, 2, seed + 20 + k))   # a joint runs a while, then dies out
        out = np.maximum(out, (1 - smoothstep(0.35, 1.3, near)) * live)
    return out


def polygons(X, Z, seed, size=7.0):
    """The salt's plates: height over the seam between them, 0 at a seam's crest to 1 inside."""
    rng = np.random.default_rng(seed)
    x0, x1, z0, z1 = X.min() - 20, X.max() + 20, Z.min() - 20, Z.max() + 20
    gx, gz = np.meshgrid(np.arange(x0, x1, size), np.arange(z0, z1, size))
    p = np.stack([gx.ravel(), gz.ravel()], 1) + rng.uniform(-0.42 * size, 0.42 * size, (gx.size, 2))
    d, _ = cKDTree(p).query(np.stack([X.ravel(), Z.ravel()], 1), k=2, workers=-1)
    return smoothstep(0.0, 0.9, (d[:, 1] - d[:, 0]).reshape(X.shape)).astype(np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('region')
    ap.add_argument('--window', required=True, help='x0,z0,size in metres')
    ap.add_argument('--cell', type=float, default=1.0)
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    x0, z0, size = (float(v) for v in a.window.split(','))
    n = int(round(size / a.cell)) + 1
    X, Z = np.meshgrid(x0 + np.arange(n) * a.cell, z0 + np.arange(n) * a.cell)
    R = np.load(os.path.join(a.region, 'layout.npz'))
    rc, rx, rz = float(R['cell']), float(R['x0']), float(R['z0'])
    # only the window is read out of the region, with a margin for the cubic
    j0, i0 = max(0, int((z0 - rz) / rc) - 4), max(0, int((x0 - rx) / rc) - 4)
    m = int(size / rc) + 10
    cut = (slice(j0, j0 + m), slice(i0, i0 + m))
    rows, cols = (Z - rz) / rc - j0, (X - rx) / rc - i0
    h = bicubic(np.load(os.path.join(a.region, 'eroded.npy'))[cut], rows, cols).astype(np.float32)
    k = {f: bilinear_at(R[f][cut].astype(np.float32), rows, cols) for f in FIELDS}
    P = provinces(X, Z)
    log(f'{n}² at {a.cell} m out of the region')

    t = np.load(os.path.join(a.region, 'column.npz'))
    bed = h + P['tilt']
    hard = np.interp(bed, t['e'], t['hard']).astype(np.float32)
    sl = slope_deg(gaussian_filter(h, 2 / a.cell), a.cell)
    rock = P['block'] * smoothstep(1, 6, h - P['B'])
    firm = smoothstep(0.45, 0.75, hard)
    wall = rock * smoothstep(24, 46, sl)
    s = L.SEED + 500

    # thin beds: ledges on the walls, wandering a little as beds do
    e, step = thin_beds(s, float(bed.min()) - 8, float(bed.max()) + 8)
    warp = 0.9 * fbm(X, Z, 90, 3, s + 1)
    h = h - np.interp(bed + warp, e, step).astype(np.float32) * wall * (0.45 + 0.55 * firm)
    # joints: deep in the cliffs, gone in the marl
    crack = joints(X, Z, s + 30)
    h = h - crack * rock * firm * (0.5 + 1.9 * smoothstep(40, 62, sl))
    # bare rock: blocks and hollows
    bare = rock * np.maximum(firm, smoothstep(40, 55, sl))
    h = h + bare * (0.55 * fbm(X, Z, 12, 3, s + 40) + 0.3 * (fbm(X, Z, 4.5, 2, s + 41, 'billow') - 0.25))
    # the scree: a heap of blocks, coarser lower down
    scree = rock * smoothstep(22, 30, sl) * (1 - smoothstep(38, 46, sl)) * (1 - firm)
    h = h + scree * (0.55 * (fbm(X, Z, 3.2, 3, s + 50, 'billow') - 0.25) + 0.25 * fbm(X, Z, 9, 2, s + 51))
    # floors and reg: pavement, and gravel bars beside the threads
    ground = (1 - rock) * (1 - smoothstep(6, 14, sl)) * smoothstep(1.0, 1.05, P['q'])
    h = h + ground * (0.05 * fbm(X, Z, 1.8, 2, s + 60) + 0.10 * fbm(X, Z, 11, 3, s + 61))
    h = h + np.maximum(k['wash'], k['floor']) * (0.45 * (fbm(X, Z, 26, 3, s + 62, 'ridged') - 0.5) + 0.12 * fbm(X, Z, 5, 2, s + 63))
    # the pan: plates with their edges pushed up
    pan = 1 - smoothstep(0.97, 1.01, P['q'])
    if pan.any():
        h = h + pan * 0.10 * (1 - polygons(X, Z, s + 70))
    # back to the region's own height over the last 24 m, so the tile's edge is the region's
    far = np.minimum.reduce([X - x0, x0 + size - X, Z - z0, z0 + size - Z])
    base = bicubic(np.load(os.path.join(a.region, 'eroded.npy'), mmap_mode='r')[cut], rows, cols)
    h = (base + (h - base) * smoothstep(0, 24, far)).astype(np.float32)

    np.save(os.path.join(a.out, 'layout.npy'), h)
    np.savez(os.path.join(a.out, 'layout.npz'), x0=x0, z0=z0, cell=a.cell, block=P['block'], crack=crack.astype(np.float32),
             **k, **{q: P[q].astype(np.float32) for q in ('B', 'q', 'erg', 'bad', 'front', 'tilt')})
    shutil.copy(os.path.join(a.region, 'column.npz'), a.out)
    log(f'height {h.min():.0f} to {h.max():.0f} m')


if __name__ == '__main__':
    main()
