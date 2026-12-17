"""The surfaces' test rig: every surface is judged here, at true size, before
it goes on the land.

    hython rig.py SURFACE [--cam 03,17,12] [--sun 10,60] [--res 960x540]
                  [--spp 64] [--engine xpu] [--out DIR] [--lock] [--minutes 20]

A 6 m square patch of the surface, truly displaced (Karma dices it to about
a pixel), with a grey ball (18 %) and a chrome ball, a ColorChecker
(24 patches, their published sRGB values) and a one-metre ruler in 10 cm
bands. Three cameras on a full-frame sensor:
  03  0.3 m up, 50 mm, 15 degrees down    (the `ground` shot's height)
  17  1.7 m up, 35 mm, 35 degrees down    (a person looking down)
  12  12 m up, 85 mm, 60 degrees down     (the whole patch)
The sun comes from the side of the view (90 degrees off it) at each
altitude asked, with a clear sky dome; light only, no sky picture: the sky
itself is tat-weather's.

Each frame is developed as one camera would take it (develop.py: the sky
lane's camera, Daylight white balance, an incident meter on a level 18 %
card, a photographic tone). Writes SURFACE-<cam>-<sun>.exr and .jpg, and
rig.json with the settings. A render of more than two minutes takes one of
the desktop's card places (--lock; QUEUE.md in the houdini-space folder), logs its start
and end in queue.log, and lets the place go when it ends or fails.
"""
import argparse
import json
import math
import os
import shutil
import subprocess
import sys
import time

import numpy as np

import develop

SHARED = os.environ.get('TAT_SHARED', os.path.expanduser('~/tatooine-master'))
HFS = os.environ.get('HFS', r'C:\Program Files\Side Effects Software\Houdini 22.0.508')
SPACE = r'C:\houdini-space'
PLACES = ['gpu.lock', 'gpu-2.lock', 'gpu-3.lock']        # the desktop's card places (QUEUE.md there): any free one

# ColorChecker Classic, sRGB 8-bit (X-Rite, after 2009), row by row
CHECKER = [(115, 82, 68), (194, 150, 130), (98, 122, 157), (87, 108, 67), (133, 128, 177), (103, 189, 170),
           (214, 126, 44), (80, 91, 166), (193, 90, 99), (94, 60, 108), (157, 188, 64), (224, 163, 46),
           (56, 61, 150), (70, 148, 73), (175, 54, 60), (231, 199, 31), (187, 86, 149), (8, 133, 161),
           (243, 243, 242), (200, 200, 200), (160, 160, 160), (122, 122, 121), (85, 85, 85), (52, 52, 52)]

LUMA = np.array([0.2126, 0.7152, 0.0722])

CAMS = {
    '03': dict(pos=(-2.6, 0.3, 0.0), pitch=-15.0, yaw=0.0, focal=50.0),
    '17': dict(pos=(-2.8, 1.7, 0.2), pitch=-35.0, yaw=0.0, focal=35.0),
    '12': dict(pos=(-6.93, 12.0, 0.0), pitch=-60.0, yaw=0.0, focal=85.0),
}


def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def build(path, surface, sun_alt, look_usd, bound, res, camname, sun_az=45.0, high=None):
    from pxr import Usd, UsdGeom, UsdLux, UsdShade, UsdRender, Sdf, Gf, Vt
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    stage.GetRootLayer().subLayerPaths.append(look_usd.replace('\\', '/'))
    UsdGeom.Xform.Define(stage, '/World')
    UsdGeom.Xform.Define(stage, '/World/Rig')

    # the patch: 6 m, a 2 cm grid that Karma dices further
    n, size = 300, 6.0
    xs = np.linspace(-size / 2, size / 2, n + 1, dtype=np.float32)
    X, Z = np.meshgrid(xs, xs)
    pts = np.stack([X.ravel(), np.zeros(X.size, np.float32), Z.ravel()], 1)
    i = np.arange(n)
    a = (i[:, None] * (n + 1) + i[None, :]).ravel()
    idx = np.stack([a, a + n + 1, a + n + 2, a + 1], 1).ravel()
    mesh = UsdGeom.Mesh.Define(stage, '/World/Rig/patch')
    mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(pts))
    mesh.CreateFaceVertexCountsAttr(Vt.IntArray([4] * (n * n)))
    mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(idx.astype(np.int32)))
    mesh.CreateSubdivisionSchemeAttr('none')
    mesh.CreateNormalsAttr(Vt.Vec3fArray([(0, 1, 0)] * len(pts)))
    mesh.SetNormalsInterpolation('vertex')
    mesh.CreateExtentAttr([(-3, -bound, -3), (3, bound, 3)])
    pv = UsdGeom.PrimvarsAPI(mesh)
    pv.CreatePrimvar('karma:object:displacementbound', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(bound)
    pv.CreatePrimvar('karma:object:dicingquality', Sdf.ValueTypeNames.Float, UsdGeom.Tokens.constant).Set(1.0)
    UsdShade.MaterialBindingAPI.Apply(mesh.GetPrim()).Bind(UsdShade.Material(stage.GetPrimAtPath(f'/World/Looks/{surface}')))

    def plain(name, rgb, rough=0.5, metal=0.0):
        m = UsdShade.Material.Define(stage, f'/World/Rig/Looks/{name}')
        s = UsdShade.Shader.Define(stage, f'/World/Rig/Looks/{name}/s')
        s.CreateIdAttr('ND_standard_surface_surfaceshader')
        s.CreateInput('base_color', Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*rgb))
        s.CreateInput('specular_roughness', Sdf.ValueTypeNames.Float).Set(rough)
        s.CreateInput('metalness', Sdf.ValueTypeNames.Float).Set(metal)
        s.CreateOutput('out', Sdf.ValueTypeNames.Token)
        m.CreateSurfaceOutput('mtlx').ConnectToSource(s.ConnectableAPI(), 'out')
        return m

    def box(path, centre, dims, mat):
        c = UsdGeom.Cube.Define(stage, path)
        c.CreateSizeAttr(1.0)
        x = UsdGeom.Xformable(c)
        x.AddTranslateOp().Set(Gf.Vec3d(*centre))
        x.AddScaleOp().Set(Gf.Vec3f(*dims))
        UsdShade.MaterialBindingAPI.Apply(c.GetPrim()).Bind(mat)

    def ball(path, centre, r, mat):
        s = UsdGeom.Sphere.Define(stage, path)
        s.CreateRadiusAttr(r)
        UsdGeom.Xformable(s).AddTranslateOp().Set(Gf.Vec3d(*centre))
        UsdShade.MaterialBindingAPI.Apply(s.GetPrim()).Bind(mat)

    top = high if high is not None else bound * 0.6     # props rest on the surface's high points
    ball('/World/Rig/grey', (-0.55, top + 0.09, 0.42), 0.09, plain('grey18', (0.18, 0.18, 0.18), 0.45))
    ball('/World/Rig/chrome', (-0.55, top + 0.09, 0.66), 0.09, plain('chrome', (0.92, 0.92, 0.92), 0.02, 1.0))
    # the ruler: 1 m, 10 cm bands
    black, white = plain('black', (0.035, 0.035, 0.035), 0.6), plain('white', (0.80, 0.80, 0.78), 0.6)
    for k in range(10):
        box(f'/World/Rig/ruler/b{k}', (-1.75 + 0.1 * k + 0.05, top + 0.003, -0.38), (0.1, 0.006, 0.04), white if k % 2 else black)
    # the ColorChecker: a black board, 4 rows of 6 patches of 4 cm
    box('/World/Rig/chart/board', (-1.15, top + 0.004, 0.55), (0.28, 0.008, 0.19), plain('board', (0.02, 0.02, 0.02), 0.7))
    for k, rgb in enumerate(CHECKER):
        r_, c_ = divmod(k, 6)
        box(f'/World/Rig/chart/p{k:02d}', (-1.15 - 0.1125 + c_ * 0.045, top + 0.0085, 0.55 - 0.0675 + r_ * 0.045),
            (0.04, 0.001, 0.04), plain(f'cc{k:02d}', tuple(lin(v) for v in rgb), 0.55))
    # what lies beyond the patch, for the light it bounces (never in frame)
    far = UsdGeom.Mesh.Define(stage, '/World/Rig/surround')
    far.CreatePointsAttr([(-500, -bound - 0.01, -500), (500, -bound - 0.01, -500), (500, -bound - 0.01, 500), (-500, -bound - 0.01, 500)])
    far.CreateFaceVertexCountsAttr([4])
    far.CreateFaceVertexIndicesAttr([0, 3, 2, 1])
    UsdShade.MaterialBindingAPI.Apply(far.GetPrim()).Bind(plain('surround', (0.33, 0.27, 0.2), 0.9))

    # the sun from the side of the view, and the sky's light
    sun = UsdLux.DistantLight.Define(stage, '/World/Lights/sun')
    sun.CreateAngleAttr(0.53)
    sun.CreateIntensityAttr(1.0)
    sun.CreateNormalizeAttr(True)
    # the sun's colour through the air, linear Rec.709, luminance 1: redder low down (longer air path)
    sun_rgb, sky_rgb, sky_ratio, e_flat = develop.light(sun_alt)
    sun.CreateColorAttr(Gf.Vec3f(*sun_rgb))
    x = UsdGeom.Xformable(sun)
    x.AddRotateYOp().Set(-sun_az)                       # 0: from +z, straight across the views (they look along +x); 90: from behind the camera
    x.AddRotateXOp().Set(-sun_alt)
    dome = UsdLux.DomeLight.Define(stage, '/World/Lights/sky')
    dome.CreateIntensityAttr(sky_ratio / math.pi)
    dome.CreateColorAttr(Gf.Vec3f(*sky_rgb))

    c = CAMS[camname]
    cam = UsdGeom.Camera.Define(stage, f'/World/Cameras/rig{camname}')
    w, h = res
    cam.CreateFocalLengthAttr(c['focal'])
    cam.CreateHorizontalApertureAttr(36.0)
    cam.CreateVerticalApertureAttr(36.0 * h / w)
    cam.CreateClippingRangeAttr(Gf.Vec2f(0.02, 5000))
    x = UsdGeom.Xformable(cam)
    x.AddTranslateOp().Set(Gf.Vec3d(*c['pos']))
    x.AddRotateYOp().Set(-90.0 + c['yaw'])             # a USD camera looks down -z; turn it to look along +x
    x.AddRotateXOp().Set(c['pitch'])

    rs = UsdRender.Settings.Define(stage, '/Render/settings')
    rs.CreateResolutionAttr(Gf.Vec2i(w, h))
    rs.CreateCameraRel().SetTargets([cam.GetPath()])
    stage.SetDefaultPrim(stage.GetPrimAtPath('/World'))
    stage.GetRootLayer().Save()
    return e_flat                                       # what falls on a level card: it sets the exposure


def card_free():
    """QUEUE.md's test before a card job: 8 GB of the card free and its use under 85 %."""
    try:
        q = subprocess.run(['nvidia-smi', '--query-gpu=memory.total,memory.used,utilization.gpu', '--format=csv,noheader,nounits'],
                           capture_output=True, text=True, timeout=60).stdout.split(',')
        total, used, util = (float(v) for v in q[:3])
        return total - used >= 8192 and util < 85
    except Exception:
        return True


def queue_log(job, what, minutes):
    with open(os.path.join(SPACE, 'queue.log'), 'a', encoding='utf-8') as f:
        f.write(f'{time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())} | tat-surfaces | {job} | {what} | {minutes}\n')


def take_place(job, expect_min):
    """Take any free card place (creating its folder takes it), with a job.txt
    inside; wait while all are held or the card is busy. Returns the folder."""
    while True:
        if card_free():
            for name in PLACES:
                place = os.path.join(SPACE, name)
                try:
                    os.mkdir(place)
                except FileExistsError:
                    continue
                with open(os.path.join(place, 'job.txt'), 'w') as f:
                    f.write(f'lane: tat-surfaces\npid: {os.getpid()}\nstarted: {time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}\n'
                            f'what: {job}\nminutes: {expect_min}\n')
                queue_log(job, 'start', expect_min)
                print('took', place, flush=True)
                return place
        print('every card place held or the card busy, waiting', flush=True)
        time.sleep(60)


def release_place(place, job, t0):
    shutil.rmtree(place, ignore_errors=True)
    queue_log(job, 'end', f'{(time.time() - t0) / 60:.1f}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('surface')
    ap.add_argument('--cam', default='03,17,12')
    ap.add_argument('--sun', default='10,60')
    ap.add_argument('--res', default='960x540')
    ap.add_argument('--spp', type=int, default=64)
    ap.add_argument('--sunaz', type=float, default=45.0, help='degrees from across the view (0) toward behind the camera (90)')
    ap.add_argument('--engine', default='xpu')
    ap.add_argument('--out', default=None)
    ap.add_argument('--lock', action='store_true', help='take a card place (C:\\houdini-space, QUEUE.md) for the run')
    ap.add_argument('--minutes', type=int, default=20, help='the run\'s expected length, written in the place')
    a = ap.parse_args()
    from pxr import Usd
    look = os.path.join(SHARED, 'surfaces', 'surfaces.usda')
    looks = Usd.Stage.Open(look)
    lp = looks.GetPrimAtPath(f'/World/Looks/{a.surface}')
    bound = float(lp.GetCustomDataByKey('tat:displacementBoundM'))
    high = lp.GetCustomDataByKey('tat:highM')
    res = tuple(int(v) for v in a.res.split('x'))
    out = a.out or os.path.join(SHARED, 'surfaces', a.surface, 'rig')
    os.makedirs(out, exist_ok=True)
    log = []
    place, job, t_start = None, f'rig {a.surface} {a.res} {a.spp}spp (Karma XPU)', time.time()
    if a.lock:
        place = take_place(job, a.minutes)
    try:
        for sun_alt in [float(s) for s in a.sun.split(',')]:
            for camname in a.cam.split(','):
                tag = f'{a.surface}-{camname}-sun{int(sun_alt):02d}-{res[0]}'
                usd = os.path.join(out, tag + '.usda')
                if os.path.exists(usd):
                    os.remove(usd)
                e_flat = build(usd, a.surface, sun_alt, look, bound, res, camname, a.sunaz, high)
                exr = os.path.join(out, tag + '.exr')
                t0 = time.time()
                cmd = [os.path.join(HFS, 'bin', 'husk.exe'), '--engine', a.engine, '-p', str(a.spp), '-c', f'/World/Cameras/rig{camname}',
                       '-r', str(res[0]), str(res[1]), '-o', exr, '--no-mplay', '--make-output-path', usd]
                r = subprocess.run(cmd, capture_output=True, text=True, creationflags=getattr(subprocess, 'BELOW_NORMAL_PRIORITY_CLASS', 0))
                dt = time.time() - t0
                if r.returncode != 0 or not os.path.exists(exr):
                    print(r.stdout[-3000:], r.stderr[-3000:])
                    raise SystemExit(f'husk failed on {tag}')
                view = develop.develop_exr(exr, exr[:-4] + '.jpg', e_flat)
                print(f'{tag}: {dt:.0f}s -> {exr[:-4]}.jpg', flush=True)
                log.append({'frame': tag + '.jpg', 'surface': a.surface, 'camera': CAMS[camname], 'sunAltDeg': sun_alt, 'sunAzFromSideDeg': a.sunaz,
                            'res': res, 'spp': a.spp, 'engine': a.engine, 'seconds': round(dt), 'view': view, 'boundM': bound})
    finally:
        if place:
            release_place(place, job, t_start)
    with open(os.path.join(out, 'rig.json'), 'w', encoding='utf-8') as f:
        json.dump(log, f, indent=1)


if __name__ == '__main__':
    main()
