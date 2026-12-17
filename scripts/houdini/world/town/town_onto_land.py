"""Set the published town on the ground of ground.py (land/region) without building the houses again.

    hython town_onto_land.py [--town M/town/town.usd]

A house is built in its own frame (make_houses.py), so the land under it changes only the translate
town.usd gives it. Each piece under /World/Town/{Houses,Landmarks,Bays} keeps its height over the old
ground (a landmark's own lift, a bay's sink) and moves with the ground under its centre: new y = old y -
old ground + new ground. The old ground is the stand-in town.usd was made on, recorded in its customData
('ground'); a town already on land/region is left alone (make_houses.py builds it on the land).
"""
import argparse
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ground  # noqa: E402

MASTER = ground.MASTER
OLD_FALL = 1 / 200.0
OLD_BANDS = [(240.0, 0.22, 11), (130.0, 0.13, 12), (36.0, 0.06, 21), (17.0, 0.04, 22),
             (4.2, 0.016, 31), (1.9, 0.011, 32), (0.9, 0.006, 33)]


def stand_in_base(x, z):
    """The stand-in ground town.usd v003 stood on (ground.py before 17 Dec 21:00 UTC)."""
    x = np.asarray(x, dtype=np.float64)
    z = np.asarray(z, dtype=np.float64)
    u = (x - z) * math.sqrt(0.5)
    y = OLD_FALL * 3000.0 * np.tanh(u / 3000.0)
    for cell, amp, seed in OLD_BANDS:
        y = y + amp * ground.value_noise(x, z, cell, seed)
    return y


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--town', default=f'{MASTER}/town/town.usd')
    ap.add_argument('--plan', default=f'{MASTER}/town/plan.json')
    a = ap.parse_args()
    from pxr import Gf, Sdf, Usd, UsdGeom
    plan = json.load(open(a.plan, encoding='utf-8'))
    g = ground.Ground(plan)
    st = Usd.Stage.Open(a.town, Usd.Stage.LoadNone)
    town = st.GetPrimAtPath('/World/Town')
    tat = dict(town.GetCustomDataByKey('tat') or {})
    was = tat.get('ground', 'stand-in')
    if was != 'stand-in':
        sys.exit(f'town.usd already stands on {was}; build it again with make_houses.py')
    rows = []
    for scope in ('Houses', 'Landmarks', 'Bays'):
        sp = st.GetPrimAtPath(f'/World/Town/{scope}')
        if not sp:
            continue
        for p in sp.GetChildren():
            op = p.GetAttribute('xformOp:translate')
            if op and op.Get() is not None:
                rows.append((p, op, op.Get()))
    xs = np.array([t[0] for _, _, t in rows])
    zs = np.array([-t[2] for _, _, t in rows])
    old = stand_in_base(xs, zs)
    new = g.base(xs, zs)
    d = new - old
    with Sdf.ChangeBlock():
        for (p, op, t), dy in zip(rows, d):
            op.Set(Gf.Vec3d(t[0], t[1] + float(dy), t[2]))
    org = g.origin
    town.SetDocumentation('Mos Eisley in the plan frame (x east, z north from the middle of the first district; USD z = -north; '
                          f'y metres above the land at the plan origin). The plan origin lies at region ({org[0]}, {org[1]}), where '
                          f'land/region {g.land.version} stands {g.datum:.3f} m above the datum sphere: put a translate of '
                          f'({org[0]}, {g.datum:.3f}, {-org[1]}) on /World/Town to set it in the region. Ground: ground.py on land/region.')
    tat.update(regionOrigin=Gf.Vec2d(*org), frame='plan', ground=f'land/region {g.land.version}', datumY=g.datum,
               regionTranslate=Gf.Vec3d(org[0], g.datum, -org[1]))
    town.SetCustomDataByKey('tat', tat)
    st.GetRootLayer().Save()
    print(f'{len(rows)} pieces moved onto land/region {g.land.version}: dy {d.min():+.2f} to {d.max():+.2f} m '
          f'(median {np.median(d):+.2f}); datum {g.datum:.3f} m')


if __name__ == '__main__':
    main()
