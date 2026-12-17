"""Loose stone on open ground: fans, terraces, the reg, the floors between
the washes. Not rubble under a wall (apron.py), not a wash's own stones
(wash.py), not pavement (pavement.py).

    python scatter.py TILE_DIR PROTOS_DIR OUT_DIR --zone near|far [--box X0 Z0 SIZE]

The cause is the land's age and what it is made of: a fan's surface is the
stones its floods left and the wind has not buried, so there are more on
coarse, old ground and none on deep sand or bare rock. How many, and how big,
follows the share of ground covered by stones of size D or larger,

    F(D) = k exp(-(1.79 + 0.152 / k) D),     D in metres,

measured on stony deserts and the landing sites of Mars (Golombek and
Rapp, 1997; Golombek and others, 2003), with the total cover k from
`kFan` on fans to `kRubble` on rubble, blended by the land's masks. A stone
of size D covers about pi/4 D squared, so the number of stones between D and
D + dD a square metre is k q exp(-q D) / (pi/4 D^2) dD.

Which stones: within `nearM` of a camera, those of `nearDmin` and over
(smaller ones are the surface's own texture); beyond it, `farDmin` and over
(a smaller stone is under a pixel there). Each lies square to the ground
with a small tilt, and embed.py (through finish.py) sinks it by what it lies
on.
"""
import argparse
import json
import math
import os
import re
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frames  # noqa: E402
from tile import Tile  # noqa: E402

RECIPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'placement.json')
CAMERAS = r'C:/Users/tilak/tatooine-master/stage/cameras.usda'


def cameras(path=CAMERAS):
    """The stage's cameras as {name: (x east, z north)}: the last row of each
    camera's transform, from the USD text (no USD library needed)."""
    txt = open(path).read()
    out = {}
    for m in re.finditer(r'def Camera "(\w+)".*?xformOp:transform = \((.*?)\)\)', txt, re.S):
        rows = re.findall(r'\(([^()]*)\)', m.group(2) + ')')
        x, y, zh = [float(v) for v in rows[-1].split(',')[:3]]
        out[m.group(1)] = (x, -zh)
    return out


def number_above(d, k, dmax, shape=math.pi / 4):
    """Stones a square metre of size d to dmax, for total cover k."""
    if k <= 0:
        return 0.0
    q = 1.79 + 0.152 / k
    D = np.geomspace(d, dmax, 400)
    f = k * q * np.exp(-q * D) / (shape * D ** 2)
    return float(np.trapezoid(f, D))


def sizes(rng, n, d, k, dmax, shape=math.pi / 4):
    """n sizes between d and dmax drawn from that curve, for total cover k."""
    q = 1.79 + 0.152 / k
    D = np.geomspace(d, dmax, 2000)
    f = k * q * np.exp(-q * D) / (shape * D ** 2)
    c = np.concatenate([[0], np.cumsum(0.5 * (f[1:] + f[:-1]) * np.diff(D))])
    return np.interp(rng.random(n) * c[-1], c, D)


def cover_k(tile, P):
    """Total stone cover k over the tile: `kFan` on deposits and gravel, to
    `kRubble` on talus; none where sand lies deep or rock stands bare, or on
    salt and silt flats."""
    m = tile.m
    g = lambda name: m[name] if name in m else np.zeros_like(tile.H)  # noqa: E731
    k = P['kFan'] + (P['kRubble'] - P['kFan']) * g('talus')
    open_ground = np.clip(np.maximum(g('deposit'), g('gravel')) + g('talus'), 0, 1)
    k = k * open_ground
    k *= 1 - np.clip(g('sand') / P['sandBury'], 0, 1)
    k *= 1 - g('rock')
    k *= 1 - np.maximum(g('salt'), g('silt'))
    return np.clip(k, 0, P['kRubble'])


def build(tile, protos, R, rng, zone, box, cams, exclude=()):
    P = R['scatter']
    k = cover_k(tile, P)
    r, c = np.nonzero(k > 1e-3)
    X = tile.x0 + c * tile.cell
    Z = tile.z0 + r * tile.cell
    if box is not None:
        x0, z0, s = box
        inb = (X >= x0) & (X < x0 + s) & (Z >= z0) & (Z < z0 + s)
        r, c, X, Z = r[inb], c[inb], X[inb], Z[inb]
    for ex0, ez0, es in exclude:          # boxes another tool has laid (an apron, a wash, a pavement)
        out = ~((X >= ex0) & (X < ex0 + es) & (Z >= ez0) & (Z < ez0 + es))
        r, c, X, Z = r[out], c[out], X[out], Z[out]
    cp = np.array(list(cams.values()))
    near = np.min(np.hypot(X[:, None] - cp[None, :, 0], Z[:, None] - cp[None, :, 1]), axis=1) <= P['nearM']
    sel = near if zone == 'near' else ~near
    r, c, X, Z = r[sel], c[sel], X[sel], Z[sel]
    kk = k[r, c]
    if zone == 'near' and 'pavement' in tile.m:
        kk = kk * (1 - tile.m['pavement'][r, c])     # pavement.py lays those
    if zone == 'near' and 'talus' in tile.m:
        kk = kk * (1 - tile.m['talus'][r, c])        # and apron.py the rubble under the walls
    d = P['nearDmin'] if zone == 'near' else P['farDmin']
    # expected count a cell, from a table over k
    ks = np.linspace(0.0, P['kRubble'], 41)
    per = np.array([number_above(d, kv, P['dmaxM']) for kv in ks])
    lam = np.interp(kk, ks, per) * tile.cell ** 2
    cnt = rng.poisson(lam)
    idx = np.repeat(np.arange(cnt.size), cnt)
    x = X[idx] + rng.uniform(-0.5, 0.5, idx.size) * tile.cell
    z = Z[idx] + rng.uniform(-0.5, 0.5, idx.size) * tile.cell
    # sizes by the cover of their cell, in bins of k
    D = np.empty(idx.size)
    kb = np.clip(np.round(kk[idx] / P['kRubble'] * 40).astype(int), 1, 40)
    for b in np.unique(kb):
        s = kb == b
        D[s] = sizes(rng, int(s.sum()), d, ks[b], P['dmaxM'])
    proto = rng.integers(0, len(protos), idx.size)
    bax = np.array([p['b'] for p in protos])[proto]
    nrm = tile.normal(x, z)
    n_h = np.stack([nrm[:, 0], nrm[:, 2], -nrm[:, 1]], -1)
    a = rng.uniform(0, 2 * np.pi, idx.size)
    t = np.radians(np.abs(rng.normal(0, P['tiltSdDeg'], idx.size)))
    axis = np.stack([np.cos(a), np.zeros(idx.size), np.sin(a)], -1)
    up = frames.quat_rotate(frames.quat_axis_angle(axis, t), n_h)
    q = frames.align_up(up, rng)
    S = dict(x=x, z=z, base=tile.height(x, z), orient=q, scale=D / bax, proto=proto, D=D)
    area = float(sel.sum()) * tile.cell ** 2
    counts = dict(zone=zone, dminM=d, cells=int(sel.sum()), areaM2=round(area), stones=int(idx.size),
                  perM2=round(idx.size / max(area, 1), 3), meanK=round(float(kk.mean()), 3) if kk.size else 0,
                  bySize={f'{lo}-{hi} m': int(((D >= lo) & (D < hi)).sum())
                          for lo, hi in ((0.015, 0.05), (0.05, 0.2), (0.2, 0.5), (0.5, 1), (1, 2), (2, 8))})
    return S, counts


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tile')
    ap.add_argument('--ground', action='append', default=[], help="a surfaces lane's ground patch (surfaces/ground/<shot>), heights from it where it lies; repeatable")
    ap.add_argument('protos')
    ap.add_argument('out')
    ap.add_argument('--zone', choices=('near', 'far'), required=True)
    ap.add_argument('--box', nargs=3, type=float)
    ap.add_argument('--cameras', default=CAMERAS)
    ap.add_argument('--exclude', nargs=3, type=float, action='append', default=[], metavar=('X0', 'Z0', 'SIZE'))
    ap.add_argument('--recipe', default=RECIPE)
    a = ap.parse_args()
    R = json.load(open(a.recipe))
    protos = json.load(open(os.path.join(a.protos, 'protos.json')))['protos']
    T = Tile.load(a.tile)
    for g in a.ground:
        T.attach_ground(g)
    if a.box:
        x0, z0, s = a.box
        T = T.crop(x0 - 2, z0 - 2, s + 4)
    rng = np.random.default_rng(R['seed'] + (41 if a.zone == 'near' else 43))
    t0 = time.time()
    S, counts = build(T, protos, R, rng, a.zone, a.box, cameras(a.cameras), a.exclude)
    os.makedirs(a.out, exist_ok=True)
    np.savez(os.path.join(a.out, 'loose.npz'), **S)
    counts.update(seconds=round(time.time() - t0, 1))
    json.dump(counts, open(os.path.join(a.out, 'scatter.json'), 'w'), indent=1)
    print(json.dumps(counts))


if __name__ == '__main__':
    main()
