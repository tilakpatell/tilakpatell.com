"""The town's ground, all of it, from causes: the street ground's four scans laid over the whole town, not only the
first street (the owner, 18 Dec: "Mos Eisley texture?"; the ground read as one plain sand).

    python -I town_masks.py masks OUT_DIR     numpy, scipy, OpenEXR (the houdini-terrain venv)
    python town_masks.py usd                  pxr: a new town/ground/street version, its town ring on these masks

masks writes OUT_DIR/town_masks.exr (RGBA half, rows north first, 0.5 m) over the street ground's town ring
(plan x -1200..800, north -800..1200) and town_masks.json. The channels mean what ground_masks.py's do, so the
street ground's own material (street_ground: sand_01 and baseball_playground trodden, park_sand at the walls,
dry_ground_01 crusted, sandy gravel stony) lays them:
  R  trodden  the plan's streets at their widths, hardest down the middle, with two wheel ruts a side at 0.9 and
              2.6 m from the centre line; the squares; an apron before every door
  G  wall     loose sand banked at the walls, 1 at a wall and gone over 1.5 m, drifted 3x further on the windward
              side (make_houses' WIND_FROM, 290 deg) with a thin tail in the lee; swept off the trodden ground
  B  hollow   crust where water is spilled and dries: before doors and round the water tanks (hero 'tanks')
  A  stony    ground nobody walks and the wind scours: away from streets and walls, and the open desert past the town
usd copies the street ground's current version, adds a 'town_ground' material (street_ground with these masks, read
through the ring's own 'uvm', which is plan x + 72, north + 40) and binds the ring to it.
"""
import json
import math
import os
import re
import shutil
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
MASTER = os.environ.get('TATOOINE_MASTER', 'C:/Users/tilak/tatooine-master')
M = os.path.join(MASTER, 'town')
BOX = (-1200.0, -800.0, 800.0, 1200.0)       # x0, n0, x1, n1: the street ground's town ring
CELL = 0.5
WIND_FROM = 290.0
RUTS = (0.9, 2.6)
UVM_OFFSET = (72.0, 40.0)                    # uvm = (x + 72, north + 40) on every street ground mesh


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def to_px(x, n):
    x0, n0, x1, n1 = BOX
    return (n1 - np.asarray(n)) / CELL, (np.asarray(x) - x0) / CELL     # row, column


def draw_line(img, a, b, value):
    """Marks the pixels of the segment a-b (plan x, n) in img with value."""
    r0, c0 = to_px(*a)
    r1, c1 = to_px(*b)
    k = int(max(abs(r1 - r0), abs(c1 - c0)) * 2) + 2
    r = np.clip(np.round(np.linspace(r0, r1, k)).astype(int), 0, img.shape[0] - 1)
    c = np.clip(np.round(np.linspace(c0, c1, k)).astype(int), 0, img.shape[1] - 1)
    img[r, c] = value


def fill_poly(shape, poly):
    """Boolean raster of a polygon (plan x, n), even-odd, over its own bounds."""
    out = np.zeros(shape, bool)
    p = np.array([to_px(x, n) for x, n in poly])
    r0, r1 = int(max(np.floor(p[:, 0].min()), 0)), int(min(np.ceil(p[:, 0].max()) + 1, shape[0]))
    c0, c1 = int(max(np.floor(p[:, 1].min()), 0)), int(min(np.ceil(p[:, 1].max()) + 1, shape[1]))
    if r0 >= r1 or c0 >= c1:
        return out
    R, C = np.mgrid[r0:r1, c0:c1] + 0.5
    ins = np.zeros(R.shape, bool)
    j = len(p) - 1
    for i in range(len(p)):
        (ri, ci), (rj, cj) = p[i], p[j]
        ins ^= ((ri > R) != (rj > R)) & (C < (cj - ci) * (R - ri) / (rj - ri + 1e-12) + ci)
        j = i
    out[r0:r1, c0:c1] = ins
    return out


def doors(plan):
    """[(x, n, outward x, outward n)] before every door of the plan."""
    out = []
    for h in plan['houses']:
        fp = h.get('footprint')
        if not fp:
            continue
        cx, cn = np.mean(fp, 0)
        for d in h.get('doors', []):
            a, b = np.array(fp[d['edge'] % len(fp)], float), np.array(fp[(d['edge'] + 1) % len(fp)], float)
            e = b - a
            L = np.linalg.norm(e)
            if L < 1e-6:
                continue
            u = e / L
            c = a + u * min(d['at'] + d.get('width', 1.0) / 2, L)
            nrm = np.array([u[1], -u[0]])
            if np.dot(nrm, c - (cx, cn)) < 0:
                nrm = -nrm
            out.append((c[0], c[1], nrm[0], nrm[1]))
    return out


def tanks():
    """The hero water tanks' places (plan x, n) from town/hero.usda."""
    txt = open(os.path.join(M, 'hero.usda'), encoding='utf-8').read()
    return [(float(x), float(n)) for x, n, k in
            re.findall(r'string at = "\[([-\d.e]+), ([-\d.e]+)\]"[^}]*?string kind = "(\w+)"', txt) if k == 'tanks']


def do_masks(out):
    from scipy import ndimage
    import ground
    plan = json.load(open(os.path.join(M, 'plan.json'), encoding='utf-8'))
    x0, n0, x1, n1 = BOX
    nx, nr = int(round((x1 - x0) / CELL)), int(round((n1 - n0) / CELL))
    xs = x0 + (np.arange(nx) + 0.5) * CELL
    ns = n1 - (np.arange(nr) + 0.5) * CELL
    X, N = np.meshgrid(xs, ns)
    shape = X.shape
    # streets: the distance to the nearest centre line, and that street's width
    line = np.zeros(shape, np.float32)
    for s in plan['streets']:
        pts = s['line']
        for a, b in zip(pts[:-1], pts[1:]):
            draw_line(line, a, b, float(s.get('width', 6)))
    d_s, idx = ndimage.distance_transform_edt(line == 0, return_indices=True)
    d_s = d_s * CELL
    w = line[idx[0], idx[1]]
    core = 1 - smooth(0.2 * w, 0.55 * w, d_s)
    rut = sum(np.exp(-((d_s - r) / 0.3) ** 2) for r in RUTS) * (d_s < 0.5 * w)
    trod = np.clip(0.65 * core + 0.45 * rut, 0, 1)
    for sq in plan.get('squares', []):
        if sq.get('outline'):
            trod = np.maximum(trod, 0.7 * fill_poly(shape, sq['outline']))
    # houses: footprints, the distance to the nearest wall and the side it faces
    house = np.zeros(shape, bool)
    for h in plan['houses']:
        if h.get('footprint'):
            house |= fill_poly(shape, h['footprint'])
    d_h, hi = ndimage.distance_transform_edt(~house, return_indices=True)
    d_h = d_h * CELL
    dx = (np.arange(nx)[None, :] - hi[1]) * CELL            # from the wall towards the point, x east
    dn = -(np.arange(nr)[:, None] - hi[0]) * CELL           # north
    L = np.maximum(np.hypot(dx, dn), 1e-6)
    wx, wn = math.sin(math.radians(WIND_FROM)), math.cos(math.radians(WIND_FROM))
    face = (dx * wx + dn * wn) / L                          # 1: the point lies on the windward side of its wall
    bank = np.exp(-d_h / 1.5) * (0.45 + 0.55 * np.clip(face, 0, 1)) + 0.35 * np.exp(-d_h / 4.5) * np.clip(face, 0, 1)
    tail = 0.25 * np.exp(-d_h / 6.0) * np.clip(-face, 0, 1)
    jag = 0.75 + 0.25 * ground.value_noise(X, N, 3.0, 71)
    wall = np.clip((bank + tail) * jag, 0, 1) * (1 - 0.75 * trod)
    # doors: an apron trodden, a patch of crust where water is thrown out
    door = np.zeros(shape, bool)
    for x, n, ox, on in doors(plan):
        r, c = to_px(x + ox * 1.2, n + on * 1.2)
        if 0 <= r < nr and 0 <= c < nx:
            door[int(r), int(c)] = True
    d_d = ndimage.distance_transform_edt(~door) * CELL
    trod = np.maximum(trod, 0.8 * np.exp(-(d_d / 2.2) ** 2))
    crust = 0.85 * np.exp(-(d_d / 1.4) ** 2) * (0.6 + 0.4 * ground.value_noise(X, N, 1.1, 72))
    tk = np.zeros(shape, bool)
    for x, n in tanks():
        r, c = to_px(x, n)
        if 0 <= r < nr and 0 <= c < nx:
            tk[int(r), int(c)] = True
    if tk.any():
        d_t = ndimage.distance_transform_edt(~tk) * CELL
        crust = np.maximum(crust, 0.9 * np.exp(-(d_t / 3.0) ** 2) * (0.5 + 0.5 * ground.value_noise(X, N, 1.7, 73)))
    hollow = np.clip(crust, 0, 1) * (1 - house)
    # stony: away from streets and walls, and the desert past the town
    open_ = smooth(6.0, 25.0, d_h) * (1 - trod) * (1 - wall)
    stony = np.clip(open_ * (0.55 + 0.45 * ground.value_noise(X, N, 9.0, 74)), 0, 1)
    rgba = np.stack([trod, wall, hollow, stony], -1).astype(np.float16)
    os.makedirs(out, exist_ok=True)
    import Imath
    import OpenEXR
    hdr = OpenEXR.Header(nx, nr)
    hdr['channels'] = {c: Imath.Channel(Imath.PixelType(Imath.PixelType.HALF)) for c in 'RGBA'}
    hdr['compression'] = Imath.Compression(Imath.Compression.ZIP_COMPRESSION)
    f = OpenEXR.OutputFile(os.path.join(out, 'town_masks.exr'), hdr)
    f.writePixels({c: np.ascontiguousarray(rgba[..., i]).tobytes() for i, c in enumerate('RGBA')})
    f.close()
    town = house | (d_h < 60)
    cover = {k: round(float(v[town].mean()), 3) for k, v in dict(trodden=trod, wall=wall, hollow=hollow, stony=stony).items()}
    json.dump(dict(box=list(BOX), cell=CELL, size=[nx, nr], rows='north first', frame='plan (x east, z north)',
                   channels=dict(R='trodden', G='wall', B='hollow', A='stony'), ruts_m=list(RUTS), wind_from=WIND_FROM,
                   doors=int(door.sum()), tanks=int(tk.sum()), cover_in_town=cover, tool='town_masks.py masks'),
              open(os.path.join(out, 'town_masks.json'), 'w', encoding='utf-8'), indent=1)
    from PIL import Image
    prev = (np.stack([trod, wall, hollow], -1)[::8, ::8] * 255).astype(np.uint8)
    Image.fromarray(prev).save(os.path.join(out, 'town_masks_preview.png'))
    print(out, (nx, nr), 'doors', int(door.sum()), 'tanks', int(tk.sum()), 'cover in town', cover)


def do_usd():
    from pxr import Sdf, UsdShade, Usd
    gdir = os.path.join(M, 'ground', 'street')
    cur = json.load(open(os.path.join(gdir, 'current.json'), encoding='utf-8'))['version']
    masks = os.path.join(gdir, 'town_masks', 'town_masks.exr')
    if not os.path.exists(masks):
        sys.exit(f'run masks first: {masks}')
    new = f'v{int(cur[1:]) + 1:03d}'
    os.makedirs(os.path.join(gdir, new), exist_ok=True)
    for f in os.listdir(os.path.join(gdir, cur)):
        if f not in ('ground.usdc', 'meta.json'):
            shutil.copy2(os.path.join(gdir, cur, f), os.path.join(gdir, new, f))
    for f in ('town_masks.exr', 'town_masks.json', 'town_masks_preview.png'):
        shutil.copy2(os.path.join(gdir, 'town_masks', f), os.path.join(gdir, new, f))
    lay = Sdf.Layer.FindOrOpen(os.path.join(gdir, cur, 'ground.usdc'))
    Sdf.CopySpec(lay, Sdf.Path('/World/Looks/street_ground'), lay, Sdf.Path('/World/Looks/town_ground'))
    mat = lay.GetPrimAtPath('/World/Looks/town_ground')
    x0, n0, x1, n1 = BOX
    done = 0
    for sh in mat.nameChildren:
        f = sh.attributes.get('inputs:file')
        if f is None or f.default is None or 'masks' not in f.default.path:
            continue
        f.default = Sdf.AssetPath(f'./town_masks.exr')
        tc = sh.attributes['inputs:texcoord']
        src = (list(tc.connectionPathList.explicitItems) or list(tc.connectionPathList.prependedItems))[0]
        mul = lay.GetPrimAtPath(src.GetPrimPath())
        mul.attributes['inputs:in2'].default = (1.0 / (x1 - x0), 1.0 / (n1 - n0))
        add = Sdf.PrimSpec(mat, 'tat_town_uv', Sdf.SpecifierDef, 'Shader')
        Sdf.AttributeSpec(add, 'info:id', Sdf.ValueTypeNames.Token, Sdf.VariabilityUniform).default = 'ND_add_vector2'
        a1 = Sdf.AttributeSpec(add, 'inputs:in1', Sdf.ValueTypeNames.Float2)
        a1.connectionPathList.explicitItems = [src]
        Sdf.AttributeSpec(add, 'inputs:in2', Sdf.ValueTypeNames.Float2).default = \
            ((-UVM_OFFSET[0] - x0) / (x1 - x0), (-UVM_OFFSET[1] - n0) / (n1 - n0))
        Sdf.AttributeSpec(add, 'outputs:out', Sdf.ValueTypeNames.Float2)
        tc.connectionPathList.explicitItems = [add.path.AppendProperty('outputs:out')]
        done += 1
    if done != 1:
        sys.exit(f'town_ground: expected one masks image, found {done}')
    ring = lay.GetPrimAtPath('/World/Ground/town')
    ring.relationships['material:binding'].targetPathList.explicitItems = [Sdf.Path('/World/Looks/town_ground')]
    mat.documentation = 'street_ground over the whole town ring: town_masks.exr (town_masks.py), read through uvm'
    lay.Export(os.path.join(gdir, new, 'ground.usdc'))
    meta = json.load(open(os.path.join(gdir, cur, 'meta.json'), encoding='utf-8'))
    meta.update(version=new, town_ring=dict(material='town_ground', masks='town_masks.exr', box=list(BOX), cell=CELL,
                                            tool='town_masks.py'), made=__import__('datetime').datetime.now(
                                                __import__('datetime').timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'))
    json.dump(meta, open(os.path.join(gdir, new, 'meta.json'), 'w', encoding='utf-8'), indent=1)
    p = os.path.join(gdir, 'street_ground.usd')
    s = open(p, encoding='utf-8').read()
    open(p, 'w', encoding='utf-8', newline='\n').write(s.replace(f'{cur}', new))
    json.dump({'version': new}, open(os.path.join(gdir, 'current.json'), 'w', encoding='utf-8'))
    st = Usd.Stage.Open(os.path.join(gdir, new, 'ground.usdc'))
    b = UsdShade.MaterialBindingAPI(st.GetPrimAtPath('/World/Ground/town')).ComputeBoundMaterial()[0]
    print(f'street ground {new}: the town ring on town_ground ({b.GetPath() if b else None}); pointer moved from {cur}')


if __name__ == '__main__':
    step = sys.argv[1] if len(sys.argv) > 1 else ''
    if step == 'masks':
        do_masks(sys.argv[2] if len(sys.argv) > 2 else os.path.join(M, 'ground', 'street', 'town_masks'))
    elif step == 'usd':
        do_usd()
    else:
        sys.exit(__doc__)
