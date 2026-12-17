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
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import apply_aerial as AA  # noqa: E402
import camera as C  # noqa: E402
import cirrus as CI  # noqa: E402
import render as R  # noqa: E402
import shade as SH  # noqa: E402

# the camera's height above the ground under it picks the air table. The ground is the land lane's
# height raster (land/<tile>/heights.json: rows north first, corner-aligned, x0 and z0 the south-west
# corner); outside every tile, this floor. The region's datum is not a planet's sea level yet (tat-planet).
FLOOR_Y = 88.0


def ground_under(master, x, north):
    path = os.path.join(master, "land", "mouth", "heights.json")
    if not os.path.exists(path):
        return FLOOR_Y
    with open(path, encoding="utf-8") as f:
        tiles = json.load(f)["tiles"]
    for t in tiles:
        n = t["samples"]
        step = t["size"] / (n - 1)
        col = (x - t["x0"]) / step
        row = (t["z0"] + t["size"] - north) / step
        if 0 <= col < n - 1 and 0 <= row < n - 1:
            h = np.load(os.path.join(os.path.dirname(path), t["file"]), mmap_mode="r")
            r0, c0 = int(row), int(col)
            a, b = row - r0, col - c0
            return float((1 - a) * ((1 - b) * h[r0, c0] + b * h[r0, c0 + 1]) + a * ((1 - b) * h[r0 + 1, c0] + b * h[r0 + 1, c0 + 1]))
    return FLOOR_Y


def add_grains(render_layer, path, out_dir):
    """Blown sand from streamers.py as USD points: true widths, velocities for the shutter, sand's colour.
    They go in a binary layer of their own beside the render's (millions of points as text made a 560 MB
    render.usda), sublayered first."""
    z = np.load(path)
    info = json.loads(str(z["info"]))
    usdc = os.path.join(out_dir, "grains.usdc")
    if os.path.exists(usdc):
        os.remove(usdc)
    stage = Usd.Stage.Open(Sdf.Layer.CreateNew(usdc))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    # The world sits kilometres from the origin, where float32 positions step in half-millimetres: grains a
    # quarter of a millimetre across could not be drawn there. So the points sit in a frame of their own at
    # the camera, in small numbers, and the renderer intersects them in that frame.
    p64 = np.asarray(z["positions"], np.float64)
    origin = np.round(np.median(p64, axis=0))
    frame = UsdGeom.Xform.Define(stage, "/World/Weather")
    frame.AddTranslateOp().Set(Gf.Vec3d(*map(float, origin)))
    pts = UsdGeom.Points.Define(stage, "/World/Weather/blownSand")
    p = (p64 - origin).astype(np.float32)
    pts.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(p))
    pts.CreateVelocitiesAttr(Vt.Vec3fArray.FromNumpy(z["velocities"].astype(np.float32)))
    pts.CreateWidthsAttr(Vt.FloatArray.FromNumpy(z["widths"].astype(np.float32)))
    pts.SetWidthsInterpolation(UsdGeom.Tokens.vertex)
    pts.CreateExtentAttr([Gf.Vec3f(*map(float, p.min(0) - 1)), Gf.Vec3f(*map(float, p.max(0) + 1))])
    prim = pts.GetPrim()
    prim.CreateAttribute("primvars:karma:object:geovelblur", Sdf.ValueTypeNames.Int).Set(1)
    mat = UsdShade.Material.Define(stage, "/World/Looks/sandGrain")
    sh = UsdShade.Shader.Define(stage, "/World/Looks/sandGrain/S")
    sh.CreateIdAttr("UsdPreviewSurface")
    sh.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*map(float, info["colourRec709"])))
    sh.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(0.6)
    mat.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), "surface")
    UsdShade.MaterialBindingAPI.Apply(prim).Bind(mat)
    stage.GetRootLayer().Save()
    render_layer.subLayerPaths.insert(0, "./grains.usdc")
    return info


def set_shutter(stage, cam_path, seconds):
    """A stills shutter, centred on the frame, for the points' velocity blur."""
    fps = stage.GetTimeCodesPerSecond()
    cam = UsdGeom.Camera(stage.GetPrimAtPath(cam_path))
    cam.GetShutterOpenAttr().Set(-0.5 * seconds * fps)
    cam.GetShutterCloseAttr().Set(0.5 * seconds * fps)


def add_cirrus(rgb, depth, dirs, cam, path, recipe):
    """The high thin cloud in the sky's pixels, as sharp as the frame (cirrus.py)."""
    h, w = dirs.shape[:2]
    pixel_rad = float(np.arccos(np.clip(np.dot(dirs[h // 2, w // 2], dirs[h // 2, w // 2 + 1]), -1, 1)))
    return CI.Cirrus(path, recipe).apply(rgb, depth, dirs, cam["position"], pixel_rad)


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
    ap.add_argument("--grains", default=None, help="an npz from streamers.py: blown sand as points in this render")
    ap.add_argument("--shutter", type=float, default=None, help="exposure time in seconds, e.g. 0.004 for 1/250")
    ap.add_argument("--crop", nargs=4, type=float, default=None, help="render only this window: x0 y0 x1 y1 in 0..1, y up")
    ap.add_argument("--no-shade", action="store_true", help="light all the air, as if the land cast no shadow into it")
    ap.add_argument("--ev", type=float, default=0.0, help="exposure compensation in stops against the incident meter")
    ap.add_argument("--hide", nargs="*", default=[], help="prims to switch off in this render only, e.g. a stand-in over the cameras")
    ap.add_argument("--set", nargs=3, action="append", default=[], metavar=("PRIM", "ATTR", "VALUE"),
                    help="override one attribute in this render only (a float, or 'none' to cut a connection), e.g. to test what stalls a render")
    ap.add_argument("--cirrus", action="store_true", help="draw the high thin cloud into the sky (sky/<setting>/cirrus.npz, from cirrus.py)")
    ap.add_argument("--recipe", default=os.path.join(HERE, "..", "recipes", "tatooine", "sky.json"))
    ap.add_argument("--develop-only", action="store_true", help="keep each frame.exr; add the air and develop again")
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
            cam_path = f"/World/Cameras/{shot}"
            if a.develop_only and os.path.exists(exr) and os.path.exists(usd):
                # the frame as it was rendered: its own camera, the air and the camera again
                stage = Usd.Stage.Open(usd)
                secs = 0.0
            else:
                if os.path.exists(usd):
                    os.replace(usd, usd + ".old")
                layer = Sdf.Layer.CreateNew(usd, args={"format": "usda"})
                layer.subLayerPaths.append(stage_file)
                stage = Usd.Stage.Open(layer)
                stage.SetEditTarget(layer)
                stage.GetPrimAtPath("/World/Sky").GetVariantSets().GetVariantSet("setting").SetVariantSelection(setting)
                for p in a.hide:
                    stage.GetPrimAtPath(p).SetActive(False)
                for p, attr, value in a.set:
                    at = stage.GetPrimAtPath(p).GetAttribute(attr)
                    if value == "none":
                        at.SetConnections([])
                    else:
                        at.Set(float(value))
                if a.grains:
                    add_grains(layer, a.grains, out)
                if a.shutter:
                    set_shutter(stage, cam_path, a.shutter)
                rs = R.add_settings(stage, "shot", cam_path, a.res, a.samples, exr)
                if a.crop:
                    rs.CreateDataWindowNDCAttr(Gf.Vec4f(*a.crop))
                layer.Save()
                secs, r = R.run(usd, "shot")
                if not os.path.exists(exr):
                    print(shot, setting, "render failed", r.stderr[-1500:])
                    continue
            sfx = (f"-ev{a.ev:+g}" if a.ev else "") + ("-noshade" if a.no_shade else "") + ("-cirrus" if a.cirrus else "")
            cam = R.camera_info(stage, cam_path, a.res)
            rgb, depth = R.read_frame(exr)
            px, py, pz = cam["position"]
            height = max(0.3, py - ground_under(a.master, px, -pz))
            table_path = nearest_table(sky_dir, setting, height)
            dirs, cos_axis = R.pixel_rays(cam, a.res)
            pic0, dev = C.develop(rgb, info["levelLux"], white_K=a.white, ev_comp=a.ev)
            R.write_png(os.path.join(out, f"frame-noair{sfx}.png"), pic0)
            if table_path:
                shade_path = os.path.join(sky_dir, setting, "shade.npz")
                shade = SH.Shade(shade_path) if (os.path.exists(shade_path) and not a.no_shade) else None
                aired = AA.apply(rgb, depth, dirs, cos_axis, AA.load(table_path), cam_pos=cam["position"], shade=shade)
                cloud = None
                if a.cirrus:
                    with open(a.recipe, encoding="utf-8") as f:
                        recipe = json.load(f)
                    aired, cloud = add_cirrus(aired, depth, dirs, cam, os.path.join(sky_dir, setting, "cirrus.npz"), recipe)
                pic, _ = C.develop(aired, info["levelLux"], white_K=a.white, ev_comp=a.ev)
                R.write_png(os.path.join(out, f"frame{sfx}.png"), pic)
            settings = {
                "shot": shot, "setting": setting, "weather": info.get("weather"), "aod550": info.get("aod550"),
                "stage": stage_file, "camera": cam, "cameraHeightOverFloorM": height,
                "suns": [{k: s[k] for k in ("name", "elevationDeg", "azimuthDeg", "normalLux")} for s in info["suns"]],
                "levelLux": info["levelLux"], "develop": dev, "airTable": table_path,
                "airShade": None if (a.no_shade or not table_path) else os.path.join(sky_dir, setting, "shade.npz"),
                "grains": a.grains, "shutterS": a.shutter, "cirrus": cloud if (table_path and a.cirrus) else None,
                "renderer": "Karma XPU", "samples": a.samples, "res": a.res, "renderSeconds": round(secs, 1),
                "depthHits": float(np.isfinite(depth).mean()) if depth is not None else None,
            }
            with open(os.path.join(out, f"settings{sfx}.json"), "w", encoding="utf-8") as f:
                json.dump(settings, f, indent=1)
            print(name, f"{secs:.0f} s", "air:", os.path.basename(table_path) if table_path else None)


if __name__ == "__main__":
    main()
