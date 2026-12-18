"""The heartland's shared set, as tiles: the 4 m work tiles blended into published tiles, the 1 m places set in, the mouth met.

    python heartland.py WORK OUT --mouth LAND/mouth-v3 [--ring 300]

WORK holds tiles.py's shared sets: h4_<i>_<k>/share (4 m, 8,000 m with 512 m more on every side) and p_<place>/share (1 m,
2,048 m). OUT gets, row 0 north, float32 .npy (height also .exr):

  * tiles/t_<i>_<k>/: height and every mask at 4 m over the tile's own 8,000 m (2,001 samples a side). Where two work tiles
    overlap they are blended over their 1,024 m of overlap, so no tile's edge (where its walls and aprons do not know the
    rock beyond) shows. The heights round the canyon mouth's window ease, over `ring` metres, into the mouth tile's edge:
    the mouth is its own land (land/mouth-v<N>), which this land leaves out.
  * places/<id>/: the 1 m land round each place, its last 64 m eased into the tiles; flow, wind and shelter are the tiles'
    (a window does not hold what drains or blows into it).
  * meta.json, heights.json (places first, then tiles: the first tile that holds a point wins).
"""
import argparse
import glob
import json
import os
import sys

import numpy as np
from scipy.ndimage import map_coordinates

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import share as S
from terrain_lib import smoothstep

X0, Z0, CORE, NX, NZ, MARGIN, CELL = -42000.0, -23000.0, 8000.0, 7, 10, 512.0, 4.0
NT = int(CORE / CELL) + 1
NW = int((CORE + 2 * MARGIN) / CELL) + 1
FROM_TILES = ('flow', 'wind', 'shelter')


def ramp(v, lo, hi, first, last):
    w = np.ones_like(v)
    if not first:
        w = w * smoothstep(lo - MARGIN, lo + MARGIN, v)
    if not last:
        w = w * (1 - smoothstep(hi - MARGIN, hi + MARGIN, v))
    return w


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('out')
    ap.add_argument('--mouth')
    ap.add_argument('--ring', type=float, default=300.0)
    ap.add_argument('--only', help='i,k: one tile (a test)')
    ap.add_argument('--grid', help="x0,z0,core,nx,nz of the tiles (default the heartland's); the 24 km region: -12288,-12288,8192,3,3")
    ap.add_argument('--prefix', default='h4', help="the work tiles' folder names: <prefix>_<i>_<k>")
    ap.add_argument('--id', default='tatooine-heartland')
    ap.add_argument('--keep-places', help="comma list of place ids set in at 1 m (default all); the others' spots stay the tiles' plain country")
    ap.add_argument('--cut', action='append', default=[],
                    help="a placement site JSON whose 'courtyard' (x, z, radiusM, lipM, floorM) is cut out of the land as a sunk pit")
    a = ap.parse_args()
    a.cuts = [dict(json.load(open(p))['courtyard'], site=os.path.basename(p)) for p in a.cut]
    a.cut_log = []
    global X0, Z0, CORE, NX, NZ, NT, NW
    if a.grid:
        x0_, z0_, core_, nx_, nz_ = (float(v) for v in a.grid.split(','))
        X0, Z0, CORE, NX, NZ = x0_, z0_, core_, int(nx_), int(nz_)
        NT = int(CORE / CELL) + 1
        NW = int((CORE + 2 * MARGIN) / CELL) + 1
    wk = lambda i, k: os.path.join(a.work, f'{a.prefix}_{i}_{k}', 'share')
    names = ('height',) + S.NAMES
    mouth = None
    if a.mouth:
        hj = json.load(open(os.path.join(a.mouth, 'heights.json')))
        mt = [t for t in hj['tiles'] if t['name'] == 'mouth'][0]
        mouth = dict(mt, H=np.load(os.path.join(a.mouth, mt['file']), mmap_mode='r'), cell=mt['size'] / (mt['samples'] - 1))
    todo = [tuple(int(v) for v in a.only.split(','))] if a.only else [(i, k) for k in range(NZ) for i in range(NX)]
    c = np.arange(NT) * CELL
    for (i, k) in todo:
        out = os.path.join(a.out, 'tiles', f't_{i}_{k}')
        if os.path.exists(os.path.join(out, 'meta.json')):
            continue
        os.makedirs(out, exist_ok=True)
        tx0, tz0 = X0 + CORE * i, Z0 + CORE * k
        E, N = np.meshgrid(tx0 + c, tz0 + CORE - c)                             # row 0 north
        parts = []
        for kk in range(k - 1, k + 2):
            for ii in range(i - 1, i + 2):
                if not (0 <= ii < NX and 0 <= kk < NZ) or not os.path.exists(os.path.join(wk(ii, kk), 'meta.json')):
                    continue
                cx0, cz0 = X0 + CORE * ii, Z0 + CORE * kk
                w = (ramp(N, cz0, cz0 + CORE, kk == 0, kk == NZ - 1) * ramp(E, cx0, cx0 + CORE, ii == 0, ii == NX - 1)).astype(np.float32)
                if w.max() <= 0:
                    continue
                # where this tile's samples lie in the work tile's grid (both 4 m, row 0 north)
                r0 = int(round((cz0 + CORE + MARGIN - (tz0 + CORE)) / CELL))
                c0 = int(round((tx0 - (cx0 - MARGIN)) / CELL))
                parts.append((wk(ii, kk), r0, c0, w))
        if not parts:
            print(f't_{i}_{k}: no work tiles', flush=True)
            continue
        tot = np.maximum(sum(p[3] for p in parts), 1e-6)

        def blend(nm, comp=None):
            acc = np.zeros((NT, NT), np.float32)
            best, bw = np.zeros((NT, NT), np.float32), np.zeros((NT, NT), np.float32)
            for d, r0, c0, w in parts:
                A = np.load(os.path.join(d, f'{nm}.npy'), mmap_mode='r')
                A = A[comp] if comp is not None else A
                # the work tile's rows and columns over this tile; out of its grid (only where its weight is 0) it is clamped
                rr = np.clip(np.arange(NT) + r0, 0, NW - 1)
                cc = np.clip(np.arange(NT) + c0, 0, NW - 1)
                sub = np.asarray(A[rr[0]:rr[-1] + 1, cc[0]:cc[-1] + 1], np.float32)
                sub = sub[np.clip(np.arange(NT) + r0, 0, NW - 1) - rr[0]][:, np.clip(np.arange(NT) + c0, 0, NW - 1) - cc[0]]
                acc += sub * w
                take = w > bw
                best = np.where(take, sub, best)
                bw = np.maximum(bw, w)
            return best if nm == 'bed' else acc / tot

        for nm in names:
            v = np.stack([blend('wind', 0), blend('wind', 1)]) if nm == 'wind' else blend(nm)
            if nm == 'height' and mouth is not None:
                x0, z0, sz, mc = mouth['x0'], mouth['z0'], mouth['size'], mouth['cell']
                ce, cn = np.clip(E, x0, x0 + sz), np.clip(N, z0, z0 + sz)
                dd = np.hypot(E - ce, N - cn)
                near = dd < a.ring
                if near.any():
                    edge = map_coordinates(np.asarray(mouth['H'], np.float32), [(z0 + sz - cn[near]) / mc, (ce[near] - x0) / mc], order=1, mode='nearest')
                    t = smoothstep(a.ring, 0.0, dd[near])
                    v[near] = v[near] * (1 - t) + edge * t
            if nm == 'height':
                cut_pits(v, E, N, a.cuts, CELL)
            np.save(os.path.join(out, f'{nm}.npy'), v.astype(np.float32))
            if nm == 'height':
                S.write_exr(os.path.join(out, 'height.exr'), {'Y': v.astype(np.float32)})
        json.dump({'tile': f't_{i}_{k}', 'cell': CELL, 'samples': NT, 'window': {'x0': tx0, 'z0': tz0, 'size': CORE},
                   'rows': 'row 0 north', 'files': {nm: f'{nm}.npy' for nm in names}}, open(os.path.join(out, 'meta.json'), 'w'), indent=1)
        print(f't_{i}_{k} written from {len(parts)} work tiles', flush=True)
    if a.only:
        return
    places(a)


class Tiles:
    """Bilinear reads over the published tiles, for any mask."""
    def __init__(self, out):
        self.out = out

    def at(self, nm, E, N, comp=None):
        v = np.zeros(E.shape, np.float32)
        for i in range(NX):
            for k in range(NZ):
                tx0, tz0 = X0 + CORE * i, Z0 + CORE * k
                m = (E >= tx0) & (E <= tx0 + CORE) & (N >= tz0) & (N <= tz0 + CORE)
                if not m.any():
                    continue
                A = np.load(os.path.join(self.out, 'tiles', f't_{i}_{k}', f'{nm}.npy'), mmap_mode='r')
                A = np.asarray(A[comp] if comp is not None else A, np.float32)
                v[m] = map_coordinates(A, [(tz0 + CORE - N[m]) / CELL, (E[m] - tx0) / CELL], order=1, mode='nearest')
        return v


def places(a, blend_m=64.0):
    T = Tiles(a.out)
    meta_places = []
    for p in sorted(glob.glob(os.path.join(a.work, 'p_*', 'share', 'meta.json'))):
        d = os.path.dirname(p)
        pid = os.path.basename(os.path.dirname(d))[2:]
        if a.keep_places and pid not in a.keep_places.split(','):
            continue
        mn = json.load(open(p))
        wn, cn = mn['window'], mn['cell']
        n = int(round(wn['size'] / cn)) + 1
        cc = np.arange(n) * cn
        E, N = np.meshgrid(wn['x0'] + cc, wn['z0'] + wn['size'] - cc)
        de = np.minimum(np.minimum(cc[None, :], cc[::-1][None, :]), np.minimum(cc[:, None], cc[::-1][:, None]))
        w = smoothstep(0.0, blend_m, de).astype(np.float32)
        out = os.path.join(a.out, 'places', pid)
        os.makedirs(out, exist_ok=True)
        files = {}
        for nm in ('height',) + S.NAMES + ('fallen',):
            if nm == 'fallen':
                if not os.path.exists(os.path.join(d, 'fallen.npy')):
                    continue
                v = np.load(os.path.join(d, 'fallen.npy')) * w
            elif nm == 'wind':
                v = np.stack([T.at('wind', E, N, 0), T.at('wind', E, N, 1)])
            elif nm in FROM_TILES:
                v = T.at(nm, E, N)
            else:
                F = np.load(os.path.join(d, f'{nm}.npy')).astype(np.float32)
                tv = T.at(nm, E, N)
                v = np.where(w > 0.5, F, np.round(tv)) if nm == 'bed' else F * w + tv * (1 - w)
            if nm == 'height':
                v = np.asarray(v, np.float32)
                cut_pits(v, E, N, a.cuts, cn, a.cut_log)
            np.save(os.path.join(out, f'{nm}.npy'), np.asarray(v, np.float32))
            files[nm] = f'{nm}.npy'
            if nm == 'height':
                S.write_exr(os.path.join(out, 'height.exr'), {'Y': np.asarray(v, np.float32)})
        if os.path.exists(os.path.join(d, 'fallen-blocks.npz')):
            import shutil
            shutil.copy(os.path.join(d, 'fallen-blocks.npz'), out)
        json.dump({'id': pid, 'cell': cn, 'samples': n, 'window': wn, 'rows': 'row 0 north', 'files': files,
                   'made': f'walls.py --form13 at {cn} m with the heartland lift; its last {blend_m:g} m ease into the tiles'},
                  open(os.path.join(out, 'meta.json'), 'w'), indent=1)
        meta_places.append({'id': pid, 'window': wn, 'cell': cn, 'samples': n})
        print(f'place {pid} set in', flush=True)
    tiles = [{'name': p['id'], 'file': f"places/{p['id']}/height.npy", 'x0': p['window']['x0'], 'z0': p['window']['z0'],
              'size': p['window']['size'], 'samples': p['samples']} for p in meta_places]
    tiles += [{'name': f't_{i}_{k}', 'file': f'tiles/t_{i}_{k}/height.npy', 'x0': X0 + CORE * i, 'z0': Z0 + CORE * k, 'size': CORE, 'samples': NT}
              for k in range(NZ) for i in range(NX) if os.path.exists(os.path.join(a.out, 'tiles', f't_{i}_{k}', 'meta.json'))]
    import sphere
    check = sphere.check_tile(X0, Z0 + CORE * (NZ - 1), CORE)          # the north-west tile, the furthest from the anchor
    chart = dict(sphere.CHART, check=dict(tile=f't_0_{NZ - 1}', worstCornerErrorM=check['worstCornerErrorM'],
                                          worstRoundTripM=check['worstRoundTripM'], passes=check['passes'], edges=check['edges']))
    json.dump({'note': 'fine tiles first: the first tile that holds a point wins. The canyon mouth is land/mouth-v<N>\'s own heights.json',
               'anchor': {'latDeg': sphere.ANCHOR[0], 'lonDeg': sphere.ANCHOR[1]}, 'radiusM': sphere.RADIUS_M, 'chart': chart,
               'tiles': tiles}, open(os.path.join(a.out, 'heights.json'), 'w'), indent=1)
    json.dump({'id': a.id, 'tile': 'region', 'cell': CELL,
               'window': {'x0': X0, 'z0': Z0, 'sizeX': NX * CORE, 'sizeZ': NZ * CORE},
               'tiles': {'core': CORE, 'nx': NX, 'nz': NZ, 'samples': NT, 'folder': 'tiles/t_<i>_<k>', 'i': 'west to east', 'k': 'south to north'},
               'places': meta_places, 'mouth': {q: mouth_meta(a)[q] for q in ('x0', 'z0', 'size')} if a.mouth else None,
               'chart': chart, 'pits': a.cut_log, 'masks': list(S.NAMES), 'notes': S.NOTES, 'frame': 'x east, z north, metres from the region centre; USD (x, y, z) = (east, up, -north)',
               'made': (f'{NX * NZ} tiles of {CORE / 1000:g} km at 4 m, each made apart by walls.py with one drainage lift from a coarser '
                        'land over the whole (its fill taken as a level; basins over 0.5 km2 off the canyon floors kept as playas) and blended '
                        'over 1,024 m overlaps; the places at 1 m where made; the canyon mouth met over its ring')},
              open(os.path.join(a.out, 'meta.json'), 'w'), indent=1)


def cut_pits(v, E, N, cuts, cell, log=None):
    """Sinks each site's courtyard into the land: inside its radius the ground drops to a level floor, its wall
    one sample wide. The lip is this land's own ground round the rim (median over a ring), so the pit keeps the
    site's depth (lipM - floorM) wherever the land under it has moved since the site was placed."""
    for c in cuts:
        r = np.hypot(E - c['x'], N - c['z'])
        if r.min() > c['radiusM'] + cell:
            continue
        ring = (r >= c['radiusM']) & (r <= c['radiusM'] + max(4.0, 2 * cell))
        if not ring.any():
            continue
        lip = float(np.median(v[ring]))
        floor = lip - (c['lipM'] - c['floorM'])
        inside = r < c['radiusM']
        v[inside] = np.minimum(v[inside], floor)
        if log is not None:
            log.append({'site': c['site'], 'x': c['x'], 'z': c['z'], 'radiusM': c['radiusM'], 'lipM': round(lip, 3),
                        'floorM': round(floor, 3), 'cellM': cell})
        print(f"pit {c['site']} cut at {cell:g} m: lip {lip:.2f} m, floor {floor:.2f} m", flush=True)


def mouth_meta(a):
    hj = json.load(open(os.path.join(a.mouth, 'heights.json')))
    return [t for t in hj['tiles'] if t['name'] == 'mouth'][0]


if __name__ == '__main__':
    main()
