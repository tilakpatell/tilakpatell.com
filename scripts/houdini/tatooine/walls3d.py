"""The walls near the cameras as rock in three dimensions: what a height field cannot hold.

    python walls3d.py WORK --box X0,Z0,X1,Z1 --voxel 0.2 --out VOL.npz [--recipe land.json]
    hython wallmesh.py VOL.npz OUT.usd

WORK is walls.py's folder (layout.npy, layout.npz, walls.npz). A height field
cannot draw an 85-degree face across its grid, nor anything under an overhang,
so here each hard bed is built across, not down:

  * the ground, the benches and the tops are walls.py's land with the faces
    taken out (`ground`);
  * each hard bed is rock where the distance inside its brink, in plan, is
    more than its face profile at that height (walls.py: the bed's slope, its
    laminae, the brink rounded over) and what has come away from the face:
      - partings, the bedding planes inside the bed every 0.6 to 9 m, each a
        notch open along some stretches of the face and shut along others;
      - slabs fallen from the layer between two partings: the plan cut into
        cells a few metres across, each gone to its own depth or not at all,
        so a scar has a flat back and square edges;
      - chips over every face;
    up to its top, which is lower where a brink block has settled and where
    a joint has opened;
  * under every hard bed the soft bed below is cut back into it, 0.3 to 2 m
    deep and up to 3 m high, deepest at the contact: the overhang that makes
    a caprock read as one;
  * pieces not joined to the rest are taken away.

The result is a density volume (1 rock, 0 air, linear over a voxel) that
wallmesh.py meshes in Houdini and writes as USD. Volume axes are USD's:
x east, y up, z = -north.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np
from numba import njit, prange
from scipy.ndimage import label

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from layout import fbm, log

NEAR_DEFAULT = {
    'partingM': [1.5, 12.0],       # bedding planes: closest, furthest apart (lognormal between)
    'notchHighM': [0.3, 1.2],      # a parting's notch, top to bottom
    'notchDeepM': [0.3, 1.5],      # and how far back it goes
    'notchOpen': 0.6,              # share of a face's stretches where a notch is open
    'slabCellM': 7.0,              # slabs fallen from a layer: their size across
    'slabDeepM': 0.6,              # and the deepest
    'slabShare': 0.3,              # share of a layer's cells that have lost a slab
    'chipCellM': 1.5,
    'chipDeepM': 0.25,
    'undercutM': [0.3, 2.0],
    'undercutHighM': [0.6, 3.0],
}


@njit(cache=True, inline='always')
def ihash(i, j, k, s):
    """A uniform 0..1 for an integer cell."""
    x = (i * 73856093) ^ (j * 19349663) ^ (k * 83492791) ^ (s * 2654435761)
    x = x & 0xFFFFFFFF
    x = ((x >> 16) ^ x) * 0x45D9F3B & 0xFFFFFFFF
    x = ((x >> 16) ^ x) * 0x45D9F3B & 0xFFFFFFFF
    x = (x >> 16) ^ x
    return (x & 0xFFFFFF) / 16777215.0


@njit(cache=True)
def chip(px, py, pz, size, seed, share=0.25):
    """How deep the chip a piece of face lost here: jittered points in 3D own each place (Voronoi), and each cell is gone to its own depth or not at all."""
    gx, gy, gz = px / size, py / (0.6 * size), pz / size      # flatter cells: rock comes off along the beds
    ix, iy, iz = math.floor(gx), math.floor(gy), math.floor(gz)
    best, ox, oy, oz = 1e9, 0, 0, 0
    for a in range(-1, 2):
        for b in range(-1, 2):
            for c in range(-1, 2):
                cx, cy, cz = ix + a, iy + b, iz + c
                fx = cx + ihash(cx, cy, cz, seed) - gx
                fy = cy + ihash(cx, cy, cz, seed + 1) - gy
                fz = cz + ihash(cx, cy, cz, seed + 2) - gz
                dd = fx * fx + fy * fy + fz * fz
                if dd < best:
                    best, ox, oy, oz = dd, cx, cy, cz
    u = ihash(ox, oy, oz, seed + 3)
    t = 1.0 - share
    return 0.0 if u < t else ((u - t) / share) ** 2            # that share of the face has lost a chip of this size


@njit(cache=True)
def slab(east, north, m, size, share, seed):
    """How far back the face is where a slab fell from layer m: the plan cut into cells (Voronoi), each gone to its own depth or not at all."""
    gx, gz = east / size, north / size
    ix, iz = math.floor(gx), math.floor(gz)
    best, ox, oz = 1e9, 0, 0
    for a in range(-1, 2):
        for c in range(-1, 2):
            cx, cz = ix + a, iz + c
            fx = cx + ihash(cx, cz, m, seed) - gx
            fz = cz + ihash(cx, cz, m, seed + 1) - gz
            dd = fx * fx + fz * fz
            if dd < best:
                best, ox, oz = dd, cx, cz
    u = ihash(ox, oz, m, seed + 2)
    t = 1.0 - share
    return 0.0 if u < t else ((u - t) / share) ** 1.5


def partings(seed, lo, hi, R):
    """The bedding planes inside the beds (bed coordinates): every few metres a thin parting that weathers into a notch."""
    rng = np.random.default_rng(seed)
    a, b = R['partingM']
    p = [lo]
    while p[-1] < hi:
        p.append(p[-1] + float(np.clip(math.sqrt(a * b) * math.exp(0.55 * rng.standard_normal()), a, b)))
    p = np.array(p, np.float32)
    nh = (rng.uniform(*R['notchHighM'], p.size) / 2).astype(np.float32)
    nd = (R['notchDeepM'][0] + (R['notchDeepM'][1] - R['notchDeepM'][0]) * rng.random(p.size) ** 2).astype(np.float32)
    return p, nh, nd


@njit(cache=True, inline='always')
def bspw(t):
    """The cubic B-spline's four weights at t in [0, 1). Read bilinearly, a 1 m field is a flat facet in every cell with a crease
    at every grid line: a face built on it at 0.2 m is a row of columns a metre apart. The B-spline is smooth through the lines."""
    t2, t3 = t * t, t * t * t
    return ((1 - t) ** 3 / 6, (3 * t3 - 6 * t2 + 4) / 6, (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, t3 / 6)


@njit(cache=True, inline='always')
def bsp(a, rr, cc, wr, wc):
    acc = 0.0
    for p in range(4):
        row = 0.0
        for q in range(4):
            row += a[rr[p], cc[q]] * wc[q]
        acc += row * wr[p]
    return acc


@njit(cache=True, inline='always')
def bsp3(a, j, rr, cc, wr, wc):
    acc = 0.0
    for p in range(4):
        row = 0.0
        for q in range(4):
            row += a[j, rr[p], cc[q]] * wc[q]
        acc += row * wr[p]
    return acc


@njit(parallel=True, cache=True)
def density(g, tilt, sd, cap, drop, amp, beds, prof_y0, prof_y1, prof_n, prof_f, prof_amp, cut_r, cut_u,
            pt, pt_h, pt_d, notch_open, slab_size, slab_deep, slab_share, chip_size, chip_deep,
            x0, z0, cell, vx0, vy0, vz0, v, nx, ny, nz):
    """2D fields on the grid (rows south first, from x0, z0): g the ground (world metres), tilt, and per hard bed j sd[j] (metres inside
    its brink), cap[j] (its top, bed coordinates), drop[j], amp[j]; beds[j] = (b0, b1). prof_f[j, a, t]: the face profile."""
    out = np.zeros((nz, ny, nx), np.float32)
    n0, n1 = g.shape
    nb = beds.shape[0]
    na = prof_amp.size
    s_ = np.empty(nb)
    cp_ = np.empty(nb)
    dr_ = np.empty(nb)
    am_ = np.empty(nb)
    for k in prange(nz):
        s_ = np.empty(nb)
        cp_ = np.empty(nb)
        dr_ = np.empty(nb)
        am_ = np.empty(nb)
        north = vz0 - k * v                      # z = -north: k runs south
        r = (north - z0) / cell
        r0 = min(max(int(math.floor(r)), 0), n0 - 1)
        wr = bspw(min(max(r - r0, 0.0), 1.0))
        rr = (max(r0 - 1, 0), r0, min(r0 + 1, n0 - 1), min(r0 + 2, n0 - 1))
        for i in range(nx):
            east = vx0 + i * v
            c = (east - x0) / cell
            c0 = min(max(int(math.floor(c)), 0), n1 - 1)
            wc = bspw(min(max(c - c0, 0.0), 1.0))
            cc = (max(c0 - 1, 0), c0, min(c0 + 1, n1 - 1), min(c0 + 2, n1 - 1))
            gg = bsp(g, rr, cc, wr, wc)
            tl = bsp(tilt, rr, cc, wr, wc)
            cr = bsp(cut_r, rr, cc, wr, wc)
            cu = bsp(cut_u, rr, cc, wr, wc)
            top = gg
            for j in range(nb):
                s_[j] = bsp3(sd, j, rr, cc, wr, wc)
                cp_[j] = bsp3(cap, j, rr, cc, wr, wc)
                dr_[j] = bsp3(drop, j, rr, cc, wr, wc)
                am_[j] = bsp3(amp, j, rr, cc, wr, wc)
                if s_[j] > -2.0:
                    top = max(top, cp_[j] - tl)
            for jy in range(ny):
                y = vy0 + jy * v
                if y > top + 2 * v:
                    break
                yb = y + tl
                d = gg - y                         # the ground: vertical metres
                # the soft bed under each hard one, cut back from its face
                for j in range(nb):
                    b0 = beds[j, 0]
                    if yb < b0 and yb > b0 - cu and s_[j] > -0.5:
                        u = (b0 - yb) / cu
                        depth = cr * (1.0 - u * u)
                        if s_[j] < depth:
                            d = min(d, s_[j] - depth)
                # the hard beds, built across: plan metres
                for j in range(nb):
                    s = s_[j]
                    if s < -2.0:
                        continue
                    b0, b1 = beds[j, 0], beds[j, 1]
                    ybd = yb + dr_[j]                  # a settled block carries its beds down with it
                    if ybd < b0 - 0.5 or yb > cp_[j] + 0.5:
                        continue
                    # the face profile at this height and this stretch's strength
                    t = (min(max(ybd, b0), b1) - prof_y0[j]) / (prof_y1[j] - prof_y0[j]) * (prof_n[j] - 1)
                    t0 = min(int(t), prof_n[j] - 2)
                    ft = t - t0
                    aa = min(max(am_[j], prof_amp[0]), prof_amp[na - 1])
                    ai = 0
                    while ai < na - 2 and aa > prof_amp[ai + 1]:
                        ai += 1
                    wa = (aa - prof_amp[ai]) / (prof_amp[ai + 1] - prof_amp[ai])
                    f0 = prof_f[j, ai, t0] * (1 - ft) + prof_f[j, ai, t0 + 1] * ft
                    f1 = prof_f[j, ai + 1, t0] * (1 - ft) + prof_f[j, ai + 1, t0 + 1] * ft
                    F = f0 * (1 - wa) + f1 * wa
                    if s < F - 0.5:
                        continue
                    rec = 0.0
                    m = np.searchsorted(pt, ybd)
                    if 0 < m < pt.size:
                        lo_, hi_ = ybd - pt[m - 1], pt[m] - ybd
                        q = m - 1 if lo_ < hi_ else m
                        dp = min(lo_, hi_)
                        if dp < pt_h[q]:
                            op = ihash(int(math.floor(east / 7.0)), int(math.floor(north / 7.0)), q, 31)
                            if op > 1.0 - notch_open:
                                t2 = dp / pt_h[q]
                                rec += pt_d[q] * (1.0 - t2 * t2) * min(1.0, (op - 1.0 + notch_open) / 0.25)
                        if slab_deep > 0:
                            rec += slab_deep * slab(east, north, m, slab_size, slab_share, 41)
                    if chip_deep > 0:
                        # three sizes, each rarer and deeper than the last: one size alone reads as a lattice of dimples
                        rec += chip_deep * (chip(east, ybd, north, chip_size, 11, 0.2)
                                            + 1.8 * chip(east, ybd, north, chip_size * 2.7, 12, 0.12)
                                            + 3.2 * chip(east, ybd, north, chip_size * 6.9, 13, 0.07))
                    dh = s - F - rec
                    dh = min(dh, cp_[j] - yb, ybd - b0 + 0.3)
                    d = max(d, dh)
                out[k, jy, i] = min(max(0.5 + d / v * 0.5, 0.0), 1.0)
            # everything well under the ground and every bed is rock; the loop above only went as high as it had to
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('--box', required=True, help='x0,z0,x1,z1: east and north, metres')
    ap.add_argument('--voxel', type=float, default=0.2)
    ap.add_argument('--out', required=True)
    ap.add_argument('--seed', type=int, default=1977)
    ap.add_argument('--recipe', help="land.json: its wallsNear numbers")
    a = ap.parse_args()
    t0 = time.time()
    R = dict(NEAR_DEFAULT)
    if a.recipe:
        R.update(json.load(open(a.recipe, encoding='utf-8')).get('wallsNear', {}))
    z = np.load(os.path.join(a.work, 'layout.npz'))
    w = np.load(os.path.join(a.work, 'walls.npz'))
    cell, x0, z0 = float(z['cell']), float(z['x0']), float(z['z0'])
    bx0, bz0, bx1, bz1 = (float(v) for v in a.box.split(','))
    # the 2D fields over the box with a margin
    c0, c1 = int((bx0 - x0) / cell) - 4, int((bx1 - x0) / cell) + 5
    r0, r1 = int((bz0 - z0) / cell) - 4, int((bz1 - z0) / cell) + 5
    sl_ = (slice(max(r0, 0), r1), slice(max(c0, 0), c1))
    G = w['ground'][sl_].astype(np.float32)
    gx0, gz0 = x0 + sl_[1].start * cell, z0 + sl_[0].start * cell
    tilt = w['tilt'][sl_].astype(np.float32)
    beds = w['beds'][:, :2].astype(np.float32)
    sd, cap, drop, amp = (np.ascontiguousarray(w[q][(slice(None),) + sl_]).astype(np.float32) for q in ('sd', 'cap', 'drop', 'amp'))
    prof_y, prof_f = w['profY'], w['profF']
    prof_n = np.array([int(np.argmax(p >= p[-1] - 1e-6)) + 1 for p in prof_y], np.int64)
    prof_y0 = prof_y[:, 0].astype(np.float64)
    prof_y1 = np.array([p[n - 1] for p, n in zip(prof_y, prof_n)], np.float64)
    X, Z = np.meshgrid(gx0 + np.arange(G.shape[1]) * cell, gz0 + np.arange(G.shape[0]) * cell)
    (u0, u1), (h0, h1) = R['undercutM'], R['undercutHighM']
    cut_r = (u0 + (u1 - u0) * np.clip(0.5 + 0.6 * fbm(X, Z, 25, 3, a.seed + 700), 0, 1)).astype(np.float32)
    cut_u = (h0 + (h1 - h0) * np.clip(0.5 + 0.6 * fbm(X, Z, 40, 2, a.seed + 701), 0, 1)).astype(np.float32)
    lo = float((G + tilt).min()) - 5
    hi = float(max((G + tilt).max(), float(np.where(sd > -2, cap, -1e9).max()))) + 5
    pt, pt_h, pt_d = partings(a.seed + 703, lo, hi, R)
    v = a.voxel
    ylo = float(G.min()) - 2
    yhi = float(max(G.max(), float(np.where(sd > -2, cap - tilt[None], -1e9).max()))) + 2
    nx, ny, nz = int((bx1 - bx0) / v) + 1, int((yhi - ylo) / v) + 1, int((bz1 - bz0) / v) + 1
    log(f'volume {nx} x {ny} x {nz} = {nx * ny * nz / 1e6:.0f} M voxels of {v} m; {beds.shape[0]} hard beds, {pt.size} partings')
    dens = density(G, tilt, sd, cap, drop, amp, beds, prof_y0, prof_y1, prof_n, prof_f.astype(np.float32), w['profAmp'].astype(np.float64),
                   cut_r, cut_u, pt, pt_h, pt_d, R['notchOpen'], R['slabCellM'], R['slabDeepM'], R['slabShare'], R['chipCellM'], R['chipDeepM'],
                   gx0, gz0, cell, bx0, ylo, bz1, v, nx, ny, nz)
    # pieces of rock not joined to the rest would float: drop them
    lab, nlab = label(dens > 0.5)
    if nlab > 1:
        size = np.bincount(lab.ravel())
        size[0] = 0
        keep = size >= max(2000, size.max() * 0.002)
        keep[0] = False
        dens[(lab > 0) & ~keep[lab]] = 0.0
        log(f'{int((~keep[1:]).sum())} loose pieces dropped')
    np.savez(a.out, density=dens, origin=np.array([bx0, ylo, -bz1], np.float64), voxel=v, box=np.array([bx0, bz0, bx1, bz1]))
    log(f'written {a.out} in {time.time() - t0:.0f}s; rock share {dens.mean():.3f}')


if __name__ == '__main__':
    main()
