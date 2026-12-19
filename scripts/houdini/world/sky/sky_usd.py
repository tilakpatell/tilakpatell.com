"""Publish the sky: the solved domes and the two suns as one USD layer, a variant a setting.

Run with Houdini's Python, after make_sky.py:
  hython scripts/houdini/world/sky/sky_usd.py --build C:/Users/tilak/tatooine-master/sky/build \
      --out C:/Users/tilak/tatooine-master/sky

Writes <out>/<setting>/dome.exr (half float, linear Rec.709, cd/m2) and <out>/sky.usd (text):
  /World/Sky                    variant set 'setting': morning, noon, sunset (default noon)
  /World/Sky/Dome               DomeLight, the sky solved from the air; seen by the camera
  /World/Sky/TatooI, TatooII    DistantLights of the suns' true angular size and colour, seen by the camera
Units: a DistantLight's intensity is its disc's radiance (measured in Karma XPU: a white
Lambert card square to a light of intensity 1 and angle 0.53 deg returns 2.13e-5, its
solid angle over pi), so intensity = illuminance / solid angle; the dome's texture is
radiance. Each light has an exposure of -13, so a render's values are cd/m2 x 2^-13. Y-up, metres; x east, z = -north.
Publishing writes beside the old file under a new name and renames over it, keeping
the last two in old/.
"""
import argparse
import json
import math
import os
import shutil
import time

import numpy as np
import OpenImageIO as oiio
from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux

SETTINGS = ("morning", "noon", "sunset")
# Every light carries this exposure, so a render holds cd/m2 x 2^-13 (noon sand about 1.8):
# Karma clamps indirect samples at its colour limit (10 by default), which absolute cd/m2
# (a noon sky is thousands) would hit everywhere; scaled, the limit only tames the suns' glints.
RENDER_EXPOSURE = -13.0


def write_exr(path, rgb):
    h, w = rgb.shape[:2]
    spec = oiio.ImageSpec(w, h, 3, oiio.HALF)
    spec.attribute("compression", "zip")
    tmp = path + ".new.exr"
    o = oiio.ImageOutput.create(tmp)
    o.open(tmp, spec)
    o.write_image(np.ascontiguousarray(rgb, np.float32))
    o.close()
    os.replace(tmp, path)


def disc_solid_angle(radius_deg):
    return 2 * math.pi * (1 - math.cos(math.radians(radius_deg)))


def aim(xf, direction):
    """Rotate a light (which shines along its -Z) so it shines along -direction (from the sun toward the ground)."""
    d = Gf.Vec3d(*direction).GetNormalized()
    rot = Gf.Rotation(Gf.Vec3d(0, 0, 1), d)  # +Z of the light points at the sun
    xf.ClearXformOpOrder()
    xf.AddOrientOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Quatd(rot.GetQuat()))


def define_lights(stage, root, info, dome_path):
    dome = UsdLux.DomeLight.Define(stage, root.AppendChild("Dome"))
    dome.CreateTextureFileAttr(Sdf.AssetPath(dome_path))
    dome.CreateTextureFormatAttr("latlong")
    dome.CreateIntensityAttr(1.0)
    dome.CreateExposureAttr(RENDER_EXPOSURE)
    dome.CreateNormalizeAttr(False)
    dome.GetPrim().CreateAttribute("karma:light:renderlightgeo", Sdf.ValueTypeNames.Bool).Set(True)
    for s in info["suns"]:
        name = s["name"].replace(" ", "")
        light = UsdLux.DistantLight.Define(stage, root.AppendChild(name))
        rgb = np.array(s["rgbLux"])
        lux = float(0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2])
        colour = rgb / lux if lux > 0 else np.ones(3)
        omega = disc_solid_angle(s["angularRadiusDeg"])
        light.CreateAngleAttr(2 * s["angularRadiusDeg"])
        light.CreateIntensityAttr(lux / omega if lux > 0 else 0.0)
        light.CreateColorAttr(Gf.Vec3f(*[float(c) for c in colour]))
        light.CreateExposureAttr(RENDER_EXPOSURE)
        light.CreateNormalizeAttr(False)
        light.GetPrim().CreateAttribute("karma:light:renderlightgeo", Sdf.ValueTypeNames.Bool).Set(True)
        aim(UsdGeom.Xformable(light), s["direction"])
        prim = light.GetPrim()
        prim.SetCustomDataByKey("illuminanceNormalLux", lux)
        prim.SetCustomDataByKey("elevationDeg", s["elevationDeg"])
        prim.SetCustomDataByKey("azimuthDeg", s["azimuthDeg"])


def publish(out, build):
    os.makedirs(out, exist_ok=True)
    infos = {}
    for s in SETTINGS:
        src = os.path.join(build, s)
        if not os.path.exists(os.path.join(src, "dome.npy")):
            continue
        rgb = np.load(os.path.join(src, "dome.npy"))
        d = os.path.join(out, s)
        os.makedirs(d, exist_ok=True)
        write_exr(os.path.join(d, "dome.exr"), rgb)
        with open(os.path.join(src, "suns.json"), encoding="utf-8") as f:
            infos[s] = json.load(f)
        shutil.copyfile(os.path.join(src, "suns.json"), os.path.join(d, "suns.json"))
    final = os.path.join(out, "sky.usd")
    tmp = os.path.join(out, "sky.new.usd")
    if os.path.exists(tmp):
        os.remove(tmp)
    # .usd, as the plan names it, written as text so a person can read it
    stage = Usd.Stage.Open(Sdf.Layer.CreateNew(tmp, args={"format": "usda"}))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    world = UsdGeom.Xform.Define(stage, "/World")
    stage.SetDefaultPrim(world.GetPrim())
    sky = UsdGeom.Xform.Define(stage, "/World/Sky")
    vset = sky.GetPrim().GetVariantSets().AddVariantSet("setting")
    for s, info in infos.items():
        vset.AddVariant(s)
        vset.SetVariantSelection(s)
        with vset.GetVariantEditContext():
            define_lights(stage, sky.GetPath(), info, f"./{s}/dome.exr")
            sky.GetPrim().SetCustomDataByKey(f"{s}:levelLux", info["levelLux"])
    vset.SetVariantSelection("noon" if "noon" in infos else next(iter(infos)))
    stage.GetRootLayer().customLayerData = {
        "madeBy": "scripts/houdini/world/sky/sky_usd.py",
        "recipe": "scripts/houdini/world/recipes/tatooine/sky.json",
        "units": "lights in lux with an exposure of -13, so renders are linear Rec.709 cd/m2 x 2^-13",
        "renderScale": 2.0 ** RENDER_EXPOSURE,
        "made": time.strftime("%Y-%m-%dT%H:%M:%S"),
    }
    stage.GetRootLayer().Save()
    old = os.path.join(out, "old")
    os.makedirs(old, exist_ok=True)
    if os.path.exists(final):
        olds = sorted(f for f in os.listdir(old) if f.startswith("sky."))
        for f in olds[:-1]:
            os.remove(os.path.join(old, f))
        shutil.copyfile(final, os.path.join(old, f"sky.{time.strftime('%Y%m%d-%H%M%S')}.usd"))
    os.replace(tmp, final)
    return final, infos


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--build", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    path, infos = publish(a.out, a.build)
    print(path, {k: round(v["levelLux"]) for k, v in infos.items()})
