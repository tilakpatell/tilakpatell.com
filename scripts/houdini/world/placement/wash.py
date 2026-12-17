"""A wash's stones, as a flood leaves them.

    python wash.py TILE_DIR PROTOS_DIR OUT_DIR --start X Z --length 60 [--carve]

The causes, in the order they are laid:

- **Keystones and their clusters.** The biggest stones a flood can barely
  move stop near the thalweg, spaced along it (a renewal process, not even
  spacing). Smaller stones carried down lodge against their upstream side,
  stacked like shingles, tilted with their tops leaning upstream
  (imbrication). Behind each keystone the water slows and drops sand and
  gravel in a tail; in front of it the flow dives and scours a hollow.
- **Jams.** Where the wash bends hard, boulders are thrown against the
  outer bank and pile there.
- **Bars.** On the inside of each bend the water slows and drops cobbles,
  packed and imbricated, their long axes across the flow (they rolled).
- **The inner bend.** Finer gravel at the bar's edge, toward the bank.
- **The bed.** A sparse lag of gravel over the whole floor.

Sizes come from the recipe's `wash` block (log-normal for the water-sorted
families, a power law for the boulders). The stones are laid by pack.py,
biggest first; those of `simMinM` and over are settled by settle.py.

Writes OUT_DIR/settle_in.npz and OUT_DIR/loose.npz as apron.py does,
OUT_DIR/marks.npz (keystones and their flow direction, for the scour and
tail maps), OUT_DIR/land.npz when the land was carved, and wash.json.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import channel  # noqa: E402
import frames  # noqa: E402
import pack  # noqa: E402
from sizes import lognormal, power_law  # noqa: E402
from tile import Tile  # noqa: E402

RECIPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'placement.json')

KIND = {'keystone': 0, 'stoss': 1, 'jam': 2, 'bar': 3, 'inner': 4, 'bed': 5}


def mean_d2_lognormal(d50, sigma):
    return d50 ** 2 * math.exp(2 * sigma ** 2)


def place(ch, W, rng, length):
    """Every stone's (s, n, D, kind, dip): along, across (+ left), size, what
    laid it, and its imbrication in degrees."""
    w = W['widthM']
    half = w / 2
    out = []

    def add(s, n, D, kind, dip):
        out.append(np.stack([np.asarray(s, float), np.asarray(n, float), np.asarray(D, float),
                             np.full(np.size(D), KIND[kind], float), np.asarray(dip, float) * np.ones(np.size(D))], -1).reshape(-1, 5))

    # keystones: a gamma renewal process along the thalweg
    K = W['keystone']
    s = rng.gamma(K['spacingShape'], K['spacingM'] / K['spacingShape']) * rng.random()
    while s < length:
        D = power_law(rng, 1, K['dmin'], K['dmax'], K['b'])[0]
        n = rng.normal(0, K['across'] * half)
        add([s], [n], [D], 'keystone', rng.normal(8, 4))
        # the stones lodged against its upstream side, each a little further up, shingled
        m = rng.integers(K['stoss'][0], K['stoss'][1] + 1)
        up = 0.0
        for j in range(m):
            d = D * rng.uniform(*K['stossShare'])
            up += (d if j else D) * 0.5 + d * 0.45
            add([s - up], [n + rng.normal(0, 0.35 * D)], [d], 'stoss', K['dipDeg'] + rng.normal(0, 6))
        s += rng.gamma(K['spacingShape'], K['spacingM'] / K['spacingShape'])

    # jams on the outside of hard bends
    J = W['jam']
    k = ch.k
    hard = np.abs(k) > J['bendK']
    i = 0
    while i < k.size:
        if hard[i] and ch.s[i] < length:
            j = i
            while j < k.size and hard[j]:
                j += 1
            mid = (i + j) // 2
            side = -np.sign(k[mid])         # outside of the bend
            cnt = rng.integers(J['count'][0], J['count'][1] + 1)
            D = power_law(rng, cnt, J['dmin'], J['dmax'], J['b'])
            ss = ch.s[mid] + rng.normal(0, 1.5, cnt)
            nn = side * (half - D * 0.5 - np.abs(rng.normal(0, 0.6, cnt)))
            add(ss, nn, D, 'jam', J['dipDeg'] + rng.normal(0, 8, cnt))
            i = j
        i += 1

    # bars and the inner bend: wherever the wash bends, on its inside, packed to their cover
    B = W['bar']
    I = W['innerBend']
    for P, kind in ((B, 'bar'), (I, 'inner')):
        bend = np.abs(k) > B['bendK']
        sel = np.nonzero(bend & (ch.s < length))[0]
        if sel.size == 0:
            continue
        lo, hi = P['inner']
        area = sel.size * ch.step * (hi - lo) * w
        cnt = int(area * P['cover'] / (0.7 * mean_d2_lognormal(P['d50'], P['sigma'])))
        pick = rng.choice(sel, cnt)
        # a bar is thickest mid-bend: thin it toward its ends by the bend's strength
        keep = rng.random(cnt) < np.clip(np.abs(k[pick]) / (2 * B['bendK']), 0, 1)
        pick = pick[keep]
        side = np.sign(k[pick])              # inside of the bend
        frac = rng.uniform(lo, hi, pick.size)
        # and thins toward its edges, so it fades into the sand rather than ending on a line
        edge = np.sin(np.pi * (frac - lo) / (hi - lo)) ** 0.7
        keep = rng.random(pick.size) < edge
        pick, side, frac = pick[keep], side[keep], frac[keep]
        ss = ch.s[pick] + rng.uniform(-0.5, 0.5, pick.size) * ch.step
        nn = side * frac * w
        D = lognormal(rng, pick.size, P['d50'], P['sigma'], P['dmin'], P['dmax'])
        add(ss, nn, D, kind, P.get('dipDeg', 10) + rng.normal(0, 7, pick.size))

    # the bed's lag: gravel travels in sheets and ribbons drawn out along the flow, over sand
    L = W['bed']
    area = length * w
    d2 = 0.7 * mean_d2_lognormal(L['d50'], L['sigma'])
    sheet_area = 0.0
    while sheet_area < area * L['cover'] / L['sheetCover']:
        ln = rng.uniform(*L['sheetLengthM'])
        wd = ln * rng.uniform(*L['sheetAspect'])
        s0 = rng.uniform(0, length)
        n0 = rng.uniform(-half + wd / 2, half - wd / 2)
        cnt = int(math.pi / 4 * ln * wd * L['sheetCover'] / d2)
        r = np.sqrt(rng.random(cnt))
        th = rng.uniform(0, 2 * np.pi, cnt)
        ss = s0 + 0.5 * ln * r * np.cos(th)
        nn = n0 + 0.5 * wd * r * np.sin(th)
        D = lognormal(rng, cnt, L['d50'], L['sigma'], L['dmin'], L['dmax'])
        # coarser at a sheet's head, finer at its tail: it was sorted as it moved
        D *= np.exp(-L['sheetFining'] * (ss - s0) / ln)
        add(ss, nn, D, 'bed', L['dipDeg'] + rng.normal(0, 8, cnt))
        sheet_area += math.pi / 4 * ln * wd
    # and a few stray stones between the sheets
    cnt = int(area * L['strayCover'] / d2)
    add(rng.uniform(0, length, cnt), rng.uniform(-half, half, cnt),
        lognormal(rng, cnt, L['d50'], L['sigma'], L['dmin'], L['dmax']), 'bed', L['dipDeg'] + rng.normal(0, 8, cnt))
    return np.concatenate(out)


def orient(tile, protos, proto, x, z, tdir, ldir, dip, kind, rng):
    """Turns: the top tilted upstream by its dip from the ground's normal, and
    for rolled stones (bars, bed) the long axis across the flow."""
    nrm = tile.normal(x, z)                                       # east, north, up
    n_h = np.stack([nrm[:, 0], nrm[:, 2], -nrm[:, 1]], -1)
    t_h = np.stack([tdir[:, 0], np.zeros(len(x)), -tdir[:, 1]], -1)
    t_h -= n_h * np.einsum('ij,ij->i', t_h, n_h)[:, None]
    t_h /= np.linalg.norm(t_h, axis=1, keepdims=True) + 1e-9
    d = np.radians(np.clip(dip, 0, 60))
    up = np.cos(d)[:, None] * n_h - np.sin(d)[:, None] * t_h      # leans upstream
    a_is_x = np.array([p['box'][0] >= p['box'][2] for p in protos])[proto]
    yaw_across = np.where(a_is_x, np.arctan2(ldir[:, 1], ldir[:, 0]), np.arctan2(ldir[:, 0], -ldir[:, 1]))
    rolled = np.isin(kind, [KIND['bar'], KIND['bed'], KIND['inner'], KIND['stoss']])
    yaw = np.where(rolled, yaw_across + np.radians(rng.normal(0, 25, len(x))), rng.uniform(0, 2 * np.pi, len(x)))
    return frames.align_up(up, rng, yaw)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tile')
    ap.add_argument('--ground', action='append', default=[], help="a surfaces lane's ground patch (surfaces/ground/<shot>), heights from it where it lies; repeatable")
    ap.add_argument('protos')
    ap.add_argument('out')
    ap.add_argument('--start', nargs=2, type=float, required=True)
    ap.add_argument('--length', type=float, default=60.0)
    ap.add_argument('--carve', action='store_true', help='cut a stand-in channel (the old tile has none)')
    ap.add_argument('--meander', nargs=2, type=float, default=None, metavar=('WAVELENGTH', 'AMPLITUDE'),
                    help='bend a stand-in thalweg (the old tile\'s washes are straight grooves)')
    ap.add_argument('--recipe', default=RECIPE)
    a = ap.parse_args()
    R = json.load(open(a.recipe))
    W = R['wash']
    protos = json.load(open(os.path.join(a.protos, 'protos.json')))['protos']
    T = Tile.load(a.tile)
    for g in a.ground:
        T.attach_ground(g)
    x, z = a.start
    span = a.length + 60
    C = T.crop(x - span, z - span, 2 * span)
    rng = np.random.default_rng(R['seed'] + 11)
    t0 = time.time()
    lead = 20.0                      # the line runs on past both ends of what is placed
    line = channel.trace(C, x, z, a.length + 2 * lead)
    if a.meander:
        lam, amp = a.meander
        line = channel.meander(line, lam, amp)
    ch = channel.Channel(line)
    if a.carve:
        channel.carve(C, ch, W['widthM'], W['depthM'], W['bankM'])
    S = place(ch, W, rng, a.length)
    S[:, 0] += lead
    S = S[(S[:, 0] >= lead) & (S[:, 0] <= lead + a.length)]
    xz, idx = ch.at(S[:, 0], S[:, 1])
    tdir, ldir = ch.t[idx], ch.left[idx]
    D = S[:, 2]
    kind = S[:, 3].astype(int)
    proto = rng.integers(0, len(protos), D.size)
    b = np.array([p['b'] for p in protos])[proto]
    c = np.array([p['c'] for p in protos])[proto]
    scale = D / b
    flat = c / b
    pad = 6.0
    area = (xz[:, 0].min() - pad, xz[:, 1].min() - pad, xz[:, 0].max() + pad, xz[:, 1].max() + pad)
    order, px, pz, base, ok, top = pack.lay(C, xz[:, 0], xz[:, 1], D, flat, R['pack'], cell=0.02, area=area)
    o = order[ok]
    px, pz, base = px[ok], pz[ok], base[ok]
    q = orient(C, protos, proto[o], px, pz, tdir[o], ldir[o], S[o, 4], kind[o], rng)
    big = D[o] >= W['simMinM']
    cx, cz = float(np.mean(px)), float(np.mean(pz))
    origin = np.array([cx, float(C.height(cx, cz)), -cz])
    os.makedirs(a.out, exist_ok=True)
    hgt = (c[o] * scale[o])
    tilt = np.arccos(np.clip(frames.quat_rotate(q, np.broadcast_to([0, 1.0, 0], (q.shape[0], 3)))[:, 1], -1, 1))
    a_len = np.array([p['a'] for p in protos])[proto[o]] * scale[o]
    lift = 0.5 * a_len * np.sin(tilt) + R['settle']['dropM']
    P = frames.region_to_houdini(px, base + lift, pz) - origin
    G = C.crop(area[0], area[1], max(area[2] - area[0], area[3] - area[1]))
    if C.fine:  # settle on the drawn ground, at `groundCellM`
        G = C.with_ground(cell=R['settle'].get('groundCellM', 0.05), window=(G.x0, G.z0, (G.n - 1) * G.cell))
    np.savez(os.path.join(a.out, 'settle_in.npz'), P=P[big], orient=q[big], scale=scale[o][big], proto=proto[o][big],
             D=D[o][big], kind=kind[o][big], origin=origin, ground_H=G.H, ground_x0=G.x0, ground_z0=G.z0,
             ground_cell=G.cell, params=json.dumps(R['settle']))
    sm = ~big
    np.savez(os.path.join(a.out, 'loose.npz'), x=px[sm], z=pz[sm], base=base[sm], orient=q[sm], scale=scale[o][sm],
             proto=proto[o][sm], D=D[o][sm], kind=kind[o][sm])
    ks = kind[o] == KIND['keystone']
    np.savez(os.path.join(a.out, 'marks.npz'), x=px[ks], z=pz[ks], D=D[o][ks], height=hgt[ks],
             dx=tdir[o][ks][:, 0], dz=tdir[o][ks][:, 1], line=ch.P)
    if a.carve:
        np.savez(os.path.join(a.out, 'land.npz'), H=C.H, x0=C.x0, z0=C.z0, cell=C.cell,
                 **{'m_' + k: v for k, v in C.m.items() if v.ndim == 2})
    counts = {name: int((kind[o] == v).sum()) for name, v in KIND.items()}
    info = dict(length=round(float(ch.length), 1), placed=int(S.shape[0]), laid=int(ok.sum()), settled=int(big.sum()),
                byKind=counts, seconds=round(time.time() - t0, 1), start=a.start, origin=origin.tolist(),
                maxBend=round(float(np.abs(ch.k).max()), 4), box=[float(v) for v in area])
    json.dump(info, open(os.path.join(a.out, 'wash.json'), 'w'), indent=1)
    print(json.dumps(info))


if __name__ == '__main__':
    main()
