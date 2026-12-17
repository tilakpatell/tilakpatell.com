"""Render the five shots in the three lights, add the air, and develop them with the lane's one camera.

Run with Houdini's Python, after make_sky.py, sky_usd.py and aerial.py (for each setting and camera height):
  hython scripts/houdini/world/sky/shots.py --master C:/Users/tilak/tatooine-master \
      --shots walk ground wall over far --settings morning noon sunset --res 960 540 --samples 128 [--tag light]

For each shot and setting it writes renders/<date>-<shot>-<setting>[-tag]/:
  render.usda   sublayers stage/tatooine.usda (the scene's whole world), picks the sky's setting,
                and holds the render settings (beauty and camera depth)
  frame.exr     Karma XPU's beauty (cd/m2 x 2^-13) and depth
  frame.png     developed with the air added; frame-noair.png without it, for the before and after
  settings.json the shot, the setting, the suns, the exposure, the air table used, the times
The air table for a shot is the one nearest its camera's height above the ground under it.
"""
import argparse
import glob
import json
import os
import sys
import time

import numpy as np
from pxr import Sdf, Usd

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import apply_aerial as AA  # noqa: E402
import camera as C  # noqa: E402
import render as R  # noqa: E402

# the camera's height above the ground under it, for the air table: the region's datum is not a
# planet's sea level yet (tat-planet), so the shots' heights are taken over the floor of the mouth
FLOOR_Y = 88.0


def nearest_table(sky_dir, setting, height):
    tables = glob.glob(os.path.join(sky_dir, setting, "aerial-*.npz"))
    if not tables:
        return None
    hs = [(abs(float(os.path.basename(t).split("-")[-1][:-5]) - height), t) for t in tables]
    return min(hs)[1]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--master", required=True)
    ap.add_argument("--shots", nargs="+", default=["walk", "ground", "wall", "over", "far"])
    ap.add_argument("--settings", nargs="+", default=["morning", "noon", "sunset"])
    ap.add_argument("--res", nargs=2, type=int, default=[960, 540])
    ap.add_argument("--samples", type=int, default=128)
    ap.add_argument("--tag", default="")
    ap.add_argument("--white", type=float, default=5500)
    a = ap.parse_args()
    stage_file = os.path.join(a.master, "stage", "tatooine.usda").replace("\\", "/")
    sky_dir = os.path.join(a.master, "sky")
    date = time.strftime("%Y-%m-%d")
    for setting in a.settings:
        with open(os.path.join(sky_dir, setting, "suns.json"), encoding="utf-8") as f:
            info = json.load(f)
        for shot in a.shots:
            name = f"{date}-{shot}-{setting}" + (f"-{a.tag}" if a.tag else "")
            out = os.path.join(a.master, "renders", name)
            os.makedirs(out, exist_ok=True)
            usd = os.path.join(out, "render.usda")
            exr = os.path.join(out, "frame.exr")
            if os.path.exists(usd):
                os.replace(usd, usd + ".old")
            layer = Sdf.Layer.CreateNew(usd, args={"format": "usda"})
            layer.subLayerPaths.append(stage_file)
            stage = Usd.Stage.Open(layer)
            stage.SetEditTarget(layer)
            stage.GetPrimAtPath("/World/Sky").GetVariantSets().GetVariantSet("setting").SetVariantSelection(setting)
            cam_path = f"/World/Cameras/{shot}"
            R.add_settings(stage, "shot", cam_path, a.res, a.samples, exr)
            layer.Save()
            cam = R.camera_info(stage, cam_path, a.res)
            secs, r = R.run(usd, "shot")
            if not os.path.exists(exr):
                print(shot, setting, "render failed", r.stderr[-1500:])
                continue
            rgb, depth = R.read_frame(exr)
            height = max(0.3, cam["position"][1] - FLOOR_Y)
            table_path = nearest_table(sky_dir, setting, height)
            dirs, cos_axis = R.pixel_rays(cam, a.res)
            pic0, dev = C.develop(rgb, info["levelLux"], white_K=a.white)
            R.write_png(os.path.join(out, "frame-noair.png"), pic0)
            if table_path:
                aired = AA.apply(rgb, depth, dirs, cos_axis, AA.load(table_path))
                pic, _ = C.develop(aired, info["levelLux"], white_K=a.white)
                R.write_png(os.path.join(out, "frame.png"), pic)
            settings = {
                "shot": shot, "setting": setting, "weather": info.get("weather"), "aod550": info.get("aod550"),
                "stage": stage_file, "camera": cam, "cameraHeightOverFloorM": height,
                "suns": [{k: s[k] for k in ("name", "elevationDeg", "azimuthDeg", "normalLux")} for s in info["suns"]],
                "levelLux": info["levelLux"], "develop": dev, "airTable": table_path,
                "renderer": "Karma XPU", "samples": a.samples, "res": a.res, "renderSeconds": round(secs, 1),
                "depthHits": float(np.isfinite(depth).mean()) if depth is not None else None,
            }
            with open(os.path.join(out, "settings.json"), "w", encoding="utf-8") as f:
                json.dump(settings, f, indent=1)
            print(name, f"{secs:.0f} s", "air:", os.path.basename(table_path) if table_path else None)


if __name__ == "__main__":
    main()
