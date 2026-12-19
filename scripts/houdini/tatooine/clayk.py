"""A clay frame in Karma of a land work folder: one grey, a low sun, a plain sky.

    hython clayk.py WORK --eye E,N,UP --look E,N,UP --focal 35 --sun AZ,EL --size 960x540 --spp 64 --out DIR
                    [--walls WALL.usd ...] [--stride 1]

WORK is walls.py's folder: layout.npy (rows south first) becomes a mesh; each
--walls mesh (walls3d.py, wallmesh.py) is set in, with the height field's
quads under its box left out. UP is metres over the ground. For the land
lane's own work on form: frames for the judge come from tat-scene's render.py.
"""
import argparse
import json
import math
import os
import subprocess
import time

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux, UsdShade, Vt

HB = os.path.join(os.environ['HFS'], 'bin')        # hython sets HFS to Houdini's folder


def land_mesh(stage, path, h, x0, z0, cell, holes):
    n0, n1 = h.shape
    X, Nn = np.meshgrid(x0 + np.arange(n1) * cell, z0 + np.arange(n0) * cell)
    P = np.stack([X, h, -Nn], -1).reshape(-1, 3).astype(np.float32)
    r, c = np.mgrid[0:n0 - 1, 0:n1 - 1]
    keep = np.ones(r.shape, bool)
    for (a, b, cc, d) in holes:
        cx, cz = x0 + (c + 0.5) * cell, z0 + (r + 0.5) * cell
        keep &= ~((cx > a + 0.6) & (cx < cc - 0.6) & (cz > b + 0.6) & (cz < d - 0.6))
    k = (r * n1 + c)[keep]
    quads = np.stack([k, k + 1, k + n1 + 1, k + n1], -1)     # rows run north: (r, c) (r, c+1) (r+1, c+1) (r+1, c) winds up
    m = UsdGeom.Mesh.Define(stage, path)
    m.CreateSubdivisionSchemeAttr('none')
    m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(quads), 4, np.int32)))
    m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(quads.ravel().astype(np.int32)))
    m.CreateExtentAttr([Gf.Vec3f(*P.min(0).tolist()), Gf.Vec3f(*P.max(0).tolist())])


def tonemap(exr, png):
    import OpenImageIO as oiio
    import PyOpenColorIO as ocio
    from PIL import Image
    raw = oiio.ImageBuf(exr).get_pixels(oiio.FLOAT)
    px, alpha = raw[..., :3].copy(), raw[..., 3]
    lum = px @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    ground = alpha > 0.5
    key = float(np.exp(np.mean(np.log(np.maximum(lum[ground], 0) + 1e-6)))) if ground.any() else 1.0
    px *= 0.18 / max(key, 1e-9)
    sky = np.array([0.35, 0.48, 0.75], np.float32)       # a flat sky behind, after exposure
    px = px * alpha[..., None] + sky * (1 - alpha[..., None])
    cfg = ocio.GetCurrentConfig()
    views = list(cfg.getViews('sRGB - Display'))
    view = next((v for v in views if 'ACES 2.0' in v and 'SDR' in v), views[0])
    proc = cfg.getProcessor(ocio.DisplayViewTransform(src='scene_linear', display='sRGB - Display', view=view)).getDefaultCPUProcessor()
    flat = np.ascontiguousarray(px.reshape(-1, 3), np.float32)
    proc.applyRGB(flat)
    Image.fromarray((np.clip(flat.reshape(px.shape), 0, 1) * 255 + 0.5).astype(np.uint8)).save(png)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('work')
    ap.add_argument('--eye', required=True)
    ap.add_argument('--look', required=True)
    ap.add_argument('--look-abs', action='store_true', help="the look's height is metres above the datum, not over the ground")
    ap.add_argument('--focal', type=float, default=35)
    ap.add_argument('--sun', default='250,18')
    ap.add_argument('--size', default='960x540')
    ap.add_argument('--spp', type=int, default=64)
    ap.add_argument('--walls', nargs='*', default=[])
    ap.add_argument('--stride', type=int, default=1)
    ap.add_argument('--out', required=True)
    a = ap.parse_args()
    t0 = time.time()
    os.makedirs(a.out, exist_ok=True)
    h = np.load(os.path.join(a.work, 'layout.npy')).astype(np.float32)
    z = np.load(os.path.join(a.work, 'layout.npz'))
    cell, x0, z0 = float(z['cell']), float(z['x0']), float(z['z0'])
    ground = lambda e, nn: float(h[int(round((nn - z0) / cell)), int(round((e - x0) / cell))])
    ex, en, eu = (float(v) for v in a.eye.split(','))
    lx, ln, lu = (float(v) for v in a.look.split(','))
    eye = Gf.Vec3d(ex, ground(ex, en) + eu, -en)
    look = Gf.Vec3d(lx, (0.0 if a.look_abs else ground(lx, ln)) + lu, -ln)
    holes = []
    for wpath in a.walls:
        s = Usd.Stage.Open(wpath)
        for p in s.Traverse():
            if p.IsA(UsdGeom.Mesh):
                ext = UsdGeom.Mesh(p).GetExtentAttr().Get()
                holes.append((ext[0][0], -ext[1][2], ext[1][0], -ext[0][2]))
    st = Usd.Stage.CreateNew(os.path.join(a.out, 'clay.usda'))
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    world = st.DefinePrim('/World', 'Xform')
    st.SetDefaultPrim(world)
    s = a.stride
    land_mesh(st, '/World/Land/crop', h[::s, ::s], x0, z0, cell * s, holes)
    for i, wpath in enumerate(a.walls):
        p = st.DefinePrim(f'/World/Walls/w{i}', 'Xform')
        p.GetReferences().AddReference(os.path.abspath(wpath).replace('\\', '/'), '/World')
    mat = UsdShade.Material.Define(st, '/World/Looks/clay')
    sh = UsdShade.Shader.Define(st, '/World/Looks/clay/s')
    sh.CreateIdAttr('UsdPreviewSurface')
    sh.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).Set((0.30, 0.30, 0.30))
    sh.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(0.95)
    mat.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), 'surface')
    UsdShade.MaterialBindingAPI.Apply(world).Bind(mat, UsdShade.Tokens.strongerThanDescendants)
    az, el = (math.radians(float(v)) for v in a.sun.split(','))
    sun_dir = Gf.Vec3d(math.sin(az) * math.cos(el), math.sin(el), -math.cos(az) * math.cos(el))
    sun = UsdLux.DistantLight.Define(st, '/World/Sun')
    sun.CreateIntensityAttr(1.0)          # normalised: irradiance on a face square to the sun
    sun.CreateNormalizeAttr(True)
    sun.CreateAngleAttr(0.53)
    sun.CreateColorAttr(Gf.Vec3f(1.0, 0.96, 0.9))
    # a distant light shines down its -Z: aim its -Z away from the sun
    m = Gf.Matrix4d().SetLookAt(Gf.Vec3d(0, 0, 0), -sun_dir, Gf.Vec3d(0, 1, 0)).GetInverse()
    UsdGeom.Xformable(sun).AddTransformOp().Set(m)
    dome = UsdLux.DomeLight.Define(st, '/World/Sky')
    dome.CreateIntensityAttr(0.035)       # a clear sky gives a quarter of a low sun's light on flat ground
    dome.CreateColorAttr(Gf.Vec3f(0.55, 0.68, 0.95))
    cam = UsdGeom.Camera.Define(st, '/World/Cam')
    cam.CreateFocalLengthAttr(a.focal)
    W, H = (int(v) for v in a.size.split('x'))
    cam.CreateHorizontalApertureAttr(36.0)
    cam.CreateVerticalApertureAttr(36.0 * H / W)
    cam.CreateClippingRangeAttr(Gf.Vec2f(0.05, 100000))
    UsdGeom.Xformable(cam).AddTransformOp().Set(Gf.Matrix4d().SetLookAt(eye, look, Gf.Vec3d(0, 1, 0)).GetInverse())
    rs = st.DefinePrim('/Render/frame', 'RenderSettings')
    rs.CreateRelationship('camera').SetTargets([Sdf.Path('/World/Cam')])
    rs.CreateAttribute('resolution', Sdf.ValueTypeNames.Int2).Set(Gf.Vec2i(W, H))
    rs.CreateAttribute('karma:global:diffuselimit', Sdf.ValueTypeNames.Int).Set(3)
    st.GetRootLayer().Save()
    exr = os.path.join(a.out, 'frame.exr')
    cmd = [os.path.join(HB, 'husk.exe'), '--renderer', 'BRAY_HdKarmaXPU', '--settings', '/Render/frame', '--pixel-samples', str(a.spp),
           '--output', exr, '--make-output-path', os.path.join(a.out, 'clay.usda')]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(r.stdout[-2000:] + r.stderr[-2000:])
    tonemap(exr, os.path.join(a.out, 'frame.png'))
    json.dump(dict(vars(a), seconds=round(time.time() - t0, 1)), open(os.path.join(a.out, 'settings.json'), 'w'), indent=1)
    print(os.path.join(a.out, 'frame.png'), f'{time.time() - t0:.0f}s')


if __name__ == '__main__':
    main()
