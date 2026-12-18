"""The Houdini shot cameras -> web/cameras/<version>/cameras.json, in the stage frame.

    python scripts/tatooine/port/cameras.py

Reads stage/full/<newest>/cameras.usda (tat-scene's shots, plus its own extra views) and town/street.usda's cameras placed
by stage/full/<newest>/town.usda's MosEisley translate. A camera's USD matrix is a row-vector matrix: rows 0..2 are the
camera's right, up and back (it looks down -Z), row 3 its position. The stage frame is x east, y up, z = -north, metres,
the same as the site's world frame (docs/worldmaking/port-to-web.md), so nothing flips here.

Each camera: position, forward, up (unit), matrix (16 numbers for three.js Matrix4.fromArray: the camera-to-world matrix, the USD matrix as written), focalMm, sensorMm [36, 20.25], vfovDeg, hfovDeg (16:9), near, far, doc.
`paths.orbit_to_ground`: keyframes from 800 km over the anchor down to the canyon walk, for the flight check.
"""

import json
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import web  # noqa: E402

CAM = re.compile(r'def Camera "(?P<name>[^"]+)"\s*(?:\((?P<meta>.*?)\)\s*)?\{(?P<body>.*?)\n\s{8}\}', re.S)
NUM = r"(-?[\d.]+(?:e-?\d+)?)"


def newest(d: Path):
    vs = sorted(p for p in d.iterdir() if p.is_dir() and re.fullmatch(r"v\d+", p.name))
    return vs[-1]


def parse(text, shift=(0.0, 0.0, 0.0)):
    out = {}
    for m in CAM.finditer(text):
        body, meta = m.group("body"), m.group("meta") or ""
        mat = re.search(r"matrix4d xformOp:transform = \((.*)\)\s*\n", body)
        if not mat:
            continue
        nums = [float(x) for x in re.findall(NUM, mat.group(1))]
        if len(nums) != 16:
            continue
        r = [nums[0:3], nums[4:7], nums[8:11]]
        pos = [nums[12] + shift[0], nums[13] + shift[1], nums[14] + shift[2]]
        f = float(re.search(r"focalLength = " + NUM, body).group(1))
        ha = float(re.search(r"horizontalAperture = " + NUM, body).group(1))
        va = float(re.search(r"verticalAperture = " + NUM, body).group(1))
        clip = re.search(r"clippingRange = \(" + NUM + r", " + NUM + r"\)", body)
        doc = re.search(r'doc = "([^"]*)"', meta) or re.search(r'string note = "([^"]*)"', meta)
        right, up, back = r
        out[m.group("name")] = {
            "position": pos, "forward": [-c for c in back], "up": up, "right": right,
            "matrix": matrix16(right, up, [-c for c in back], pos),
            "focalMm": f, "sensorMm": [ha, va],
            "vfovDeg": math.degrees(2 * math.atan(va / (2 * f))), "hfovDeg": math.degrees(2 * math.atan(ha / (2 * f))),
            "near": float(clip.group(1)) if clip else 0.1, "far": float(clip.group(2)) if clip else 200000.0,
            "doc": doc.group(1) if doc else "",
        }
    return out


def matrix16(right, up, back, pos):
    """three.js Matrix4.fromArray (column-major): the camera-to-world matrix; a USD camera matrix written out as it is."""
    return [*right, 0.0, *up, 0.0, *back, 0.0, *pos, 1.0]


def unit(v):
    n = math.sqrt(sum(c * c for c in v))
    return [c / n for c in v]


def look(eye, target, focal=28.0):
    f = unit([t - e for t, e in zip(target, eye)])
    right = unit([-f[2], 0, f[0]]) if abs(f[1]) < 0.999 else [1, 0, 0]
    up = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]]
    return {"position": list(eye), "forward": f, "up": up, "right": right, "matrix": matrix16(right, up, [-c for c in f], eye), "focalMm": focal, "sensorMm": [36, 20.25],
            "vfovDeg": math.degrees(2 * math.atan(20.25 / (2 * focal))), "hfovDeg": math.degrees(2 * math.atan(36 / (2 * focal))),
            "near": 0.1, "far": 2.0e7}


def main():
    shared = web.SHARED
    stage = newest(shared / "stage" / "full")
    cams = parse((stage / "cameras.usda").read_text())
    town = (stage / "town.usda").read_text()
    t = re.search(r'def Xform "MosEisley".*?xformOp:translate = \(' + NUM + r", " + NUM + r", " + NUM + r"\)", town, re.S)
    shift = tuple(float(t.group(i)) for i in (1, 2, 3)) if t else (-1370.0, 61.283, -2340.0)
    for name, c in parse((shared / "town" / "street.usda").read_text(), shift).items():
        if name in ("street", "street_back", "town"):
            c["doc"] = f"Mos Eisley, {c['doc']}"
            cams["mos_eisley_" + name if name != "street" else "mos_eisley_street"] = c
    # the four the site must reach: aerial_heartland, canyon walk, Mos Eisley street, orbit-to-ground
    aliases = {"canyon_walk": "walk", "canyon_over": "over", "canyon_ground": "ground", "canyon_wall": "wall"}
    for alias, src in aliases.items():
        if src in cams:
            cams[alias] = dict(cams[src], doc=cams[src]["doc"])
    # every shot is judged at tat-scene's default light unless it names its own; the page pins it (?shot= without &pin=)
    for c in cams.values():
        c.setdefault("light", "morning")
    walk = cams["walk"]
    ground = walk["position"][1] - 1.7
    tgt = [walk["position"][0] + walk["forward"][0] * 400, ground, walk["position"][2] + walk["forward"][2] * 400]
    keys = []
    for h, back, f in ((800e3, 600e3, 35), (200e3, 120e3, 35), (40e3, 25e3, 35), (6e3, 3.5e3, 35), (900, 500, 28), (120, 60, 28)):
        eye = [walk["position"][0] - walk["forward"][0] * back, h + walk["position"][1], walk["position"][2] - walk["forward"][2] * back]
        keys.append(dict(look(eye, tgt, f), heightM=h))
    keys.append(dict({k: walk[k] for k in ("position", "forward", "up", "right", "matrix", "focalMm", "sensorMm", "vfovDeg", "hfovDeg", "near", "far")}, heightM=1.7))
    doc = {
        "frame": "stage frame: x east, y up, z = -north, metres; origin at the region's anchor; USD cameras look down -Z",
        "source": {"stage": str(stage).replace("\\", "/"), "town": "town/street.usda"},
        "default": {"width": 1920, "height": 1080, "aspect": 16 / 9, "sensorMm": [36, 20.25], "light": "morning"},
        "cameras": cams,
        "paths": {"orbit_to_ground": {"doc": "800 km over the anchor to the canyon walk, 7 keyframes", "keys": keys}},
        "names": {"aerial": "aerial_heartland", "walk": "canyon_walk", "street": "mos_eisley_street", "flight": "orbit_to_ground"},
    }
    ver = stage.name
    d = web.version_dir("cameras", ver)
    (d / "cameras.json").write_text(json.dumps(doc, indent=1))
    web.publish("cameras", ver, {"files": ["cameras.json"], "count": len(cams), "from": f"stage/full/{ver}"})
    print(ver, len(cams), "cameras:", ", ".join(sorted(cams)))


if __name__ == "__main__":
    main()
