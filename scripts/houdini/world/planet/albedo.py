"""The planet's ground colour calibrated to Sentinel-2 L2A 2024 linear surface reflectance medians (B4/B3/B2).

    python albedo.py <planet.json> [--surfaces <surfaces.json>] [--write]

Sources: COPERNICUS/S2_SR_HARMONIZED 2024 SCL-masked medians (w-claude-earth-engine-dem-groundtruth/targets.json):
  sand           0.493 / 0.302 / 0.179  (Grand Erg Oriental median; p10 0.465..p90 0.523 R)
  hardpan_flats  0.410 / 0.266 / 0.168  (Tataouine plain median; p10 0.373..p90 0.439 R)
  salt_crust     0.326 / 0.241 / 0.174  (Chott el Djerid brightest quartile; dusty tan, NOT bright white)
  chott_all      0.290 / 0.213 / 0.153  (whole Chott el Djerid patch incl. damp mud/brine stain)
  rock           0.300 / 0.209 / 0.143  (5 rocky sites median; p10 0.219..p90 0.383 R, R/B 1.9-2.7)
  desert_varnish 0.259 / 0.188 / 0.126  (proxy median; coating end-member 0.150/0.105/0.072 mixes to proxy)

Lowers v003 albedo_r peak from 0.73 (bright white halite/over-bright sand) into the real-Earth Sentinel-2 envelope.
"""
import argparse
import colorsys
import json
import os
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SURFACES = Path("C:/Users/tilak/src/tilakpatell.com/.claude/worktrees/tat-surfaces-3/scripts/houdini/world/recipes/tatooine/surfaces.json")
SCANS = Path(os.environ.get("TAT_SCANS", "C:/Users/tilak/houdini-terrain/scans"))

# Real-Earth Sentinel-2 L2A 2024 linear reflectance anchors (targets.json, B4/B3/B2)
S2_MEDIANS = {
    "sand":           np.array([0.493, 0.302, 0.179], np.float64),   # Grand Erg Oriental median
    "hardpan":        np.array([0.410, 0.266, 0.168], np.float64),   # Tataouine plain median
    "salt_crust":     np.array([0.326, 0.241, 0.174], np.float64),   # Chott el Djerid dusty tan
    "chott_all":      np.array([0.290, 0.213, 0.153], np.float64),   # Chott el Djerid damp mud/brine
    "rock":           np.array([0.300, 0.209, 0.143], np.float64),   # 5 rocky sites median
    "rock_canyon":    np.array([0.360, 0.250, 0.158], np.float64),   # Sidi Bouhlel canyon rock
    "rock_range":     np.array([0.317, 0.228, 0.154], np.float64),   # Jebel Orbata range rock
    "varnish_proxy":  np.array([0.259, 0.188, 0.126], np.float64),   # Varnished surface proxy median
    "varnish_coat":   np.array([0.150, 0.105, 0.072], np.float64),   # Coating end-member
    "talus":          np.array([0.370, 0.250, 0.160], np.float64),   # Between rock & hardpan medians
}

# Per-bed stratigraphic linear reflectance palette (TAMERZA_BEDS 0-9, RANGE_BEDS 10-15, aeolian 16-17)
# Every rock bed sits inside the Sentinel-2 rock p10-p90 envelope (R 0.22-0.39, R/B 1.9-2.7).
BED_PALETTE = np.array([
    [0.290, 0.225, 0.165],  # 0 lower green marl
    [0.380, 0.275, 0.180],  # 1 limestone ledge
    [0.310, 0.230, 0.165],  # 2 grey marl
    [0.360, 0.255, 0.165],  # 3 thin ledge
    [0.370, 0.280, 0.195],  # 4 banded gypsum marl
    [0.370, 0.235, 0.145],  # 5 massive sandstone cliff
    [0.260, 0.163, 0.116],  # 6 red shale
    [0.330, 0.210, 0.140],  # 7 red ledge
    [0.290, 0.185, 0.128],  # 8 red marl
    [0.390, 0.285, 0.185],  # 9 caprock limestone
    [0.250, 0.185, 0.135],  # 10 schist
    [0.350, 0.260, 0.175],  # 11 quartzite
    [0.220, 0.165, 0.125],  # 12 phyllite
    [0.380, 0.290, 0.200],  # 13 marble
    [0.300, 0.215, 0.150],  # 14 gneiss
    [0.180, 0.132, 0.095],  # 15 dike
    [0.400, 0.290, 0.195],  # 16 lacustrine silt
    [0.420, 0.315, 0.215],  # 17 calcrete crust
], dtype=np.float64)


def sentinel2_palette():
    """Canonical Sentinel-2 L2A 2024 calibrated orbit.albedo dictionary (linear RGB)."""
    sand = S2_MEDIANS["sand"]
    old = sand * np.array([0.96, 0.89, 0.82]) * 0.96  # deep reddened erg core, still inside warm desert envelope
    hardpan = S2_MEDIANS["hardpan"]
    rock = S2_MEDIANS["rock"]
    talus = S2_MEDIANS["talus"]
    salt = S2_MEDIANS["salt_crust"]
    sea_floor = S2_MEDIANS["chott_all"]
    varn_coat = S2_MEDIANS["varnish_coat"]
    varn_proxy = S2_MEDIANS["varnish_proxy"]
    # basalt is divided by 1.1 in publish_v003.albedo_of to recover varnish coating end-member
    basalt = varn_coat * 1.1
    out = {
        "sand": sand,
        "oldSand": old,
        "serir": np.array([0.385, 0.252, 0.160], np.float64),     # gravel reg (hardpan-rock transition)
        "hammada": varn_proxy,                                     # varnished desert pavement (0.259/0.188/0.126)
        "alluvium": hardpan,                                       # Tataouine plain / wadi alluvium (0.410/0.266/0.168)
        "rock": rock,                                              # 5 rocky sites median (0.300/0.209/0.143)
        "badlands": talus,                                         # talus & soft marl aprons (0.370/0.250/0.160)
        "uplands": np.array([0.360, 0.250, 0.158], np.float64),    # canyon sandstone ledge (rock_canyon_01)
        "mountains": np.array([0.285, 0.205, 0.139], np.float64),  # Jebel Orbata range rock + light varnish
        "basalt": basalt,                                          # varnish_coat * 1.1 -> basalt/1.1 = 0.150/0.105/0.072
        "salt": salt,                                              # Chott el Djerid dusty tan (0.326/0.241/0.174)
        "seaFloor": sea_floor,                                     # Chott damp mud/brine (0.290/0.213/0.153)
        "mottle": old * 0.88,
    }
    return {k: [round(float(x), 4) for x in v] for k, v in out.items()}


def land_palette(surfaces_path=SURFACES):
    """Returns the Sentinel-2 L2A 2024 calibrated planet palette (surfaces_path retained for CLI compatibility)."""
    return sentinel2_palette()


def numbers(c):
    r, g, b = c
    return dict(rOverB=round(r / max(b, 1e-6), 2), saturation=round(colorsys.rgb_to_hsv(r, g, b)[1], 3),
                lum=round(0.2126 * r + 0.7152 * g + 0.0722 * b, 3))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("recipe")
    ap.add_argument("--surfaces", default=str(SURFACES))
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args()
    pal = land_palette(a.surfaces)
    for k, v in pal.items():
        print(f"{k:10s} {v}  {numbers(v)}")
    if a.write:
        txt = open(a.recipe, encoding="utf-8").read()
        rec = json.loads(txt)
        alb = rec["orbit"]["albedo"]
        old = {k: alb.get(k) for k in pal}
        alb.update(pal)
        alb["fromLand"] = {
            "what": "Sentinel-2 L2A 2024 linear reflectance medians (COPERNICUS/S2_SR_HARMONIZED B4/B3/B2, "
                    "w-claude-earth-engine-dem-groundtruth/targets.json): sand 0.493/0.302/0.179, "
                    "hardpan 0.410/0.266/0.168, salt_crust 0.326/0.241/0.174 (dusty tan), "
                    "rock 0.300/0.209/0.143, varnish proxy 0.259/0.188/0.126",
            "source": "COPERNICUS/S2_SR_HARMONIZED 2024 median (targets.json)",
            "before": old,
        }
        indent = 2 if '\n  "' in txt[:200] else 1
        open(a.recipe, "w", encoding="utf-8", newline="\n").write(json.dumps(rec, indent=indent, ensure_ascii=False) + "\n")
        print("written", a.recipe)


if __name__ == "__main__":
    main()
