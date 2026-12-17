"""Region rocks and plants, the homestead and its vaporators as USD (hython).

    hython region_usd.py PROTOS_DIR ROCKS_DIR SITES_DIR OUT_DIR

Writes OUT_DIR/region.usd (/World/Placed/region/{<rock>, plants, vaporator}) and OUT_DIR/homestead.usd
(/World/Placed/homestead/vaporators, /World/Sites/homestead). Plants reference models/scrub-01 when it is
published and are a built-in low shrub (primvars:standin) until then; the vaporator is a built-in 2.7 m one
until models/vaporator is.
"""
import json
import os
import sys

import numpy as np
from pxr import Gf, Sdf, UsdGeom, Vt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import usdlib as U  # noqa: E402

ROOT = r'C:/Users/tilak/tatooine-master'


def quats(q):
    """(x, y, z, w) in, (w, x, y, z) out."""
    return np.concatenate([q[:, 3:4], q[:, :3]], 1)


def vaporator_proto(st, path):
    m = U.Mesh()
    U.vaporator_unit(m)
    m.prim(st, path, U.material(st, 'vaporator_standin', (0.50, 0.47, 0.42), 0.6))


def write_homestead(sites, out):
    tmp = out + '.tmp.usd'
    st = U.stage(tmp)
    UsdGeom.Xform.Define(st, '/World/Placed')
    h = sites['homestead']
    base = '/World/Placed/homestead'
    UsdGeom.Xform.Define(st, base)
    site = UsdGeom.Xform.Define(st, '/World/Sites/homestead')
    site.AddTranslateOp().Set(Gf.Vec3d(h['x'], h['ground'], -h['z']))
    site.GetPrim().SetCustomDataByKey('tat', dict(facingDeg=h['facing'], note=h['facingNote'], pit=h['pit'], why=h['why'],
                                                 groundSource=h['source'], ground=sites['ground']))
    v = [q for q in sites['vaporators'] if q['where'] == 'homestead']
    p0 = f'{base}/vaporators/vaporator'
    vaporator_proto(st, p0)
    P = np.array([[q['x'], q['ground'], -q['z']] for q in v])
    U.instancer(st, f'{base}/vaporators', [p0], np.zeros(len(v), int), P, U.quat_yaw(np.radians([q['yawDeg'] for q in v])),
                np.ones(len(v)), dict(heightM=[q['heightM'] for q in v], standin=np.ones(len(v))))
    U.publish(st, tmp, out)
    return len(v)


def write_region(protos, R, PLN, sites, out):
    tmp = out + '.tmp.usd'
    st = U.stage(tmp)
    UsdGeom.Xform.Define(st, '/World/Placed')
    base = '/World/Placed/region'
    root = UsdGeom.Xform.Define(st, base)
    counts = {}
    for k, p in enumerate(protos):
        sel = R['proto'] == k
        if not sel.any():
            continue
        path = f"{base}/{U.name(p['name'])}"
        inst = UsdGeom.PointInstancer.Define(st, path)
        pr = U.proto_ref(st, path + '/proto', p['file'])
        pr.AddTranslateOp().Set(Gf.Vec3d(*p['origin']))
        if p.get('upAxis', 'Y') == 'Z':
            pr.AddRotateXOp().Set(-90.0)
        n = int(sel.sum())
        P = np.stack([R['x'][sel], R['base'][sel] - R['sink'][sel], -R['z'][sel]], -1)
        U.instancer(st, path, [path + '/proto'], np.zeros(n, int), P, quats(R['orient'][sel]), R['scale'][sel],
                    dict(size=R['D'][sel], sink=R['sink'][sel]))
        counts[p['name']] = n
    # plants
    shrub = os.path.join(ROOT, 'models/scrub-01/scrub-01.usd')
    p0 = f'{base}/plants/shrub'
    if os.path.exists(shrub):
        lo, hi, bc = U.bottom_centre(shrub)
        x = U.proto_ref(st, p0, shrub)
        x.AddTranslateOp().Set(Gf.Vec3d(*(-bc)))
        scale = PLN['D'] / max(hi[0] - lo[0], hi[2] - lo[2])
        standin = 0.0
    else:
        m = U.Mesh()
        U.shrub_unit(m)
        m.prim(st, p0, U.material(st, 'shrub_standin', (0.43, 0.42, 0.28), 0.95))
        scale = PLN['D']
        standin = 1.0
    n = len(PLN['x'])
    P = np.stack([PLN['x'], PLN['base'] - 0.02, -PLN['z']], -1)
    U.instancer(st, f'{base}/plants', [p0], np.zeros(n, int), P, quats(PLN['orient']), scale,
                dict(size=PLN['D'], wet=PLN['wet'], standin=np.full(n, standin)))
    counts['plants'] = n
    # the vaporator on the canyon track
    v = [q for q in sites['vaporators'] if q['where'] == 'canyon track']
    p1 = f'{base}/vaporator/vaporator'
    vaporator_proto(st, p1)
    U.instancer(st, f'{base}/vaporator', [p1], np.zeros(len(v), int), np.array([[q['x'], q['ground'], -q['z']] for q in v]),
                U.quat_yaw(np.zeros(len(v))), np.ones(len(v)), dict(heightM=[q['heightM'] for q in v], standin=np.ones(len(v))))
    root.GetPrim().SetCustomDataByKey('tat', dict(counts=counts, rule=json.load(open(os.path.join(ROOT, 'placement/work/region/rocks/region.json')))['rule']))
    U.publish(st, tmp, out)
    return counts


def main(protos_dir, rocks_dir, sites_dir, out_dir):
    protos = json.load(open(os.path.join(protos_dir, 'protos.json')))['protos']
    R = dict(np.load(os.path.join(rocks_dir, 'rocks.npz')))
    PLN = dict(np.load(os.path.join(rocks_dir, 'plants.npz')))
    sites = json.load(open(os.path.join(sites_dir, 'sites.json')))
    nv = write_homestead(sites, os.path.join(out_dir, 'homestead.usd'))
    c = write_region(protos, R, PLN, sites, os.path.join(out_dir, 'region.usd'))
    print(json.dumps(dict(homesteadVaporators=nv, **c)))


if __name__ == '__main__':
    main(*sys.argv[1:5])
