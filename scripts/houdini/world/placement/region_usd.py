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


def model_file(name):
    f = os.path.join(ROOT, 'models', name, 'v001', name + '.usd')
    return f if os.path.exists(f) else None


def vaporator_proto(st, path, model=None):
    f = model_file(model) if model else None
    if f:
        U.proto_ref(st, path, f)
        return
    m = U.Mesh()
    U.vaporator_unit(m)
    m.prim(st, path, U.material(st, 'vaporator_standin', (0.50, 0.47, 0.42), 0.6))


COURTYARD_BEHIND_M = 18.0
COURTYARD_RIM_R = 11.0
DOME_FROM_CENTRE_M = 16.0
COURTYARD_LIFT_M = 0.98     # the model's wall top is 1.03 m under its origin: this puts it 5 cm under the rim ground


def hero_file(name):
    f = os.path.join(ROOT, 'town/hero/v001', name + '.usd')
    return f if os.path.exists(f) else None


def land_pit():
    "The Lars pit the land cut from placement/sites/homestead_pit.json (land/region/<current>/meta.json pits), or None."
    try:
        v = json.load(open(os.path.join(ROOT, 'land/region/current.json')))['version']
        pits = json.load(open(os.path.join(ROOT, 'land/region', v, 'meta.json'))).get('pits') or []
    except (OSError, KeyError, ValueError):
        return None
    return next((p for p in pits if p.get('site') == 'homestead_pit.json'), None)


def write_courtyard(st, base, h):
    """The Lars pit courtyard (town/hero courtyard, 22 m across, floor 7 m under its origin) sunk behind the entrance dome
    (models/homestead), the origin at the rim's ground; records the cut the land must make in sites/homestead_pit.json."""
    from ground import Ground
    G = Ground(['land/region'], standin=False)
    b = np.radians(h['facing'])
    fwd = np.array([np.sin(b), np.cos(b)])
    out = {}
    court = hero_file('courtyard')
    if court:
        a = np.linspace(0, 2 * np.pi, 24, endpoint=False)
        best = None
        for r in np.arange(COURTYARD_BEHIND_M, 61.0, 3.0):          # the flattest rim within reach of the dome
            for t in np.radians(np.arange(0, 360, 10)):
                x, z = h['x'] + r * np.sin(t), h['z'] + r * np.cos(t)
                sp = float(np.ptp(G.h(x + COURTYARD_RIM_R * np.sin(a), z + COURTYARD_RIM_R * np.cos(a))))
                score = sp + 0.02 * r
                if best is None or score < best[0]:
                    best = (score, x, z)
        _, cx, cz = best
        cut = land_pit()
        if cut:                                                  # the land has cut the pit: the courtyard goes in its cut
            cx, cz = cut['x'], cut['z']
        ring = G.h(cx + COURTYARD_RIM_R * np.sin(a), cz + COURTYARD_RIM_R * np.cos(a))
        y = float(cut['lipM']) if cut else float(np.median(ring))
        c = UsdGeom.Xform.Define(st, f'{base}/courtyard')
        U.proto_ref(st, f'{base}/courtyard/model', court)
        c.AddTranslateOp().Set(Gf.Vec3d(cx, y + COURTYARD_LIFT_M, -cz))
        c.AddRotateYOp().Set(180.0 - float(h['facing']))
        out['courtyard'] = dict(x=float(cx), z=float(cz), rimGround=y, ringSpreadM=float(np.ptp(ring)), radiusM=COURTYARD_RIM_R,
                                floorM=y + COURTYARD_LIFT_M - 7.0, lipM=y, why='cut this disc out of the land: the model has no ground over it')
        dome = model_file('homestead')
        if dome:
            t = np.arctan2(h['x'] - cx, h['z'] - cz)
            dx, dz = cx + DOME_FROM_CENTRE_M * np.sin(t), cz + DOME_FROM_CENTRE_M * np.cos(t)
            g = G.h(dx + np.array([-3.2, 0, 3.2, 0]) * np.cos(t), dz - np.array([-3.2, 0, 3.2, 0]) * np.sin(t))
            yd = float(np.max(g)) - 0.05
            d = UsdGeom.Xform.Define(st, f'{base}/dome')
            U.proto_ref(st, f'{base}/dome/model', dome)
            d.AddTranslateOp().Set(Gf.Vec3d(float(dx), yd, -float(dz)))
            d.AddRotateYOp().Set(180.0 - float(np.degrees(t)))
            out['dome'] = dict(x=float(dx), z=float(dz), y=yd, note='on the pit rim, facing out from the courtyard toward the site centre')
        json.dump(out, open(os.path.join(ROOT, 'placement/sites/homestead_pit.json'), 'w'), indent=1)
    return out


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
    p1 = f'{base}/vaporators/gx8'
    vaporator_proto(st, p0, 'vaporator')
    vaporator_proto(st, p1, 'gx8')
    P = np.array([[q['x'], q['ground'], -q['z']] for q in v])
    swapped = float(bool(model_file('vaporator')))
    U.instancer(st, f'{base}/vaporators', [p0, p1], np.arange(len(v)) % 2, P, U.quat_yaw(np.radians([q['yawDeg'] for q in v])),
                np.ones(len(v)), dict(heightM=[q['heightM'] for q in v], standin=np.full(len(v), 1.0 - swapped)))
    pit = write_courtyard(st, base, h)
    U.publish(st, tmp, out)
    return len(v), pit


BOULDER_MIN_D = 2.0
BOULDER_SHARE = 0.5
TALUS_MIN_SLOPE = 12.0
TALUS_CELL_M = 30.0
HONEY_SLOPE = (4.0, 18.0)
HONEY_CELL_M = 500.0
SCATTER_SIZES = {'boulder1': 3.32, 'boulder2': 6.0, 'talus1': 7.0, 'talus2': 4.0}     # longest side, from each meta.json


def take_boulders(R):
    """Half the stones of 2 m and over become the scanned boulders; the rest of R stays for the stone models."""
    if not (model_file('boulder1') and model_file('boulder2')):
        return R, None
    rng = np.random.default_rng(1977 + 313)
    pick = (R['D'] >= BOULDER_MIN_D) & (rng.random(R['D'].size) < BOULDER_SHARE)
    return {k: v[~pick] for k, v in R.items()}, {k: v[pick] for k, v in R.items()}


def write_scatter(st, base, B, R, slope=None):
    "slope(x, z) -> degrees; the region's land when not given (tile_usd.py passes the tile's own)."
    """boulder1/2 where stones were taken; talus1/2 as scree patches on slopes over 12 degrees, one a 30 m cell."""
    counts = {}
    if B is not None and B['x'].size:
        names = ['boulder1', 'boulder2']
        paths = [f'{base}/boulders/{n}' for n in names]
        for n, p in zip(names, paths):
            U.proto_ref(st, p, model_file(n))
        rng = np.random.default_rng(1977 + 314)
        k = rng.integers(0, 2, B['x'].size)
        side = np.array([SCATTER_SIZES[n] for n in names])[k]
        s = B['D'] / side
        P = np.stack([B['x'], B['base'] - 0.25 * B['sink'], -B['z']], -1)
        U.instancer(st, f'{base}/boulders', paths, k, P, quats(B['orient']), s, dict(size=B['D']))
        counts['boulders'] = int(B['x'].size)
    if model_file('talus1') and model_file('talus2'):
        from ground import Ground
        sd = slope or Ground(['land/region'], standin=False).slope_deg
        sel = (R['D'] >= 0.8) & (R['D'] < 3.0)
        x, z = R['x'][sel], R['z'][sel]
        sl = sd(x, z)
        ok = sl >= TALUS_MIN_SLOPE
        x, z, ix = x[ok], z[ok], np.nonzero(sel)[0][ok]
        cell = np.floor(x / TALUS_CELL_M).astype(np.int64) * 100003 + np.floor(z / TALUS_CELL_M).astype(np.int64)
        _, first = np.unique(cell, return_index=True)
        ix = ix[first]
        if ix.size:
            names = ['talus1', 'talus2']
            paths = [f'{base}/talus/{n}' for n in names]
            for n, p in zip(names, paths):
                U.proto_ref(st, p, model_file(n))
            rng = np.random.default_rng(1977 + 315)
            k = rng.integers(0, 2, ix.size)
            s = rng.uniform(1.0, 2.2, ix.size)
            P = np.stack([R['x'][ix], R['base'][ix] - 0.3, -R['z'][ix]], -1)
            U.instancer(st, f'{base}/talus', paths, k, P, quats(R['orient'][ix]), s, dict(size=np.array(list(SCATTER_SIZES.values())[2:])[k] * s))
            counts['talus'] = int(ix.size)
    if hero_file('honeycomb'):
        from ground import Ground
        sd = slope or Ground(['land/region'], standin=False).slope_deg
        sel = np.nonzero((R['D'] >= 1.0) & (R['D'] < 3.0))[0]
        sl = sd(R['x'][sel], R['z'][sel])
        sel = sel[(sl >= HONEY_SLOPE[0]) & (sl <= HONEY_SLOPE[1])]
        cell = np.floor(R['x'][sel] / HONEY_CELL_M).astype(np.int64) * 100003 + np.floor(R['z'][sel] / HONEY_CELL_M).astype(np.int64)
        _, first = np.unique(cell, return_index=True)
        ix = sel[first]
        if ix.size:
            path = f'{base}/outcrops/honeycomb'
            U.proto_ref(st, path, hero_file('honeycomb'))
            rng = np.random.default_rng(1977 + 316)
            s = rng.uniform(0.85, 1.25, ix.size)
            q = U.quat_yaw(rng.uniform(0, 2 * np.pi, ix.size))
            P = np.stack([R['x'][ix], R['base'][ix] - 0.15 * s, -R['z'][ix]], -1)
            U.instancer(st, f'{base}/outcrops', [path], np.zeros(ix.size, int), P, q, s, dict(size=12.0 * s))
            counts['outcrops'] = int(ix.size)
    return counts


def write_region(protos, R, PLN, sites, out):
    R0 = R
    R, B = take_boulders(R)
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
    vaporator_proto(st, p1, 'gx8')
    U.instancer(st, f'{base}/vaporator', [p1], np.zeros(len(v), int), np.array([[q['x'], q['ground'], -q['z']] for q in v]),
                U.quat_yaw(np.zeros(len(v))), np.ones(len(v)), dict(heightM=[q['heightM'] for q in v], standin=np.full(len(v), 1.0 - float(bool(model_file('gx8'))))))
    counts.update(write_scatter(st, base, B, R0))
    root.GetPrim().SetCustomDataByKey('tat', dict(counts=counts, rule=json.load(open(os.path.join(ROOT, 'placement/work/region/rocks/region.json')))['rule']))
    U.publish(st, tmp, out)
    return counts


def main(protos_dir, rocks_dir, sites_dir, out_dir):
    protos = json.load(open(os.path.join(protos_dir, 'protos.json')))['protos']
    R = dict(np.load(os.path.join(rocks_dir, 'rocks.npz')))
    PLN = dict(np.load(os.path.join(rocks_dir, 'plants.npz')))
    sites = json.load(open(os.path.join(sites_dir, 'sites.json')))
    nv, pit = write_homestead(sites, os.path.join(out_dir, 'homestead.usd'))
    c = write_region(protos, R, PLN, sites, os.path.join(out_dir, 'region.usd'))
    print(json.dumps(dict(homesteadVaporators=nv, pit=pit, **c)))


if __name__ == '__main__':
    main(*sys.argv[1:5])
