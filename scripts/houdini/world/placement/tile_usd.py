"""One planet tile's placement layer as USD (hython), from tile_layer.py's output.

    hython tile_usd.py LAYER_DIR OUT.usd [--root /World/Placed/tile_<x0>_<z0>] [--slope-tile STAGED_TILE]

Writes the stones (scanned sandstone and cap models), half the stones of 2 m and over as the scanned boulders, talus
scree on slopes over 12 degrees, honeycomb outcrops on slopes of 4 to 18 degrees, and the shrubs, exactly as
region_usd.py does for the heartland. Positions are the tile's chart metres: USD (x, y, z) = (east, up, -north).
"""
import argparse
import json
import os
import sys

import numpy as np
from pxr import UsdGeom

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import region_usd as RU  # noqa: E402
import usdlib as U  # noqa: E402


def slope_fn(tile_dir, placement_frame=None):
    with open(os.path.join(tile_dir, 'meta.json')) as f:
        meta = json.load(f)
    H = np.load(os.path.join(tile_dir, 'height.npy'), allow_pickle=False)
    w = meta.get('window') or {}
    x0, z0 = float(w.get('x0', meta.get('x0'))), float(w.get('z0', meta.get('z0')))
    cell = float(meta.get('cell', meta.get('cellM', 4.0)))
    if placement_frame is not None:
        if H.ndim != 2 or H.shape[0] < 2 or H.shape[0] != H.shape[1] or H.dtype.kind not in 'fiu':
            raise ValueError(f'invalid staged slope height grid: {tile_dir}')
        n = H.shape[0]
        frame = (x0, z0, cell, cell * (n - 1))
        if (not np.isfinite(frame).all() or cell <= 0 or frame != placement_frame
                or meta.get('samples', n) != n):
            raise ValueError(f'staged slope frame differs from placement frame: {tile_dir}')
        if not np.isfinite(H).all():
            raise ValueError(f'nonfinite staged slope heights: {tile_dir}')
    H = H[::-1].astype(np.float64)     # south first
    gz, gx = np.gradient(H, cell)
    S = np.degrees(np.arctan(np.hypot(gx, gz)))
    n = H.shape[0]

    def f(x, z):
        c = np.clip(np.round((np.asarray(x) - x0) / cell).astype(int), 0, n - 1)
        r = np.clip(np.round((np.asarray(z) - z0) / cell).astype(int), 0, n - 1)
        return S[r, c]
    return f


def main(layer_dir, out, root=None, *, slope_tile=None):
    meta = json.load(open(os.path.join(layer_dir, 'tile.json')))
    protos = json.load(open(os.path.join(meta['protos'], 'protos.json')))['protos']
    R = dict(np.load(os.path.join(layer_dir, 'rocks.npz')))
    PLN = dict(np.load(os.path.join(layer_dir, 'plants.npz')))
    if slope_tile is not None:
        frame = tuple(float(meta[key]) for key in ('x0', 'z0', 'cell', 'size'))
        slope = slope_fn(slope_tile, frame)
    else:
        slope = slope_fn(meta['tile']) if R['x'].size else None
    base = root or f"/World/Placed/tile_{int(meta['x0'])}_{int(meta['z0'])}".replace('-', 'm')
    tmp = out + '.tmp.usd'
    st = U.stage(tmp)
    UsdGeom.Xform.Define(st, '/World/Placed')
    top = UsdGeom.Xform.Define(st, base)
    counts = {}
    R0 = R
    if R['x'].size:
        R, B = RU.take_boulders(R)
        for k, p in enumerate(protos):
            sel = R['proto'] == k
            if not sel.any():
                continue
            path = f"{base}/{U.name(p['name'])}"
            UsdGeom.PointInstancer.Define(st, path)
            pr = U.proto_ref(st, path + '/proto', p['file'])
            pr.AddTranslateOp().Set(RU.Gf.Vec3d(*p['origin']))
            if p.get('upAxis', 'Y') == 'Z':
                pr.AddRotateXOp().Set(-90.0)
            P = np.stack([R['x'][sel], R['base'][sel] - R['sink'][sel], -R['z'][sel]], -1)
            U.instancer(st, path, [path + '/proto'], np.zeros(int(sel.sum()), int), P, RU.quats(R['orient'][sel]),
                        R['scale'][sel], dict(size=R['D'][sel], sink=R['sink'][sel]))
            counts[p['name']] = int(sel.sum())
        counts.update(RU.write_scatter(st, base, B, R0, slope=slope))
    if PLN['x'].size:
        shrub = U.model_path('scrub-01')
        p0 = f'{base}/plants/shrub'
        if shrub:
            lo, hi, bc = U.bottom_centre(shrub)
            U.proto_ref(st, p0, shrub).AddTranslateOp().Set(RU.Gf.Vec3d(*(-bc)))
            scale, standin = PLN['D'] / max(hi[0] - lo[0], hi[2] - lo[2]), 0.0
        else:
            m = U.Mesh()
            U.shrub_unit(m)
            m.prim(st, p0, U.material(st, 'shrub_standin', (0.43, 0.42, 0.28), 0.95))
            scale, standin = PLN['D'], 1.0
        n = len(PLN['x'])
        U.instancer(st, f'{base}/plants', [p0], np.zeros(n, int), np.stack([PLN['x'], PLN['base'] - 0.02, -PLN['z']], -1),
                    RU.quats(PLN['orient']), scale, dict(size=PLN['D'], wet=PLN['wet'], standin=np.full(n, standin)))
        counts['plants'] = n
    top.GetPrim().SetCustomDataByKey('tat', dict(counts=counts, rule=meta['rule'], tile=meta['tile'], seed=meta['seed']))
    U.publish(st, tmp, out)
    print(json.dumps(counts))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('layer_dir')
    parser.add_argument('out')
    parser.add_argument('--root')
    parser.add_argument('--slope-tile')
    args = parser.parse_args()
    main(args.layer_dir, args.out, args.root, slope_tile=args.slope_tile)
