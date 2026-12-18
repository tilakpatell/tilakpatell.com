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
  * with land v3's shapes of 1 to 3 m (walls.py --form13, form13.py), sharp at the voxel and not read
    off the 1 m grid: the top laminae of a bare bed step back from the brink, each lamina block by its
    own amount; the laminae's joints open as grooves on the tops and slots in the faces, and the face's
    slabs fall out between two joints and two partings (in place of v2's round cells); the fallen
    blocks are boxes, turned, tilted, part buried and chipped;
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
            x0, z0, cell, vx0, vy0, vz0, v, nx, ny, nz, LP, lam_c, lam_top, lam_bare, lam_lines, lam_count, lam_cs, lam_wander, lam_seed,
            blk, bin_start, bin_idx, bin_geo):
    """2D fields on the grid (rows south first, from x0, z0): g the ground (world metres), tilt, and per hard bed j sd[j] (metres inside
    its brink), cap[j] (its top, bed coordinates), drop[j], amp[j]; beds[j] = (b0, b1). prof_f[j, a, t]: the face profile.
    form13 (land v3), when LP[0] > 0: the laminae's joints per bed (lam_lines, lam_cs: cos and sin of each set's bearing, lam_wander),
    the top laminae's depths lam_c[j, k] and where the bed's top is bare (lam_bare) for the stair of ledges; LP the numbers
    (on, stepShare, back lo, back hi, groove half-width lo, hi, groove depth lo, hi, face slab share, slab depth lo, hi, joint open
    half-width, joint open depth); blk the fallen blocks (form13.place_blocks), binned on a plan grid bin_geo = (x0, z0, size, nx, nz)."""
    out = np.zeros((nz, ny, nx), np.float32)
    n0, n1 = g.shape
    nb = beds.shape[0]
    na = prof_amp.size
    K = lam_c.shape[1]
    use_lam = LP[0] > 0
    for k in prange(nz):
        s_ = np.empty(nb)
        cp_ = np.empty(nb)
        dr_ = np.empty(nb)
        am_ = np.empty(nb)
        i0_ = np.zeros(nb, np.int64)
        i1_ = np.zeros(nb, np.int64)
        nr_ = np.full(nb, 1e9)
        jid_ = np.zeros(nb, np.int64)
        bare_ = np.zeros(nb, np.bool_)
        ek_ = np.zeros((nb, max(K, 1)))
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
                if use_lam and s_[j] > -2.0:
                    # this point's lamina block: an index between two joints of each set, and the nearest joint
                    nr_[j] = 1e9
                    for st in range(2):
                        cnt = lam_count[j, st]
                        u = east * lam_cs[st, 0] - north * lam_cs[st, 1] + bsp3(lam_wander, st, rr, cc, wr, wc)
                        ii = np.searchsorted(lam_lines[j, st, :cnt], u)
                        ii = min(max(ii, 1), cnt - 1)
                        dl, dr = u - lam_lines[j, st, ii - 1], lam_lines[j, st, ii] - u
                        if st == 0:
                            i0_[j] = ii
                        else:
                            i1_[j] = ii
                        if min(dl, dr) < nr_[j]:
                            nr_[j] = min(dl, dr)
                            jid_[j] = st * 1000003 + (ii - 1 if dl < dr else ii)
                    bare_[j] = bsp3(lam_bare, j, rr, cc, wr, wc) > 0.5
                    # how far behind the face's top each top lamina ends (form13.step_backs, the same hashes)
                    acc = 0.0
                    for kk in range(K - 1, -1, -1):
                        if ihash(i0_[j], i1_[j], kk, lam_seed[j]) < LP[1]:
                            acc += LP[2] + (LP[3] - LP[2]) * ihash(i0_[j], i1_[j], kk + 16, lam_seed[j]) ** 1.3
                        ek_[j, kk] = acc
            # the fallen blocks over this column
            nbk0, nbk1 = 0, 0
            if blk.shape[0] > 0:
                bi = int(math.floor((east - bin_geo[0]) / bin_geo[2]))
                bk = int(math.floor((north - bin_geo[1]) / bin_geo[2]))
                if 0 <= bi < int(bin_geo[3]) and 0 <= bk < int(bin_geo[4]):
                    b_ = bk * int(bin_geo[3]) + bi
                    nbk0, nbk1 = bin_start[b_], bin_start[b_ + 1]
                    for qq in range(nbk0, nbk1):
                        q = bin_idx[qq]
                        top = max(top, blk[q, 1] + math.sqrt(blk[q, 3] ** 2 + blk[q, 4] ** 2 + blk[q, 5] ** 2))
            # within a metre of the box's side the ground sinks 0.3 m under the land's own mesh, which overlaps it there: where the
            # volume's ground stood a few centimetres over the land, its cut side showed as a black ribbon along the box's edge.
            # The land keeps 1.2 m (usd_tile.py's BOX_INSET_M) so it covers all but the last 6 cm of the sink: with 0.6 m the sunk
            # band between two boxes was open, a straight groove with the land strip's dark cut sides (full v003, 18 Dec)
            de = min(min(i, nx - 1 - i), min(k, nz - 1 - k)) * v
            sink = 0.3 * max(0.0, 1.0 - de / 1.5)
            for jy in range(ny):
                y = vy0 + jy * v
                if y > top + 2 * v:
                    break
                yb = y + tl
                d = gg - sink - y                  # the ground: vertical metres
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
                        if use_lam:
                            # a block between two lamina joints and two partings has fallen out of the face, or not
                            if ihash(i0_[j], i1_[j], m, lam_seed[j] + 7) < LP[8]:
                                rec += LP[9] + (LP[10] - LP[9]) * ihash(i0_[j], i1_[j], m, lam_seed[j] + 8)
                        elif slab_deep > 0:
                            rec += slab_deep * slab(east, north, m, slab_size, slab_share, 41)
                    if use_lam and nr_[j] < LP[11]:
                        # a joint open in the face: a slot between two blocks
                        rec += LP[12] * (1.0 - nr_[j] / LP[11])
                    if chip_deep > 0:
                        # three sizes, each rarer and deeper than the last: one size alone reads as a lattice of dimples
                        rec += chip_deep * (chip(east, ybd, north, chip_size, 11, 0.2)
                                            + 1.8 * chip(east, ybd, north, chip_size * 2.7, 12, 0.12)
                                            + 3.2 * chip(east, ybd, north, chip_size * 6.9, 13, 0.07))
                    dh = s - F - rec
                    dh = min(dh, cp_[j] - yb, ybd - b0 + 0.3)
                    if use_lam:
                        if bare_[j] and ybd > b1 - lam_c[j, K - 1]:
                            # the stair of the top laminae at the brink: each ends at its own distance behind the face's top
                            kk = 0
                            while kk < K - 1 and ybd <= b1 - lam_c[j, kk]:
                                kk += 1
                            dh = min(dh, s - (lam_top[j] + ek_[j, kk]))
                        # the lamina joints open on the top: a groove, its width and depth the joint's own
                        gw = LP[4] + (LP[5] - LP[4]) * ihash(jid_[j], j, 1, lam_seed[j] + 9)
                        if nr_[j] < gw:
                            gd = LP[6] + (LP[7] - LP[6]) * ihash(jid_[j], j, 2, lam_seed[j] + 9) ** 2
                            t3 = nr_[j] / gw
                            dh = min(dh, cp_[j] - gd * (1.0 - t3 * t3) - yb)
                    d = max(d, dh)
                # the fallen blocks: boxes, the edges barely rounded, chipped
                for qq in range(nbk0, nbk1):
                    q = bin_idx[qq]
                    px, py, pz = east - blk[q, 0], y - blk[q, 1], north - blk[q, 2]
                    lx = abs(px * blk[q, 6] + py * blk[q, 9] + pz * blk[q, 12])
                    ly = abs(px * blk[q, 7] + py * blk[q, 10] + pz * blk[q, 13])
                    lz = abs(px * blk[q, 8] + py * blk[q, 11] + pz * blk[q, 14])
                    rb = min(0.06, 0.3 * min(blk[q, 3], min(blk[q, 4], blk[q, 5])))
                    qx, qy, qz = lx - blk[q, 3] + rb, ly - blk[q, 4] + rb, lz - blk[q, 5] + rb
                    if qx > 0.5 or qy > 0.5 or qz > 0.5:
                        continue
                    o = math.sqrt(max(qx, 0.0) ** 2 + max(qy, 0.0) ** 2 + max(qz, 0.0) ** 2) + min(max(qx, max(qy, qz)), 0.0) - rb
                    db = -o
                    if chip_deep > 0 and db > -0.3:
                        db -= 0.5 * chip_deep * (chip(east, y, north, 0.5, 21, 0.3) + 1.6 * chip(east, y, north, 1.3, 22, 0.15))
                    d = max(d, db)
                out[k, jy, i] = min(max(0.5 + d / v * 0.5, 0.0), 1.0)
            # everything well under the ground and every bed is rock; the loop above only went as high as it had to
    return out


def form13_args(w, sl_, nb, bx0, bz0, bx1, bz1, bin_m=4.0):
    """density()'s form13 arguments from walls.py's fields (land v3), or ones that turn it off."""
    if 'lamC' not in w.files:
        z3 = np.zeros((nb, 1, 1), np.float32)
        return (np.zeros(13), np.zeros((nb, 1), np.float32), np.zeros(nb, np.float32), z3, np.zeros((nb, 2, 2)), np.ones((nb, 2), np.int64) * 2,
                np.zeros((2, 2)), np.zeros((2, 1, 1), np.float32), np.zeros(nb, np.int64), np.zeros((0, 15)), np.zeros(2, np.int64),
                np.zeros(0, np.int64), np.zeros(5))
    R13 = json.loads(str(w['form13']))
    LP = np.array([1.0, R13['stepShare'], *R13['stepBackM'], *R13['grooveM'], *R13['grooveDeepM'], R13['faceSlabShare'],
                   *R13['faceSlabDeepM'], R13['jointOpenM'], R13['jointOpenDeepM']], np.float64)
    bear = np.radians(w['lamBearing'])
    cs = np.stack([np.cos(bear), np.sin(bear)], 1)
    full = (slice(None),) + sl_
    # the blocks near the box, binned on a plan grid so each column looks only at its own
    B = w['fallenBlocks']
    rad = np.sqrt((B[:, 3:6] ** 2).sum(1)) if B.size else np.zeros(0)
    near = (B[:, 0] + rad > bx0 - 1) & (B[:, 0] - rad < bx1 + 1) & (B[:, 2] + rad > bz0 - 1) & (B[:, 2] - rad < bz1 + 1) if B.size else np.zeros(0, bool)
    B, rad = np.ascontiguousarray(B[near]), rad[near]
    gnx, gnz = int(math.ceil((bx1 - bx0) / bin_m)) + 1, int(math.ceil((bz1 - bz0) / bin_m)) + 1
    lists = [[] for _ in range(gnx * gnz)]
    for q in range(B.shape[0]):
        i0, i1 = int(math.floor((B[q, 0] - rad[q] - bx0) / bin_m)), int(math.floor((B[q, 0] + rad[q] - bx0) / bin_m))
        k0, k1 = int(math.floor((B[q, 2] - rad[q] - bz0) / bin_m)), int(math.floor((B[q, 2] + rad[q] - bz0) / bin_m))
        for kk in range(max(k0, 0), min(k1, gnz - 1) + 1):
            for ii in range(max(i0, 0), min(i1, gnx - 1) + 1):
                lists[kk * gnx + ii].append(q)
    start = np.zeros(gnx * gnz + 1, np.int64)
    start[1:] = np.cumsum([len(l) for l in lists])
    idx = np.array([q for l in lists for q in l], np.int64)
    return (LP, np.ascontiguousarray(w['lamC']), w['lamTop'].astype(np.float32), np.ascontiguousarray(w['lamBare'][full]).astype(np.float32),
            np.ascontiguousarray(w['lamLines']), w['lamCount'].astype(np.int64), cs, np.ascontiguousarray(w['lamWander'][full]).astype(np.float32),
            w['lamSeed'].astype(np.int64), B, start, idx, np.array([bx0, bz0, bin_m, gnx, gnz], np.float64))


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
    nb = beds.shape[0]
    lam = form13_args(w, sl_, nb, bx0, bz0, bx1, bz1)
    if lam[0][0] > 0:
        yhi = max(yhi, float(lam[9][:, 1].max() + 4) if lam[9].shape[0] else yhi)
    ny = int((yhi - ylo) / v) + 1
    log(f'volume {nx} x {ny} x {nz} = {nx * ny * nz / 1e6:.0f} M voxels of {v} m; {nb} hard beds, {pt.size} partings'
        + (f'; form13: {lam[9].shape[0]} fallen blocks' if lam[0][0] > 0 else ''))
    dens = density(G, tilt, sd, cap, drop, amp, beds, prof_y0, prof_y1, prof_n, prof_f.astype(np.float32), w['profAmp'].astype(np.float64),
                   cut_r, cut_u, pt, pt_h, pt_d, R['notchOpen'], R['slabCellM'], R['slabDeepM'], R['slabShare'], R['chipCellM'], R['chipDeepM'],
                   gx0, gz0, cell, bx0, ylo, bz1, v, nx, ny, nz, *lam)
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
