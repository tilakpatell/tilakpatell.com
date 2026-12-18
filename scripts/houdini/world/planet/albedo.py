"""The planet's ground colour from the land's own texture sets, so orbit and ground agree.

    python albedo.py <planet.json> [--surfaces <surfaces.json>] [--write]

The owner, 18 Dec: map v002's frames came out pink. Tatooine is warm tan, ochre and pale sand, and the
orbit view must take its colour from the same albedo sets as the land, not a palette of its own. So
every ground kind the orbit renderer and map v003 mix (recipe orbit.albedo) is taken here from the
surfaces lane's measured palette and rock column (surfaces.json rockColumn.palette and .beds: linear
albedo means each graded texture set of textures/tatooine is brought to) and the varnish colour, by one
rule per kind written below. Nothing is tuned by eye in this file.

Without --write it prints the table with each kind's red over blue and saturation (HSV, linear); with
--write it replaces only those keys of orbit.albedo in planet.json (the rest of the file is kept as is)
and records where they came from in orbit.albedo.fromLand.

Kinds and their rules (linear RGB):
  sand      the rippled wash sand set (palette wash_sand_rippled): erg and sand sheets
  oldSand   deep erg cores: the same sand reddened by iron coating (red kept, green x0.9, blue x0.8),
            a step darker, as the Rub' al Khali's and the Namib's older dunes are redder than their flanks
  serir     the wash gravel set: gravel plains
  hammada   the desert pavement set darkened by varnish (varnishCover of the rock column): high rock flats
  alluvium  the lag set (graded mean): wadi floors and fans
  rock      the bedded canyon column: the mean of its beds' albedo
  badlands  the marls and shales of the column: their mean
  uplands   old high rock under desert varnish: the caprock darkened by the varnish colour
  mountains the ranges: the column's rock darkened further by varnish (bare dark crystalline rock)
  basalt    dark lava fields: the varnish colour itself, a little lighter
  salt      the salt crust set; seaFloor the old sea floor: gypsum marl over the salt margin
  mottle    red drift sand and lag streaks: oldSand darker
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

MARLS = ("lower shale", "grey marl", "banded marl", "parting", "gypsum marl", "sandy marl", "red shale", "red marl")


def graded_mean(name, fallback):
    """The graded set's measured linear mean (surfaces' grade_sets.py writes it to graded.json)."""
    p = SCANS / f"tat_{name}" / "graded.json"
    if p.exists():
        nums = json.load(open(p, encoding="utf-8")).get("numbers", {})
        for v in nums.values():
            if "meanLinear" in v:
                return np.array(v["meanLinear"], np.float64)
    return np.array(fallback, np.float64)


def land_palette(surfaces_path=SURFACES):
    s = json.load(open(surfaces_path, encoding="utf-8"))["rockColumn"]
    pal = {k: np.array(v, np.float64) for k, v in s["palette"].items() if isinstance(v, list)}
    beds = {k: np.array(v["albedo"], np.float64) for k, v in s["beds"].items()}
    varnish = np.array(s["varnish"], np.float64)
    cover = float(s.get("varnishCover", 0.4)) if not isinstance(s.get("varnishCover"), dict) else 0.4
    mix = lambda a, b, t: a * (1 - t) + b * t  # noqa: E731
    sand = pal["wash_sand_rippled"]
    old = sand * np.array([1.0, 0.9, 0.8]) * 0.92
    rock = np.mean(list(beds.values()), axis=0)
    out = {
        "sand": sand,
        "oldSand": old,
        "serir": pal["wash_gravel"],
        "hammada": mix(pal["desert_pavement"], varnish, cover),
        "alluvium": graded_mean("lag", pal["wash_sand_rippled"] * 0.85),
        "rock": rock,
        "badlands": np.mean([beds[k] for k in MARLS if k in beds], axis=0),
        "uplands": mix(beds["caprock"], varnish, 0.6),
        "mountains": mix(rock, varnish, 0.75),
        "basalt": varnish * 1.1,
        "salt": pal["salt"],
        "seaFloor": mix(beds.get("gypsum marl", pal["salt"]), pal["salt_margin"], 0.5),
        "mottle": old * 0.85,
    }
    return {k: [round(float(x), 4) for x in v] for k, v in out.items()}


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
            "what": "the ground kinds above are the land's own albedo (albedo.py), so orbit and ground agree: "
                    "surfaces.json rockColumn.palette and .beds (linear means the graded textures/tatooine sets are "
                    "brought to) and the varnish colour; the owner, 18 Dec: map v002 was pink, Tatooine is warm tan, "
                    "ochre and pale sand",
            "surfaces": a.surfaces.replace("\\", "/"),
            "before": old,
        }
        indent = 2 if '\n  "' in txt[:200] else 1
        open(a.recipe, "w", encoding="utf-8", newline="\n").write(json.dumps(rec, indent=indent, ensure_ascii=False) + "\n")
        print("written", a.recipe)


if __name__ == "__main__":
    main()
