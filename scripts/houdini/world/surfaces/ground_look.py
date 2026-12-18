"""A look at a shot's ground patch alone, before the scene draws it: the
patch's mesh and material (ground_usd.py), through the shot's own camera
(stage/cameras.usda) or a low one, under the rig's sun and sky, developed as
the rig develops (develop.py).

    hython ground_look.py ground --sun 10 --res 3840x2160 --spp 48 --lock
    hython ground_look.py DIR --low                     (a patch's folder; a camera 0.3 m up)

--low puts a 50 mm camera 0.3 m over the patch, 10 m along the shot's
view from its camera, pitched 15 degrees down: the close-up the shot's own
camera is too far for. The sun comes from the side of the view, turned
--sunaz degrees toward behind the camera (the rig's 45 by default). Only the
patch is drawn: past its 40 m the sky's colour shows.
Writes look/<shot>-<cam>-sunNN-<width>.jpg (and its .exr, .usda) in the patch's folder.
"""
import argparse
import json
import math
import os
import re
import subprocess
import time

import numpy as np

import develop
import rig

SHARED = rig.SHARED


def shot_camera(name):
    txt = open(os.path.join(SHARED, 'stage', 'cameras.usda'), encoding='utf-8').read()
    m = re.search(r'def Camera "%s".*?float focalLength = ([\d.]+).*?xformOp:transform = \((.*?)\)\n' % re.escape(name), txt, re.S)
    nums = [float(v) for v in re.findall(r'-?\d+\.?\d*(?:e-?\d+)?', m.group(2))]
    M = np.array(nums).reshape(4, 4)
    return float(m.group(1)), M


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('shot')
    ap.add_argument('--sun', type=float, default=10.0)
    ap.add_argument('--sunaz', type=float, default=45.0)
    ap.add_argument('--res', default='1920x1080')
    ap.add_argument('--spp', type=int, default=32)
    ap.add_argument('--low', action='store_true')
    ap.add_argument('--lock', action='store_true')
    ap.add_argument('--minutes', type=int, default=15)
    a = ap.parse_args()
    from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux, UsdRender
    d = a.shot if os.path.isdir(a.shot) else os.path.join(SHARED, 'surfaces', 'ground', a.shot)
    info = json.load(open(os.path.join(d, 'ground.json'), encoding='utf-8'))
    shot = info['shot']
    focal, M = shot_camera(shot)
    pos, fwd = M[3, :3], -M[2, :3]
    f2 = np.array([fwd[0], fwd[2]]) / max(np.hypot(fwd[0], fwd[2]), 1e-9)      # along the ground (x, z)
    w, h = (int(v) for v in a.res.split('x'))
    camtag = 'low' if a.low else 'shot'

    out = os.path.join(d, 'look')
    os.makedirs(out, exist_ok=True)
    tag = f'{shot}-{camtag}-sun{int(a.sun):02d}-{w}'
    usd = os.path.join(out, tag + '.usda')
    if os.path.exists(usd):
        os.remove(usd)
    stage = Usd.Stage.CreateNew(usd)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    stage.GetRootLayer().subLayerPaths.append(os.path.join(d, info['usd']).replace('\\', '/'))
    UsdGeom.Xform.Define(stage, '/World')

    cam = UsdGeom.Camera.Define(stage, '/World/Look/cam')
    cam.CreateHorizontalApertureAttr(36.0)
    cam.CreateVerticalApertureAttr(36.0 * h / w)
    cam.CreateClippingRangeAttr(Gf.Vec2f(0.02, 5000))
    if a.low:
        ce = pos[0] + f2[0] * 10.0
        cz = pos[2] + f2[1] * 10.0
        hh = np.load(os.path.join(d, 'height.npy'), mmap_mode='r')
        c = int(round((ce - info['eastM']) / info['cellM']))
        r = int(round((info['northM'] + info['sizeM'] - (-cz)) / info['cellM']))
        y = float(hh[min(max(r, 0), hh.shape[0] - 1), min(max(c, 0), hh.shape[1] - 1)]) + 0.3
        cam.CreateFocalLengthAttr(50.0)
        yaw = math.degrees(math.atan2(-f2[0], -f2[1]))              # a USD camera looks down -z
        x = UsdGeom.Xformable(cam)
        x.AddTranslateOp().Set(Gf.Vec3d(ce, y, cz))
        x.AddRotateYOp().Set(yaw)
        x.AddRotateXOp().Set(-15.0)
    else:
        cam.CreateFocalLengthAttr(focal)
        UsdGeom.Xformable(cam).AddTransformOp().Set(Gf.Matrix4d(*M.ravel().tolist()))

    # the sun from the side of the view, turned toward behind the camera; a DistantLight shines down its -z
    side = np.array([f2[1], -f2[0]])                                   # the view's right, along the ground
    back = -f2
    az = math.radians(a.sunaz)
    g = side * math.cos(az) + back * math.sin(az)                      # toward the sun, along the ground
    alt = math.radians(a.sun)
    to_sun = np.array([g[0] * math.cos(alt), math.sin(alt), g[1] * math.cos(alt)])
    zax = to_sun / np.linalg.norm(to_sun)                              # the light's +z points at the sun
    xax = np.cross([0.0, 1.0, 0.0], zax)
    xax /= np.linalg.norm(xax)
    yax = np.cross(zax, xax)
    sun_rgb, sky_rgb, sky_ratio, e_flat = develop.light(a.sun)
    sun = UsdLux.DistantLight.Define(stage, '/World/Look/sun')
    sun.CreateAngleAttr(0.53)
    sun.CreateIntensityAttr(1.0)
    sun.CreateNormalizeAttr(True)
    sun.CreateColorAttr(Gf.Vec3f(*sun_rgb))
    UsdGeom.Xformable(sun).AddTransformOp().Set(Gf.Matrix4d(*xax, 0, *yax, 0, *zax, 0, 0, 0, 0, 1))
    dome = UsdLux.DomeLight.Define(stage, '/World/Look/sky')
    dome.CreateIntensityAttr(sky_ratio / math.pi)
    dome.CreateColorAttr(Gf.Vec3f(*sky_rgb))
    rs = UsdRender.Settings.Define(stage, '/Render/settings')
    rs.CreateResolutionAttr(Gf.Vec2i(w, h))
    rs.CreateCameraRel().SetTargets([cam.GetPath()])
    stage.SetDefaultPrim(stage.GetPrimAtPath('/World'))
    stage.GetRootLayer().Save()
    del stage

    job = f'ground look {tag} {a.spp}spp (Karma XPU)'
    place, t_start = (rig.take_place(job, a.minutes) if a.lock else None), time.time()
    try:
        exr = os.path.join(out, tag + '.exr')
        t0 = time.time()
        cmd = [os.path.join(rig.HFS, 'bin', 'husk.exe'), '--engine', 'xpu', '-p', str(a.spp), '-c', '/World/Look/cam',
               '-r', str(w), str(h), '-o', exr, '--no-mplay', '--make-output-path', usd]
        r = subprocess.run(cmd, capture_output=True, text=True, creationflags=getattr(subprocess, 'BELOW_NORMAL_PRIORITY_CLASS', 0))
        if r.returncode != 0 or not os.path.exists(exr):
            print(r.stdout[-3000:], r.stderr[-3000:])
            raise SystemExit(f'husk failed on {tag}')
        develop.develop_exr(exr, exr[:-4] + '.jpg', e_flat)
        print(f'{tag}: {time.time() - t0:.0f}s -> {exr[:-4]}.jpg', flush=True)
    finally:
        if place:
            rig.release_place(place, job, t_start)


if __name__ == '__main__':
    main()
