"""Solve a planet's sky for its settings and write what the renderer lights with.

Run with the terrain venv's Python (numpy, numba):
  python scripts/houdini/world/sky/make_sky.py --recipe scripts/houdini/world/recipes/tatooine/sky.json \
      --out C:/Users/tilak/tatooine-master/sky/build --settings morning noon sunset [--height 0] [--quick]

For each setting it writes <out>/<setting>/:
  dome.npy      the sky in every direction, lat-long, linear Rec.709 cd/m2, float32
                (row 0 the zenith, column 0 north, azimuth clockwise; below the horizon the far
                ground through the air), turned into an EXR and a USD dome by sky_usd.py in Houdini
  suns.json     each sun's direction, angular radius, Rec.709 colour and illuminance at the ground,
                the sky's illuminance on level ground, and the ratios a photographer meters
The suns are never in the dome: they are distant lights of their own true size.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np
from scipy.ndimage import gaussian_filter, zoom

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import atmosphere as A  # noqa: E402


def solve(recipe, setting, height, quick):
    d = recipe["dome"]
    w, h = (512, 256) if quick else (d["widthPx"], d["heightPx"])
    mw, mh = (128, 64) if quick else (d["msWidthPx"], d["msHeightPx"])
    paths = 128 if quick else d["msPaths"]
    weather = recipe["settings"][setting].get("weather")
    aod = recipe["weather"][weather]["aod550"] if weather else None
    sky = A.Sky(recipe, aod=aod)
    suns = A.setting_suns(recipe, setting)
    t0 = time.time()
    dirs = A.latlong_dirs(w, h).reshape(-1, 3)
    single, _ = sky.radiance(dirs, suns, height=height, multiple=False)
    t1 = time.time()
    mdirs = A.latlong_dirs(mw, mh).reshape(-1, 3)
    _, mult = sky.radiance(mdirs, suns, height=height, paths=paths)
    t2 = time.time()
    # the higher orders are smooth: a light blur takes the Monte Carlo grain out, then up to the dome's size.
    # Each hemisphere on its own: below the horizon a ray meets the ground at once and has next to no air,
    # so blurring or enlarging across the horizon darkened the brightest band of the sky (2026-12-17).
    mult = mult.reshape(mh, mw, -1)

    def smooth(half, rows):
        half = np.stack([gaussian_filter(half[..., b], 1.0, mode=("nearest", "wrap")) for b in range(half.shape[-1])], -1)
        return zoom(half, (rows / half.shape[0], w / mw, 1), order=1, mode="nearest", grid_mode=True)

    mult = np.concatenate([smooth(mult[: mh // 2], h // 2), smooth(mult[mh // 2:], h - h // 2)], 0)
    spec = single.reshape(h, w, -1) + mult
    rgb = A.spectrum_to_rec709(spec, sky.nm).astype(np.float32)
    # the sky's illuminance on level ground and the share of it from higher orders
    el = math.pi / 2 - math.pi * (np.arange(h) + 0.5) / h
    dw = (math.pi / h) * (2 * math.pi / w) * np.cos(el)
    up = np.clip(np.sin(el), 0, None)
    e_sky = (rgb * (up * dw)[:, None, None]).sum((0, 1))
    srgb = A.spectrum_to_rec709(single.reshape(h, w, -1), sky.nm)
    e_single = (srgb * (up * dw)[:, None, None]).sum((0, 1))
    direct = sky.sun_at_ground(suns, height=height)
    out = {
        "setting": setting,
        "heightM": height,
        "weather": weather,
        "aod550": aod if aod is not None else recipe["air"]["dust"]["aod550"],
        "suns": [],
        "skyOnLevelRgbLux": e_sky.tolist(),
        "skyOnLevelLux": rgb_to_y(e_sky),
        "higherOrdersShare": float(1 - rgb_to_y(e_single) / rgb_to_y(e_sky)),
        "seconds": {"single": round(t1 - t0, 1), "multiple": round(t2 - t1, 1)},
        "dome": {"width": w, "height": h, "convention": "row 0 zenith; column 0 north; azimuth clockwise (east at a quarter)"},
    }
    e_dir = np.zeros(3)
    for i, (s, dd) in enumerate(zip(recipe["suns"], direct)):
        el_deg = math.degrees(math.asin(float(suns[i][1])))
        az_deg = (math.degrees(math.atan2(suns[i][0], -suns[i][2])) + 360) % 360
        on_level = dd["rgb"] * max(0.0, float(suns[i][1]))
        e_dir += on_level
        out["suns"].append({
            "name": s["name"],
            "direction": suns[i].tolist(),
            "elevationDeg": el_deg,
            "azimuthDeg": az_deg,
            "angularRadiusDeg": s["angularRadiusDeg"],
            "rgbLux": dd["rgb"].tolist(),
            "normalLux": dd["lux"],
            "onLevelLux": float(rgb_to_y(on_level)),
        })
    ed = rgb_to_y(e_dir)
    es = rgb_to_y(e_sky)
    out["sunsOnLevelLux"] = float(ed)
    out["levelLux"] = float(ed + es)
    # what a photographer meters: a level card in sun against one in shade (sky alone, open shade)
    out["sunToShadeOnLevel"] = float((ed + es) / es)
    out["shadeColour"] = (e_sky / max(es, 1e-9)).tolist()
    out["sunlitColour"] = ((e_dir + e_sky) / (ed + es)).tolist()
    return rgb, out


def rgb_to_y(rgb):
    # Rec.709's luminance weights
    return float(0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--recipe", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--settings", nargs="+", default=["morning", "noon", "sunset"])
    ap.add_argument("--height", type=float, default=0.0)
    ap.add_argument("--quick", action="store_true")
    a = ap.parse_args()
    recipe = A.load_recipe(a.recipe)
    for s in a.settings:
        rgb, info = solve(recipe, s, a.height, a.quick)
        d = os.path.join(a.out, s)
        os.makedirs(d, exist_ok=True)
        np.save(os.path.join(d, "dome.npy"), rgb)
        with open(os.path.join(d, "suns.json"), "w", encoding="utf-8") as f:
            json.dump(info, f, indent=1)
        print(s, json.dumps({k: info[k] for k in ("levelLux", "sunsOnLevelLux", "sunToShadeOnLevel", "higherOrdersShare", "seconds")}))


if __name__ == "__main__":
    main()
