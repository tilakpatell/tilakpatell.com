"""The Houdini shot cameras -> web/cameras/<version>/cameras.json, in the stage frame.

    python scripts/tatooine/port/cameras.py

Reads stage/full/<newest>/cameras.usda (tat-scene's shots, plus its own extra views) and town/street.usda's cameras placed
by stage/full/<newest>/town.usda's MosEisley translate. A camera's USD matrix is a row-vector matrix: rows 0..2 are the
camera's right, up and back (it looks down -Z), row 3 its position. The stage frame is x east, y up, z = -north, metres,
the same as the site's world frame (docs/worldmaking/port-to-web.md), so nothing flips here.

Each camera: position, forward, up (unit), matrix (16 numbers for three.js Matrix4.fromArray: the camera-to-world matrix,
columns right, up, back, position), focalMm, sensorMm [36, 20.25], vfovDeg, hfovDeg (16:9), near, far, doc, light.

The orbit cameras `orbit_<shot>` are tat-planet's orbit shots (scripts/houdini/world/recipes/tatooine/planet.json's
orbit.shots, rendered by scripts/houdini/world/planet/render_orbit.py: the eye over a latitude and longitude at a height,
looking at a point on the ground, north up far off and the sky up in a low orbit). The stage frame is the flat chart round
the anchor (src/tatooine/land/chart.js) with heights over the datum, and the page bends the world round the eye
(src/tatooine/land/curve.js), so an orbit camera's position is its foot's chart point and its height, and its directions are
taken in the chart's own axes at that foot. Each carries the suns (`suns`: unit directions in the planet's frame, +Y north,
as chart.js's dirOfLatLon, and `sunsStage`: the same in the camera's stage axes) and `light: null` (no pin).

`paths`: the flights from orbit to the ground, each a list of keyframe cameras with `heightM` over the ground: from the
canon orbit view (orbit_canon) down a great circle to the canyon walk (`orbit_to_ground`) and to each film place of the
land/region version (`entry_<place>`), ending 1.7 m over the ground.
"""

import json
import math
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import web  # noqa: E402

REPO = Path(__file__).resolve().parents[3]
RECIPE = REPO / "scripts" / "houdini" / "world" / "recipes" / "tatooine" / "planet.json"
R_PLANET = 5232500.0
ANCHOR = (33.6, 8.0)
ENTRY_HEIGHTS = (23.8e6, 4e6, 800e3, 200e3, 40e3, 8e3, 1.5e3, 300.0, 60.0)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def add(*vs):
    return [sum(c) for c in zip(*vs)]


def mul(v, s):
    return [c * s for c in v]


def dir_of_latlon(lat, lon):
    """chart.js's dirOfLatLon: the planet's +Y is north, longitude 0 at +X, 90 E at -Z."""
    th, ph = math.radians(90 - lat), math.radians(lon + 180)
    return [-math.cos(ph) * math.sin(th), math.cos(th), math.sin(ph) * math.sin(th)]


class Chart:
    """chart.js's chart (the azimuthal equidistant map round the anchor), and cameras of the planet written in it."""

    def __init__(self, lat=ANCHOR[0], lon=ANCHOR[1], R=R_PLANET):
        self.R = R
        self.up = dir_of_latlon(lat, lon)
        k = self.up[1]
        self.north = unit([-k * self.up[0], 1 - k * self.up[1], -k * self.up[2]])
        self.east = cross(self.north, self.up)

    def to_dir(self, x, z):
        d = math.hypot(x, z)
        if d == 0:
            return list(self.up)
        a, b, c, s = x / d, -z / d, math.cos(d / self.R), math.sin(d / self.R)
        return unit(add(mul(self.up, c), mul(add(mul(self.east, a), mul(self.north, b)), s)))

    def to_stage(self, v):
        e, n = dot(v, self.east), dot(v, self.north)
        side = math.hypot(e, n)
        angle = math.atan2(side, dot(v, self.up))
        if side < 1e-15:
            return (math.pi * self.R, 0.0) if angle > 1 else (0.0, 0.0)
        f = angle * self.R / side
        return e * f, -n * f

    def axes(self, x, z):
        """The stage's x, y and z at chart point (x, z), as planet directions."""
        up = self.to_dir(x, z)
        ex = add(self.to_dir(x + 10.0, z), mul(self.to_dir(x - 10.0, z), -1))
        ex = unit(add(ex, mul(up, -dot(ex, up))))
        return ex, up, cross(ex, up)

    def camera(self, eye, fwd, up, hfov_deg, doc=""):
        x, z = self.to_stage(unit(eye))
        h = math.sqrt(dot(eye, eye)) - self.R
        ax = self.axes(x, z)
        conv = lambda v: [dot(v, a) for a in ax]  # noqa: E731
        f = unit(conv(fwd))
        right = unit(cross(f, conv(up)))
        u = cross(right, f)
        focal = 18.0 / math.tan(math.radians(hfov_deg) / 2)
        pos = [x, h, z]
        return {"position": pos, "forward": f, "up": u, "right": right, "matrix": matrix16(right, u, mul(f, -1), pos),
                "focalMm": focal, "sensorMm": [36, 20.25], "vfovDeg": math.degrees(2 * math.atan(10.125 / focal)), "hfovDeg": hfov_deg,
                "near": max(0.1, h * 1e-3), "far": max(2.0e5, 3.0 * math.sqrt(max(h * (2 * self.R + h), 0.0))), "doc": doc}, conv


def look3(eye, target, roll_up):
    f = unit(add(target, mul(eye, -1)))
    r = unit(cross(f, roll_up))
    return f, cross(r, f)


def north_at(d):
    k = d[1]
    return unit([-k * d[0], 1 - k * d[1], -k * d[2]])


def suns(shot):
    """render_orbit.py's suns: Tatoo I over its sub-solar point, Tatoo II a few degrees east of it."""
    s1 = dir_of_latlon(*shot["subSolar"])
    e1 = cross(north_at(s1), s1)
    sep = math.radians(shot["sunSeparationDeg"])
    return [s1, unit(add(mul(s1, math.cos(sep)), mul(e1, math.sin(sep))))]


def orbit_cameras(chart):
    shots = json.loads(RECIPE.read_text(encoding="utf-8"))["orbit"]["shots"]
    out = {}
    for name, shot in shots.items():
        lat, lon, hkm = shot["eye"]
        eye = mul(dir_of_latlon(lat, lon), chart.R + hkm * 1000.0)
        target = mul(dir_of_latlon(*shot["at"]), chart.R)
        f, u = look3(eye, target, north_at(unit(eye)) if hkm > 5000 else unit(eye))
        cam, conv = chart.camera(eye, f, u, shot["hfovDeg"], shot.get("what") or shot.get("why", ""))
        s = suns(shot)
        cam.update(light=None, suns=s, sunsStage=[conv(v) for v in s], subSolar=shot["subSolar"], sunSeparationDeg=shot["sunSeparationDeg"],
                   houdini=f"renders/*-planet-orbit*/{name}-<width>.png (render_orbit.py --shot {name})")
        out[f"orbit_{name}"] = cam
    return out


def entry_path(chart, start, goal_xz, ground_at, final):
    """Keyframes from the orbit eye `start` (lat, lon, height m) down the great circle to the stage point goal_xz, each
    looking at the goal; the sub-point leaves the start as the height falls below it and trails the goal by 0.6 of the
    height, so the last keys come in low and oblique. `final`: the last camera (stage numbers), or None for 1.7 m over
    the ground 30 m short of the goal, looking along the way in."""
    S = dir_of_latlon(start[0], start[1])
    P = chart.to_dir(*goal_xz)
    omega = math.acos(max(-1.0, min(1.0, dot(S, P))))
    n = unit(cross(S, P)) if omega > 1e-9 else chart.east
    along = lambda a: unit(add(mul(S, math.cos(a)), mul(cross(n, S), math.sin(a))))  # noqa: E731
    g_goal = ground_at(*goal_xz)
    target = mul(P, chart.R + g_goal)
    h0 = ENTRY_HEIGHTS[0]
    keys = []
    for h in ENTRY_HEIGHTS:
        t = max(0.0, min(1.0, math.log(h0 / h) / math.log(h0 / 40e3)))
        a = max(0.0, (t * t * (3 - 2 * t)) * omega - 0.6 * h / chart.R)
        Q = along(a)
        g = ground_at(*chart.to_stage(Q))
        eye = mul(Q, chart.R + g + h)
        f, u = look3(eye, target, north_at(unit(eye)) if h > 5e6 else unit(eye))
        hfov = start[3] if h >= 1e6 else (54.43 if h >= 6e3 else 65.47)  # the orbit's lens, then 35 mm and 28 mm
        cam, _ = chart.camera(eye, f, u, hfov)
        keys.append(dict(cam, heightM=h))
    if final is None:
        T = cross(n, P)  # the way in at the goal
        ax = chart.axes(*goal_xz)
        way = unit([dot(T, ax[0]), 0.0, dot(T, ax[2])])
        x, z = goal_xz[0] - way[0] * 30.0, goal_xz[1] - way[2] * 30.0
        e = [x, ground_at(x, z) + 1.7, z]
        final = look(e, [x + way[0] * 400.0, e[1], z + way[2] * 400.0], 28.0)
    keys.append(dict({k: final[k] for k in ("position", "forward", "up", "right", "matrix", "focalMm", "sensorMm", "vfovDeg", "hfovDeg", "near", "far")}, heightM=1.7))
    return keys


def place_ground(region_dir: Path, place: dict):
    """The film place's own 1 m land, bilinear, as a function of the stage point (x, z = -north); its centre's height
    past its window."""
    h = np.load(region_dir / "places" / place["id"] / "height.npy", mmap_mode="r")
    w = place["window"]
    n = h.shape[0] - 1
    centre = float(h[n // 2, n // 2])

    def at(x, z):
        c, r = (x - w["x0"]) / place["cell"], (w["z0"] + w["size"] + z) / place["cell"]
        if not (0 <= c < n and 0 <= r < n):
            return centre
        c0, r0 = int(c), int(r)
        fc, fr = c - c0, r - r0
        return float((h[r0, c0] * (1 - fc) + h[r0, c0 + 1] * fc) * (1 - fr) + (h[r0 + 1, c0] * (1 - fc) + h[r0 + 1, c0 + 1] * fc) * fr)
    return at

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
            "matrix": matrix16(right, up, back, pos),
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
    chart = Chart()
    orbit = orbit_cameras(chart)
    cams.update(orbit)
    # ?shot=orbit: the canon orbit view (by its own name, before the page's alias of the same word)
    cams["orbit"] = dict(orbit["orbit_canon"], doc="the canon orbit view (orbit_canon): " + orbit["orbit_canon"]["doc"])
    canon = json.loads(RECIPE.read_text(encoding="utf-8"))["orbit"]["shots"]["canon"]
    start = (canon["eye"][0], canon["eye"][1], canon["eye"][2] * 1000.0, canon["hfovDeg"])
    walk = cams["walk"]
    walk_ground = walk["position"][1] - 1.7
    paths = {"orbit_to_ground": {"doc": f"from the canon orbit view ({canon['eye'][2]:.0f} km over {canon['eye'][0]} N {canon['eye'][1]} E) down a great circle to the canyon walk",
                                 "keys": entry_path(chart, start, (walk["position"][0], walk["position"][2]), lambda x, z: walk_ground, walk)}}
    region_dir = shared / "land" / "region" / web.pointer(shared / "land" / "region")
    rmeta = json.loads((region_dir / "meta.json").read_text())
    for p in rmeta.get("places", []):
        if not (region_dir / "places" / p["id"] / "height.npy").exists():
            continue
        cx, cn = p["window"]["centre"]
        paths[f"entry_{p['id']}"] = {"doc": f"from the canon orbit view down to {p['id']} (land/region {region_dir.name}), ending 1.7 m over its ground",
                                     "keys": entry_path(chart, start, (cx, -cn), place_ground(region_dir, p), None)}
    doc = {
        "frame": "stage frame: x east, y up, z = -north, metres; origin at the region's anchor; USD cameras look down -Z",
        "source": {"stage": str(stage).replace("\\", "/"), "town": "town/street.usda"},
        "default": {"width": 1920, "height": 1080, "aspect": 16 / 9, "sensorMm": [36, 20.25], "light": "morning"},
        "cameras": cams,
        "planet": {"radiusM": R_PLANET, "anchor": list(ANCHOR), "recipe": "scripts/houdini/world/recipes/tatooine/planet.json",
                   "orbit": "position = the eye's foot on the chart and its height; directions in the chart's axes at that foot (the page bends the world round the eye)"},
        "paths": paths,
        "names": {"aerial": "aerial_heartland", "walk": "canyon_walk", "street": "mos_eisley_street", "flight": "orbit_to_ground", "orbit": "orbit_canon"},
    }
    ver = stage.name
    d = web.version_dir("cameras", ver)
    (d / "cameras.json").write_text(json.dumps(doc, indent=1))
    web.publish("cameras", ver, {"files": ["cameras.json"], "count": len(cams), "from": f"stage/full/{ver}"})
    print(ver, len(cams), "cameras:", ", ".join(sorted(cams)))


if __name__ == "__main__":
    main()
