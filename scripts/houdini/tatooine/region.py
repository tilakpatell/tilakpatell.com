"""The region's shared set: its 4 m tiles laid into one grid, the 1 m places set into it, the canyon mouth's tile met.

    python region.py --tiles DIR/r4_* --out OUT/share --places DIR/p_* --mouth LAND/mouth-v3 [--ring 300]

  * Each 4 m tile was made apart (walls.py --lift-from the 16 m region) with 512 m more on every side; where two
    overlap they are blended over their 1,024 m of overlap, so no tile's edge (where its walls and aprons do not know
    the rock beyond) shows.
  * Each 1 m place (tiles.py places) goes into OUT/<place>/ by near.py: its last 64 m ease into the region.
  * The canyon mouth is its own land (land/mouth-v<N>, its own drainage): the region leaves its window out and, over
    the `ring` metres round it, eases its heights into the mouth tile's edge, so there is no step between them.
Writes height and every mask at 4 m (.npy and .exr, row 0 north), meta.json and heights.json (the places first).
"""
import argparse
import glob
import json
import os
import subprocess
import sys

import numpy as np
from scipy.ndimage import map_coordinates

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import share as S
from terrain_lib import smoothstep

HALF, CELL = 12288.0, 4.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tiles', nargs='+', required=True)
    ap.add_argument('--places', nargs='*', default=[])
    ap.add_argument('--mouth')
    ap.add_argument('--ring', type=float, default=300.0)
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    n = int(2 * HALF / CELL) + 1
    c = np.arange(n) * CELL
    os.makedirs(a.out, exist_ok=True)
    metas = [json.load(open(os.path.join(t, 'share', 'meta.json'))) for t in a.tiles]
    # each tile's weight: 1 in its own 8,192 m, falling to 0 across the overlap; nothing at the region's edge
    W = []
    for m in metas:
        w = m['window']
        x0, x1, z0, z1 = w['x0'] + 512, w['x0'] + w['size'] - 512, w['z0'] + 512, w['z0'] + w['size'] - 512
        ramp = lambda v, lo, hi: (smoothstep(lo - 512, lo + 512, v) if lo > -HALF + 1 else 1.0) * (1 - smoothstep(hi - 512, hi + 512, v) if hi < HALF - 1 else 1.0)
        wx = ramp(-HALF + c, x0, x1)
        wz = ramp(HALF - c, z0, z1)                       # row 0 north
        W.append((np.asarray(wz, np.float32)[:, None] * np.asarray(wx, np.float32)[None, :]))
    tot = np.maximum(sum(W), 1e-6)

    def mosaic(name, comp=None):
        acc = np.zeros((n, n), np.float32)
        best, bw = np.zeros((n, n), np.float32), np.zeros((n, n), np.float32)
        for t, m, w in zip(a.tiles, metas, W):
            A = np.load(os.path.join(t, 'share', f'{name}.npy'), mmap_mode='r')
            A = A[comp] if comp is not None else A
            tw = m['window']
            # this tile's rows and columns for the region's grid (both 4 m, both row 0 north)
            r0, c0 = int(round((tw['z0'] + tw['size'] - HALF) / -CELL)), int(round((tw['x0'] + HALF) / CELL))
            rr0, cc0 = max(r0, 0), max(c0, 0)
            rr1, cc1 = min(r0 + A.shape[0], n), min(c0 + A.shape[1], n)
            sub = np.asarray(A[rr0 - r0:rr1 - r0, cc0 - c0:cc1 - c0], np.float32)
            ww = w[rr0:rr1, cc0:cc1]
            acc[rr0:rr1, cc0:cc1] += sub * ww
            take = ww > bw[rr0:rr1, cc0:cc1]
            best[rr0:rr1, cc0:cc1] = np.where(take, sub, best[rr0:rr1, cc0:cc1])
            bw[rr0:rr1, cc0:cc1] = np.maximum(bw[rr0:rr1, cc0:cc1], ww)
        return best if name == 'bed' else acc / tot

    E, N = np.meshgrid(-HALF + c, HALF - c)
    h = mosaic('height')
    mouth_win = None
    if a.mouth:
        hj = json.load(open(os.path.join(a.mouth, 'heights.json')))
        mt = [t for t in hj['tiles'] if t['name'] == 'mouth'][0]
        mh = np.load(os.path.join(a.mouth, mt['file']), mmap_mode='r')
        mc = mt['size'] / (mt['samples'] - 1)
        x0, z0, sz = mt['x0'], mt['z0'], mt['size']
        mouth_win = dict(x0=x0, z0=z0, size=sz, cell=mc, file=os.path.relpath(os.path.join(a.mouth, mt['file'])).replace('\\', '/'))
        # the mouth tile's height at the nearest point of its window: inside it, its own; outside, its edge carried out
        ce, cn = np.clip(E, x0, x0 + sz), np.clip(N, z0, z0 + sz)
        d = np.hypot(E - ce, N - cn)
        near = d < a.ring
        rows, cols = (z0 + sz - cn[near]) / mc, (ce[near] - x0) / mc
        edge = map_coordinates(np.asarray(mh, np.float32), [rows, cols], order=1, mode='nearest')
        t = smoothstep(a.ring, 0.0, d[near])
        h[near] = h[near] * (1 - t) + edge * t
    names = ('height',) + S.NAMES
    stats = {}
    for nm in names:
        if nm == 'height':
            v = h
        elif nm == 'wind':
            v = np.stack([mosaic('wind', 0), mosaic('wind', 1)])
        else:
            v = mosaic(nm)
        np.save(os.path.join(a.out, f'{nm}.npy'), v.astype(np.float32))
        S.write_exr(os.path.join(a.out, f'{nm}.exr'), {'X': v[0], 'Z': v[1]} if nm == 'wind' else {'Y': v.astype(np.float32)})
        if nm != 'wind':
            stats[nm] = {'mean': round(float(v.mean()), 4), 'max': round(float(v.max()), 4)}
        del v
    m0 = metas[0]
    meta = dict(id='tatooine-region', tile='region', beds=m0.get('beds'), cell=CELL, samples=n, size=2 * HALF,
                window={'x0': -HALF, 'z0': -HALF, 'size': 2 * HALF, 'centre': [0.0, 0.0]},
                rows='row 0 is the north edge, column 0 the west edge; corner-aligned',
                frame='x east, z north, metres from the region centre; USD (x, y, z) = (east, up, -north)',
                files={k: [f'{k}.npy', f'{k}.exr'] for k in names}, notes=S.NOTES, stats=stats, windMs=m0.get('windMs'),
                made=('nine 4 m tiles made apart (walls.py --lift-from the 16 m region, basins over 0.5 km2 kept as playas) and '
                      'blended over their 1,024 m overlaps; the 1 m places set in (their folders here); the canyon mouth met over '
                      f'{a.ring:g} m round its window, which this land leaves out'),
                mouth=mouth_win, places=[])
    for p in a.places:
        pid = os.path.basename(p.rstrip('/\\'))[2:]
        subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'near.py'), a.out, os.path.join(p, 'share'),
                        '--blend', '64', '--out', pid], check=True)
        pm = json.load(open(os.path.join(a.out, pid, 'meta.json')))
        meta['places'].append({'id': pid, 'folder': pid, 'window': pm['window'], 'cell': pm['cell']})
    json.dump(meta, open(os.path.join(a.out, 'meta.json'), 'w'), indent=1)
    tiles = [{'name': p['id'], 'file': f"{p['folder']}/height.npy", 'x0': p['window']['x0'], 'z0': p['window']['z0'],
              'size': p['window']['size'], 'samples': int(round(p['window']['size'] / p['cell'])) + 1} for p in meta['places']]
    tiles.append({'name': 'region', 'file': 'height.npy', 'x0': -HALF, 'z0': -HALF, 'size': 2 * HALF, 'samples': n})
    json.dump({'note': 'fine tiles first: the first tile that holds a point wins. The canyon mouth is land/mouth-v<N>\'s own heights.json',
               'tiles': tiles}, open(os.path.join(a.out, 'heights.json'), 'w'), indent=1)
    print(f'region written: {n}² at {CELL} m, {len(meta["places"])} places, mouth {"met" if a.mouth else "not given"}')


if __name__ == '__main__':
    main()
