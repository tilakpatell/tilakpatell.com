"""Long walls: publish one wall as M/walls/kit/<id>/<version>/piece.usd, with a MaterialX
material and two versions in a variant set "lod": mid (displaced, 8K maps) and far (2K maps).
Then the small M/walls/kit/<id>/piece.usd and current.json name the newest version.

    hython long_publish.py <id> <work/long/<id>> <textures dir> --rock "..." [--version v001]

The textures dir holds what long_tex.py wrote; it is copied into the version folder.
"""
import argparse
import json
import os
import shutil
import time

import numpy as np
from pxr import Gf, Kind, Sdf, Usd, UsdGeom, UsdShade, Vt

KIT = 'C:/Users/tilak/tatooine-master/walls/kit'


def write_mesh(path, d, displaced, disp_max):
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    root = UsdGeom.Xform.Define(stage, '/piece')
    stage.SetDefaultPrim(root.GetPrim())
    m = UsdGeom.Mesh.Define(stage, '/piece/rock')
    P, T, st, N = d['P'].astype(np.float32), d['T'].astype(np.int32), d['st'].astype(np.float32), d['N'].astype(np.float32)
    m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(T), 3, np.int32)))
    m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(T.reshape(-1)))
    m.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
    m.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(N))
    m.SetNormalsInterpolation(UsdGeom.Tokens.faceVarying)
    pv = UsdGeom.PrimvarsAPI(m).CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.faceVarying)
    pv.Set(Vt.Vec2fArray.FromNumpy(st))
    lo, hi = P.min(0), P.max(0)
    m.CreateExtentAttr([Gf.Vec3f(*lo.tolist()), Gf.Vec3f(*hi.tolist())])
    if displaced:
        pa = UsdGeom.PrimvarsAPI(m)
        pa.CreatePrimvar('karma:object:truedisplace', Sdf.ValueTypeNames.Int).Set(1)
        pa.CreatePrimvar('karma:object:dicingquality', Sdf.ValueTypeNames.Float).Set(1.0)
        pa.CreatePrimvar('karma:object:displacebound', Sdf.ValueTypeNames.Float).Set(float(disp_max) * 1.05)
    stage.GetRootLayer().Save()
    return lo, hi


def shader(stage, path, ident):
    s = UsdShade.Shader.Define(stage, path)
    s.CreateIdAttr(ident)
    return s


def material(stage, path, tex, res, disp_max=None):
    """MaterialX Standard Surface: scanned colour, roughness and normals; displacement in metres."""
    mat = UsdShade.Material.Define(stage, path)
    st = shader(stage, path + '/st', 'ND_geompropvalue_vector2')
    st.CreateInput('geomprop', Sdf.ValueTypeNames.String).Set('st')
    st_out = st.CreateOutput('out', Sdf.ValueTypeNames.Float2)

    def image(name, ident, file, cs, vt):
        s = shader(stage, f'{path}/{name}', ident)
        f = s.CreateInput('file', Sdf.ValueTypeNames.Asset)
        f.Set(Sdf.AssetPath(file))
        f.GetAttr().SetColorSpace(cs)
        s.CreateInput('texcoord', Sdf.ValueTypeNames.Float2).ConnectToSource(st_out)
        return s.CreateOutput('out', vt)

    col = image('albedo', 'ND_image_color3', f'./textures/albedo_{res}.jpg', 'srgb_texture', Sdf.ValueTypeNames.Color3f)
    rough = image('rough', 'ND_image_float', f'./textures/rough_{res}.png', 'raw', Sdf.ValueTypeNames.Float)
    nimg = image('normal_tex', 'ND_image_vector3', f'./textures/normal_{res}.png', 'raw', Sdf.ValueTypeNames.Float3)
    nm = shader(stage, path + '/normalmap', 'ND_normalmap_float')
    nm.CreateInput('in', Sdf.ValueTypeNames.Float3).ConnectToSource(nimg)
    nm.CreateInput('scale', Sdf.ValueTypeNames.Float).Set(1.0)
    n_out = nm.CreateOutput('out', Sdf.ValueTypeNames.Float3)
    surf = shader(stage, path + '/surface', 'ND_standard_surface_surfaceshader')
    surf.CreateInput('base', Sdf.ValueTypeNames.Float).Set(1.0)
    surf.CreateInput('base_color', Sdf.ValueTypeNames.Color3f).ConnectToSource(col)
    surf.CreateInput('specular', Sdf.ValueTypeNames.Float).Set(0.5)
    surf.CreateInput('specular_IOR', Sdf.ValueTypeNames.Float).Set(1.55)
    surf.CreateInput('specular_roughness', Sdf.ValueTypeNames.Float).ConnectToSource(rough)
    surf.CreateInput('normal', Sdf.ValueTypeNames.Float3).ConnectToSource(n_out)
    mat.CreateOutput('mtlx:surface', Sdf.ValueTypeNames.Token).ConnectToSource(surf.CreateOutput('out', Sdf.ValueTypeNames.Token))
    if disp_max:
        h = image('disp_tex', 'ND_image_float', './textures/disp_8k.png', 'raw', Sdf.ValueTypeNames.Float)
        sub = shader(stage, path + '/disp_centre', 'ND_subtract_float')
        sub.CreateInput('in1', Sdf.ValueTypeNames.Float).ConnectToSource(h)
        sub.CreateInput('in2', Sdf.ValueTypeNames.Float).Set(0.5)
        mul = shader(stage, path + '/disp_metres', 'ND_multiply_float')
        mul.CreateInput('in1', Sdf.ValueTypeNames.Float).ConnectToSource(sub.CreateOutput('out', Sdf.ValueTypeNames.Float))
        mul.CreateInput('in2', Sdf.ValueTypeNames.Float).Set(2.0 * disp_max)
        dsp = shader(stage, path + '/displacement', 'ND_displacement_float')
        dsp.CreateInput('displacement', Sdf.ValueTypeNames.Float).ConnectToSource(mul.CreateOutput('out', Sdf.ValueTypeNames.Float))
        dsp.CreateInput('scale', Sdf.ValueTypeNames.Float).Set(1.0)
        mat.CreateOutput('mtlx:displacement', Sdf.ValueTypeNames.Token).ConnectToSource(dsp.CreateOutput('out', Sdf.ValueTypeNames.Token))
    return mat


def replace_retry(src, dst):
    for _ in range(60):
        try:
            os.replace(src, dst)
            return
        except PermissionError:
            time.sleep(1)
    os.replace(src, dst)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('id')
    ap.add_argument('work')
    ap.add_argument('tex')
    ap.add_argument('--rock', required=True)
    ap.add_argument('--version', default=None)
    ap.add_argument('--credit', required=True, help='the scan folder credit (json)')
    a = ap.parse_args()
    base = os.path.join(KIT, a.id)
    os.makedirs(base, exist_ok=True)
    if a.version is None:
        have = sorted(d for d in os.listdir(base) if d.startswith('v') and d[1:].isdigit())
        a.version = 'v%03d' % (int(have[-1][1:]) + 1 if have else 1)
    out = os.path.join(base, a.version)
    if os.path.exists(out):
        raise SystemExit(f'{out} exists: a version is never changed')
    os.makedirs(out)
    shutil.copytree(a.tex, os.path.join(out, 'textures'))
    tex = json.load(open(os.path.join(a.tex, 'tex.json')))
    frame = json.load(open(os.path.join(a.work, 'frame.json')))
    dmax = tex['disp_max_m']
    lo, hi = write_mesh(os.path.join(out, 'mid.usdc'), np.load(os.path.join(a.work, 'mid.npz')), True, dmax)
    write_mesh(os.path.join(out, 'far.usdc'), np.load(os.path.join(a.work, 'far.npz')), False, 0)

    path = os.path.join(out, 'piece.usd')
    stage = Usd.Stage.CreateNew(path + 'a')
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    root = UsdGeom.Xform.Define(stage, '/piece')
    stage.SetDefaultPrim(root.GetPrim())
    Usd.ModelAPI(root.GetPrim()).SetKind(Kind.Tokens.component)
    root.GetPrim().SetCustomDataByKey('wall', dict(id=a.id, rock=a.rock, version=a.version,
                                                    size_m=frame['size_m'], frame='x along the wall, y up, front +z, origin at the middle of the foot'))
    mids = material(stage, '/piece/Looks/rock_mid', tex, '8k', dmax)
    fars = material(stage, '/piece/Looks/rock_far', tex, '2k', None)
    vs = root.GetPrim().GetVariantSets().AddVariantSet('lod')
    for name, look, f in (('mid', mids, './mid.usdc'), ('far', fars, './far.usdc')):
        vs.AddVariant(name)
        vs.SetVariantSelection(name)
        with vs.GetVariantEditContext():
            geo = stage.DefinePrim('/piece/geo')
            geo.GetReferences().AddReference(f, '/piece')
            rock = stage.OverridePrim('/piece/geo/rock')
            UsdShade.MaterialBindingAPI.Apply(rock)
            UsdShade.MaterialBindingAPI(rock).Bind(look)
    vs.SetVariantSelection('mid')
    stage.GetRootLayer().Save()
    # piece.usd as text, so the others can read it
    shutil.move(path + 'a', path)
    credit = json.load(open(a.credit))
    meta = dict(id=a.id, version=a.version, rock=a.rock, size_m=frame['size_m'],
                bounds_mid=[lo.round(3).tolist(), hi.round(3).tolist()], frame=frame, textures=tex, credit=credit,
                lods=dict(mid=dict(triangles=frame['mid']['triangles'], maps='8K', displacement_m=dmax),
                          far=dict(triangles=frame['far']['triangles'], maps='2K')))
    json.dump(meta, open(os.path.join(out, 'meta.json'), 'w'), indent=1)
    shutil.copy(a.credit, os.path.join(out, 'credit.json'))
    # the name the others read, and current.json
    ptr = os.path.join(base, 'piece.usd')
    with open(ptr + '.new', 'w', newline='\n') as f:
        f.write('#usda 1.0\n(\n    defaultPrim = "piece"\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n\n'
                f'def "piece" (\n    prepend references = @./{a.version}/piece.usd@\n)\n{{\n}}\n')
    replace_retry(ptr + '.new', ptr)
    cur = os.path.join(base, 'current.json')
    json.dump(dict(version=a.version, path=f'{a.version}/piece.usd'), open(cur + '.new', 'w'))
    replace_retry(cur + '.new', cur)
    print('published', out, flush=True)


if __name__ == '__main__':
    main()
