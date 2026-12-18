"""Loose stones set again on a land, by cause, from the scanned limestone set: a stand-in for
placement while it has no worker (the coordinator, 17 December 16:55: "tat-scene owns re-seating
on v2/v3, use the scanned set").

    hython stones.py --place mouth-v2 --out <stage folder>/stones_reseat.usdc

Where: clusters, never a grid. Cluster centres fall by cause from the land's masks: thickest on
talus under the walls, then in the wash where deposit and flow meet, thin on gravel, none on rock
faces or slopes over 40 degrees. Each centre gets a cluster of stones around it, wider on talus.
Size: a power law (more small than large), 0.12 to 2.5 m along the longest axis, larger on talus.
Which scan, turn and tilt: from a hash of the stone's place, so a stone stays the same when the
window changes. Height: on the drawn ground (the close patch where it reaches, the land beyond),
sunk by the scan's own sink and a little more for the big ones. The full scan within 30 m of a low
camera, the light one beyond. The five scans are namaqualand_boulder_02 to 06 (limestone, Poly Haven
CC0, models/<name>/meta.json for their axes and sink).
"""
import argparse
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

SCANS = [f'namaqualand_boulder_0{k}-limestone' for k in (2, 3, 4, 5, 6)]
WINDOW = (4900.0, 5700.0, 1250.0, 2050.0)      # east0, east1, north0, north1: the mouth and every low camera (ours)
NEAR_M = 30.0
SIZE = (0.12, 2.5)
ALPHA = 1.6           # the power law's slope (ours; talus block sizes run about 1.5 to 2)
MAX_STONES = 90000


def hash01(e, n, k):
    """0..1 from a place and a salt, the same on every run and every window."""
    x = np.sin(e * 12.9898 + n * 78.233 + k * 37.719) * 43758.5453
    return x - np.floor(x)


def centres(masks, x0, z0, cell, window, rng):
    e0, e1, n0, n1 = window
    H = masks['height']
    k = H.shape[0] - 1
    j0, j1 = int((e0 - x0) / cell), int((e1 - x0) / cell)
    i0, i1 = int((z0 + k * cell - n1) / cell), int((z0 + k * cell - n0) / cell)
    sl = (slice(i0, i1), slice(j0, j1))
    gy, gx = np.gradient(H[sl].astype(np.float64), cell)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    g = lambda name: np.clip(np.nan_to_num(masks[name][sl].astype(np.float64)) if name in masks else 0.0, 0, 1)
    flow = masks['flow'][sl].astype(np.float64) if 'flow' in masks else np.zeros_like(slope)
    flow = np.clip((flow - np.percentile(flow, 50)) / max(np.ptp(flow), 1e-6), 0, 1)
    d = 0.00025 + 0.006 * g('talus') + 0.003 * flow * (0.4 + g('deposit')) + 0.0008 * g('gravel')
    d[(g('rock') > 0.5) | (slope > 40)] = 0
    count = rng.poisson(d)
    ii, jj = np.nonzero(count)
    reps = count[ii, jj]
    ii, jj = np.repeat(ii, reps), np.repeat(jj, reps)
    e = x0 + (j0 + jj + rng.random(len(jj))) * cell
    n = z0 + k * cell - (i0 + ii + rng.random(len(ii))) * cell
    talus = g('talus')[ii, jj]
    return e, n, talus


def main(argv=None):
    from pxr import Gf, Sdf, Usd, UsdGeom, Vt
    import assemble
    import carry
    ap = argparse.ArgumentParser()
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master')
    ap.add_argument('--place', default='mouth-v2')
    ap.add_argument('--out', required=True)
    ap.add_argument('--seed', type=int, default=1217)
    a = ap.parse_args(argv)
    m = a.master
    land = os.path.join(m, 'land', a.place)
    hj = json.load(open(os.path.join(land, 'heights.json')))['tiles'][0]
    masks = {'height': np.load(os.path.join(land, hj['file']), mmap_mode='r')}
    for name in ('talus', 'flow', 'deposit', 'gravel', 'rock'):
        p = os.path.join(land, f'{name}.npy')
        if os.path.exists(p):
            masks[name] = np.load(p, mmap_mode='r')
    cell = hj['size'] / (hj['samples'] - 1)
    rng = np.random.default_rng(a.seed)
    ce, cn, ct = centres(masks, hj['x0'], hj['z0'], cell, WINDOW, rng)
    # clusters: 4 to 30 stones, spread 1.5 m in the wash, up to 6 m on talus
    kids = 4 + (hash01(ce, cn, 1) ** 2 * 26).astype(int)
    e = np.repeat(ce, kids)
    n = np.repeat(cn, kids)
    t = np.repeat(ct, kids)
    spread = 1.5 + 4.5 * t
    ang = rng.random(len(e)) * 2 * np.pi
    r = spread * np.sqrt(-2 * np.log(np.maximum(rng.random(len(e)), 1e-9))) * 0.6
    e = e + r * np.cos(ang)
    n = n + r * np.sin(ang)
    if len(e) > MAX_STONES:
        keep = np.argsort(hash01(e, n, 2))[:MAX_STONES]
        e, n, t = e[keep], n[keep], t[keep]
    u = np.maximum(hash01(e, n, 3), 1e-6)
    size = np.clip(SIZE[0] * u ** (-1 / ALPHA) * (1 + 0.8 * t), SIZE[0], SIZE[1])
    ground = carry.Ground(m, a.place, assemble.patch_dir(a.place))
    y0 = ground(e, n)
    ok = np.isfinite(y0)
    e, n, t, size, y0 = e[ok], n[ok], t[ok], size[ok], y0[ok]
    which = (hash01(e, n, 4) * len(SCANS)).astype(int) % len(SCANS)
    yaw = hash01(e, n, 5) * 360.0
    tilt = (hash01(e, n, 6) - 0.5) * 16.0
    recipe = json.load(open(os.path.join(HERE, '..', 'recipes', 'tatooine', 'stage.json')))
    eyes = np.array([s['eye'][:2] for k, s in recipe['shots'].items() if s['eye'][2] < 5])
    near = np.min(np.hypot(e[:, None] - eyes[None, :, 0], n[:, None] - eyes[None, :, 1]), axis=1) < NEAR_M

    out_dir = os.path.dirname(os.path.abspath(a.out))
    os.makedirs(out_dir, exist_ok=True)
    lay = Sdf.Layer.CreateAnonymous('stones.usdc')
    st = Usd.Stage.Open(lay)
    st.SetDefaultPrim(st.DefinePrim('/World', 'Xform'))
    UsdGeom.SetStageUpAxis(st, 'Y')
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.DefinePrim('/World/Placed', 'Xform')
    st.DefinePrim('/World/Placed/reseat', 'Xform').SetCustomDataByKey(
        'tat', {'what': 'loose stones set again on this land by tat-scene (stones.py): a STAND-IN for placement',
                'scans': ','.join(SCANS)})
    report = {}
    for k, scan in enumerate(SCANS):
        meta = json.load(open(os.path.join(m, 'models', scan, 'meta.json')))
        sel = which == k
        if not sel.any():
            continue
        path = f'/World/Placed/reseat/{scan.replace("-", "_")}'
        pi = UsdGeom.PointInstancer.Define(st, path)
        protos = []
        for kind in ('full', 'light'):
            pp = st.DefinePrim(f'{path}/proto/{kind}', 'Xform')
            f = os.path.join(m, 'models', scan, meta[kind]['file'])
            pp.GetReferences().AddReference(os.path.relpath(f, out_dir).replace('\\', '/'))
            protos.append(pp.GetPath())
        pi.CreatePrototypesRel().SetTargets(protos)
        s = size[sel] / meta['axes']['a']
        y = y0[sel] - meta['sink'] * s - 0.08 * size[sel] * hash01(e[sel], n[sel], 7)
        pos = np.stack([e[sel], y, -n[sel]], 1).astype(np.float32)
        pi.CreatePositionsAttr(Vt.Vec3fArray.FromNumpy(pos))
        pi.CreateScalesAttr(Vt.Vec3fArray.FromNumpy(np.repeat(s[:, None], 3, 1).astype(np.float32)))
        qs = []
        for yw, tl, tl2 in zip(yaw[sel], tilt[sel], (hash01(e[sel], n[sel], 8) - 0.5) * 16.0):
            q = (Gf.Rotation(Gf.Vec3d(0, 1, 0), float(yw)) * Gf.Rotation(Gf.Vec3d(1, 0, 0), float(tl))
                 * Gf.Rotation(Gf.Vec3d(0, 0, 1), float(tl2))).GetQuat()
            qs.append(Gf.Quath(q.GetReal(), Gf.Vec3h(q.GetImaginary())))
        pi.CreateOrientationsAttr(Vt.QuathArray(qs))
        pi.CreateProtoIndicesAttr(Vt.IntArray.FromNumpy(np.where(near[sel], 0, 1).astype(np.int32)))
        report[scan] = dict(stones=int(sel.sum()), full=int(near[sel].sum()),
                            sizeM=[round(float(np.percentile(size[sel], q)), 2) for q in (5, 50, 95, 100)])
        print(scan, report[scan], flush=True)
    st.GetRootLayer().customLayerData = {'tat': {'report': json.dumps(report), 'window': json.dumps(WINDOW), 'place': a.place}}
    st.GetRootLayer().Export(a.out + '.new.usdc')
    os.replace(a.out + '.new.usdc', a.out)
    with open(os.path.splitext(a.out)[0] + '.json', 'w') as f:
        json.dump(dict(place=a.place, window=WINDOW, sizeM=SIZE, alpha=ALPHA, scans=SCANS, report=report,
                       stones=int(sum(r['stones'] for r in report.values()))), f, indent=1)
    print(a.out, sum(r['stones'] for r in report.values()))


if __name__ == '__main__':
    main()
