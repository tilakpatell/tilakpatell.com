"""A shot's ground patch (ground.py's files) as a mesh and its material, for
any stage to sublayer.

    hython ground_usd.py ground walk wall

For each shot, from surfaces/ground/<shot>/:
- the mesh: the patch's height, smoothed and taken every 2 cm (a 2,001 x
  2,001 grid over 40 m), at /World/Ground/<shot>, with `st` running 0..1
  east and north so the maps lie on it exactly;
- data.exr: R the rest of the height (what the 2 cm mesh does not hold),
  G roughness, at 5 mm; the material displaces by R along the normal, and the
  mesh carries the displacement bound and dicing quality 1;
- the material, /World/Looks/ground_<shot>: standard surface, the patch's
  albedo, IOR 1.55;
- the detail the 5 mm patch cannot hold, added back at the tiles' own
  texels: each surface's detail maps (surfaces/<name>/detail/), read through
  its tile coordinate (the mesh's primvar tat_st_<i>, from st_<name>.npy:
  the same mapping ground.py laid the tile by), weighted by the patch's
  which.png. Height adds to the displacement, linear albedo to the colour.

Writes ground_<shot>.usdc in the same folder (beside, then renamed over). The
land's own mesh must leave out the window that ground.json names, or the two
grounds cross.
"""
import json
import os
import sys
import time

import numpy as np

SHARED = os.environ.get('TAT_SHARED', os.path.expanduser('~/tatooine-master'))
STEP = 4                                                # mesh every 4 samples: 2 cm at 5 mm


def smooth(h, s):
    """A separable [1 4 6 4 1] blur, s passes (enough to keep the 2 cm grid from aliasing)."""
    k = np.array([1, 4, 6, 4, 1], np.float32) / 16
    for _ in range(s):
        for ax in (0, 1):
            p = np.pad(h, [(2, 2) if a == ax else (0, 0) for a in (0, 1)], mode='edge')
            h = sum(k[i] * np.take(p, np.arange(i, i + h.shape[ax]), axis=ax) for i in range(5))
    return h


def upsample(m, n, step):
    """Bilinear, corner-aligned, from the coarse grid back to n x n."""
    t = np.arange(n) / step
    i0 = np.minimum(t.astype(int), m.shape[0] - 2)
    f = (t - i0).astype(np.float32)
    rows = m[i0] * (1 - f)[:, None] + m[i0 + 1] * f[:, None]
    return rows[:, i0] * (1 - f)[None, :] + rows[:, i0 + 1] * f[None, :]


def write_exr(path, px):
    import OpenImageIO as oiio
    spec = oiio.ImageSpec(px.shape[1], px.shape[0], px.shape[2], oiio.FLOAT)
    spec.attribute('compression', 'zip')
    buf = oiio.ImageBuf(spec)
    buf.set_pixels(oiio.ROI(), np.ascontiguousarray(px, np.float32))
    buf.write(path + '.tmp.exr')
    os.replace(path + '.tmp.exr', path)


def make(shot):
    """shot: a shot's name, or the folder of a patch made with ground.py --out."""
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt
    import OpenImageIO as oiio
    t0 = time.time()
    d = shot if os.path.isdir(shot) else os.path.join(SHARED, 'surfaces', 'ground', shot)
    info = json.load(open(os.path.join(d, 'ground.json'), encoding='utf-8'))
    shot = info['shot']
    h = np.load(os.path.join(d, 'height.npy')).astype(np.float32)
    n = h.shape[0]
    hs = smooth(h, 2)
    m = hs[::STEP, ::STEP]
    rest = h - upsample(m, n, STEP)
    rough = oiio.ImageBuf(os.path.join(d, 'rough.png')).get_pixels(oiio.FLOAT)[..., 0]
    write_exr(os.path.join(d, 'data.exr'), np.stack([rest, rough, np.zeros_like(rest)], -1))
    layout = info.get('layout', [])
    bound = float(np.abs(rest).max()) * 1.1 + 0.002 + max([L['detailHeightRangeM'] for L in layout], default=0.0)
    print(f'{shot}: mesh {m.shape[0]} x {m.shape[0]}, rest of the height within {bound * 100:.1f} cm ({time.time() - t0:.0f}s)', flush=True)

    k = m.shape[0]
    cell = info['cellM'] * STEP
    e = info['eastM'] + np.arange(k) * cell
    no = info['northM'] + info['sizeM'] - np.arange(k) * cell          # row 0 north
    E, N = np.meshgrid(e, no)
    pts = np.stack([E, m, -N], -1).reshape(-1, 3).astype(np.float32)
    idx = np.arange(k * k).reshape(k, k)
    a, b, c, dd = idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]
    quads = np.stack([a, b, c, dd], -1).reshape(-1).astype(np.int32)     # counter-clockwise seen from above (y up)
    ii = np.arange(k) * STEP
    st_s = (ii + 0.5) / n
    S, T = np.meshgrid(st_s, 1 - st_s)                                    # t = 1 at the north edge
    st = np.stack([S, T], -1).reshape(-1, 2).astype(np.float32)

    out = os.path.join(d, f'ground_{shot}.usdc')
    tmp = os.path.join(d, f'ground_{shot}.new.usdc')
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
    for i, L in enumerate(layout):
        sv = np.load(os.path.join(d, L['st'])).reshape(-1, 2)
        assert sv.shape[0] == k * k, (L['st'], sv.shape, k)
        pv.CreatePrimvar(f'tat_st_{i}', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(np.ascontiguousarray(sv, np.float32)))
    pv.CreatePrimvar('karma:object:displacementbound', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(bound)
    pv.CreatePrimvar('karma:object:dicingquality', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(1.0)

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
            if isinstance(v, tuple):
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
        for i, L in enumerate(layout):
            det = os.path.join(SHARED, L['detail'])
            g = node(f'st_{i}', 'ND_geompropvalue_vector2', geomprop=(Sdf.ValueTypeNames.String, f'tat_st_{i}'))
            w = (wsep, {'R': 'outr', 'G': 'outg', 'B': 'outb'}[L['channel']])
            ih = node(f'dh_{i}', 'ND_image_float', texcoord=(V, (g, 'out')))
            f = ih.CreateInput('file', Sdf.ValueTypeNames.Asset)
            f.Set(Sdf.AssetPath(os.path.join(det, 'detail_h.png').replace('\\', '/')))
            f.GetAttr().SetColorSpace('raw')
            R = float(L['detailHeightRangeM'])
            m = node(f'dhm_{i}', 'ND_multiply_float', in1=(F, (ih, 'out')), in2=(F, 2 * R))
            a_ = node(f'dha_{i}', 'ND_add_float', in1=(F, (m, 'out')), in2=(F, -R))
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
    p.SetCustomDataByKey('tat:what', 'the ground in front of the shot: the land plus its surfaces, 5 mm; the land must leave this window out')
    stage.SetDefaultPrim(stage.GetPrimAtPath('/World'))
    stage.GetRootLayer().Save()
    del stage
    os.replace(tmp, out)
    info['usd'] = os.path.basename(out)
    info['meshCellM'] = cell
    info['displacementBoundM'] = round(bound, 4)
    json.dump(info, open(os.path.join(d, 'ground.json'), 'w', encoding='utf-8'), indent=1)
    print(f'  wrote {out} ({time.time() - t0:.0f}s)', flush=True)


if __name__ == '__main__':
    for shot in sys.argv[1:]:
        make(shot)
