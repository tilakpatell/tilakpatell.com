"""The canyons' lines over the whole heartland, kept as they are inside the 24 km region.

    python net_wide.py --old v2/net.npz --window X0,Z0,SX,SZ --out region/net-heartland.npz [--png preview.png]

layout.network() solves the rivers on the 24 km region only, so past it the heartland's plateau has no canyons.
This solves the same model (same provinces, rock, steps, head area, 24 m grid on the same lattice) over a wider
window with the region held fixed at the surface its own solve left, so every river already in the region stays
where it is. The new rivers outside drain to the plain, to the window's edge, or into the region where it is lower;
a new river that ends at the region's edge is joined to the nearest old node within two cells. The result is one
net (old nodes first, then the new) that walls.py --net reads as before.
"""
import argparse
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
from terrain_lib import smoothstep


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--old', required=True)
    ap.add_argument('--window', required=True, help='x0,z0,sx,sz in metres (snapped out to the 24 m lattice)')
    ap.add_argument('--out', required=True)
    ap.add_argument('--png')
    a = ap.parse_args()
    t0 = time.time()
    old = dict(np.load(a.old))
    cell = L.SIZE / (L.LEM - 1)
    x0, z0, sx, sz = (float(v) for v in a.window.split(','))
    # the old grid's lattice: -HALF + k * cell
    i0, k0 = int(np.floor((x0 + L.HALF) / cell)), int(np.floor((z0 + L.HALF) / cell))
    i1, k1 = int(np.ceil((x0 + sx + L.HALF) / cell)), int(np.ceil((z0 + sz + L.HALF) / cell))
    ax, az = np.arange(i0, i1 + 1) * cell - L.HALF, np.arange(k0, k1 + 1) * cell - L.HALF
    X, Z = np.meshgrid(ax, az)
    L.log(f'window {ax[0]:.0f}..{ax[-1]:.0f} x {az[0]:.0f}..{az[-1]:.0f}: {X.shape[1]} x {X.shape[0]} at {cell:g} m')
    seed = L.SEED
    P = L.provinces(X, Z, seed)
    plain = ~P['block']
    top = L.CAP1 + 22 + 0.010 * np.maximum(P['front'], 0) + 9 * L.fbm(X, Z, 1700, 4, seed + 60) - P['tilt']
    h = np.where(plain, P['B'], np.maximum(top, P['B'] + 1))
    # the region, held at what its own solve left
    r0, c0 = -k0, -i0
    reg = np.zeros(X.shape, bool)
    reg[r0:r0 + L.LEM, c0:c0 + L.LEM] = True
    h[reg] = old['lem'].ravel()
    erod = 10 ** (0.35 * L.fbm(X, Z, 2400, 3, seed + 61))
    fixed = plain | reg
    h, filled, rec, area = L.evolve(h, fixed, L.KBASE * erod, cell, L.STEPS, 1.0, seed + 62, m=0.5, diffuse=0.03)
    area_km2 = area * cell * cell / 1e6
    ids = np.flatnonzero((area_km2 > L.HEAD_KM2) & ~fixed.ravel())
    where = np.full(h.size, -1, np.int64)
    where[ids] = np.arange(ids.size)
    down = where[rec[ids]]
    outlet = down < 0
    x, z = X.ravel()[ids].copy(), Z.ravel()[ids].copy()
    zb, ar = h.ravel()[ids].copy(), area_km2[ids]
    zb[outlet] = h.ravel()[rec[ids[outlet]]]
    into_reg = outlet & reg.ravel()[rec[ids]]
    # smooth the tree as layout.network does
    up = np.full(ids.size, -1, np.int64)
    for k in np.argsort(ar):
        if down[k] >= 0:
            up[down[k]] = k
    fix = outlet | (up < 0)
    dn = np.where(down < 0, np.arange(ids.size), down)
    u = np.where(up < 0, np.arange(ids.size), up)
    for _ in range(26):
        x, z = (np.where(fix, v, 0.5 * v + 0.25 * (v[dn] + v[u])) for v in (x, z))
    for _ in range(12):
        zb = np.where(outlet, zb, 0.5 * zb + 0.25 * (zb[dn] + zb[u]))
    inside = smoothstep(0, 500, P['front'].ravel()[ids])
    x1, z1 = x.copy(), z.copy()
    for scale, amp, sd in ((1500, 170, 70), (620, 75, 72), (260, 22, 74)):
        x1 += inside * amp * L.fbm(x, z, scale, 2, seed + sd)[0]
        z1 += inside * amp * L.fbm(x, z, scale, 2, seed + sd + 1)[0]
    # joined to the old net where they run into the region
    from scipy.spatial import cKDTree
    n_old = old['x'].size
    tree = cKDTree(np.stack([old['x'], old['z']], 1))
    d, j = tree.query(np.stack([x1[into_reg], z1[into_reg]], 1))
    near = d < 2 * cell
    dnew = np.where(down >= 0, down + n_old, -1)
    k_into = np.flatnonzero(into_reg)
    dnew[k_into[near]] = j[near]
    zb[k_into[near]] = np.maximum(zb[k_into[near]], old['b'][j[near]] + 0.05)
    for k in np.argsort(-ar):
        if down[k] >= 0:
            zb[k] = max(zb[k], zb[down[k]] + 0.05)
    net = dict(x=np.concatenate([old['x'], x1]), z=np.concatenate([old['z'], z1]), b=np.concatenate([old['b'], zb]),
               a=np.concatenate([old['a'], ar]), down=np.concatenate([old['down'], dnew]),
               lem=old['lem'], plain=old['plain'], X=old['X'], Z=old['Z'],
               wide_window=np.array([ax[0], az[0], ax[-1] - ax[0], az[-1] - az[0]]), wide_lem=h.astype(np.float32))
    np.savez(a.out, **net)
    L.log(f'{ids.size} new nodes ({int(outlet.sum())} mouths, {int(into_reg.sum())} into the region, {int(near.sum())} joined), '
          f'{n_old} kept; largest new drains {ar.max() if ar.size else 0:.1f} km2; {time.time() - t0:.0f} s -> {a.out}')
    if a.png:
        from PIL import Image
        g = (h - h.min()) / max(np.ptp(h), 1)
        img = np.repeat((g * 200).astype(np.uint8)[::-1][..., None], 3, 2)     # north up
        for xs, zs, col in ((old['x'], old['z'], (60, 160, 255)), (x1, z1, (255, 80, 40))):
            c = ((xs - ax[0]) / cell).astype(int)
            r = (len(az) - 1 - (zs - az[0]) / cell).astype(int)
            ok = (r >= 0) & (r < img.shape[0]) & (c >= 0) & (c < img.shape[1])
            img[r[ok], c[ok]] = col
        Image.fromarray(img).save(a.png)


if __name__ == '__main__':
    main()
