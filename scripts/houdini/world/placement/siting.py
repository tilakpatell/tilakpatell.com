"""A built thing's site, chosen for reasons: the vaporator first.

    python siting.py TILE_DIR OUT_DIR --thing vaporator [--toward X Z]

A vaporator stands where a farmer would put it and where the shots see it:
- on an old terrace: flat (under `maxSlopeDeg` over `flatM`), its surface
  pavement (old, packed: the land's `pavement` at `pavementMin` or more),
  out of the washes (`flow` under `flowMax`, so no flood takes it) and off
  bare rock;
- seen by the cameras named in `seenBy`, its top in each frame and the line
  from the lens to its middle clear of the land;
- `distanceM` from the first camera, so it reads at the size it is.
Of the cells that pass, the flattest, most paved, nearest the wanted
distance wins; site.json says why, with the runners-up.

Use: a footing pad (`footingM` across) levelled into the ground; sand
drifted against its lee (the land's wind at the site); and a track worn
from it toward `toward` (the homestead's way), the cheapest path over the
land where steep ground and wash crossings cost more (Dijkstra on a grid of
`trackCellM`), as a speeder or a farmer on foot would take it.
"""
import argparse
import heapq
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rockfall import smooth  # noqa: E402
from tile import Tile  # noqa: E402

RECIPE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'placement.json')
CAMERAS = r'C:/Users/tilak/tatooine-master/stage/cameras.usda'


def stage_cameras(path=CAMERAS):
    """{name: (eye xyz in region frame (x east, y up, z north), forward, focal, aperture)}."""
    import re
    txt = open(path).read()
    out = {}
    for m in re.finditer(r'def Camera "(\w+)".*?\{(.*?)\n\s*\}', txt, re.S):
        body = m.group(2)
        f = re.search(r'focalLength = ([\d.]+)', body)
        ap = re.search(r'horizontalAperture = ([\d.]+)', body)
        mt = re.search(r'xformOp:transform = \((.*?)\)\)', body, re.S)
        if not mt:
            continue
        rows = [[float(v) for v in r.split(',')] for r in re.findall(r'\(([^()]*)\)', mt.group(1) + ')')]
        Mx = np.array(rows)
        eye = Mx[3, :3]
        fwd = -Mx[2, :3]
        up = Mx[1, :3]
        conv = lambda v: np.array([v[0], v[1], -v[2]])  # noqa: E731  Houdini (east, up, -north) to (east, up, north)
        out[m.group(1)] = dict(eye=conv(eye), fwd=conv(fwd), up=conv(up), focal=float(f.group(1)) if f else 35.0,
                               aperture=float(ap.group(1)) if ap else 36.0)
    return out


def in_frame(cam, P, aspect=16 / 9):
    """Is the point P (x, y up, z north) inside the camera's frame?"""
    d = P - cam['eye']
    fwd = cam['fwd'] / np.linalg.norm(cam['fwd'])
    up = cam['up'] / np.linalg.norm(cam['up'])
    right = np.cross(fwd, up)          # in (east, up, north) this is the camera's right
    z = d @ fwd
    if z <= 0.5:
        return False
    half_w = cam['aperture'] / 2 / cam['focal']
    u = abs(d @ right) / z
    v = abs(d @ up) / z
    return u < half_w * 0.95 and v < half_w / aspect * 0.95


def clear(tile, a, b, step=1.0):
    """No land between a and b (x, y up, z north), sampled every `step` metres."""
    n = max(int(np.linalg.norm(b - a) / step), 2)
    t = np.linspace(0.02, 0.98, n)
    p = a[None, :] + t[:, None] * (b - a)[None, :]
    return bool(np.all(tile.height(p[:, 0], p[:, 2]) < p[:, 1] - 0.05))


def choose(tile, P, cams):
    s = smooth(tile.H, P['flatM'] / tile.cell)
    gz, gx = np.gradient(s, tile.cell)
    slope = np.degrees(np.arctan(np.hypot(gx, gz)))
    m = tile.m
    ok = (slope < P['maxSlopeDeg']) & (m['pavement'] >= P['pavementMin']) & (m['flow'] < P['flowMax']) & (m['rock'] < 0.2)
    first = cams[P['seenBy'][0]]
    r, c = np.nonzero(ok)
    X = tile.x0 + c * tile.cell
    Z = tile.z0 + r * tile.cell
    dist = np.hypot(X - first['eye'][0], Z - first['eye'][2])
    near = np.abs(dist - P['distanceM']) < P['distanceSlackM']
    r, c, X, Z, dist = r[near], c[near], X[near], Z[near], dist[near]
    cand = []
    for i in range(r.size):
        g = float(tile.H[r[i], c[i]])
        mid = np.array([X[i], g + P['heightM'] / 2, Z[i]])
        top = np.array([X[i], g + P['heightM'], Z[i]])
        if all(in_frame(cams[n], top) and in_frame(cams[n], np.array([X[i], g, Z[i]])) and clear(tile, cams[n]['eye'], mid)
               for n in P['seenBy']):
            score = (P['maxSlopeDeg'] - slope[r[i], c[i]]) / P['maxSlopeDeg'] + m['pavement'][r[i], c[i]] \
                + m['varnish'][r[i], c[i]] - abs(dist[i] - P['distanceM']) / P['distanceSlackM']
            cand.append((score, X[i], Z[i], g, float(slope[r[i], c[i]]), float(m['pavement'][r[i], c[i]]),
                         float(m['varnish'][r[i], c[i]]), float(dist[i])))
    cand.sort(reverse=True)
    return cand, int(ok.sum())


def track(tile, start, goal_dir, P):
    """The cheapest way from the site out of the tile toward goal_dir (a unit
    vector, x east and z north), on a coarse grid."""
    k = max(int(round(P['trackCellM'] / tile.cell)), 1)
    H = tile.H[::k, ::k]
    cell = tile.cell * k
    s = np.degrees(np.arctan(np.hypot(*np.gradient(H, cell))))
    flow = tile.m['flow'][::k, ::k]
    cost = 1 + (s / P['trackSlopeDeg']) ** 2 + P['washCost'] * (flow > P['flowMax'])
    cost[s > P['trackMaxSlopeDeg']] = np.inf
    n_r, n_c = H.shape
    r0 = int(round((start[1] - tile.z0) / cell))
    c0 = int(round((start[0] - tile.x0) / cell))
    # the goal: the edge cells most along goal_dir from the start, some way off
    rr, cc = np.mgrid[0:n_r, 0:n_c]
    along = (cc - c0) * goal_dir[0] + (rr - r0) * goal_dir[1]
    goal = along >= P['trackLengthM'] / cell
    dist = np.full(H.shape, np.inf)
    prev = -np.ones(H.shape, np.int64)
    dist[r0, c0] = 0
    q = [(0.0, r0, c0)]
    end = None
    while q:
        d, r, c = heapq.heappop(q)
        if d > dist[r, c]:
            continue
        if goal[r, c]:
            end = (r, c)
            break
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            a, b = r + dr, c + dc
            if 0 <= a < n_r and 0 <= b < n_c and np.isfinite(cost[a, b]):
                nd = d + 0.5 * (cost[r, c] + cost[a, b]) * math.hypot(dr, dc) * cell
                if nd < dist[a, b]:
                    dist[a, b] = nd
                    prev[a, b] = r * n_c + c
                    heapq.heappush(q, (nd, a, b))
    if end is None:
        return np.zeros((0, 2))
    path = []
    r, c = end
    while (r, c) != (r0, c0):
        path.append((tile.x0 + c * cell, tile.z0 + r * cell))
        p = prev[r, c]
        r, c = divmod(int(p), n_c)
    path.append((tile.x0 + c0 * cell, tile.z0 + r0 * cell))
    return np.array(path[::-1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tile')
    ap.add_argument('out')
    ap.add_argument('--thing', default='vaporator')
    ap.add_argument('--toward', nargs=2, type=float, default=None, help='a direction x z (east, north) the track heads')
    ap.add_argument('--cameras', default=CAMERAS)
    ap.add_argument('--recipe', default=RECIPE)
    a = ap.parse_args()
    P = json.load(open(a.recipe))['sites'][a.thing]
    cams = stage_cameras(a.cameras)
    T = Tile.load(a.tile)
    e = cams[P['seenBy'][0]]['eye']
    R = P['distanceM'] + P['distanceSlackM'] + P['trackLengthM'] + 50
    C = T.crop(e[0] - R, e[2] - R, 2 * R)
    cand, n_ok = choose(C, P, cams)
    if not cand:
        raise SystemExit(f'no site passes for {a.thing}: {n_ok} cells are flat old terrace, none seen by {P["seenBy"]}')
    best = cand[0]
    x, z, g = best[1], best[2], best[3]
    toward = np.array(a.toward if a.toward else P['toward'], float)
    toward /= np.linalg.norm(toward)
    path = track(C, (x, z), toward, P)
    wind = C.m['wind'][int(round((z - C.z0) / C.cell)), int(round((x - C.x0) / C.cell))] if 'wind' in C.m else np.zeros(2)
    os.makedirs(a.out, exist_ok=True)
    keys = ('score', 'x', 'z', 'ground', 'slopeDeg', 'pavement', 'varnish', 'distanceM')
    out = dict(thing=a.thing, x=round(x, 2), z=round(z, 2), ground=round(g, 3), heightM=P['heightM'],
               why=dict(zip(keys[4:], [round(v, 3) for v in best[4:]])), seenBy=P['seenBy'],
               flatOldTerraceCells=n_ok, passed=len(cand),
               runnersUp=[dict(zip(keys, [round(v, 3) for v in cc])) for cc in cand[1:6]],
               footing=dict(diameterM=P['footingM'], levelTo=round(g, 3)),
               drift=dict(windMs=[round(float(w), 2) for w in wind],
                          side='lee: sand banked against the side away from the wind'),
               track=dict(toward=toward.round(3).tolist(), cellM=P['trackCellM'], points=path.round(2).tolist(),
                          lengthM=round(float(np.sum(np.hypot(*np.diff(path, axis=0).T))), 1) if len(path) > 1 else 0),
               frame='region: x east, z north, metres; ground in the region datum')
    json.dump(out, open(os.path.join(a.out, f'{a.thing}.json'), 'w'), indent=1)
    print(json.dumps({k: v for k, v in out.items() if k not in ('track', 'runnersUp')}))
    print('track', out['track']['lengthM'], 'm,', len(path), 'points')


if __name__ == '__main__':
    main()
