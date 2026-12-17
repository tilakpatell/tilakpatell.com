"""A clay render of a placement: one grey for land and stones, a low sun and
a sky, so only form and placement are judged (hython, Karma).

    hython clay.py TILE_DIR PLACED.usd OUT_DIR --box X0 Z0 SIZE
        --eye X,Z,UP --look X,Z,UP --focal 28 --sun AZ,ALT --res 1920x1080
        [--top] [--engine xpu] [--spp 64] [--land LAND.npz]

--top adds a second frame looking straight down on the box (orthographic).
--land: a work folder's carved land (land.npz) laid over the tile's.
Writes OUT_DIR/eye.exr (and top.exr); tonemap.py turns them into JPEGs.
"""
import argparse
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from tile import Tile  # noqa: E402


def land_points(T, x0, z0, size, step):
    n = int(size / step) + 1
    xs = x0 + np.arange(n) * step
    zs = z0 + np.arange(n) * step
    X, Z = np.meshgrid(xs, zs)
    H = T.height(X, Z)
    return np.stack([X, H, -Z], -1), n


def main():
    import hou
    from pxr import Gf, Sdf, UsdGeom, UsdLux, UsdShade
    ap = argparse.ArgumentParser()
    ap.add_argument('tile')
    ap.add_argument('placed')
    ap.add_argument('out')
    ap.add_argument('--box', nargs=3, type=float, required=True)
    ap.add_argument('--eye', default=None)
    ap.add_argument('--look', default=None)
    ap.add_argument('--focal', type=float, default=28)
    ap.add_argument('--sun', default='120,20')
    ap.add_argument('--res', default='1920x1080')
    ap.add_argument('--spp', type=int, default=64)
    ap.add_argument('--engine', default='xpu')
    ap.add_argument('--shot', default=None, help='a camera of the stage by name (walk, ground, wall, over, far)')
    ap.add_argument('--cameras', default=r'C:/Users/tilak/tatooine-master/stage/cameras.usda')
    ap.add_argument('--top', action='store_true')
    ap.add_argument('--toponly', action='store_true')
    ap.add_argument('--land', default=None)
    ap.add_argument('--landstep', type=float, default=0.25)
    ap.add_argument('--landpad', type=float, default=150.0)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    T = Tile.load(a.tile)
    if a.land:
        d = np.load(a.land)
        L = Tile(d['H'], {}, float(d['x0']), float(d['z0']), float(d['cell']))
    x0, z0, size = a.box

    # the land: fine over the box, coarse around it out to landpad
    hou.session.clay = dict(T=T, L=L if a.land else None, box=a.box, step=a.landstep, pad=a.landpad)
    g = hou.node('/obj').createNode('geo', 'land')
    py = g.createNode('python', 'mesh')
    py.parm('python').set('''
import hou, numpy as np
d = hou.session.clay
T, L = d['T'], d['L']
x0, z0, size = d['box']
geo = hou.pwd().geometry()
def hgt(X, Z):
    H = T.height(X, Z)
    if L is not None:
        inside = (X >= L.x0) & (X <= L.x0 + (L.n - 1) * L.cell) & (Z >= L.z0) & (Z <= L.z0 + (L.n - 1) * L.cell)
        H = np.where(inside, L.height(X, Z), H)
    return H
def patch(px0, pz0, psize, step, hole=None):
    n = int(psize / step) + 1
    xs = px0 + np.arange(n) * step
    zs = pz0 + np.arange(n) * step
    X, Z = np.meshgrid(xs, zs)
    H = hgt(X, Z)
    if hole is None:
        # the fine patch's rim lies on the coarse patch's edges: straight between its 2 m points, so no crack
        knots = np.arange(0, psize + 1e-6, 2.0)
        for r in (0, n - 1):
            H[r] = np.interp(X[r] - px0, knots, hgt(px0 + knots, np.full(knots.size, Z[r, 0])))
        for c in (0, n - 1):
            H[:, c] = np.interp(Z[:, c] - pz0, knots, hgt(np.full(knots.size, X[0, c]), pz0 + knots))
    base = len(geo.points())
    geo.createPoints(np.stack([X, H, -Z], -1).reshape(-1, 3).tolist())
    idx = np.arange(n * n).reshape(n, n) + base
    q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], -1).reshape(-1, 4)
    if hole is not None:
        cx = (X[:-1, :-1] + step / 2).ravel(); cz = (Z[:-1, :-1] + step / 2).ravel()
        keep = ~((cx > hole[0]) & (cx < hole[2]) & (cz > hole[1]) & (cz < hole[3]))
        q = q[keep]
    geo.createPolygons([tuple(int(i) for i in t[::-1]) for t in q])
patch(x0 - 2, z0 - 2, size + 4, d['step'])   # 2 m wider than the box: one coarse cell, the hole's rim
pad = d['pad']
patch(x0 - pad, z0 - pad, size + 2 * pad, 2.0, hole=(x0 - 2, z0 - 2, x0 + size + 2, z0 + size + 2))
''')
    st = hou.node('/stage')
    imp = st.createNode('sopimport', 'land')
    imp.parm('soppath').set(py.path())
    imp.parm('primpath').set('/land')
    sub = st.createNode('sublayer', 'placed')
    sub.parm('filepath1').set(a.placed.replace('\\', '/'))
    mrg = st.createNode('merge', 'merge')
    mrg.setInput(0, imp)
    mrg.setInput(1, sub)

    w, h = [int(v) for v in a.res.split('x')]
    az, alt = [float(v) for v in a.sun.split(',')]
    eye = [float(v) for v in a.eye.split(',')] if a.eye else None
    look = [float(v) for v in a.look.split(',')] if a.look else None
    hou.session.clay_view = dict(eye=eye, look=look, focal=a.focal, w=w, h=h, az=az, alt=alt, box=a.box,
                                 shot=a.shot, cameras=a.cameras.replace('\\', '/'))
    lop = st.createNode('pythonscript', 'clay')
    lop.setInput(0, mrg)
    lop.parm('python').set('''
import hou, math
from pxr import Gf, Sdf, UsdGeom, UsdLux, UsdShade
v = hou.session.clay_view
T = hou.session.clay['T']
stage = hou.pwd().editableStage()
mat = UsdShade.Material.Define(stage, '/materials/clay')
sh = UsdShade.Shader.Define(stage, '/materials/clay/surface')
sh.CreateIdAttr('UsdPreviewSurface')
sh.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(0.30, 0.30, 0.30))
sh.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(0.85)
mat.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), 'surface')
for p in ('/land', '/World'):
    prim = stage.GetPrimAtPath(p)
    if prim:
        UsdShade.MaterialBindingAPI.Apply(prim).Bind(mat, UsdShade.Tokens.strongerThanDescendants)
# the sun and the sky
sun = UsdLux.DistantLight.Define(stage, '/lights/sun')
sun.CreateIntensityAttr(9.0)
sun.CreateAngleAttr(0.53)
sun.CreateColorAttr(Gf.Vec3f(1.0, 0.95, 0.88))
xf = UsdGeom.Xformable(sun)
xf.AddRotateYOp().Set(180.0 - v['az'])
xf.AddRotateXOp().Set(-v['alt'])
dome = UsdLux.DomeLight.Define(stage, '/lights/sky')
dome.CreateIntensityAttr(0.35)
dome.CreateColorAttr(Gf.Vec3f(0.62, 0.72, 0.9))
def lookat(path, eye, look, focal, ortho=None):
    cam = UsdGeom.Camera.Define(stage, path)
    e = Gf.Vec3d(*eye); l = Gf.Vec3d(*look)
    up = Gf.Vec3d(0, 1, 0) if ortho is None else Gf.Vec3d(0, 0, -1)
    m = Gf.Matrix4d().SetLookAt(e, l, up).GetInverse()
    UsdGeom.Xformable(cam).AddTransformOp().Set(m)
    cam.CreateHorizontalApertureAttr(36.0 if ortho is None else ortho * 10)
    cam.CreateVerticalApertureAttr((36.0 if ortho is None else ortho * 10) * v['h'] / v['w'])
    cam.CreateFocalLengthAttr(focal)
    cam.CreateClippingRangeAttr(Gf.Vec2f(0.05, 100000))
    if ortho is not None:
        cam.CreateProjectionAttr(UsdGeom.Tokens.orthographic)
import numpy as np
if v['eye']:
    ex, ez, eu = v['eye']; lx, lz, lu = v['look']
    ey = float(T.height(np.array([ex]), np.array([ez]))[0]) + eu
    ly = float(T.height(np.array([lx]), np.array([lz]))[0]) + lu
    lookat('/cameras/eye', (ex, ey, -ez), (lx, ly, -lz), v['focal'])
if v.get('shot'):
    # the stage's own camera, as it is: its transform and lens
    from pxr import Usd
    cs = Usd.Stage.Open(v['cameras'])
    src = next(p for p in cs.Traverse() if p.GetName() == v['shot'] and p.GetTypeName() == 'Camera')
    sc = UsdGeom.Camera(src)
    cam = UsdGeom.Camera.Define(stage, '/cameras/eye')
    UsdGeom.Xformable(cam).AddTransformOp().Set(UsdGeom.Xformable(src).ComputeLocalToWorldTransform(Usd.TimeCode.Default()))
    ap = sc.GetHorizontalApertureAttr().Get() or 36.0
    cam.CreateHorizontalApertureAttr(ap)
    cam.CreateVerticalApertureAttr(ap * v['h'] / v['w'])
    cam.CreateFocalLengthAttr(sc.GetFocalLengthAttr().Get())
    cam.CreateClippingRangeAttr(Gf.Vec2f(0.05, 100000))
x0, z0, size = v['box']
cx, cz = x0 + size / 2, z0 + size / 2
lookat('/cameras/top', (cx, 2000.0, -cz), (cx, 0.0, -cz), 50.0, ortho=size)
''')
    k = st.createNode('karma', 'render')
    k.setInput(0, lop)
    k.parm('engine').set(a.engine)
    k.parm('samplesperpixel').set(a.spp)
    k.parm('diffuselimit').set(2)
    if k.parm('denoiser') is not None:
        k.parm('denoiser').set('oidn')
    shots = []
    if (a.eye or a.shot) and not a.toponly:
        shots.append(('eye', '/cameras/eye', w, h))
    if a.top or a.toponly:
        shots.append(('top', '/cameras/top', h, h))
    for name, cam, rw, rh in shots:
        hou.session.clay_view.update(w=rw, h=rh)
        try:
            lop.cook(force=True)
        except hou.OperationFailed:
            print('\n'.join(lop.errors() + mrg.errors() + imp.errors() + sub.errors() + py.errors()), flush=True)
            raise
        k.parm('camera').set(cam)
        k.parm('resolutionx').set(rw)
        k.parm('resolutiony').set(rh)
        exr = os.path.join(a.out, f'{name}.exr').replace('\\', '/')
        k.parm('picture').set(exr)
        t0 = time.time()
        k.parm('execute').pressButton()
        print(name, 'rendered in', round(time.time() - t0, 1), 's ->', exr, flush=True)
    hou.hipFile.save(os.path.join(a.out, 'clay.hip').replace('\\', '/'))


if __name__ == '__main__':
    main()
