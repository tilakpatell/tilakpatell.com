"""Desert pavement: stones packed edge to edge, one layer deep, flat side up.

    python pavement.py TILE_DIR PROTOS_DIR OUT_DIR --box X0 Z0 SIZE [--mask]

The cause: wind takes the fine stuff from between the stones of an old
surface, and dust settling beneath them lifts them, so what is left is a
single layer of stones lying on fine silt, packed until they touch, their
flattest face up (a stone that rocks settles onto it). Few large stones: the
ones that were there are broken by heat and salt over the ages into the
pavement's own sizes.

So the stones are dealt biggest first, each laid where it falls if no stone
is under it, and otherwise slid aside to the nearest room (pack.py with no
perching: one layer only). The packing is set by `cover`; the footprint used
to test for room is `nest` of a stone's width, so neighbours' rounded edges
nest past each other as real ones do. Each lies square to the ground with a
small tilt, sunk by the recipe's `sink` share of its height into the silt.

Where: the land's `pavement` mask when it gives one; the stand-in has none,
so `--mask` uses the old surfaces of the fan (class 1, the reg) away from
the active washes. Without `--mask` the whole box is paved.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frames  # noqa: E402
import pack  # noqa: E402
from sizes import lognormal  # noqa: E402
from tile import Tile  # noqa: E402

RECIPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'placement.json')


def where(tile, X, Z, use_mask):
    """0..1: how far each point is pavement."""
    if not use_mask:
        return np.ones_like(X)
    if 'pavement' in tile.m:
        return np.clip(tile.mask('pavement', X, Z), 0, 1)
    reg = (tile.nearest('class', X, Z) == 1).astype(float) if 'class' in tile.m else 1.0
    wash = np.clip(tile.mask('deposit', X, Z) * 2, 0, 1) if 'deposit' in tile.m else 0.0
    rock = np.clip(tile.mask('rock', X, Z) * 2, 0, 1) if 'rock' in tile.m else 0.0
    return reg * (1 - wash) * (1 - rock)


def build(tile, protos, R, box, rng, use_mask=False):
    P = R['pavement']
    x0, z0, size = box
    if P.get('perM2AboveMin'):
        # the count a photograph gave, stones larger than dmin a square metre (photocount.py)
        n = int(size * size * P['perM2AboveMin'])
    else:
        d2 = P['d50'] ** 2 * math.exp(2 * P['sigma'] ** 2)
        n = int(size * size * P['cover'] / (P['shape'] * d2))
    x = rng.uniform(x0, x0 + size, n)
    z = rng.uniform(z0, z0 + size, n)
    w = where(tile, x, z, use_mask)
    keep = rng.random(n) < w
    x, z = x[keep], z[keep]
    D = lognormal(rng, x.size, P['d50'], P['sigma'], P['dmin'], P['dmax'])
    proto = rng.integers(0, len(protos), x.size)
    b = np.array([p['b'] for p in protos])[proto]
    c = np.array([p['c'] for p in protos])[proto]
    scale = D / b
    flat = c / b
    PP = dict(perch=0.0, rollTries=P['slideTries'])
    # the footprint that must be free is nest * D: rounded edges pass each other
    order, px, pz, base, ok, top = pack.lay(tile, x, z, D * P['nest'], flat / P['nest'], PP,
                                            cell=P['cellM'], area=(x0, z0, x0 + size, z0 + size))
    o = order[ok]
    px, pz, base = px[ok], pz[ok], base[ok]
    nrm = tile.normal(px, pz)
    n_h = np.stack([nrm[:, 0], nrm[:, 2], -nrm[:, 1]], -1)
    # flat side up: square to the ground, a small tilt
    a = rng.uniform(0, 2 * np.pi, px.size)
    t = np.radians(np.abs(rng.normal(0, P['tiltSdDeg'], px.size)))
    tilt_axis = np.stack([np.cos(a), np.zeros(px.size), np.sin(a)], -1)
    up = frames.quat_rotate(frames.quat_axis_angle(tilt_axis, t), n_h)
    q = frames.align_up(up, rng)
    hgt = c[o] * scale[o]
    if 'topAboveM' in P:
        # a pavement is a floor: the silt has risen round the stones until their tops stand at one
        # level, a few millimetres proud, so the bigger a stone the deeper it is set
        proud = np.clip(rng.normal(P['topAboveM'], P['topSdM'], px.size), 0, None)
        sink = np.clip(hgt - proud, P['sinkMin'] * hgt, P['sinkMax'] * hgt)
    else:
        sink = hgt * P['sink'] * np.exp(rng.normal(0, 0.3, px.size))
    return dict(x=px, z=pz, base=base, orient=q, scale=scale[o], proto=proto[o], D=D[o], sinkM=sink), \
        dict(dealt=int(n), wanted=int(keep.sum()), laid=int(ok.sum()))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tile')
    ap.add_argument('--ground', action='append', default=[], help="a surfaces lane's ground patch (surfaces/ground/<shot>), heights from it where it lies; repeatable")
    ap.add_argument('protos')
    ap.add_argument('out')
    ap.add_argument('--box', nargs=3, type=float, required=True)
    ap.add_argument('--mask', action='store_true')
    ap.add_argument('--land', default=None, help="a work folder's carved land (land.npz) to lay on")
    ap.add_argument('--recipe', default=RECIPE)
    a = ap.parse_args()
    R = json.load(open(a.recipe))
    protos = json.load(open(os.path.join(a.protos, 'protos.json')))['protos']
    T = Tile.load(a.tile)
    for g in a.ground:
        T.attach_ground(g)
    x0, z0, size = a.box
    C = T.crop(x0 - 5, z0 - 5, size + 10)
    if a.land:
        d = np.load(a.land)
        C = Tile(d['H'], {k[2:]: d[k] for k in d.files if k.startswith('m_')}, float(d['x0']), float(d['z0']), float(d['cell']))
    rng = np.random.default_rng(R['seed'] + 23)
    t0 = time.time()
    S, counts = build(C, protos, R, a.box, rng, a.mask)
    os.makedirs(a.out, exist_ok=True)
    np.savez(os.path.join(a.out, 'loose.npz'), **S)
    cover = float(np.sum(0.7 * S['D'] ** 2) / (size * size))
    counts.update(seconds=round(time.time() - t0, 1), cover=round(cover, 3), box=a.box)
    json.dump(counts, open(os.path.join(a.out, 'pavement.json'), 'w'), indent=1)
    print(json.dumps(counts))


if __name__ == '__main__':
    main()
