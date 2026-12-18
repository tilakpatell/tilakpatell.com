"""A rubble apron: the blocks a wall dropped, laid where they stopped, ready
to be settled.

    python apron.py TILE_DIR PROTOS_DIR OUT_DIR --box X0 Z0 SIZE --blocks N

Reads the recipe's `rockfall`, `stone`, `pack` and `settle` blocks. Writes
OUT_DIR/settle_in.npz (the stones the rigid-body solve takes, settle.py) and
OUT_DIR/loose.npz (the small ones, laid by pack.py alone), each with the same
fields: proto, scale, D, and the stone's place and turn.
"""
import argparse
import copy
import json
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frames  # noqa: E402
import pack  # noqa: E402
import rockfall  # noqa: E402
from tile import Tile  # noqa: E402

RECIPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'placement.json')


def family_of_bed(bed):
    """Which family of model a bed breaks into: the caps from the caprocks,
    sandstone from the other hard beds, marl or shale from the soft ones."""
    name = bed.get('name', '')
    if 'caprock' in name:
        return 'cap'
    if bed.get('hardness', 0.5) >= 0.5:
        return 'sandstone'
    return 'shale' if 'shale' in name else 'marl'


def choose_protos(rng, D, protos, bed=None, beds=None):
    """A model for each stone: one of its bed's family when the models say
    their family and the land lists its beds (the nearest hard family when
    that family is not made yet), else any; its scale from the b axis."""
    k = rng.integers(0, len(protos), D.size)
    fams = [p.get('family') for p in protos]
    if bed is not None and beds and any(fams):
        by_index = {b['index']: family_of_bed(b) for b in beds if 'index' in b}
        fallback = {'marl': 'shale', 'shale': 'marl', 'cap': 'sandstone', 'sandstone': 'cap'}
        for fam in set(by_index.values()):
            want = fam if fam in fams else fallback.get(fam)
            if want not in fams:
                want = next(f for f in ('sandstone', 'cap') if f in fams) if any(f in fams for f in ('sandstone', 'cap')) else None
            if want is None:
                continue
            pool = np.array([i for i, f in enumerate(fams) if f == want])
            sel = np.isin(bed.astype(int), [i for i, f in by_index.items() if f == fam])
            k[sel] = pool[rng.integers(0, pool.size, sel.sum())]
    b = np.array([p['b'] for p in protos])[k]
    c = np.array([p['c'] for p in protos])[k]
    return k, D / b, c / b


def build(tile, protos, R, box, n_blocks, seed=None):
    rng = np.random.default_rng(R['seed'] if seed is None else seed)
    x0, z0, size = box
    reach = R['rockfall'].get('sourceReachM', 40.0)
    # a block falls and rolls over the land itself: the surfaces lane's drawn ground is a skin of
    # millimetres to centimetres, and at a cliff its samples part from the land's by metres
    land_only = copy.copy(tile)
    land_only.fine = None
    B = rockfall.fall(land_only, rng, n_blocks, R['rockfall'],
                      near=(x0 - reach, z0 - reach, x0 + size + reach, z0 + size + reach))
    inside = (B['x'] >= x0) & (B['x'] <= x0 + size) & (B['z'] >= z0) & (B['z'] <= z0 + size)
    x, z, D = B['x'][inside], B['z'][inside], B['D'][inside]
    run = B['run'][inside]
    proto, scale, flat = choose_protos(rng, D, protos, B['bed'][inside], tile.meta.get('beds'))
    order, px, pz, base, ok, top = pack.lay(tile, x, z, D, flat, R['pack'], cell=R['pack']['cellM'],
                                            area=(x0, z0, x0 + size, z0 + size))
    o = order[ok]
    S = dict(x=px[ok], z=pz[ok], base=base[ok], D=D[o], proto=proto[o], scale=scale[o], flat=flat[o], run=run[o])
    land, ours = rockfall.against_land(tile, S['x'], S['z'], S['D'])
    check = dict(cells=int(land.size))
    if land.size:
        check.update(landMedianM=round(float(np.median(land)), 2), oursD90MedianM=round(float(np.median(ours)), 2),
                     ratioQuartiles=np.quantile(ours / land, [0.25, 0.5, 0.75]).round(2).tolist())
    # the shadow angle of each block that stopped in the box: from the top of the apron on its path
    th = B['top_h'][inside]
    has = ~np.isnan(th)
    hs = tile.height(x[has], z[has])
    dist = np.hypot(x[has] - B['top_x'][inside][has], z[has] - B['top_z'][inside][has])
    ang = np.degrees(np.arctan2(th[has] - hs, np.maximum(dist, 1e-3)))
    far = dist > 5
    shadow = dict(blocks=int(far.sum()), minDeg=round(float(ang[far].min()), 1) if far.any() else None,
                  p5Deg=round(float(np.percentile(ang[far], 5)), 1) if far.any() else None)
    return S, top, dict(fallen=int(n_blocks), inside=int(inside.sum()), laid=int(ok.sum()), againstLandBlock=check,
                        shadowFromApronTop=shadow,
                        bySize={f'{lo}-{hi} m': int(((S['D'] >= lo) & (S['D'] < hi)).sum())
                                for lo, hi in ((0.05, 0.1), (0.1, 0.3), (0.3, 1), (1, 2), (2, 4), (4, 8))})


def split_for_settle(tile, S, R, protos, rng, origin):
    """The big stones become the solve's input; the small ones are laid on
    the ground, square to it, and wait for embed.py."""
    st = R['settle']
    big = S['D'] >= st['simMinM']
    n = int(big.sum())
    q = frames.tumble(rng, n, st.get('tiltSdDeg', 12.0), st.get('edgeShare', 0.1))
    a = np.array([p['a'] for p in protos])[S['proto'][big]] * S['scale'][big]
    # lift a tilted stone so its lowest corner clears what it lies on
    tilt = np.arccos(np.clip(frames.quat_rotate(q, np.broadcast_to([0, 1.0, 0], (n, 3)))[:, 1], -1, 1))
    lift = 0.5 * a * np.sin(tilt) + st['dropM']
    P = frames.region_to_houdini(S['x'][big], S['base'][big] + lift, S['z'][big]) - origin
    big_in = dict(P=P, orient=q, scale=S['scale'][big], proto=S['proto'][big], D=S['D'][big])
    sm = ~big
    nrm = tile.normal(S['x'][sm], S['z'][sm])  # east, north, up
    nh = np.stack([nrm[:, 0], nrm[:, 2], -nrm[:, 1]], -1)
    ql = frames.align_up(nh, rng)
    loose = dict(x=S['x'][sm], z=S['z'][sm], base=S['base'][sm], orient=ql, scale=S['scale'][sm],
                 proto=S['proto'][sm], D=S['D'][sm])
    return big_in, loose


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tile')
    ap.add_argument('--ground', action='append', default=[], help="a surfaces lane's ground patch (surfaces/ground/<shot>), heights from it where it lies; repeatable")
    ap.add_argument('protos')
    ap.add_argument('out')
    ap.add_argument('--box', nargs=3, type=float, required=True)
    ap.add_argument('--blocks', type=int, default=100000)
    ap.add_argument('--margin', type=float, default=60.0)
    ap.add_argument('--recipe', default=RECIPE)
    a = ap.parse_args()
    R = json.load(open(a.recipe))
    protos = json.load(open(os.path.join(a.protos, 'protos.json')))['protos']
    T = Tile.load(a.tile)
    for g in a.ground:
        T.attach_ground(g)
    x0, z0, size = a.box
    C = T.crop(x0 - a.margin, z0 - a.margin, size + 2 * a.margin)
    t0 = time.time()
    S, top, counts = build(C, protos, R, a.box, a.blocks)
    rng = np.random.default_rng(R['seed'] + 1)
    cx, cz = x0 + size / 2, z0 + size / 2
    origin = np.array([cx, float(C.height(cx, cz)), -cz])
    big, loose = split_for_settle(C, S, R, protos, rng, origin)
    # the land under the stones for the solve: the box and a little more
    G = C.crop(x0 - 4, z0 - 4, size + 8)
    if C.fine:  # settle on the drawn ground, at `groundCellM`
        G = C.with_ground(cell=R['settle'].get('groundCellM', 0.05), window=(G.x0, G.z0, (G.n - 1) * G.cell))
    os.makedirs(a.out, exist_ok=True)
    np.savez(os.path.join(a.out, 'settle_in.npz'), **big, origin=origin, ground_H=G.H, ground_x0=G.x0,
             ground_z0=G.z0, ground_cell=G.cell, params=json.dumps(R['settle']))
    np.savez(os.path.join(a.out, 'loose.npz'), **loose)
    np.save(os.path.join(a.out, 'top.npy'), top.astype(np.float32))
    counts.update(settled=int(big['P'].shape[0]), loose=int(loose['x'].size), seconds=round(time.time() - t0, 1),
                  box=a.box, origin=origin.tolist())
    json.dump(counts, open(os.path.join(a.out, 'apron.json'), 'w'), indent=1)
    print(json.dumps(counts))


if __name__ == '__main__':
    main()
