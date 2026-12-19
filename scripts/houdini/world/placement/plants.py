"""Plants where water lingers: low grey-green shrubs on fans and gravel,
thicker along washes and rills and in hollows, now and then one on a ledge;
none on bare rock, salt, moving sand or pavement's packed armour.

    python plants.py TILE_DIR OUT_DIR [--protos PROTOS_DIR] [--box X0 Z0 SIZE]

The count is fitted to a photograph: on `refs/walk/Sidi-Bouhlel-1.jpg`
(a gravel fan in southern Tunisia; Canon SD880 at 10.8 mm, so 2,800 pixels
of focal length; the camera 1.6 m up, the horizon at row 700) 28 shrubs
stand on the 135 m2 between 9 and 25 m from the lens: 0.21 a square metre,
a lower bound, crowns 20 to 40 cm. They are thicker along the rills.

How (the recipe's `plants` block):
1. Wetness, 0 to 1: the land's `flow` (drained area) over `flowWet`, and
   hollows (the land lower than its surroundings over `hollowM`).
2. Density = `perM2` x (1 + `wetGain` x wetness), cut by pavement, bare
   rock, salt, deep sand; a ledge keeps `ledgeShare` of it.
3. Candidates by a Poisson draw at `overDraw` times that density, each with
   a crown from a log-normal (`crownD50`, `crownSigma`), bigger where it is
   wetter; then thinned biggest first so no two stand closer than
   `spacingCrowns` crowns apart: roots compete for water, so arid shrubs are
   spaced more evenly than chance at a few metres and clumped by water at
   tens.
4. Each stands upright (not square to the slope), a random turn about up.

Writes OUT_DIR/plants.npz (x, z, base, orient, scale, proto, D the crown,
wet) and plants.json (counts and density against the photograph's).
"""
import argparse
import json
import os
import sys
import time

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frames  # noqa: E402
from rockfall import smooth  # noqa: E402
from tile import Tile  # noqa: E402

RECIPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'placement.json')


def wetness(tile, P):
    """0 to 1: where water gathers and stays a little longer."""
    g = lambda name: tile.m[name] if name in tile.m else np.zeros_like(tile.H)  # noqa: E731
    flow = np.clip((g('flow') - P['flowDry']) / (P['flowWet'] - P['flowDry']), 0, 1)
    low = smooth(tile.H, P['hollowM'] / tile.cell) - tile.H
    hollow = np.clip(low / P['hollowDepthM'], 0, 1)
    return np.clip(np.maximum(flow, hollow), 0, 1)


def density(tile, P, wet):
    g = lambda name: tile.m[name] if name in tile.m else np.zeros_like(tile.H)  # noqa: E731
    d = P['perM2'] * (1 + P['wetGain'] * wet)
    d *= 1 - P['pavementCut'] * g('pavement')
    d *= 1 - g('rock') * (1 - P['ledgeShare'] * g('ledge'))
    d *= 1 - g('salt')
    d *= 1 - np.clip(g('sand') / P['sandMoving'], 0, 1)
    slope = tile.grid_slope()
    d *= np.clip((P['maxSlopeDeg'] - slope) / 10.0, 0, 1)
    return np.maximum(d, 0)


def build(tile, R, rng, box=None, n_protos=1):
    P = R['plants']
    wet = wetness(tile, P)
    dens = density(tile, P, wet)
    if box is not None:
        x0, z0, s = box
        r0, c0 = int((z0 - tile.z0) / tile.cell), int((x0 - tile.x0) / tile.cell)
        n = int(s / tile.cell)
        mask = np.zeros_like(dens, bool)
        mask[max(r0, 0):r0 + n, max(c0, 0):c0 + n] = True
        dens = np.where(mask, dens, 0)
    lam = dens * P['overDraw'] * tile.cell ** 2
    cnt = rng.poisson(lam)
    r, c = np.nonzero(cnt)
    idx = np.repeat(np.arange(r.size), cnt[r, c])
    x = tile.x0 + (c[idx] + rng.uniform(-0.5, 0.5, idx.size)) * tile.cell
    z = tile.z0 + (r[idx] + rng.uniform(-0.5, 0.5, idx.size)) * tile.cell
    w = wet[r[idx], c[idx]]
    D = P['crownD50'] * np.exp(rng.normal(0, P['crownSigma'], idx.size)) * (1 + P['wetCrownGain'] * w)
    # thin, biggest first: none closer than spacingCrowns of the larger crown
    order = np.argsort(-D)
    keep = np.zeros(idx.size, bool)
    tree = cKDTree(np.c_[x, z])
    taken = np.zeros(idx.size, bool)
    for i in order:
        if taken[i]:
            continue
        keep[i] = True
        for j in tree.query_ball_point((x[i], z[i]), P['spacingCrowns'] * D[i]):
            taken[j] = True
    x, z, D, w = x[keep], z[keep], D[keep], w[keep]
    up = np.broadcast_to([0, 1.0, 0], (x.size, 3))
    q = frames.align_up(np.ascontiguousarray(up), rng)
    proto = rng.integers(0, n_protos, x.size)
    S = dict(x=x, z=z, base=tile.height(x, z), orient=q, proto=proto, D=D, wet=w)
    return S, dens


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tile')
    ap.add_argument('out')
    ap.add_argument('--protos', default=None)
    ap.add_argument('--box', nargs=3, type=float)
    ap.add_argument('--recipe', default=RECIPE)
    a = ap.parse_args()
    R = json.load(open(a.recipe))
    T = Tile.load(a.tile)
    if a.box:
        x0, z0, s = a.box
        T = T.crop(x0 - 20, z0 - 20, s + 40)
    protos = json.load(open(os.path.join(a.protos, 'protos.json')))['protos'] if a.protos else []
    rng = np.random.default_rng(R['seed'] + 71)
    t0 = time.time()
    S, dens = build(T, R, rng, a.box, max(len(protos), 1))
    S['scale'] = S['D'] / (np.array([p['a'] for p in protos])[S['proto']] if protos else 1.0)
    os.makedirs(a.out, exist_ok=True)
    np.savez(os.path.join(a.out, 'plants.npz'), **S)
    area = float((dens > 0).sum()) * T.cell ** 2
    counts = dict(plants=int(S['x'].size), areaWithPlantsM2=round(area), perM2=round(S['x'].size / max(area, 1), 3),
                  photographPerM2=R['plants']['perM2'], crownPercentilesM=np.percentile(S['D'], [10, 50, 90]).round(2).tolist()
                  if S['x'].size else [], wetShare=round(float((S['wet'] > 0.5).mean()), 3) if S['x'].size else 0,
                  seconds=round(time.time() - t0, 1))
    json.dump(counts, open(os.path.join(a.out, 'plants.json'), 'w'), indent=1)
    print(json.dumps(counts))


if __name__ == '__main__':
    main()
