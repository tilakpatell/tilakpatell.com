"""Mos Eisley's point instancers (hython): placement/mos_eisley.usd from town.py's output.

    hython town_usd.py WORK_DIR OUT.usd

/World/Placed/mos_eisley/{houses_model, houses_proxy, houses_irregular (one mesh), footings, things_*, people}.
"""
import json
import math
import os
import sys

import numpy as np
from pxr import Gf, Sdf, UsdGeom, Vt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import usdlib as U  # noqa: E402

ROOT = r'C:/Users/tilak/tatooine-master'
BASE = '/World/Placed/mos_eisley'


def main(work, out):
    T = json.load(open(os.path.join(work, 'town.json')))
    Z = np.load(os.path.join(work, 'town.npz'))
    tmp = out + '.tmp.usd'
    st = U.stage(tmp)
    UsdGeom.Xform.Define(st, '/World/Placed')
    root = UsdGeom.Xform.Define(st, BASE)
    root.GetPrim().SetCustomDataByKey('tat', dict(counts=T['counts'], ground=T['ground'], footing=T['footing'],
                                                  origin=T['origin'], note=T['note']))
    plaster = U.material(st, 'plaster_proxy', (0.55, 0.46, 0.35), 0.92)
    stone = U.material(st, 'footing_stone', (0.36, 0.30, 0.24), 0.95)
    sand = U.material(st, 'sand_pad', (0.58, 0.47, 0.34), 0.95)
    prop_m = U.material(st, 'standin_prop', (0.44, 0.37, 0.29), 0.85)
    fig_m = U.material(st, 'standin_figure', (0.40, 0.34, 0.27), 0.9)

    # ---- model houses: the town lane's own files, one point each
    M = T['models']
    paths = []
    for name, *_ in M:
        p = f'{BASE}/houses_model/{name}'
        U.proto_ref(st, p, f'{ROOT}/town/houses/{name}/{name}.usd')
        ov = st.OverridePrim(p + '/sand')
        from pxr import UsdShade
        UsdShade.MaterialBindingAPI.Apply(ov).Bind(UsdShade.Material(st.GetPrimAtPath('/World/Looks/sand_pad')))
        paths.append(p)
    UsdGeom.PointInstancer.Define(st, f'{BASE}/houses_model')
    P = np.array([[x, fl, -n] for _, x, n, fl, lo in M])
    U.instancer(st, f'{BASE}/houses_model', paths, np.arange(len(M)), P, U.quat_yaw(np.zeros(len(M))), np.ones(len(M)),
                dict(lowGround=[m[4] for m in M], floor=P[:, 1]))

    # ---- proxy houses: unit protos by roof kind and wall share, scaled to the plan's footprint and height
    prox = Z['prox']
    names = sorted(T['kinds'], key=lambda k: T['kinds'][k])
    ppaths = []
    for k in names:
        roof, r = k.rsplit('_', 1)
        e = int(r) / 10.0
        m = U.Mesh()
        U.house_unit(m, roof, e)
        p = f'{BASE}/houses_proxy/{k}'
        m.prim(st, p, plaster)
        ppaths.append(p)
    if len(prox):
        U.instancer(st, f'{BASE}/houses_proxy', ppaths, prox[:, 0].astype(int),
                    np.stack([prox[:, 1], prox[:, 2], -prox[:, 3]], -1), U.quat_yaw(prox[:, 4]),
                    np.stack([prox[:, 5], prox[:, 6], prox[:, 7]], -1),
                    dict(height=prox[:, 6]))

    # ---- footprints that are not near a rectangle: the exact plan, extruded (one mesh)
    pol, off, pm = Z['pol'], Z['poff'], Z['pmeta']
    if len(pm):
        m = U.Mesh()
        for i in range(len(pm)):
            fp = pol[off[i]:off[i + 1]]
            fl, h = pm[i]
            n = len(fp)
            b = [m.v(x, fl, -z) for x, z in fp]
            t = [m.v(x, fl + h, -z) for x, z in fp]
            for k in range(n):
                m.quad(b[k], b[(k + 1) % n], t[(k + 1) % n], t[k])
            for a, c, d in U.ear_clip(fp):
                m.tri(t[a], t[c], t[d])
        m.prim(st, f'{BASE}/houses_irregular', plaster)

    # ---- footings: from just under each floor down past the lowest ground under the house
    foot = Z['foot']
    box = U.Mesh()
    U.box(box, -0.5, 0.5, 0, 1, -0.5, 0.5)
    box.prim(st, f'{BASE}/footings/box', stone)
    U.instancer(st, f'{BASE}/footings', [f'{BASE}/footings/box'], np.zeros(len(foot), int),
                np.stack([foot[:, 0], foot[:, 5] - foot[:, 6], -foot[:, 1]], -1), U.quat_yaw(foot[:, 2]),
                np.stack([foot[:, 3], foot[:, 6], foot[:, 4]], -1), dict(depth=foot[:, 6]))

    # ---- things: the town lane's scanned props where they exist (native size), a box of the plan's size where not
    things = T['things']
    keys = []
    tp = []
    key = lambda t: t['prop'] or ('_vap' if t['id'] == 'vaporator' else '_box')  # noqa: E731
    for t in things:
        if key(t) not in keys:
            keys.append(key(t))
    protos = []
    corr = {}
    for k in keys:
        p = f'{BASE}/things/{U.name(k)}'
        if k == '_box':
            m = U.Mesh()
            U.box(m, -0.5, 0.5, 0, 1, -0.5, 0.5)
            m.prim(st, p, prop_m)
        elif k == '_vap':
            m = U.Mesh()
            U.vaporator_unit(m)
            m.prim(st, p, U.material(st, 'vaporator_standin', (0.50, 0.47, 0.42), 0.6))
        else:
            ref = f'{ROOT}/town/props/{k}/{k}.usd'
            lo, hi, bc = U.bottom_centre(ref)
            x = U.proto_ref(st, p, ref)
            x.AddTranslateOp().Set(Gf.Vec3d(*(-bc)))
            corr[k] = float(hi[1] - lo[1])
        protos.append(p)
    idx = np.array([keys.index(key(t)) for t in things], int)
    pos = np.array([[t['x'], t['floor'] + t['up'], -t['z']] for t in things])
    yaw = np.radians(180.0 - np.array([t['facing'] for t in things]))
    sc = []
    for t in things:
        if t['prop'] or t['id'] == 'vaporator':
            sc.append([1.0, 1.0, 1.0])
        else:
            sc.append([t['size'][0], t['size'][1], t['size'][2]])
    U.instancer(st, f'{BASE}/things', protos, idx, pos, U.quat_yaw(yaw), np.array(sc),
                dict(heightM=[t['size'][1] for t in things], standin=[0.0 if t['prop'] else 1.0 for t in things]))
    corr = None

    # ---- people: a stand-in figure at true height until the models lane publishes each (primvars:standin)
    people = T['people']
    m = U.Mesh()
    U.figure_unit(m)
    m.prim(st, f'{BASE}/people/figure', fig_m)
    pos = np.array([[q['x'], q['ground'] + q['up'], -q['z']] for q in people])
    yaw = np.radians(180.0 - np.array([q['facing'] for q in people]))
    h = np.array([q['height'] for q in people])
    U.instancer(st, f'{BASE}/people', [f'{BASE}/people/figure'], np.zeros(len(people), int), pos, U.quat_yaw(yaw), h,
                dict(heightM=h, standin=np.ones(len(people))))
    U.publish(st, tmp, out)
    print(json.dumps(T['counts']))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
