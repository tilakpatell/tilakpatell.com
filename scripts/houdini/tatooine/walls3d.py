"""The walls near the cameras as rock in three dimensions: what a height field cannot hold.

    python walls3d.py WORK --box X0,Z0,X1,Z1 --voxel 0.25 --out VOL.npz
    hython wallmesh.py VOL.npz OUT.usd

WORK is walls.py's folder (layout.npy, walls.npz). The rock is the height field,
and then:
  * under every hard bed, the soft bed below is cut back into it, 0.3 to 2 m
    deep and up to 3 m high, deepest at the contact: the overhang that makes
    a caprock read as a caprock;
  * on the faces, the thin beds inside each bed stand out or fall back a few
    centimetres to 0.4 m, so a wall is banded as sandstone is;
  * the result is a density volume (1 rock, 0 air, smooth over a voxel) that
    wallmesh.py meshes in Houdini and writes as USD.
Volume axes are USD's: x east, y up, z = -north.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np
from numba import njit, prange
from scipy.ndimage import distance_transform_edt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from layout import fbm, log

NEAR_DEFAULT = {
    'partingM': [0.6, 9.0],        # bedding planes: closest, furthest apart (lognormal between)
    'notchHighM': [0.15, 0.7],     # a parting's notch, top to bottom
    'notchDeepM': [0.1, 1.0],      # and how far back it goes
    'slabCellM': 3.5,              # slabs fallen from a layer: their size across
    'slabDeepM': 1.3,              # and the deepest
}


def laminae(seed, lo, hi):
    """A recess for every elevation (bed coordinates): thin beds 0.2 to 1.5 m, each standing out or falling back."""
    rng = np.random.default_rng(seed)
    e, out = [lo], []
    while e[-1] < hi:
        t = float(np.exp(rng.normal(math.log(0.55), 0.6)))
        e.append(e[-1] + min(max(t, 0.12), 2.5))
    e = np.array(e)
    r = rng.gamma(1.3, 0.09, e.size) * (rng.random(e.size) < 0.7)
    grid = np.arange(lo, hi, 0.02)
    k = np.searchsorted(e, grid).clip(1, e.size - 1) - 1
    return grid.astype(np.float32), np.minimum(r[k], 0.45).astype(np.float32)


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
def spall(px, py, pz, size, seed):
    """How deep the scar a piece of face lost here: the nearest of jittered points in 3D owns each place (a Voronoi cell), and each cell is gone to its own depth or not at all."""
    gx, gy, gz = px / size, py / (0.6 * size), pz / size      # flatter cells: rock comes off along the beds
    ix, iy, iz = math.floor(gx), math.floor(gy), math.floor(gz)
    best, owner_x, owner_y, owner_z = 1e9, 0, 0, 0
    for a in range(-1, 2):
        for b in range(-1, 2):
            for c in range(-1, 2):
                cx, cy, cz = ix + a, iy + b, iz + c
                fx = cx + ihash(cx, cy, cz, seed) - gx
                fy = cy + ihash(cx, cy, cz, seed + 1) - gy
                fz = cz + ihash(cx, cy, cz, seed + 2) - gz
                dd = fx * fx + fy * fy + fz * fz
                if dd < best:
                    best, owner_x, owner_y, owner_z = dd, cx, cy, cz
    u = ihash(owner_x, owner_y, owner_z, seed + 3)
    if u < 0.45:
        return 0.0
    return ((u - 0.45) / 0.55) ** 2


def partings(seed, lo, hi, R):
    """The bedding planes inside the beds (bed coordinates): every few metres a thin parting that weathers into a notch."""
    rng = np.random.default_rng(seed)
    a, b = R['partingM']
    p = [lo]
    while p[-1] < hi:
        p.append(p[-1] + float(np.clip(math.sqrt(a * b) * math.exp(0.55 * rng.standard_normal()), a, b)))
    p = np.array(p, np.float32)
    nh = rng.uniform(*R['notchHighM'], p.size).astype(np.float32) / 2
    nd = (R['notchDeepM'][0] + (R['notchDeepM'][1] - R['notchDeepM'][0]) * rng.random(p.size) ** 2).astype(np.float32)
    return p, nh, nd


@njit(cache=True)
def slab(east, north, m, size, seed):
    """How far back the face is where a slab fell: the plan is cut into cells (Voronoi) and each cell of each layer between partings is gone to its own depth or not at all."""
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
    return 0.0 if u < 0.55 else ((u - 0.55) / 0.45) ** 1.5


@njit(parallel=True, cache=True)
def density(h, slope, tilt, din, beds, cut_r, cut_u, lam_e, lam_r, sp_size, sp_depth, pt, pt_h, pt_d, slab_size, slab_deep,
            x0, z0, cell, vx0, vy0, vz0, v, nx, ny, nz):
    """h, slope, tilt, din[j], cut_r, cut_u on the 2D grid (rows south first, from x0, z0); beds [j] = (b0, b1)."""
    out = np.zeros((nz, ny, nx), np.float32)
    n0, n1 = h.shape
    for k in prange(nz):
        north = vz0 - k * v                      # z = -north: k runs south
        r = (north - z0) / cell
        r0 = min(max(int(r), 0), n0 - 2)
        fr = min(max(r - r0, 0.0), 1.0)
        for i in range(nx):
            east = vx0 + i * v
            c = (east - x0) / cell
            c0 = min(max(int(c), 0), n1 - 2)
            fc = min(max(c - c0, 0.0), 1.0)
            w00, w01, w10, w11 = (1 - fr) * (1 - fc), (1 - fr) * fc, fr * (1 - fc), fr * fc
            hh = h[r0, c0] * w00 + h[r0, c0 + 1] * w01 + h[r0 + 1, c0] * w10 + h[r0 + 1, c0 + 1] * w11
            sl = slope[r0, c0] * w00 + slope[r0, c0 + 1] * w01 + slope[r0 + 1, c0] * w10 + slope[r0 + 1, c0 + 1] * w11
            tl = tilt[r0, c0] * w00 + tilt[r0, c0 + 1] * w01 + tilt[r0 + 1, c0] * w10 + tilt[r0 + 1, c0 + 1] * w11
            cr = cut_r[r0, c0] * w00 + cut_r[r0, c0 + 1] * w01 + cut_r[r0 + 1, c0] * w10 + cut_r[r0 + 1, c0 + 1] * w11
            cu = cut_u[r0, c0] * w00 + cut_u[r0, c0 + 1] * w01 + cut_u[r0 + 1, c0] * w10 + cut_u[r0 + 1, c0 + 1] * w11
            steep = min(max((sl - 50.0) / 20.0, 0.0), 1.0)
            tanv = min(math.tan(math.radians(min(sl, 84.0))), 9.0)
            # on a face the height field's vertical distance is the horizontal one times tan(slope): judge depth across the face
            deep = max(6.0, 3.0 * tanv * steep)
            for jy in range(ny):
                y = vy0 + jy * v
                d = hh - y
                if d > deep:
                    out[k, jy, i] = 1.0
                    continue
                if d < -3.0:
                    continue
                yb = y + tl
                # the thin beds on the faces: a recess moves the face back, which is the height less by recess * tan(slope)
                if steep > 0 and abs(d) < deep:
                    t = (yb - lam_e[0]) / 0.02
                    rec = 0.0
                    if 0 <= t < lam_e.size:
                        rec += lam_r[int(t)]
                    # the partings: a notch at each, open along some stretches of the face and shut along others
                    m = np.searchsorted(pt, yb)
                    if 0 < m < pt.size:
                        lo_, hi_ = yb - pt[m - 1], pt[m] - yb
                        q = m - 1 if lo_ < hi_ else m
                        dp = min(lo_, hi_)
                        if dp < pt_h[q]:
                            op = ihash(int(math.floor(east / 7.0)), int(math.floor(north / 7.0)), q, 31)
                            if op > 0.3:
                                t2 = dp / pt_h[q]
                                rec += pt_d[q] * (1.0 - t2 * t2) * (op - 0.3) / 0.7
                        # slabs fallen from the layer between two partings: flat backs, square edges
                        if slab_deep > 0:
                            rec += slab_deep * slab(east, north, m, slab_size, 41)
                    # the face's small roughness: chips
                    if sp_depth > 0:
                        rec += sp_depth * spall(east, y, north, sp_size, 11)
                    d -= rec * tanv * steep
                # the soft bed under each hard one, cut back from its face
                for j in range(beds.shape[0]):
                    b0 = beds[j, 0]
                    if yb < b0 and yb > b0 - cu:
                        dj = din[j, r0, c0] * w00 + din[j, r0, c0 + 1] * w01 + din[j, r0 + 1, c0] * w10 + din[j, r0 + 1, c0 + 1] * w11
                        if dj >= 0:
                            u = (b0 - yb) / cu
                            depth = cr * (1.0 - u * u)
                            if dj < depth:
                                d = min(d, (dj - depth) * 4.0)
                out[k, jy, i] = min(max(0.5 + d / v * 0.5, 0.0), 1.0)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('--box', required=True, help='x0,z0,x1,z1: east and north, metres')
    ap.add_argument('--voxel', type=float, default=0.25)
    ap.add_argument('--out', required=True)
    ap.add_argument('--seed', type=int, default=1977)
    ap.add_argument('--laminae', type=float, default=1.0, help='scale of the thin beds drawn on the faces here')
    ap.add_argument('--spall', default='0.9,0.12', help='chips on the faces: cell size, deepest (m)')
    ap.add_argument('--recipe', help="land.json: its wallsNear numbers")
    a = ap.parse_args()
    t0 = time.time()
    h = np.load(os.path.join(a.work, 'layout.npy')).astype(np.float32)
    z = np.load(os.path.join(a.work, 'layout.npz'))
    w = np.load(os.path.join(a.work, 'walls.npz'))
    cell, x0, z0 = float(z['cell']), float(z['x0']), float(z['z0'])
    bx0, bz0, bx1, bz1 = (float(v) for v in a.box.split(','))
    # the 2D fields over the box with a margin
    c0, c1 = int((bx0 - x0) / cell) - 4, int((bx1 - x0) / cell) + 5
    r0, r1 = int((bz0 - z0) / cell) - 4, int((bz1 - z0) / cell) + 5
    sl_ = (slice(max(r0, 0), r1), slice(max(c0, 0), c1))
    H = h[sl_]
    gx0, gz0 = x0 + sl_[1].start * cell, z0 + sl_[0].start * cell
    gz, gx = np.gradient(H, cell)
    slope = np.degrees(np.arctan(np.hypot(gx, gz))).astype(np.float32)
    tilt = w['tilt'][sl_].astype(np.float32)
    bits = w['omega'][sl_]
    beds = w['beds'][:, :2].astype(np.float32)
    nb = beds.shape[0]
    din = np.full((nb,) + H.shape, -1, np.float32)
    for j in range(nb):
        om = (bits >> j) & 1 > 0
        if om.any():
            din[j] = np.where(om, distance_transform_edt(om, sampling=cell), -1)
    X, Z = np.meshgrid(gx0 + np.arange(H.shape[1]) * cell, gz0 + np.arange(H.shape[0]) * cell)
    cut_r = (0.3 + 1.7 * np.clip(0.5 + 0.6 * fbm(X, Z, 25, 3, a.seed + 700), 0, 1)).astype(np.float32)
    cut_u = (0.6 + 2.4 * np.clip(0.5 + 0.6 * fbm(X, Z, 40, 2, a.seed + 701), 0, 1)).astype(np.float32)
    lam_e, lam_r = laminae(a.seed + 702, float((H + tilt).min()) - 5, float((H + tilt).max()) + 5)
    lam_r = (lam_r * a.laminae).astype(np.float32)
    v = a.voxel
    ylo, yhi = float(H.min()) - 2, float(H.max()) + 2
    nx, ny, nz = int((bx1 - bx0) / v) + 1, int((yhi - ylo) / v) + 1, int((bz1 - bz0) / v) + 1
    log(f'volume {nx} x {ny} x {nz} = {nx * ny * nz / 1e6:.0f} M voxels of {v} m')
    sp_size, sp_depth = (float(t) for t in a.spall.split(','))
    R = dict(NEAR_DEFAULT)
    if a.recipe:
        R.update(json.load(open(a.recipe, encoding='utf-8')).get('wallsNear', {}))
    pt, pt_h, pt_d = partings(a.seed + 703, float((H + tilt).min()) - 5, float((H + tilt).max()) + 5, R)
    dens = density(H, slope, tilt, din, beds, cut_r, cut_u, lam_e, lam_r, sp_size, sp_depth, pt, pt_h, pt_d, R['slabCellM'], R['slabDeepM'], gx0, gz0, cell, bx0, ylo, bz1, v, nx, ny, nz)
    # pieces of rock not joined to the rest would float: drop them
    from scipy.ndimage import label
    lab, nlab = label(dens > 0.5)
    if nlab > 1:
        size = np.bincount(lab.ravel())
        size[0] = 0
        keep = size >= max(2000, size.max() * 0.002)
        keep[0] = False
        loose = (lab > 0) & ~keep[lab]
        dens[loose] = 0.0
        log(f'{int((~keep[1:]).sum())} loose pieces dropped')
    np.savez(a.out, density=dens, origin=np.array([bx0, ylo, -bz1], np.float64), voxel=v, box=np.array([bx0, bz0, bx1, bz1]))
    log(f'written {a.out} in {time.time() - t0:.0f}s; rock share {dens.mean():.3f}')


if __name__ == '__main__':
    main()
