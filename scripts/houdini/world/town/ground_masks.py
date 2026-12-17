"""Where each scan of the street ground lies, from causes (notes/next-surfaces.md: "Where which one
lies comes from weathering/traces/ (paths, trampled places) and from the distance to the walls. Not
from noise").

    python -I ground_masks.py OUT_DIR        (numpy, scipy, OpenEXR: the houdini-terrain venv)

Writes OUT_DIR/masks.exr, RGBA half floats over the recipe's ground box at 5 cm, rows north first:
  R  trodden   the weathering traces' paths, prints and sweeps (hard trodden ground: sand_01,
               baseball_playground); 0 outside the traces' box, where the street centre line stands in
  G  wall      loose sand banked at the walls: 1 at a wall, gone 2.8 m out (park_sand)
  B  hollow    low ground the wind leaves crusted: the stand-in ground below its own 6 m mean (dry_ground_01)
  A  stony     ground nobody walks and the wind scours: away from paths and walls (sandy_gravel_02)
and OUT_DIR/masks.json (box, cell, rows, what each channel is).
"""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
MASTER = r'C:/Users/tilak/tatooine-master'
TRACES = f'{MASTER}/weathering/traces/street'
CELL = 0.05


def read_traces():
    import Imath
    import OpenEXR
    ver = json.load(open(f'{TRACES}/current.json'))['version']
    meta = json.load(open(f'{TRACES}/{ver}/meta.json'))
    f = OpenEXR.InputFile(f'{TRACES}/{ver}/masks.exr')
    dw = f.header()['dataWindow']
    w, h = dw.max.x + 1, dw.max.y + 1
    pt = Imath.PixelType(Imath.PixelType.FLOAT)
    ch = {}
    for name in ('path', 'prints', 'sweep', 'turned', 'drift'):
        ch[name] = np.frombuffer(f.channel(name, pt), np.float32).reshape(h, w)
    return meta, ver, ch


def raster_polys(polys, X, Z):
    """1 inside any polygon (plan frame), by even-odd crossings per row."""
    out = np.zeros(X.shape, bool)
    zs = Z[:, 0]
    xs = X[0]
    for poly in polys:
        p = np.asarray(poly, float)
        zmin, zmax = p[:, 1].min(), p[:, 1].max()
        rows = np.nonzero((zs >= zmin) & (zs <= zmax))[0]
        if len(rows) == 0:
            continue
        q = np.roll(p, -1, 0)
        for r in rows:
            z = zs[r]
            m = (p[:, 1] <= z) != (q[:, 1] <= z)
            if not m.any():
                continue
            xc = np.sort(p[m, 0] + (z - p[m, 1]) * (q[m, 0] - p[m, 0]) / (q[m, 1] - p[m, 1]))
            for a, b in zip(xc[0::2], xc[1::2]):
                out[r, (xs >= a) & (xs <= b)] = True
    return out


def main():
    from scipy import ndimage
    import ground
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    rec = json.load(open(os.path.join(HERE, '..', 'recipes', 'tatooine', 'town.json'), encoding='utf-8'))
    plan = json.load(open(f'{MASTER}/town/plan.json', encoding='utf-8'))
    x0, z0, x1, z1 = rec['ground']['box']
    nx, nz = int(round((x1 - x0) / CELL)), int(round((z1 - z0) / CELL))
    xs = x0 + (np.arange(nx) + 0.5) * CELL
    zs = z1 - (np.arange(nz) + 0.5) * CELL                 # rows north first
    X, Z = np.meshgrid(xs, zs)

    # walls: every house footprint near the box, and the landmarks' clear boxes shrunk by their 1 m
    polys = [h['footprint'] for h in plan['houses'] if h.get('district') == 'first']
    for m in rec['landmarks']:
        if m.get('clear'):
            a, b, c, d = m['clear']
            polys.append([(a + 1, b + 1), (c - 1, b + 1), (c - 1, d - 1), (a + 1, d - 1)])
    inside = raster_polys(polys, X, Z)
    dist = ndimage.distance_transform_edt(~inside) * CELL
    wall = np.clip(1.0 - dist / 2.8, 0.0, 1.0) ** 1.4
    wall[inside] = 1.0

    # trodden: the traces where they reach, a wide worn lane along the streets elsewhere
    meta, ver, ch = read_traces()
    far = meta['far']
    trod = np.zeros_like(X, np.float32)
    ti = np.clip(((far['z0'] + far['sizeZ'] - Z) / far['cell']).astype(int), 0, far['samplesZ'] - 1)
    tj = np.clip(((X - far['x0']) / far['cell']).astype(int), 0, far['samplesX'] - 1)
    within = (X >= far['x0']) & (X <= far['x0'] + far['sizeX']) & (Z >= far['z0']) & (Z <= far['z0'] + far['sizeZ'])
    tr = np.maximum.reduce([ch['path'], ch['prints'] * 0.8, ch['sweep'], ch['turned'] * 0.6])
    tr = ndimage.gaussian_filter(tr[::5, ::5], 1.5)      # 5 cm, a soft edge of about 10 cm
    ti5, tj5 = np.clip(ti // 5, 0, tr.shape[0] - 1), np.clip(tj // 5, 0, tr.shape[1] - 1)
    trod[within] = tr[ti5[within], tj5[within]]
    street = np.zeros_like(trod)
    for s in plan.get('streets', []):
        line = np.asarray(s['line'], float)
        half = s.get('width', 6.0) * 0.5
        if line[:, 0].max() < x0 - 10 or line[:, 0].min() > x1 + 10 or line[:, 1].max() < z0 - 10 or line[:, 1].min() > z1 + 10:
            continue
        lane = np.zeros(X.shape, bool)
        for (ax, az), (bx, bz) in zip(line[:-1], line[1:]):
            vx, vz = bx - ax, bz - az
            L2 = max(vx * vx + vz * vz, 1e-6)
            t = np.clip(((X - ax) * vx + (Z - az) * vz) / L2, 0, 1)
            d = np.hypot(X - ax - t * vx, Z - az - t * vz)
            lane |= d < half * 0.55
        street = np.maximum(street, lane.astype(np.float32))
    street = ndimage.gaussian_filter(street, 12)          # 60 cm: a worn lane has no edge
    trod = np.where(within, np.maximum(trod, street * 0.35), street * 0.8)
    trod = np.clip(trod * (1 - wall * 0.7), 0, 1)

    # hollows: the ground below its own mean over 6 m
    g = ground.Ground(plan)
    H = g.height(X[::4, ::4], Z[::4, ::4])
    low = ndimage.uniform_filter(H, int(6 / (CELL * 4))) - H
    low = ndimage.zoom(low, 4, order=1)[:nz, :nx]
    hollow = np.clip(low / 0.025, 0, 1) * (1 - trod) * (1 - wall)

    stony = np.clip(1 - trod * 1.6 - wall * 1.4 - hollow, 0, 1)
    rgba = np.stack([trod, wall, hollow, stony], -1).astype(np.float16)

    import Imath
    import OpenEXR
    hdr = OpenEXR.Header(nx, nz)
    hdr['channels'] = {c: Imath.Channel(Imath.PixelType(Imath.PixelType.HALF)) for c in 'RGBA'}
    hdr['compression'] = Imath.Compression(Imath.Compression.ZIP_COMPRESSION)
    f = OpenEXR.OutputFile(os.path.join(out, 'masks.exr'), hdr)
    f.writePixels({c: rgba[..., i].tobytes() for i, c in enumerate('RGBA')})
    f.close()
    cover = {k: round(float(v.mean()), 3) for k, v in (('trodden', trod), ('wall', wall), ('hollow', hollow), ('stony', stony))}
    json.dump(dict(box=[x0, z0, x1, z1], cell=CELL, size=[nx, nz], rows='north first', frame='plan (x east, z north)',
                   channels=dict(R='trodden', G='wall', B='hollow', A='stony'), traces=f'{TRACES}/{ver}', cover=cover),
              open(os.path.join(out, 'masks.json'), 'w'), indent=1)
    print('masks', nx, nz, cover)


if __name__ == '__main__':
    main()
