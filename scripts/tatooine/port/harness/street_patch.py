"""Mos Eisley's street ground for the materials harness (dev only): its heights and its camera.

    python scripts/tatooine/port/harness/street_patch.py [OUT=C:/Users/tilak/tatooine-master/web/surfaces/v001]

Needs pxr (usd-core, or hython). Reads town/ground/street/<current>/ground.usdc (the street mesh: a
grid of 0.4 m) and the street camera of town/street.usda, puts both in the stage frame (the town's
region origin, its meta.json's regionTranslate) and writes OUT/harness-street/: height.bin (float32,
row 0 north, column 0 west) and patch.json (the frame, no land masks, the cameras, the morning's suns),
the same shape patch.mjs writes for the canyon, so materials.html?patch=street draws it.
"""
import json
import os
import sys

import numpy as np
from pxr import Usd, UsdGeom

MASTER = 'C:/Users/tilak/tatooine-master'
OUT = sys.argv[1] if len(sys.argv) > 1 else f'{MASTER}/web/surfaces/v001'


def main():
    ver = json.load(open(f'{MASTER}/town/ground/street/current.json'))['version']
    vdir = f'{MASTER}/town/ground/street/{ver}'
    meta = json.load(open(f'{vdir}/meta.json'))
    tx, ty, tz = meta['regionTranslate']
    st = Usd.Stage.Open(f'{vdir}/ground.usdc')
    prim = st.GetPrimAtPath('/World/Ground/street')
    mesh = UsdGeom.Mesh(prim)
    pts = np.asarray(mesh.GetPointsAttr().Get(), np.float64)
    xf = np.asarray(UsdGeom.Xformable(prim).ComputeLocalToWorldTransform(0), np.float64)
    pts = pts @ xf[:3, :3] + xf[3, :3]
    pts += (tx, ty, tz)
    xs = np.unique(np.round(pts[:, 0], 4))
    ns = np.unique(np.round(-pts[:, 2], 4))
    step = float(np.median(np.diff(xs)))
    nx, nn = len(xs), len(ns)
    grid = np.full((nn, nx), np.nan, np.float32)
    i = np.round((pts[:, 0] - xs[0]) / step).astype(int)
    j = np.round((ns[-1] - (-pts[:, 2])) / step).astype(int)  # row 0 the north
    grid[j, i] = pts[:, 1]
    assert not np.isnan(grid).any(), 'the street mesh is not a full grid'
    # a square patch (the harness reads n x n): pad by the edge
    n = max(nx, nn)
    sq = np.pad(grid, ((0, n - nn), (0, n - nx)), mode='edge')
    odir = f'{OUT}/harness-street'
    os.makedirs(odir, exist_ok=True)
    sq.astype(np.float32).tofile(f'{odir}/height.bin')
    cams = {}
    s = Usd.Stage.Open(f'{MASTER}/town/street.usda', Usd.Stage.LoadNone)
    for p in s.Traverse():
        if p.IsA(UsdGeom.Camera):
            c = UsdGeom.Camera(p)
            m = np.asarray(UsdGeom.Xformable(p).ComputeLocalToWorldTransform(0), np.float64).copy()
            m[3, :3] += (tx, ty, tz)
            cams[p.GetName()] = {'matrix': [float(v) for v in m.reshape(-1)], 'focalLength': c.GetFocalLengthAttr().Get(),
                                 'horizontalAperture': c.GetHorizontalApertureAttr().Get(), 'verticalAperture': c.GetVerticalApertureAttr().Get()}
    suns = json.load(open(f'{MASTER}/sky/build-v003/morning/suns.json'))
    frame = {'x0': float(xs[0]), 'north1': float(ns[-1]), 'step': step, 'texels': n}
    json.dump({'place': 'street', 'from': f'town/ground/street/{ver}', 'frame': frame, 'channels': {}, 'cameras': cams,
               'suns': suns['suns'], 'skyOnLevelRgbLux': suns['skyOnLevelRgbLux']}, open(f'{odir}/patch.json', 'w'), indent=1)
    print('street patch', n, frame, 'cameras', list(cams))


if __name__ == '__main__':
    main()
