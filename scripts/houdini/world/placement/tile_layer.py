"""Placement's layer for any one tile of the planet: stones (with the scanned boulders and talus picked from them in
tile_usd.py) and shrubs, by the same recipe and numbers as the heartland (rocks_region.py, recipes/tatooine/placement.json).

Python (numpy, scipy; no Houdini):

    python tile_layer.py TILE_DIR OUT_DIR [--anchors="x,z;x,z"] [--reach M] [--exclude="x0,z0,x1,z1;..."]

or from Python:

    from tile_layer import layer
    rocks, plants, meta = layer(H, masks, x0, z0, cell, anchors=None, reach=None, exclude=(), seed=None)

TILE_DIR is a land tile in the land lane's form: height.npy (rows NORTH first, metres in the planet's region chart),
the masks beside it as <name>.npy (rock, talus, gravel, sand, silt, pavement, salt, ledge, flow, deposit; any may be
missing) and meta.json with "window": {"x0", "z0"} (the south-west corner, metres east and north) and "cell" (metres).
With `layer()` the arrays are SOUTH first (row 0 = z0). Masks missing from the tile are derived from height (slope).

Stones are laid down to the size a 4K frame resolves from the nearest anchor (0.7 mm a metre of distance, 8 cm at
least); anchors default to the tile's centre (a camera or a place on the tile is better). Shrubs lie within `reach` of
an anchor (default: the whole tile). Output OUT_DIR/{rocks.npz, plants.npz, tile.json}: arrays x, z (chart metres),
base (ground height), orient (quaternion x, y, z, w), scale, proto, D (size, m), sink (m) for rocks; x, z, base, orient,
proto, D, wet for plants. Then hython tile_usd.py OUT_DIR OUT_DIR/tile.usd makes the USD (PointInstancers; scanned
stone, boulder, talus and honeycomb models, all with materials). The seed comes from the tile's corner, so a tile made
twice is the same.
"""
import argparse
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rocks_region as RR  # noqa: E402
from tile import Tile  # noqa: E402

PROTOS = r'C:/Users/tilak/tatooine-master/placement/work/protos_tm'


def layer(H, masks, x0, z0, cell, anchors=None, reach=None, exclude=(), seed=None, protos_dir=PROTOS):
    R = json.load(open(RR.RECIPE))
    protos = json.load(open(os.path.join(protos_dir, 'protos.json')))['protos']
    H = np.asarray(H, np.float32)
    n = H.shape[0]
    size = cell * (n - 1)
    own = {k: np.asarray(v, np.float32) for k, v in (masks or {}).items() if k in RR.LAND_MASKS}
    m = own if own else RR.derived_masks(H, cell, z0)
    T = Tile(H, m, x0, z0, cell, dict(source='tile'))
    A = np.array(anchors if anchors is not None and len(anchors) else [(x0 + size / 2, z0 + size / 2)], float)
    if seed is None:
        seed = R['seed'] + 211 + (int(round(x0)) * 73856093 ^ int(round(z0)) * 19349663) % 1000003
    rng = np.random.default_rng(seed)
    excl = [tuple(e) for e in exclude]
    old = RR.PLANT_REACH_M
    RR.PLANT_REACH_M = float(reach) if reach else size
    try:
        S = RR.outside(RR.build_rocks(T, protos, R, rng, A, excl), excl)
        rocks = RR.finish_rocks(T, protos, R, rng, S) if S['x'].size else {k: np.zeros(0) for k in
                                                                            ('x', 'z', 'base', 'scale', 'proto', 'D', 'sink')}
        if 'orient' not in rocks:
            rocks['orient'] = np.zeros((0, 4))
        plants = RR.outside(RR.build_plants(T, R, rng, A, excl), excl)
    finally:
        RR.PLANT_REACH_M = old
    meta = dict(x0=x0, z0=z0, cell=cell, size=size, seed=int(seed), anchors=A.tolist(), exclude=excl,
                masks='the land\'s own' if own else 'derived from height', rocks=int(rocks['x'].size), plants=int(plants['x'].size),
                rule=dict(pxM=RR.PX_M, dminM=RR.DMIN_M, dmaxM=RR.DMAX_M, plantReachM=float(reach) if reach else size))
    return rocks, plants, meta


def load_dir(d):
    meta = json.load(open(os.path.join(d, 'meta.json')))
    H = np.load(os.path.join(d, 'height.npy'))[::-1]
    masks = {}
    for k in RR.LAND_MASKS:
        p = os.path.join(d, k + '.npy')
        if os.path.exists(p):
            masks[k] = np.load(p)[::-1]
    w = meta.get('window') or {}
    x0, z0 = w.get('x0', meta.get('x0')), w.get('z0', meta.get('z0'))
    return H, masks, float(x0), float(z0), float(meta.get('cell', meta.get('cellM', 4.0)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tile')
    ap.add_argument('out')
    ap.add_argument('--anchors', default='', help='"x,z;x,z" (use --anchors=... when x is negative)')
    ap.add_argument('--reach', type=float)
    ap.add_argument('--exclude', default='', help='"x0,z0,x1,z1;..."')
    ap.add_argument('--protos', default=PROTOS)
    a = ap.parse_args()
    H, masks, x0, z0, cell = load_dir(a.tile)
    rocks, plants, meta = layer(H, masks, x0, z0, cell, [tuple(map(float, s.split(','))) for s in a.anchors.split(';') if s], a.reach,
                                [tuple(map(float, s.split(','))) for s in a.exclude.split(';') if s], protos_dir=a.protos)
    os.makedirs(a.out, exist_ok=True)
    np.savez(os.path.join(a.out, 'rocks.npz'), **rocks)
    np.savez(os.path.join(a.out, 'plants.npz'), **plants)
    meta.update(tile=os.path.abspath(a.tile), protos=a.protos)
    json.dump(meta, open(os.path.join(a.out, 'tile.json'), 'w'), indent=1)
    print(json.dumps({k: meta[k] for k in ('rocks', 'plants', 'masks', 'seed')}))


if __name__ == '__main__':
    main()
