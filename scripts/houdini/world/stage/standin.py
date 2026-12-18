"""Stand-ins, so every part can be seen in place before the others exist.

    hython standin.py --tile TILE_DIR --region REGION_DIR --out STAGE_DIR/standin [--sky SKY_DIR]

From the 16 December bake (scripts/houdini/tatooine/: a 2,048 m canyon tile at
1 m and the 24,576 m region at 6 m) it writes, in USD's frame (x east, y up,
z south; metres; heights in the region's datum):

  land_mouth.usdc    /World/Land/mouth: the tile as a 1 m mesh, a plain albedo
  land_region.usdc   /World/Land/region: the region at 12 m, sunk 3 m under the tile
  placed_mouth.usdc  /World/Placed/mouth/rocks: the tile's 441 k scanned rocks
  sky.usda           /World/Sky: two plain suns and a plain dome, a variant a light
  mouth_height.npy, region_height.npy, heights.json: the heights the cameras sit on

Each is published by writing beside the old one and renaming over it. The
albedo is deliberately plain: the surfaces lane's looks replace it.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from frame import distant_light_rotate_xyz  # noqa: E402

LOG = lambda *a: print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)
ROCKS = os.path.expanduser('~/houdini-terrain/rocks')
KINDS = ['namaqualand_boulder_02', 'namaqualand_boulder_03', 'namaqualand_boulder_04', 'namaqualand_boulder_05',
         'namaqualand_boulder_06', 'namaqualand_boulders_01', 'namaqualand_rocks_01', 'namaqualand_stones_01']

# plain linear albedo, from the 16 December renderer's research (HANDOFF.md, "Albedo")
REG = np.array((0.26, 0.21, 0.15), np.float32)
ALLUV = np.array((0.42, 0.35, 0.26), np.float32)
SAND = np.array((0.47, 0.37, 0.26), np.float32)
SALT = np.array((0.70, 0.68, 0.64), np.float32)
BEDS = np.array([(0.45, 0.37, 0.27), (0.50, 0.43, 0.33), (0.43, 0.34, 0.24), (0.40, 0.30, 0.21),
                 (0.47, 0.39, 0.29), (0.44, 0.36, 0.26), (0.42, 0.33, 0.24), (0.49, 0.41, 0.31)], np.float32)


def read_exr(path):
    import OpenImageIO as oiio
    return oiio.ImageBuf(path).get_pixels(oiio.FLOAT)[..., 0].astype(np.float32)


def read_png(path):
    from PIL import Image
    a = np.asarray(Image.open(path))
    return a if a.ndim == 2 else a[..., 0]


def publish(path, write):
    """Write beside the old file, keep the last two in old/, rename over."""
    tmp = path + '.new' + os.path.splitext(path)[1]
    write(tmp)
    if os.path.exists(path):
        old = os.path.join(os.path.dirname(path), 'old')
        os.makedirs(old, exist_ok=True)
        base = os.path.basename(path)
        prev = os.path.join(old, base + '.1')
        if os.path.exists(prev):
            os.replace(prev, os.path.join(old, base + '.2'))
        os.replace(path, prev)
    os.replace(tmp, path)


def albedo(masks):
    """Linear RGB from the bake's masks; rows as the masks'."""
    g = lambda k: np.clip(masks[k].astype(np.float32) / 255.0, 0, 1)[..., None]
    bed = masks['strata'].astype(np.int64)
    rock = BEDS[(bed * 5 + 3) % len(BEDS)]
    sand = np.clip(masks['sand'].astype(np.float32) * 0.25 / 1.0, 0, 1)[..., None]
    col = np.broadcast_to(REG, rock.shape).copy()
    col = col * (1 - g('deposit')) + ALLUV * g('deposit')
    col = col * (1 - g('bedrock')) + rock * g('bedrock')
    talus = rock * 0.85 + REG * 0.15
    col = col * (1 - g('talus')) + talus * g('talus')
    col = col * (1 - sand) + SAND * sand
    col = col * (1 - 0.4 * g('wetness'))
    col = col * (1 - g('salt')) + SALT * g('salt')
    return np.clip(col, 0.02, 0.85)


def save_srgb(path, rgb, size=None):
    from PIL import Image
    s = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.power(np.clip(rgb, 0, 1), 1 / 2.4) - 0.055)
    img = Image.fromarray((np.clip(s, 0, 1) * 255 + 0.5).astype(np.uint8))
    if size:
        img = img.resize((size, size), Image.LANCZOS)
    img.save(path)


def grid_mesh(stage, prim_path, H, x0, z0, step, sink=None, hole=None):
    """A mesh over heights H (rows north first, corner-aligned), its st over
    [0, 1] with v = 1 at the north edge, smooth normals from the heights."""
    from pxr import UsdGeom, Vt, Sdf, Gf
    n = H.shape[0]
    size = step * (n - 1)
    cols = np.arange(n, dtype=np.float64)
    east = x0 + cols * step
    north = z0 + size - cols * step                          # by row
    E, N = np.meshgrid(east, north)
    Y = H.astype(np.float64)
    if sink is not None:
        Y = Y - sink
    hr, hc = np.gradient(H.astype(np.float64), step)         # d/drow (south), d/dcol (east)
    nrm = np.stack([-hc, np.ones_like(hc), -hr], -1)          # (-dh/dx, 1, dh/dnorth) with dh/dnorth = -dh/drow
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    P = np.stack([E, Y, -N], -1).reshape(-1, 3).astype(np.float32)
    r, c = np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing='ij')
    i0 = (r * n + c).ravel()
    quads = np.stack([i0, i0 + n, i0 + n + 1, i0 + 1], -1)
    if hole is not None:
        # no face over the hole's window: another tile's land is there, and
        # this one's heights need not agree with it
        inside = ((E > hole['x0']) & (E < hole['x0'] + hole['size']) & (N > hole['z0']) & (N < hole['z0'] + hole['size'])).ravel()
        quads = quads[~inside[quads].any(axis=1)]
    idx = quads.ravel().astype(np.int32)
    u = (cols / (n - 1)).astype(np.float32)
    U, V = np.meshgrid(u, 1 - u)
    st = np.stack([U, V], -1).reshape(-1, 2).astype(np.float32)
    mesh = UsdGeom.Mesh.Define(stage, prim_path)
    mesh.CreateSubdivisionSchemeAttr('none')
    mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    mesh.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(quads), 4, np.int32)))
    mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(idx))
    mesh.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(nrm.reshape(-1, 3).astype(np.float32)))
    mesh.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
    pv = UsdGeom.PrimvarsAPI(mesh).CreatePrimvar('st', Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex)
    pv.Set(Vt.Vec2fArray.FromNumpy(st))
    mesh.CreateExtentAttr([Gf.Vec3f(*P.min(0).tolist()), Gf.Vec3f(*P.max(0).tolist())])
    return mesh


def plain_look(stage, path, texture):
    from pxr import UsdShade, Sdf
    mat = UsdShade.Material.Define(stage, path)
    sh = UsdShade.Shader.Define(stage, path + '/surface')
    sh.CreateIdAttr('UsdPreviewSurface')
    sh.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(0.92)
    sh.CreateInput('specularColor', Sdf.ValueTypeNames.Color3f).Set((0.03, 0.03, 0.03))
    sh.CreateInput('useSpecularWorkflow', Sdf.ValueTypeNames.Int).Set(1)
    rd = UsdShade.Shader.Define(stage, path + '/st')
    rd.CreateIdAttr('UsdPrimvarReader_float2')
    rd.CreateInput('varname', Sdf.ValueTypeNames.Token).Set('st')
    tx = UsdShade.Shader.Define(stage, path + '/albedo')
    tx.CreateIdAttr('UsdUVTexture')
    tx.CreateInput('file', Sdf.ValueTypeNames.Asset).Set('./' + os.path.basename(texture))
    tx.CreateInput('sourceColorSpace', Sdf.ValueTypeNames.Token).Set('sRGB')
    tx.CreateInput('wrapS', Sdf.ValueTypeNames.Token).Set('clamp')
    tx.CreateInput('wrapT', Sdf.ValueTypeNames.Token).Set('clamp')
    tx.CreateInput('st', Sdf.ValueTypeNames.Float2).ConnectToSource(rd.ConnectableAPI(), 'result')
    tx.CreateOutput('rgb', Sdf.ValueTypeNames.Float3)
    sh.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).ConnectToSource(tx.ConnectableAPI(), 'rgb')
    mat.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), 'surface')
    return mat


def new_stage(path):
    from pxr import Usd, UsdGeom
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    st.SetDefaultPrim(st.DefinePrim('/World', 'Xform'))
    return st


def bind(prim, mat):
    from pxr import UsdShade
    UsdShade.MaterialBindingAPI.Apply(prim).Bind(mat)


def land(tile, region, out, sink_window=None):
    tm = json.load(open(os.path.join(tile, 'meta.json')))
    rm = json.load(open(os.path.join(region, 'meta.json')))
    w = tm['window']
    tH = read_exr(os.path.join(tile, 'height.exr')) + float(tm['offsetToRegionM'])
    rH = read_exr(os.path.join(region, 'height.exr'))
    rsize = rm['footprintKm'] * 1000
    rstep = rsize / (rm['samples'] - 1)
    np.save(os.path.join(out, 'mouth_height.npy'), tH)
    np.save(os.path.join(out, 'region_height.npy'), rH)
    heights = {
        'note': 'heights (metres, the region datum) for the cameras: rows north first, corner-aligned; x0, z0 the south-west corner',
        'tiles': [
            {'name': 'mouth', 'file': 'mouth_height.npy', 'x0': w['x0'], 'z0': w['z0'], 'size': w['size'], 'samples': tH.shape[0]},
            {'name': 'region', 'file': 'region_height.npy', 'x0': -rsize / 2, 'z0': -rsize / 2, 'size': rsize, 'samples': rH.shape[0]},
        ],
    }
    publish(os.path.join(out, 'heights.json'), lambda p: json.dump(heights, open(p, 'w'), indent=1))
    LOG('heights', tH.shape, rH.shape)

    names = ('bedrock', 'talus', 'deposit', 'sand', 'wetness', 'salt', 'strata')
    tmask = {k: read_png(os.path.join(tile, k + '.png')) for k in names}
    save_srgb(os.path.join(out, 'mouth_albedo.png'), albedo(tmask), 2048)
    rmask = {k: read_png(os.path.join(region, k + '.png')) for k in names}
    save_srgb(os.path.join(out, 'region_albedo.png'), albedo(rmask), 4096)
    LOG('albedo textures')

    def write_mouth(p):
        st = new_stage(p)
        mesh = grid_mesh(st, '/World/Land/mouth', tH, w['x0'], w['z0'], 1.0)
        bind(mesh.GetPrim(), plain_look(st, '/World/Looks/standin_mouth', 'mouth_albedo.png'))
        st.GetRootLayer().Save()
    publish(os.path.join(out, 'land_mouth.usdc'), write_mouth)
    LOG('land_mouth.usdc')

    # the region every 12 m, sunk 3 m inside the tile so the tile shows
    k = 2
    sub = rH[::k, ::k]
    n = sub.shape[0]
    step = rstep * k
    east = -rsize / 2 + np.arange(n) * step
    north = rsize / 2 - np.arange(n) * step
    E, N = np.meshgrid(east, north)
    sw = sink_window or w
    inside = (E > sw['x0'] + 2) & (E < sw['x0'] + sw['size'] - 2) & (N > sw['z0'] + 2) & (N < sw['z0'] + sw['size'] - 2)
    sink = np.where(inside, 3.0, 0.0)
    if sink_window:
        LOG('region sunk under the land lane\'s tile', sink_window)

    def write_region(p):
        st = new_stage(p)
        mesh = grid_mesh(st, '/World/Land/region', sub, -rsize / 2, -rsize / 2, step, sink=None if sink_window else sink, hole=sink_window)
        bind(mesh.GetPrim(), plain_look(st, '/World/Looks/standin_region', 'region_albedo.png'))
        st.GetRootLayer().Save()
    publish(os.path.join(out, 'land_region.usdc'), write_region)
    LOG('land_region.usdc', sub.shape)
    return tH, w


def placed(tile, out, tH, w):
    """The 16 December scatter (blocks under cliffs, talus, bench rocks, floor
    cobbles) as a point instancer of Poly Haven's scanned rocks (CC0), each
    sunk a quarter of its height, sitting on the stand-in land."""
    from pxr import Usd, UsdGeom, Gf, Vt
    sc = dict(np.load(os.path.join(tile, 'scatter.npz')))
    x, z = sc['x'].astype(np.float64), sc['z'].astype(np.float64)
    c = np.clip(x - w['x0'], 0, w['size'] - 1.001)
    r = np.clip(w['size'] - (z - w['z0']), 0, w['size'] - 1.001)
    c0, r0 = np.floor(c).astype(int), np.floor(r).astype(int)
    fc, fr = c - c0, r - r0
    ground = (tH[r0, c0] * (1 - fr) * (1 - fc) + tH[r0, c0 + 1] * (1 - fr) * fc
              + tH[r0 + 1, c0] * fr * (1 - fc) + tH[r0 + 1, c0 + 1] * fr * fc)
    kind = sc['kind'].astype(np.int32)

    def write(p):
        st = new_stage(p)
        inst = UsdGeom.PointInstancer.Define(st, '/World/Placed/mouth/rocks')
        protos, ext, base, height = [], [], [], []
        for k, name in enumerate(KINDS):
            f = os.path.join(ROCKS, name, name + '.usdc').replace('\\', '/')
            pp = st.DefinePrim(f'/World/Placed/mouth/rocks/protos/{name}', 'Xform')
            pp.GetReferences().AddReference(f)
            ps = Usd.Stage.Open(f)
            b = UsdGeom.BBoxCache(Usd.TimeCode.Default(), ['default', 'render']).ComputeWorldBound(ps.GetPseudoRoot()).ComputeAlignedRange()
            mn, mx = b.GetMin(), b.GetMax()
            ext.append(max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]))
            base.append(mn[2])
            height.append(mx[2] - mn[2])
            protos.append(pp.GetPath())
        inst.CreatePrototypesRel().SetTargets(protos)
        scale = sc['s'] / np.array(ext)[kind]
        y = ground - np.array(base)[kind] * scale - 0.25 * np.array(height)[kind] * scale
        pos = np.stack([x, y, -z], -1).astype(np.float32)
        q0 = Gf.Rotation(Gf.Vec3d(1, 0, 0), -90)               # the scans are Z-up
        orients = []
        for yaw, tilt in zip(sc['yaw'], sc['tilt']):
            q = (q0 * Gf.Rotation(Gf.Vec3d(1, 0, 0), float(tilt)) * Gf.Rotation(Gf.Vec3d(0, 1, 0), float(yaw))).GetQuat()
            orients.append(Gf.Quath(q.GetReal(), Gf.Vec3h(q.GetImaginary())))
        inst.CreatePositionsAttr(Vt.Vec3fArray.FromNumpy(pos))
        inst.CreateOrientationsAttr(Vt.QuathArray(orients))
        inst.CreateScalesAttr(Vt.Vec3fArray.FromNumpy(np.repeat(scale[:, None], 3, 1).astype(np.float32)))
        inst.CreateProtoIndicesAttr(Vt.IntArray.FromNumpy(kind))
        st.GetRootLayer().Save()
    publish(os.path.join(out, 'placed_mouth.usdc'), write)
    LOG('placed_mouth.usdc', kind.size, 'rocks')


def sky(out, lights, sky_dir):
    """Two plain suns and a plain dome, one variant a light. Strengths in
    tens of kilolux: from the weather lane's first build where it is there."""
    lines = ['#usda 1.0', '(', '    defaultPrim = "World"', '    metersPerUnit = 1', '    upAxis = "Y"', ')', '',
             'def Xform "World"', '{',
             '    def Xform "Sky" (', '        variants = {', '            string setting = "morning"', '        }',
             '        prepend variantSets = "setting"', '    )', '    {', '        variantSet "setting" = {']
    for name, spec in lights.items():
        suns = [dict(s) for s in spec['suns']]
        dome, colours = 0.6, [(1.0, 0.93, 0.82), (1.0, 0.82, 0.6)]
        f = os.path.join(sky_dir or '', 'build-quick', name, 'suns.json')
        if sky_dir and os.path.exists(f):
            j = json.load(open(f))
            for s, w in zip(suns, j['suns']):
                s['strength'] = w['normalLux'] / 1e4
                rgb = np.array(w['rgbLux']) / max(w['rgbLux'])
                s['colour'] = tuple(float(v) for v in rgb)
            dome = j['skyOnLevelLux'] / math.pi / 1e4
        else:
            for s, c, k in zip(suns, colours, (3.8, 1.3)):
                s['strength'], s['colour'] = k, c
        lines.append(f'            "{name}" {{')
        for i, s in enumerate(suns, 1):
            rx, ry, rz = distant_light_rotate_xyz(s['azimuth'], s['elevation'])
            col = ', '.join(f'{v:.4f}' for v in s['colour'])
            lines += [f'                def DistantLight "Sun{i}"', '                {',
                      f'                    float inputs:angle = {0.66 if i == 1 else 0.48}',
                      f'                    color3f inputs:color = ({col})',
                      f'                    float inputs:intensity = {s["strength"]:.4f}',
                      f'                    float3 xformOp:rotateXYZ = ({rx:.4f}, {ry:.4f}, {rz:.4f})',
                      '                    uniform token[] xformOpOrder = ["xformOp:rotateXYZ"]', '                }']
        lines += ['                def DomeLight "Dome"', '                {',
                  '                    color3f inputs:color = (0.62, 0.72, 0.92)',
                  f'                    float inputs:intensity = {dome:.4f}', '                }', '            }']
    lines += ['        }', '    }', '}', '']
    publish(os.path.join(out, 'sky.usda'), lambda p: open(p, 'w', newline='\n').write('\n'.join(lines)))
    LOG('sky.usda', list(lights))


def own_window(master, place='mouth'):
    """The land lane's tile window, from its heights.json, if it has published one."""
    p = os.path.join(master, 'land', place, 'heights.json')
    if not os.path.exists(p):
        return None
    t = json.load(open(p))['tiles'][0]
    return dict(x0=t['x0'], z0=t['z0'], size=t['size'])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tile', required=True)
    ap.add_argument('--region', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--recipe', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'recipes', 'tatooine', 'stage.json'))
    ap.add_argument('--sky', default=None, help="the weather lane's folder, for the suns' strengths")
    ap.add_argument('--only', default='land,placed,sky')
    ap.add_argument('--master', default=r'C:\Users\tilak\tatooine-master', help="the region sinks under the land lane's tile when it has one")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    recipe = json.load(open(a.recipe))
    only = set(a.only.split(','))
    if 'sky' in only:
        sky(a.out, recipe['lights'], a.sky)
    if only & {'land', 'placed'}:
        tH, w = land(a.tile, a.region, a.out, own_window(a.master)) if 'land' in only else (np.load(os.path.join(a.out, 'mouth_height.npy')), json.load(open(os.path.join(a.tile, 'meta.json')))['window'])
        if 'placed' in only:
            placed(a.tile, a.out, tH, w)


if __name__ == '__main__':
    main()
