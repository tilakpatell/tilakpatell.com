"""Mos Eisley's street ground from scans (notes/next-surfaces.md, section 1).

    hython street_ground.py VERSION_DIR      (after ground_masks.py has written VERSION_DIR/masks.exr)

Writes VERSION_DIR/ground.usdc and the pointer town/ground/street/street_ground.usd + current.json:
  /World/Ground/street        the recipe's ground box at 0.4 m faces on ground.py's heights (land/region),
                              true displacement (faces over 0.25 m, PLAN.md 11:56). Primvars: `st`
                              the weathering traces' frame (0..1 over their far box), `uvm` metres
                              from the box's south-west corner
  /World/Ground/town, far     the same heights out to the horizon, coarse, no displacement
  /World/Looks/street_ground  five Poly Haven scans (CC0, 4K), each at its scanned size, laid by
                              masks.exr (trodden, wall, hollow, stony) and blended by their own
                              heights; each sampled twice (turned 37 degrees, offset) and the two
                              mixed by a 12 m noise so no tile repeats in sight. Colours brought to
                              one family (recipe 'ground'). Shader names `albedo`, `dsep`,
                              `displacement` and `surface` are what weathering/traces/street/
                              traces.usda lays its prints, paths and drifts over
  /World/Looks/street_ground_loose  park_sand alone, for the sand banked against the houses
"""
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import ground  # noqa: E402
import house_look as L  # noqa: E402
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt  # noqa: E402

MASTER = r'C:/Users/tilak/tatooine-master'
SCANS = f'{MASTER}/town/ground/scans'
F, F2, C3, S, A, TK = L.F, L.F2, L.C3, L.S, L.A, L.TK

# id: (scanned width m, relief p1..p99 m (ours), disp file suffix)
LAYERS = {
    'baseball_playground': (3.0, 0.018, 'disp'),     # plain hard earth: everywhere underneath
    'sand_01': (1.5, 0.014, 'dispY'),                 # trodden (R)
    'park_sand': (2.0, 0.045, 'disp'),                # loose at the walls (G)
    'dry_ground_01': (4.0, 0.022, 'dispY'),           # crust in hollows (B)
    'sandy_gravel_02': (2.53, 0.035, 'disp'),         # small stones where nobody walks (A)
}
MEAN = {}   # linear mean colours, work/scan_colours.json


def gain(name, chroma, lum):
    m = MEAN[name]
    rg, bg = chroma
    g_ = lum / (L.LUMA[0] * rg + L.LUMA[1] + L.LUMA[2] * bg)
    return tuple(round(t / mm, 4) for t, mm in zip((rg * g_, g_, bg * g_), m))


def material(st, path, rec, box, masks_file, loose_only=False):
    g = L.Graph(st, path)
    uvm = g.node('ND_geompropvalue_vector2', F2, name='uvm', geomprop=(S, 'uvm'))
    P = g.node('ND_position_vector3', L.V3, name='P', space=(S, 'world'))
    wmix = L.smooth(g, L.fractal(g, P, 1 / 12.0, (13.0, 0.0, 7.0), 3), -0.25, 0.25)
    stats = json.load(open(f'{SCANS}/disp_stats.json'))
    ang = math.radians(37.0)
    ca, sa = math.cos(ang), math.sin(ang)
    sep = g.node('ND_separate2_vector2', F2, **{'in': uvm})
    sep.sh.CreateOutput('outx', F)
    sep.sh.CreateOutput('outy', F)
    ux, uy = L.Out2(sep.sh, 'outx', F), L.Out2(sep.sh, 'outy', F)
    ru = L.add(g, L.mul(g, ux, ca), L.mul(g, uy, -sa))
    rv = L.add(g, L.mul(g, ux, sa), L.mul(g, uy, ca))
    uv_rot = g.node('ND_combine2_vector2', F2, in1=ru, in2=rv)

    def img(file, typ, uv, cs='raw'):
        nid = 'ND_image_color3' if typ == C3 else 'ND_image_float'
        n = g.node(nid, typ, file=(A, Sdf.AssetPath(file)), texcoord=uv, uaddressmode=(S, 'periodic'), vaddressmode=(S, 'periodic'))
        if cs != 'raw':
            n.sh.GetInput('file').GetAttr().SetColorSpace(cs)
        return n

    layers = {}
    for k, (name, (size, relief, dsuf)) in enumerate(LAYERS.items()):
        if loose_only and name != 'park_sand':
            continue
        d = f'{SCANS}/{name}/{name}'
        uv1 = L.add(g, L.mul(g, uvm, (1 / size, 1 / size)), (0.13 * k, 0.29 * k))
        uv2 = L.add(g, L.mul(g, uv_rot, (1 / (size * 1.07), 1 / (size * 1.07))), (0.61 + 0.17 * k, 0.37 * k))
        col = L.mix(g, img(f'{d}_diff_4k.jpg', C3, uv1, 'srgb_texture'), img(f'{d}_diff_4k.jpg', C3, uv2, 'srgb_texture'), wmix)
        col = L.mul(g, col, gain(name, rec['chroma'], rec['lum']))
        rough = g.node('ND_mix_float', F, bg=img(f'{d}_rough_4k.jpg', F, uv1), fg=img(f'{d}_rough_4k.jpg', F, uv2), mix=wmix)
        s = stats[name]
        hraw = g.node('ND_mix_float', F, bg=img(f'{d}_{dsuf}_4k.exr', F, uv1), fg=img(f'{d}_{dsuf}_4k.exr', F, uv2), mix=wmix)
        hn = L.mul(g, L.add(g, hraw, -s['p1']), 1.0 / (s['p99'] - s['p1']))         # 0..1 over the scan's own range
        disp = L.mul(g, L.add(g, hn, -(s['p50'] - s['p1']) / (s['p99'] - s['p1'])), relief)
        layers[name] = (col, rough, disp, hn)

    if loose_only:
        col, rough, disp, _ = layers['park_sand']
    else:
        x0, z0, x1, z1 = box
        muv = L.mul(g, uvm, (1 / (x1 - x0), 1 / (z1 - z0)))
        mk = g.node('ND_image_color4', L.Sdf.ValueTypeNames.Color4f, file=(A, Sdf.AssetPath(masks_file)), texcoord=muv,
                    uaddressmode=(S, 'clamp'), vaddressmode=(S, 'clamp'))
        ms = g.node('ND_separate4_color4', L.Sdf.ValueTypeNames.Color4f, **{'in': mk})
        for c in 'rgba':
            ms.sh.CreateOutput('out' + c, F)
        R, G, B, Al = (L.Out2(ms.sh, 'out' + c, F) for c in 'rgba')
        # weights from the masks, each lifted where its own scan stands high (blend by height)
        wts = {'baseball_playground': (F, 0.3), 'sand_01': R, 'park_sand': G, 'dry_ground_01': B, 'sandy_gravel_02': Al}
        ws = {}
        for name, w in wts.items():
            base = g.node('ND_constant_float', F, value=w) if isinstance(w, tuple) else w
            lift = L.add(g, L.mul(g, layers[name][3], 0.9), 0.1)
            ws[name] = g.node('ND_power_float', F, in1=L.mul(g, base, lift), in2=(F, 2.0))
        tot = None
        for w in ws.values():
            tot = w if tot is None else L.add(g, tot, w)
        tot = L.add(g, tot, 1e-4)
        col = rough = disp = None
        for name, w in ws.items():
            wn = g.node('ND_divide_float', F, in1=w, in2=tot)
            c, r, d, _ = layers[name]
            tc, tr, td = L.mul(g, c, wn), L.mul(g, r, wn), L.mul(g, d, wn)
            col = tc if col is None else L.add(g, col, tc)
            rough = tr if rough is None else L.add(g, rough, tr)
            disp = td if disp is None else L.add(g, disp, td)
    albedo = g.node('ND_multiply_color3', C3, name='albedo', exact=True, in1=col, in2=(C3, Gf.Vec3f(1, 1, 1)))
    packed = g.node('ND_combine3_color3', C3, in1=disp, in2=rough, in3=(F, 0.0))
    dsep = g.node('ND_separate3_color3', C3, name='dsep', exact=True, **{'in': packed})
    for c in 'rgb':
        dsep.sh.CreateOutput('out' + c, F)
    surf = UsdShade.Shader.Define(st, path + '/surface')
    surf.CreateIdAttr('ND_standard_surface_surfaceshader')
    surf.CreateInput('base', F).Set(1.0)
    surf.CreateInput('base_color', C3).ConnectToSource(albedo.sh.ConnectableAPI(), 'out')
    surf.CreateInput('specular', F).Set(0.35)
    surf.CreateInput('specular_roughness', F).ConnectToSource(dsep.sh.ConnectableAPI(), 'outg')
    surf.CreateOutput('out', TK)
    g.mat.CreateSurfaceOutput('mtlx').ConnectToSource(surf.ConnectableAPI(), 'out')
    dsh = UsdShade.Shader.Define(st, path + '/displacement')
    dsh.CreateIdAttr('ND_displacement_float')
    dsh.CreateInput('displacement', F).ConnectToSource(dsep.sh.ConnectableAPI(), 'outr')
    dsh.CreateInput('scale', F).Set(1.0)
    dsh.CreateOutput('out', TK)
    g.mat.CreateDisplacementOutput('mtlx').ConnectToSource(dsh.ConnectableAPI(), 'out')
    return g.mat


def main():
    vdir = sys.argv[1]
    t0 = time.time()
    MEAN.update({k: tuple(v['mean']) for k, v in json.load(open(f'{MASTER}/town/work/scan_colours.json')).items()})
    rec = json.load(open(os.path.join(HERE, '..', 'recipes', 'tatooine', 'town.json'), encoding='utf-8'))
    plan = json.load(open(f'{MASTER}/town/plan.json', encoding='utf-8'))
    ver = json.load(open(f'{MASTER}/weathering/traces/street/current.json'))['version']
    tmeta = json.load(open(f'{MASTER}/weathering/traces/street/{ver}/meta.json'))
    far = tmeta['far']
    import make_houses as mh
    gr = ground.Ground(plan, mh.bay_specs(plan, rec)[1])
    box = rec['ground']['box']
    step = 0.4
    out = os.path.join(vdir, 'ground.usdc')
    tmp = out + '.new.usdc'
    st = Usd.Stage.CreateNew(tmp)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.SetDefaultPrim(UsdGeom.Xform.Define(st, '/World').GetPrim())
    UsdGeom.Scope.Define(st, '/World/Looks')
    m_street = material(st, '/World/Looks/street_ground', rec['ground'], box, os.path.join(vdir, 'masks.exr').replace('\\', '/'))
    m_loose = material(st, '/World/Looks/street_ground_loose', rec['ground'], box, None, loose_only=True)
    UsdGeom.Xform.Define(st, '/World/Ground')

    def put(path, P, counts, idx, N, origin, mat, prim_st=None, uvm=None, displace=False, bound=0.0):
        mesh = UsdGeom.Mesh.Define(st, path)
        mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(np.asarray(P, np.float32)))
        mesh.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.asarray(counts, np.int32)))
        mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(np.asarray(idx, np.int32)))
        mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
        mesh.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(np.asarray(N, np.float32)))
        mesh.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
        P = np.asarray(P)
        mesh.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*map(float, P.min(0))), Gf.Vec3f(*map(float, P.max(0)))]))
        mesh.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(*origin))
        pv = UsdGeom.PrimvarsAPI(mesh)
        if prim_st is not None:
            pv.CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(prim_st.astype(np.float32)))
        if uvm is not None:
            pv.CreatePrimvar('uvm', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(uvm.astype(np.float32)))
        pv.CreatePrimvar('karma:object:truedisplace', Sdf.ValueTypeNames.Int, UsdGeom.Tokens.constant).Set(1 if displace else 0)
        pv.CreatePrimvar('karma:object:dicingquality', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(1.0)
        pv.CreatePrimvar('karma:object:displacebound', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(bound)
        UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(mat)
        return mesh

    P, counts, idx, N, origin = gr.grid(*box, step, True)
    X = P[:, 0] + origin[0]
    Z = -(P[:, 2] + origin[2])
    prim_st = np.stack([(X - far['x0']) / far['sizeX'], (Z - far['z0']) / far['sizeZ']], 1)
    uvm = np.stack([X - box[0], Z - box[1]], 1)
    put('/World/Ground/street', P, counts, idx, N, origin, m_street, prim_st, uvm, displace=True, bound=0.05)
    # beyond: ground.py's own grids round the box, light (no displacement), the loose sand's look
    wx, wz = gr.wreck
    f = ground.FAR_STEP
    tx0, tz0 = math.floor((wx - 900) / f) * f, math.floor((wz - 900) / f) * f
    tx1, tz1 = tx0 + 2000, tz0 + 2000
    P, counts, idx, N, origin = gr.grid(tx0, tz0, tx1, tz1, ground.TOWN_STEP, False, hole=tuple(box))
    X, Z = P[:, 0] + origin[0], -(P[:, 2] + origin[2])
    put('/World/Ground/town', P, counts, idx, N, origin, m_loose, uvm=np.stack([X - box[0], Z - box[1]], 1))
    fx0, fz0 = math.floor((wx - ground.FAR_R) / f) * f, math.floor((wz - ground.FAR_R) / f) * f
    P, counts, idx, N, origin = gr.grid(fx0, fz0, fx0 + 2 * ground.FAR_R, fz0 + 2 * ground.FAR_R, f, False, hole=(tx0, tz0, tx1, tz1))
    X, Z = P[:, 0] + origin[0], -(P[:, 2] + origin[2])
    put('/World/Ground/far', P, counts, idx, N, origin, m_loose, uvm=np.stack([X - box[0], Z - box[1]], 1))
    st.GetRootLayer().Save()
    del st
    os.replace(tmp, out)
    version = os.path.basename(os.path.normpath(vdir))
    meta = dict(version=version, tool='scripts/houdini/world/town/street_ground.py, ground_masks.py', made=time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
                box=box, faceM=step, frame='plan (x east, z north); USD z = -north', heights=f'ground.py: land/region {gr.land.version} plus the sand relief, metres above the land at the plan origin ({gr.datum:.3f} m over the datum sphere)', regionTranslate=[gr.origin[0], round(gr.datum, 3), -gr.origin[1]],
                scans={k: dict(size_m=v[0], relief_m=v[1], files=f'town/ground/scans/{k}/ (Poly Haven, CC0, 4K)') for k, v in LAYERS.items()},
                masks=json.load(open(os.path.join(vdir, 'masks.json'))), colour=rec['ground'], traces=f'weathering/traces/street/{ver} (its st frame)',
                seconds=round(time.time() - t0, 1))
    json.dump(meta, open(os.path.join(vdir, 'meta.json'), 'w'), indent=1)
    folder = os.path.dirname(os.path.normpath(vdir))
    ptr = os.path.join(folder, 'street_ground.usd')
    with open(ptr + '.new', 'w', newline='\n') as fh:
        fh.write(f'#usda 1.0\n(\n    doc = "Mos Eisley street ground: points at {version}"\n    metersPerUnit = 1\n    upAxis = "Y"\n'
                 f'    subLayers = [@./{version}/ground.usdc@]\n)\n')
    os.replace(ptr + '.new', ptr)
    with open(os.path.join(folder, 'current.json.new'), 'w') as fh:
        json.dump(dict(version=version), fh)
    os.replace(os.path.join(folder, 'current.json.new'), os.path.join(folder, 'current.json'))
    print('ground', out, round(time.time() - t0, 1), 's')


if __name__ == '__main__':
    main()
