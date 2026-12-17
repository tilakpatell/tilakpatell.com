"""A shot's ground patch (ground.py's files) as a mesh and its material, for
any stage to sublayer.

    hython ground_usd.py ground walk wall          # surfaces/ground/<shot>/
    hython ground_usd.py DIR [DIR ...]             # a patch made with ground.py --out DIR

For each patch:
- the mesh: the land's grid, one vertex every MESH_CELL_M (0.25 m, a 161 x 161
  grid over 40 m), at /World/Ground/<shot>, each vertex the mean of the patch
  over its own cell, so the mesh holds the land's form and nothing finer;
  `st` runs 0..1 east and north so the maps lie on it exactly;
- data.exr (half float): R the rest of the patch's height, everything the
  0.25 m mesh does not hold (ripples, stones, joints, the land's own
  decimetres), G roughness, at the patch's 5 mm; the material displaces by R
  along the normal. The mesh states the three settings a displaced mesh
  carries: true displacement, dicing quality 1, and its bound
  (primvars:karma:object:displacebound);
- the material, /World/Looks/ground_<shot>: standard surface, the patch's
  albedo, IOR 1.55;
- the detail the 5 mm patch cannot hold, added back at the tiles' own
  texels: each surface's detail maps (surfaces/<name>/detail*/), read through
  its tile coordinate (the mesh's primvar tat_st_<i>, from st_<name>.npy,
  resampled to the vertices: the same mapping ground.py laid the tile by),
  weighted by the patch's which.png. Height adds to the displacement, linear
  albedo to the colour.

Why 0.25 m and not finer: Karma dices a displaced mesh again to about a
pixel. A 2 cm mesh (4 million quads) diced again filled the card's 32 GB
(17 Dec); at 0.25 m Karma makes the micropolygons itself and only where the
camera sees them.

Writes ground_<shot>.usdc and data.exr in the patch's folder (each beside,
then renamed over). The land's own mesh must leave out the window that
ground.json names, or the two grounds cross.
"""
import json
import os
import sys
import time

import numpy as np

SHARED = os.environ.get('TAT_SHARED', os.path.expanduser('~/tatooine-master'))
MESH_CELL_M = 0.25                                      # the land's grid near the cameras; never finer with displacement
ST_STEP = 4                                             # ground.py writes st_<name>.npy at every 4th sample


def cell_means(h, step):
    """Each vertex (every `step` samples) the mean of the patch over the
    square of side `step` centred on it: an integral image, so a 8001 x 8001
    patch takes seconds. At the edges the patch is mirrored about its edge
    value (odd reflection), which keeps a slope's trend, so an edge vertex
    sits on the patch's edge and meets the land there."""
    r = step // 2
    hp = np.pad(h, r, mode='reflect', reflect_type='odd')
    n = hp.shape[0]
    S = np.zeros((n + 1, n + 1), np.float64)
    np.cumsum(np.cumsum(hp, 0, dtype=np.float64), 1, out=S[1:, 1:])
    del hp
    v = np.arange(0, h.shape[0], step) + r
    lo, hi = v - r, v + r + 1
    A = S[hi][:, hi] - S[lo][:, hi] - S[hi][:, lo] + S[lo][:, lo]
    return (A / float((2 * r + 1) ** 2)).astype(np.float32)


def upsample(m, n, step):
    """Bilinear, corner-aligned, from the coarse grid back to n x n: what the
    mesh holds at every sample."""
    t = np.arange(n) / step
    i0 = np.minimum(t.astype(int), m.shape[0] - 2)
    f = (t - i0).astype(np.float32)
    rows = m[i0] * (1 - f)[:, None] + m[i0 + 1] * f[:, None]
    return rows[:, i0] * (1 - f)[None, :] + rows[:, i0 + 1] * f[None, :]


def resample(a, q):
    """a (k x k x c) bilinearly at fractional rows and columns q (both the same
    1-d positions): st is smooth (its warp bends over 6 to 25 m), so this is exact
    to far under a texel."""
    i0 = np.minimum(np.floor(q).astype(int), a.shape[0] - 2)
    f = (q - i0)[:, None, None]
    rows = a[i0] * (1 - f) + a[i0 + 1] * f
    f = f[:, 0, 0][None, :, None]
    return rows[:, i0] * (1 - f) + rows[:, i0 + 1] * f


def write_exr(path, px):
    import OpenImageIO as oiio
    spec = oiio.ImageSpec(px.shape[1], px.shape[0], px.shape[2], oiio.HALF)
    spec.attribute('compression', 'zip')
    buf = oiio.ImageBuf(spec)
    buf.set_pixels(oiio.ROI(), np.ascontiguousarray(px, np.float32))
    tmp = path[:-4] + '.tmp.exr'
    buf.write(tmp)
    os.replace(tmp, path)


def palette_gains(names):
    """Per surface, the recipe's palette over the tile's measured mean albedo (linear rgb)."""
    rec = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'surfaces.json'),
                         encoding='utf-8'))['rockColumn']['palette']
    out = {}
    for nm in names:
        m = tile_mean(os.path.join(SHARED, 'surfaces', nm, 'albedo.png'))
        out[nm] = [round(t / max(s, 1e-3), 4) for t, s in zip(rec[nm], m)]
    return out


def tile_mean(path):
    """The linear mean of an sRGB albedo map, measured from the map itself (a surface.json's
    meanAlbedo can be stale: desert_pavement's said 0.25, 0.131, 0.125 for a map of 0.40, 0.33, 0.25)."""
    import OpenImageIO as oiio
    small = oiio.ImageBufAlgo.resize(oiio.ImageBuf(path), roi=oiio.ROI(0, 512, 0, 512, 0, 1, 0, 3))
    px = small.get_pixels(oiio.FLOAT)
    lin = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)
    return [float(v) for v in lin.reshape(-1, 3).mean(0)]


def detail_dir(shared, L):
    """A surface's detail maps: the versioned folder ground.py wrote (detail-<stamp>/), else detail/."""
    return os.path.join(shared, L['detail'])


def make(shot, cell_m=MESH_CELL_M):
    """shot: a shot's name, or the folder of a patch made with ground.py --out."""
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt
    import OpenImageIO as oiio
    t0 = time.time()
    d = shot if os.path.isdir(shot) else os.path.join(SHARED, 'surfaces', 'ground', shot)
    info = json.load(open(os.path.join(d, 'ground.json'), encoding='utf-8'))
    shot = info['shot']
    h = np.load(os.path.join(d, 'height.npy')).astype(np.float32)
    n = h.shape[0]
    step = int(round(cell_m / info['cellM']))
    assert (n - 1) % step == 0, f'{n - 1} samples do not split into cells of {step}'
    m = cell_means(h, step)
    rest = h - upsample(m, n, step)
    del h
    rough = oiio.ImageBuf(os.path.join(d, 'rough.png')).get_pixels(oiio.FLOAT)[..., 0]
    write_exr(os.path.join(d, 'data.exr'), np.stack([rest, rough, np.zeros_like(rest)], -1))
    del rough
    layout = info.get('layout', [])
    rest_max = float(np.abs(rest).max())
    rest_p999 = float(np.percentile(np.abs(rest[::7, ::7]), 99.9))
    del rest
    bound = rest_max * 1.1 + 0.002 + max([L['detailHeightRangeM'] for L in layout], default=0.0)
    k = m.shape[0]
    cell = info['cellM'] * step
    print(f'{shot}: mesh {k} x {k} at {cell:.3f} m, the rest of the height within {rest_max * 100:.1f} cm '
          f'(99.9%: {rest_p999 * 100:.1f} cm), bound {bound * 100:.1f} cm ({time.time() - t0:.0f}s)', flush=True)

    e = info['eastM'] + np.arange(k) * cell
    no = info['northM'] + info['sizeM'] - np.arange(k) * cell          # row 0 north
    E, N = np.meshgrid(e, no)
    pts = np.stack([E, m, -N], -1).reshape(-1, 3).astype(np.float32)
    idx = np.arange(k * k).reshape(k, k)
    a, b, c, dd = idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]
    quads = np.stack([a, b, c, dd], -1).reshape(-1).astype(np.int32)     # counter-clockwise seen from above (y up)
    ii = np.arange(k) * step
    st_s = (ii + 0.5) / n
    S, T = np.meshgrid(st_s, 1 - st_s)                                    # t = 1 at the north edge
    st = np.stack([S, T], -1).reshape(-1, 2).astype(np.float32)

    out = os.path.join(d, f'ground_{shot}.usdc')
    tmp = os.path.join(d, f'_ground_{shot}.tmp.usdc')
    stage = Usd.Stage.CreateNew(tmp)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    UsdGeom.Xform.Define(stage, '/World')
    UsdGeom.Scope.Define(stage, '/World/Ground')
    mesh = UsdGeom.Mesh.Define(stage, f'/World/Ground/{shot}')
    mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(pts))
    mesh.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full((k - 1) ** 2, 4, np.int32)))
    mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(quads))
    mesh.CreateSubdivisionSchemeAttr('none')
    mesh.CreateExtentAttr([Gf.Vec3f(*map(float, pts.min(0))), Gf.Vec3f(*map(float, pts.max(0)))])
    pv = UsdGeom.PrimvarsAPI(mesh)
    pv.CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(st))
    q = np.arange(k) * step / ST_STEP                                     # the vertices in the st grid
    for i, L in enumerate(layout):
        sv = np.load(os.path.join(d, L['st'])).astype(np.float64)
        sv = resample(sv, q).reshape(-1, 2)
        pv.CreatePrimvar(f'tat_st_{i}', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(np.ascontiguousarray(sv, np.float32)))
    pv.CreatePrimvar('karma:object:truedisplace', Sdf.ValueTypeNames.Int, UsdGeom.Tokens.constant).Set(1)
    pv.CreatePrimvar('karma:object:dicingquality', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(1.0)
    pv.CreatePrimvar('karma:object:displacebound', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(bound)

    mat = UsdShade.Material.Define(stage, f'/World/Looks/ground_{shot}')
    base = mat.GetPath()

    def shader(nm, nid):
        s = UsdShade.Shader.Define(stage, base.AppendChild(nm))
        s.CreateIdAttr(nid)
        return s

    uv = shader('st', 'ND_geompropvalue_vector2')
    uv.CreateInput('geomprop', Sdf.ValueTypeNames.String).Set('st')

    def image(nm, path, raw):
        s = shader(nm, 'ND_image_color3')
        s.CreateInput('texcoord', Sdf.ValueTypeNames.Float2).ConnectToSource(uv.ConnectableAPI(), 'out')
        s.CreateInput('uaddressmode', Sdf.ValueTypeNames.String).Set('clamp')
        s.CreateInput('vaddressmode', Sdf.ValueTypeNames.String).Set('clamp')
        f = s.CreateInput('file', Sdf.ValueTypeNames.Asset)
        f.Set(Sdf.AssetPath(path.replace('\\', '/')))
        f.GetAttr().SetColorSpace('raw' if raw else 'srgb_texture')
        return s

    alb = image('albedo', os.path.join(d, 'albedo.png'), False)
    dat = image('data', os.path.join(d, 'data.exr'), True)
    dsep = shader('dsep', 'ND_separate3_color3')
    dsep.CreateInput('in', Sdf.ValueTypeNames.Color3f).ConnectToSource(dat.ConnectableAPI(), 'out')

    def node(nm, nid, **ins):
        s = shader(nm, nid)
        for key, (typ, v) in ins.items():
            inp = s.CreateInput(key, typ)
            if isinstance(v, tuple) and isinstance(v[0], UsdShade.Shader):
                inp.ConnectToSource(v[0].ConnectableAPI(), v[1])
            else:
                inp.Set(v)
        return s

    F, C, V = Sdf.ValueTypeNames.Float, Sdf.ValueTypeNames.Color3f, Sdf.ValueTypeNames.Float2
    height = (dsep, 'outr')
    colour = (alb, 'out')
    if layout:
        wh = image('which', os.path.join(d, 'which.png'), True)
        wsep = node('wsep', 'ND_separate3_color3', **{'in': (C, (wh, 'out'))})
        wsep_b = None
        if any(L['channel'] == 'A' for L in layout):
            whb = image('which_b', os.path.join(d, 'which_b.png'), True)
            wsep_b = node('wsep_b', 'ND_separate3_color3', **{'in': (C, (whb, 'out'))})

        def wchan(ch):
            return (wsep_b, 'outr') if ch == 'A' else (wsep, {'R': 'outr', 'G': 'outg', 'B': 'outb'}[ch])
        for i, L in enumerate(layout):
            det = detail_dir(SHARED, L)
            g = node(f'st_{i}', 'ND_geompropvalue_vector2', geomprop=(Sdf.ValueTypeNames.String, f'tat_st_{i}'))
            w = wchan(L['channel'])
            ih = node(f'dh_{i}', 'ND_image_float', texcoord=(V, (g, 'out')))
            f = ih.CreateInput('file', Sdf.ValueTypeNames.Asset)
            f.Set(Sdf.AssetPath(os.path.join(det, 'detail_h.png').replace('\\', '/')))
            f.GetAttr().SetColorSpace('raw')
            R = float(L['detailHeightRangeM'])
            mm = node(f'dhm_{i}', 'ND_multiply_float', in1=(F, (ih, 'out')), in2=(F, 2 * R))
            a_ = node(f'dha_{i}', 'ND_add_float', in1=(F, (mm, 'out')), in2=(F, -R))
            ww = node(f'dhw_{i}', 'ND_multiply_float', in1=(F, (a_, 'out')), in2=(F, w))
            height = (node(f'hsum_{i}', 'ND_add_float', in1=(F, height), in2=(F, (ww, 'out'))), 'out')
            ia = node(f'da_{i}', 'ND_image_color3', texcoord=(V, (g, 'out')))
            f = ia.CreateInput('file', Sdf.ValueTypeNames.Asset)
            f.Set(Sdf.AssetPath(os.path.join(det, 'detail_alb.png').replace('\\', '/')))
            f.GetAttr().SetColorSpace('raw')
            sub = node(f'das_{i}', 'ND_subtract_color3FA', in1=(C, (ia, 'out')), in2=(F, 0.5))
            hw = node(f'daw_{i}', 'ND_multiply_float', in1=(F, w), in2=(F, 0.5))
            mw = node(f'dam_{i}', 'ND_multiply_color3FA', in1=(C, (sub, 'out')), in2=(F, (hw, 'out')))
            colour = (node(f'csum_{i}', 'ND_add_color3', in1=(C, colour), in2=(C, (mw, 'out'))), 'out')
        # the palette: each surface's tile mean brought to Tatooine's (recipe rockColumn.palette), by its share here
        pal = palette_gains([L['name'] for L in layout])
        gsum = None
        for i, L in enumerate(layout):
            w = wchan(L['channel'])
            gi = node(f'pal_{i}', 'ND_multiply_color3FA', in1=(C, tuple(pal[L['name']])), in2=(F, w))
            gsum = (gi, 'out') if gsum is None else (node(f'pal_sum_{i}', 'ND_add_color3', in1=(C, gsum), in2=(C, (gi, 'out'))), 'out')
        colour = (node('cpal', 'ND_multiply_color3', in1=(C, colour), in2=(C, gsum)), 'out')
        info['palette'] = pal
        colour = (node('cclamp', 'ND_clamp_color3FA', **{'in': (C, colour), 'low': (F, 0.005), 'high': (F, 0.95)}), 'out')
    surf = shader('surface', 'ND_standard_surface_surfaceshader')
    surf.CreateInput('base', Sdf.ValueTypeNames.Float).Set(1.0)
    surf.CreateInput('base_color', Sdf.ValueTypeNames.Color3f).ConnectToSource(colour[0].ConnectableAPI(), colour[1])
    surf.CreateInput('specular', Sdf.ValueTypeNames.Float).Set(1.0)
    surf.CreateInput('specular_IOR', Sdf.ValueTypeNames.Float).Set(1.55)
    surf.CreateInput('specular_roughness', Sdf.ValueTypeNames.Float).ConnectToSource(dsep.ConnectableAPI(), 'outg')
    surf.CreateOutput('out', Sdf.ValueTypeNames.Token)
    disp = shader('displacement', 'ND_displacement_float')
    disp.CreateInput('displacement', Sdf.ValueTypeNames.Float).ConnectToSource(height[0].ConnectableAPI(), height[1])
    disp.CreateInput('scale', Sdf.ValueTypeNames.Float).Set(1.0)
    disp.CreateOutput('out', Sdf.ValueTypeNames.Token)
    mat.CreateSurfaceOutput('mtlx').ConnectToSource(surf.ConnectableAPI(), 'out')
    mat.CreateDisplacementOutput('mtlx').ConnectToSource(disp.ConnectableAPI(), 'out')
    UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mat)
    p = mesh.GetPrim()
    p.SetCustomDataByKey('tat:window', {'eastM': info['eastM'], 'northM': info['northM'], 'sizeM': info['sizeM']})
    p.SetCustomDataByKey('tat:what', 'the ground in front of the shot: the land plus its surfaces, 5 mm, as a 0.25 m mesh '
                                     'and true displacement; the land must leave this window out')
    stage.SetDefaultPrim(stage.GetPrimAtPath('/World'))
    stage.GetRootLayer().Save()
    del stage
    os.replace(tmp, out)
    info['usd'] = os.path.basename(out)
    info['meshCellM'] = cell
    info['restMaxM'] = round(rest_max, 4)
    info['displacementBoundM'] = round(bound, 4)
    js = os.path.join(d, 'ground.json')
    json.dump(info, open(js + '.tmp', 'w', encoding='utf-8'), indent=1)
    os.replace(js + '.tmp', js)
    print(f'  wrote {out} ({time.time() - t0:.0f}s)', flush=True)


if __name__ == '__main__':
    for s in sys.argv[1:]:
        make(s)
