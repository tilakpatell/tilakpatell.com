"""The surface library as one USD file: a MaterialX material a surface, with
true displacement, under /World/Looks/<surface>.

    hython library.py [--planet tatooine]

For each surface folder in the shared folder's surfaces/ (each made by a
generator and holding surface.json):
- data.exr: one raw map, R = height in metres about the tile's middle,
  G = roughness. hextiledimage exists for colour only, so height and
  roughness travel together in one colour map; the albedo is the other.
- the material: world position (x, -z) in metres is the texture
  coordinate, so a surface lies at its true size on any mesh with no uvs.
  Ground surfaces are hex-tiled (MaterialX `hextiledimage`): each hexagon
  of the tile grid takes its own offset and a rotation in the recipe's
  range, at scale 1 (never stretched), and the luma weights are zero so
  the albedo and the height blend with the same weights. Rock that must
  keep its joints whole tiles plainly.
- displacement along the normal, scale 1 (metres), and the surface's
  displacement bound written beside it for the meshes that use it.

Writes surfaces/surfaces.usda beside the old one and renames over it,
keeping the last two in surfaces/old/.
"""
import argparse
import json
import os
import shutil
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

SHARED = os.environ.get('TAT_SHARED', os.path.expanduser('~/tatooine-master'))
RECIPES = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes')


def data_map(d, meta):
    """height.png (16-bit over [minM, maxM]) and rough.png -> data.exr."""
    import OpenImageIO as oiio
    out = os.path.join(d, 'data.exr')
    src = os.path.join(d, 'height.png')
    if os.path.exists(out) and os.path.getmtime(out) > os.path.getmtime(src):
        return out
    hb = oiio.ImageBuf(src)
    h = hb.get_pixels(oiio.FLOAT)[..., 0]
    lo, hi = meta['height']['minM'], meta['height']['maxM']
    h = lo + h * (hi - lo)
    h = h - 0.5 * (lo + hi)                         # about the middle: the surface neither rises nor sinks
    r = oiio.ImageBuf(os.path.join(d, 'rough.png')).get_pixels(oiio.FLOAT)[..., 0]
    px = np.stack([h, r, np.zeros_like(h)], -1).astype(np.float32)
    spec = oiio.ImageSpec(px.shape[1], px.shape[0], 3, oiio.FLOAT)
    spec.attribute('compression', 'zip')
    buf = oiio.ImageBuf(spec)
    buf.set_pixels(oiio.ROI(), px)
    buf.write(out + '.tmp.exr')
    os.replace(out + '.tmp.exr', out)
    with open(out + '.json', 'w') as f:                 # where props rest: the high points, not the mean
        json.dump({'p99M': float(np.percentile(h[::8, ::8], 99))}, f)
    return out


def author(stage, name, d, meta, look):
    from pxr import Sdf, UsdShade, Gf
    mat = UsdShade.Material.Define(stage, f'/World/Looks/{name}')
    base = mat.GetPath()

    def shader(nm, nid):
        s = UsdShade.Shader.Define(stage, base.AppendChild(nm))
        s.CreateIdAttr(nid)
        return s

    pos = shader('P', 'ND_position_vector3')
    pos.CreateInput('space', Sdf.ValueTypeNames.String).Set('world')
    sep = shader('Psep', 'ND_separate3_vector3')
    sep.CreateInput('in', Sdf.ValueTypeNames.Vector3f).ConnectToSource(pos.ConnectableAPI(), 'out')
    nz = shader('north', 'ND_multiply_float')       # USD z is south: north is -z
    nz.CreateInput('in1', Sdf.ValueTypeNames.Float).ConnectToSource(sep.ConnectableAPI(), 'outz')
    nz.CreateInput('in2', Sdf.ValueTypeNames.Float).Set(-1.0)
    uv = shader('uv', 'ND_combine2_vector2')
    uv.CreateInput('in1', Sdf.ValueTypeNames.Float).ConnectToSource(sep.ConnectableAPI(), 'outx')
    uv.CreateInput('in2', Sdf.ValueTypeNames.Float).ConnectToSource(nz.ConnectableAPI(), 'out')

    tile = float(meta['tileM'])
    hexed = look.get('tiling', 'hex') == 'hex'

    def image(nm, path, raw):
        if hexed:
            s = shader(nm, 'ND_hextiledimage_color3')
            s.CreateInput('tiling', Sdf.ValueTypeNames.Float2).Set(Gf.Vec2f(1 / tile, 1 / tile))
            s.CreateInput('rotationrange', Sdf.ValueTypeNames.Float2).Set(Gf.Vec2f(*look.get('rotationDeg', [0, 360])))
            s.CreateInput('scalerange', Sdf.ValueTypeNames.Float2).Set(Gf.Vec2f(1, 1))
            s.CreateInput('offsetrange', Sdf.ValueTypeNames.Float2).Set(Gf.Vec2f(0, 1))
            s.CreateInput('falloff', Sdf.ValueTypeNames.Float).Set(look.get('falloff', 0.25))
            s.CreateInput('falloffcontrast', Sdf.ValueTypeNames.Float).Set(look.get('falloffContrast', 4.0))   # over 1 keeps relief from being averaged flat in the blends
            s.CreateInput('lumacoeffs', Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(0, 0, 0))
            s.CreateInput('texcoord', Sdf.ValueTypeNames.Float2).ConnectToSource(uv.ConnectableAPI(), 'out')
        else:
            sc = shader(nm + '_uv', 'ND_divide_vector2FA')
            sc.CreateInput('in1', Sdf.ValueTypeNames.Float2).ConnectToSource(uv.ConnectableAPI(), 'out')
            sc.CreateInput('in2', Sdf.ValueTypeNames.Float).Set(tile)
            s = shader(nm, 'ND_image_color3')
            s.CreateInput('texcoord', Sdf.ValueTypeNames.Float2).ConnectToSource(sc.ConnectableAPI(), 'out')
        f = s.CreateInput('file', Sdf.ValueTypeNames.Asset)
        f.Set(Sdf.AssetPath(path.replace('\\', '/')))
        f.GetAttr().SetColorSpace('raw' if raw else 'srgb_texture')
        return s

    alb = image('albedo', os.path.join(d, 'albedo.png'), False)
    dat = image('data', data_map(d, meta), True)
    dsep = shader('dsep', 'ND_separate3_color3')
    dsep.CreateInput('in', Sdf.ValueTypeNames.Color3f).ConnectToSource(dat.ConnectableAPI(), 'out')

    surf = shader('surface', 'ND_standard_surface_surfaceshader')
    surf.CreateInput('base', Sdf.ValueTypeNames.Float).Set(1.0)
    surf.CreateInput('base_color', Sdf.ValueTypeNames.Color3f).ConnectToSource(alb.ConnectableAPI(), 'out')
    surf.CreateInput('specular', Sdf.ValueTypeNames.Float).Set(1.0)
    surf.CreateInput('specular_IOR', Sdf.ValueTypeNames.Float).Set(1.55)     # quartz and calcite, about 1.55
    surf.CreateInput('specular_roughness', Sdf.ValueTypeNames.Float).ConnectToSource(dsep.ConnectableAPI(), 'outg')
    surf.CreateOutput('out', Sdf.ValueTypeNames.Token)
    disp = shader('displacement', 'ND_displacement_float')
    disp.CreateInput('displacement', Sdf.ValueTypeNames.Float).ConnectToSource(dsep.ConnectableAPI(), 'outr')
    disp.CreateInput('scale', Sdf.ValueTypeNames.Float).Set(1.0)
    disp.CreateOutput('out', Sdf.ValueTypeNames.Token)
    mat.CreateSurfaceOutput('mtlx').ConnectToSource(surf.ConnectableAPI(), 'out')
    mat.CreateDisplacementOutput('mtlx').ConnectToSource(disp.ConnectableAPI(), 'out')
    bound = 0.5 * (meta['height']['maxM'] - meta['height']['minM']) * 1.05
    prim = mat.GetPrim()
    prim.SetCustomDataByKey('tat:displacementBoundM', round(bound, 4))
    prim.SetCustomDataByKey('tat:tileM', tile)
    with open(os.path.join(d, 'data.exr.json')) as f:
        prim.SetCustomDataByKey('tat:highM', round(json.load(f)['p99M'], 4))
    prim.SetCustomDataByKey('tat:texelsPerM', meta['texelsPerM'])
    prim.SetCustomDataByKey('tat:what', meta['what'])
    return bound


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--planet', default='tatooine')
    a = ap.parse_args()
    from pxr import Usd, UsdGeom
    with open(os.path.join(RECIPES, a.planet, 'surfaces.json'), encoding='utf-8') as f:
        rec = json.load(f)
    root = os.path.join(SHARED, 'surfaces')
    out = os.path.join(root, 'surfaces.usda')
    tmp = os.path.join(root, 'surfaces.new.usda')
    stage = Usd.Stage.CreateNew(tmp)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    UsdGeom.Scope.Define(stage, '/World')
    UsdGeom.Scope.Define(stage, '/World/Looks')
    bounds = {}
    names = list(rec['surfaces'])                  # always the whole library: a material left out would vanish
    for name in names:
        d = os.path.join(root, name)
        mj = os.path.join(d, 'surface.json')
        if not os.path.exists(mj):
            print(f'{name}: not made yet, skipped')
            continue
        with open(mj, encoding='utf-8') as f:
            meta = json.load(f)
        t0 = time.time()
        bounds[name] = author(stage, name, d, meta, rec['surfaces'][name].get('look', {}))
        print(f'{name}: material, bound {bounds[name] * 100:.1f} cm ({time.time() - t0:.0f}s)', flush=True)
    stage.GetRootLayer().Save()
    if os.path.exists(out):
        old = os.path.join(root, 'old')
        os.makedirs(old, exist_ok=True)
        keep = sorted(os.listdir(old))
        for k in keep[:-1]:
            os.remove(os.path.join(old, k))
        shutil.copy2(out, os.path.join(old, time.strftime('surfaces-%Y%m%d-%H%M%S.usda')))
    os.replace(tmp, out)
    print(f'wrote {out}')


if __name__ == '__main__':
    main()
