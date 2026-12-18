"""A test card for the air: grey (0.18) and white (0.8) boards at 1, 5, 20 and 60 km, each the same size
in the frame, under the real sky, with the air added from the tables. It shows what the land cannot yet:
the region stand-in reaches only about 12 km.

Run with Houdini's Python, after sky_usd.py and aerial.py:
  hython scripts/houdini/world/sky/airboards.py --master C:/Users/tilak/tatooine-master --settings noon
       [--height 30] [--look <azimuth deg>] [--res 960 540] [--samples 32]

For each setting it writes renders/<date>-airboards-<setting>/: render.usda, frame.exr, frame-noair.png,
frame.png and boards.json, which has for each board the grey and white with and without the air, the
sky beside it, and the board's contrast against that sky (Koschmieder's 2% is the edge of seeing).
The camera looks level, by default 150 degrees from the first sun, so the boards are lit from behind
the camera's shoulder.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import apply_aerial as AA  # noqa: E402
import calibrate as K  # noqa: E402
import camera as C  # noqa: E402
import render as R  # noqa: E402
import shots as S  # noqa: E402

DISTANCES_M = (1000.0, 5000.0, 20000.0, 60000.0)
SPREAD_DEG = 9.0          # between the boards' middles, across the frame
BOARD_DEG = 5.0           # each board's width in the frame; half grey, half white
FOCAL = 35.0


def direction(az_deg, el_deg=0.0):
    """(east, up, -north) from an azimuth clockwise from north and an elevation."""
    a, e = math.radians(az_deg), math.radians(el_deg)
    return np.array([math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)])


def build(stage, look_az, height, res):
    grey = K.preview(stage, "/World/Looks/grey18", (0.18, 0.18, 0.18))
    white = K.preview(stage, "/World/Looks/white80", (0.8, 0.8, 0.8))
    cam = np.array([0.0, height, 0.0])
    boards = []
    for i, d in enumerate(DISTANCES_M):
        az = look_az + (i - 1.5) * SPREAD_DEG
        fwd = direction(az)
        right = np.cross(fwd, [0.0, 1.0, 0.0])
        right /= np.linalg.norm(right)
        w = 2 * d * math.tan(math.radians(BOARD_DEG / 2))
        c = cam + fwd * d
        # left half grey, right half white, both facing the camera
        K.quad(stage, f"/World/Boards/b{i}/grey", c - right * w / 4, right, [0, 1, 0], w / 2, w * 0.6, grey)
        K.quad(stage, f"/World/Boards/b{i}/white", c + right * w / 4, right, [0, 1, 0], w / 2, w * 0.6, white)
        boards.append({"distanceM": d, "azimuthDeg": az, "widthM": w})
    camp = UsdGeom.Camera.Define(stage, "/World/Cameras/airboards")
    camp.CreateFocalLengthAttr(FOCAL)
    camp.CreateHorizontalApertureAttr(36.0)
    camp.CreateVerticalApertureAttr(36.0 * res[1] / res[0])
    camp.CreateClippingRangeAttr(Gf.Vec2f(0.5, 400000))
    target = cam + direction(look_az) * 100.0
    m = Gf.Matrix4d().SetLookAt(Gf.Vec3d(*map(float, cam)), Gf.Vec3d(*map(float, target)), Gf.Vec3d(0, 1, 0)).GetInverse()
    UsdGeom.Xformable(camp).AddTransformOp().Set(m)
    return boards


def project(cam, res, p):
    """Pixel (col, row) of a world point for camera_info's camera."""
    v = np.array(p) - np.array(cam["position"])
    back = np.array(cam["back"])
    z = -v @ back
    fx = cam["focalMm"] / cam["apertureMm"][0] * res[0]
    return res[0] / 2 + v @ np.array(cam["right"]) / z * fx, res[1] / 2 - v @ np.array(cam["up"]) / z * fx


def measure(rgb, depth, cam, res, boards, height):
    out = []
    for b in boards:
        fwd = direction(b["azimuthDeg"])
        right = np.cross(fwd, [0.0, 1.0, 0.0])
        right /= np.linalg.norm(right)
        c = np.array([0.0, height, 0.0]) + fwd * b["distanceM"]
        row = {"distanceM": b["distanceM"]}
        for name, off in (("grey", -0.25), ("white", 0.25)):
            col, r = project(cam, res, c + right * b["widthM"] * off)
            box = rgb[int(r) - 3:int(r) + 4, int(col) - 3:int(col) + 4].reshape(-1, 3)
            row[name] = [round(float(v), 1) for v in box.mean(0)]
        col, r = project(cam, res, c + np.array([0.0, b["widthM"] * 0.6, 0.0]))
        sky = rgb[int(r) - 3:int(r) + 4, int(col) - 3:int(col) + 4].reshape(-1, 3)
        row["skyAbove"] = [round(float(v), 1) for v in sky.mean(0)]
        y = lambda v: 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]  # noqa: E731
        row["greyContrast"] = round((y(row["grey"]) - y(row["skyAbove"])) / y(row["skyAbove"]), 3)
        row["whiteContrast"] = round((y(row["white"]) - y(row["skyAbove"])) / y(row["skyAbove"]), 3)
        out.append(row)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--master", required=True)
    ap.add_argument("--settings", nargs="+", default=["morning", "noon", "sunset"])
    ap.add_argument("--height", type=float, default=30.0)
    ap.add_argument("--look", type=float, default=None, help="azimuth in degrees; default the first sun's + 150")
    ap.add_argument("--res", nargs=2, type=int, default=[960, 540])
    ap.add_argument("--samples", type=int, default=32)
    ap.add_argument("--white", type=float, default=5500)
    a = ap.parse_args()
    sky_dir = os.path.join(a.master, "sky")
    date = time.strftime("%Y-%m-%d")
    for setting in a.settings:
        with open(os.path.join(sky_dir, setting, "suns.json"), encoding="utf-8") as f:
            info = json.load(f)
        look = a.look if a.look is not None else (info["suns"][0]["azimuthDeg"] + 150.0) % 360.0
        out = os.path.join(a.master, "renders", f"{date}-airboards-{setting}")
        os.makedirs(out, exist_ok=True)
        usd, exr = os.path.join(out, "render.usda"), os.path.join(out, "frame.exr")
        if os.path.exists(usd):
            os.replace(usd, usd + ".old")
        layer = Sdf.Layer.CreateNew(usd, args={"format": "usda"})
        layer.subLayerPaths.append(os.path.join(sky_dir, "sky.usd").replace("\\", "/"))
        stage = Usd.Stage.Open(layer)
        stage.SetEditTarget(layer)
        stage.GetPrimAtPath("/World/Sky").GetVariantSets().GetVariantSet("setting").SetVariantSelection(setting)
        boards = build(stage, look, a.height, a.res)
        R.add_settings(stage, "boards", "/World/Cameras/airboards", a.res, a.samples, exr)
        layer.Save()
        secs, r = R.run(usd, "boards")
        if not os.path.exists(exr):
            print(setting, "render failed", r.stderr[-1500:])
            continue
        cam = R.camera_info(stage, "/World/Cameras/airboards", a.res)
        rgb, depth = R.read_frame(exr)
        table_path = S.nearest_table(sky_dir, setting, a.height)
        dirs, cos_axis = R.pixel_rays(cam, a.res)
        aired = AA.apply(rgb, depth, dirs, cos_axis, AA.load(table_path))
        pic0, dev = C.develop(rgb, info["levelLux"], white_K=a.white)
        pic, _ = C.develop(aired, info["levelLux"], white_K=a.white)
        R.write_png(os.path.join(out, "frame-noair.png"), pic0)
        R.write_png(os.path.join(out, "frame.png"), pic)
        result = {
            "setting": setting, "lookAzimuthDeg": look, "cameraHeightM": a.height, "airTable": table_path,
            "noAir": measure(rgb, depth, cam, a.res, boards, a.height),
            "withAir": measure(aired, depth, cam, a.res, boards, a.height),
            "develop": dev, "renderSeconds": round(secs, 1), "samples": a.samples, "res": a.res,
            "units": "cd/m2, linear Rec.709",
        }
        with open(os.path.join(out, "boards.json"), "w", encoding="utf-8") as f:
            json.dump(result, f, indent=1)
        print(setting, f"{secs:.0f} s")
        for row in result["withAir"]:
            print(f"  {row['distanceM'] / 1000:g} km  grey {row['grey']}  white {row['white']}  sky {row['skyAbove']}"
                  f"  contrast grey {row['greyContrast']} white {row['whiteContrast']}")


if __name__ == "__main__":
    main()
