"""The land near the cameras at a finer cell, set into its tile: DIR/near/ beside a tile's shared set.

    python near.py TILE_SHARE NEAR_SHARE [--blend 16]

TILE_SHARE is a tile's shared set (share.py, 1 m at the mouth); NEAR_SHARE the shared set finish.py wrote for a window
inside it at a finer cell (walls.py --cell 0.25 --lift-from <the tile's walls.py folder>). Written into TILE_SHARE/near/:
height and every mask at the finer cell, as .npy and .exr, row 0 north, with meta.json.

  * The masks that need the whole drainage or the whole wind (flow, wind, shelter) cannot come from a window: a
    window does not hold what drains into it. They are the tile's, read bilinearly.
  * Over the last `blend` metres to the window's edge the heights and masks ease into the tile's, read bilinearly,
    so that on its edge the fine mesh lies exactly on the coarse one's edges and no crack opens.
"""
import argparse
import json
import os
import sys

import numpy as np
from scipy.ndimage import map_coordinates

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import share as S
from terrain_lib import smoothstep

FROM_TILE = ('flow', 'wind', 'shelter')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('tile')
    ap.add_argument('near')
    ap.add_argument('--blend', type=float, default=16.0)
    ap.add_argument('--out', default='near', help="the folder under TILE_SHARE (a place's id in the region)")
    a = ap.parse_args()
    mt, mn = json.load(open(os.path.join(a.tile, 'meta.json'))), json.load(open(os.path.join(a.near, 'meta.json')))
    wt, wn = mt['window'], mn['window']
    ct, cn = mt['cell'], mn['cell']
    n = int(round(wn['size'] / cn)) + 1
    c = np.arange(n) * cn
    E, N = np.meshgrid(wn['x0'] + c, wn['z0'] + wn['size'] - c)            # row 0 north
    rows, cols = (wt['z0'] + wt['size'] - N) / ct, (E - wt['x0']) / ct      # in the tile's grid, row 0 north
    tile_at = lambda A: map_coordinates(A, [rows, cols], order=1, mode='nearest').astype(np.float32)
    de = np.minimum(np.minimum(c[None, :], c[::-1][None, :]), np.minimum(c[:, None], c[::-1][:, None]))
    w = smoothstep(0.0, a.blend, de).astype(np.float32)                    # 0 on the edge: the tile's; 1 inside: the fine land's
    out = os.path.join(a.tile, a.out)
    os.makedirs(out, exist_ok=True)
    names = ('height',) + S.NAMES + (('fallen',) if os.path.exists(os.path.join(a.near, 'fallen.npy')) else ())
    stats = {}
    for nm in names:
        T = np.load(os.path.join(a.tile, f'{nm}.npy')).astype(np.float32)
        F = np.load(os.path.join(a.near, f'{nm}.npy')).astype(np.float32) if nm not in FROM_TILE else None
        if nm == 'wind':
            v = np.stack([tile_at(T[0]), tile_at(T[1])])
            S.write_exr(os.path.join(out, 'wind.exr'), {'X': v[0], 'Z': v[1]})
        else:
            v = tile_at(T) if F is None else (F * w + tile_at(T) * (1 - w))
            if nm == 'bed':
                v = np.where(w > 0.5, F, np.round(tile_at(T))) if F is not None else np.round(v)
            S.write_exr(os.path.join(out, f'{nm}.exr'), {'Y': v.astype(np.float32)})
        np.save(os.path.join(out, f'{nm}.npy'), v.astype(np.float32))
        if nm != 'wind':
            stats[nm] = {'mean': round(float(v.mean()), 4), 'max': round(float(v.max()), 4)}
    meta = dict(mn, tile=mt['tile'], cell=cn, samples=n, size=wn['size'], window=wn, stats=stats,
                rows='row 0 is the north edge, column 0 the west edge; corner-aligned',
                files={k: [f'{k}.npy', f'{k}.exr'] for k in names},
                near=(f'the land near the cameras at {cn} m, set into the tile {mt.get("id")}: the last {a.blend:g} m to its edge ease into '
                      f'the tile, and {", ".join(FROM_TILE)} are the tile\'s, read bilinearly (a window does not hold what drains or blows into it)'))
    json.dump(meta, open(os.path.join(out, 'meta.json'), 'w'), indent=1)
    print(f'near written: {n}² at {cn} m, window {wn["x0"]}, {wn["z0"]}, {wn["size"]} m')


if __name__ == '__main__':
    main()
