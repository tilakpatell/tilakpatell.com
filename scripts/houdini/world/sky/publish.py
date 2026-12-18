"""Publish the sky as a version: sky/<version>/ complete, then the pointer sky/sky.usd and sky/current.json.

  python scripts/houdini/world/sky/publish.py --master C:/Users/tilak/tatooine-master --version v002 \
      --from-sky C:/Users/tilak/tatooine-master/sky --staging <folder> --tile mouth-v2 [--note "..."]

<version>/ holds, for each setting:
  <setting>/dome.exr, suns.json          the solved sky and the suns (from --from-sky/<setting>/)
  <setting>/aerial-<setting>-<h>m.npz    the air tables, one a camera height (the same files, hard-linked)
  <setting>/shade-<tile>.npz             the land's shade in the air over that land version (from --staging)
  rigs/<setting>.usda                    the light rig alone: /World/Sky with Dome, TatooI, TatooII, no variants
and sky.usd (/World/Sky, variant set 'setting', as before), sand/<shot>.usdc and .json (from --staging/sand),
meta.json. A published version is never written again. The pointer sky.usd only sublayers
./<version>/sky.usd, so every stage that sublayers sky/sky.usd moves over at once; current.json names the
version for the tools that read the tables (apply_aerial.for_frame).

Pure Python: the USD is written as text, so it runs without Houdini.
"""
import argparse
import glob
import json
import math
import os
import shutil
import time

SETTINGS = ("morning", "noon", "sunset")
RENDER_EXPOSURE = -13.0  # as sky_usd.py: renders hold cd/m2 x 2^-13


def link_or_copy(src, dst):
    try:
        os.link(src, dst)
    except OSError:
        shutil.copyfile(src, dst)


def orient(direction):
    """The quaternion (w, x, y, z) that turns a light's +Z onto the direction toward the sun."""
    dx, dy, dz = direction
    n = math.sqrt(dx * dx + dy * dy + dz * dz)
    dx, dy, dz = dx / n, dy / n, dz / n
    w, x, y = 1.0 + dz, -dy, dx
    m = math.sqrt(w * w + x * x + y * y)
    return (w / m, x / m, y / m, 0.0)


def lights_text(info, dome_path, indent):
    """The dome and the suns as USD text (sky_usd.define_lights' prims). Negative channels, a red so deep it
    is outside Rec.709 (Tatoo II at sunset), are clipped to 0 before the colour is formed."""
    p = " " * indent
    out = [f'{p}def DomeLight "Dome"', f"{p}{{",
           f"{p}    float inputs:exposure = {RENDER_EXPOSURE:g}", f"{p}    float inputs:intensity = 1",
           f"{p}    bool inputs:normalize = 0", f"{p}    asset inputs:texture:file = @{dome_path}@",
           f'{p}    token inputs:texture:format = "latlong"', f"{p}    custom bool karma:light:renderlightgeo = 1", f"{p}}}"]
    for s in info["suns"]:
        rgb = [max(0.0, float(c)) for c in s["rgbLux"]]
        lux = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
        col = [c / lux for c in rgb] if lux > 0 else [1.0, 1.0, 1.0]
        omega = 2 * math.pi * (1 - math.cos(math.radians(s["angularRadiusDeg"])))
        q = orient(s["direction"])
        out += ["", f'{p}def DistantLight "{s["name"].replace(" ", "")}" (', f"{p}    customData = {{",
                f"{p}        double azimuthDeg = {s['azimuthDeg']!r}", f"{p}        double elevationDeg = {s['elevationDeg']!r}",
                f"{p}        double illuminanceNormalLux = {lux!r}", f"{p}    }}", f"{p})", f"{p}{{",
                f"{p}    float inputs:angle = {2 * s['angularRadiusDeg']:g}",
                f"{p}    color3f inputs:color = ({col[0]:.7g}, {col[1]:.7g}, {col[2]:.7g})",
                f"{p}    float inputs:exposure = {RENDER_EXPOSURE:g}",
                f"{p}    float inputs:intensity = {lux / omega if lux > 0 else 0.0:.9g}",
                f"{p}    bool inputs:normalize = 0", f"{p}    custom bool karma:light:renderlightgeo = 1",
                f"{p}    quatd xformOp:orient = ({q[0]!r}, {q[1]!r}, {q[2]!r}, {q[3]!r})",
                f'{p}    uniform token[] xformOpOrder = ["xformOp:orient"]', f"{p}}}"]
    return out


def header(data):
    lines = ["#usda 1.0", "(", "    customLayerData = {"]
    for k, v in data.items():
        lines.append(f"        double {k} = {v!r}" if isinstance(v, float) else f'        string {k} = "{v}"')
    lines += ["    }", '    defaultPrim = "World"', "    metersPerUnit = 1", '    upAxis = "Y"', ")", ""]
    return lines


def sky_text(infos, made):
    lines = header({"made": made, "madeBy": "scripts/houdini/world/sky/publish.py", "recipe": "scripts/houdini/world/recipes/tatooine/sky.json",
                    "renderScale": 2.0 ** RENDER_EXPOSURE,
                    "units": "lights in lux with an exposure of -13, so renders are linear Rec.709 cd/m2 x 2^-13"})
    lines += ['def Xform "World"', "{", '    def Xform "Sky" (', "        variants = {",
              f'            string setting = "{"noon" if "noon" in infos else next(iter(infos))}"', "        }",
              '        prepend variantSets = "setting"', "    )", "    {", '        variantSet "setting" = {']
    for s, info in infos.items():
        lines += [f'            "{s}" (', "                customData = {", f"                    dictionary {s} = {{",
                  f"                        double levelLux = {info['levelLux']!r}", "                    }", "                }",
                  "            ) {"]
        lines += lights_text(info, f"./{s}/dome.exr", 16)
        lines += ["            }"]
    lines += ["        }", "    }", "}", ""]
    return "\n".join(lines)


def rig_text(setting, info, made):
    lines = header({"made": made, "madeBy": "scripts/houdini/world/sky/publish.py", "setting": setting,
                    "levelLux": float(info["levelLux"]), "renderScale": 2.0 ** RENDER_EXPOSURE,
                    "units": "lights in lux with an exposure of -13, so renders are linear Rec.709 cd/m2 x 2^-13"})
    lines += ['def Xform "World"', "{", '    def Xform "Sky"', "    {"]
    lines += lights_text(info, f"../{setting}/dome.exr", 8)
    lines += ["    }", "}", ""]
    return "\n".join(lines)


def pointer_text(version, made):
    lines = header({"made": made, "madeBy": "scripts/houdini/world/sky/publish.py", "version": version})
    end = lines.index(")")
    lines[end:end] = ["    subLayers = [", f"        @./{version}/sky.usd@", "    ]"]
    return "\n".join(lines)


def write_new(path, text):
    tmp = path + ".new"
    with open(tmp, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    for i in range(60):  # a render may hold the old file open: Windows says access is denied
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            time.sleep(1)
    raise PermissionError(path)


def publish(master, version, from_sky, staging, tile, note="", recipe=None):
    sky = os.path.join(master, "sky")
    final = os.path.join(sky, version)
    if os.path.exists(final):
        raise SystemExit(f"{final} is published: never written again; take the next version")
    work = os.path.join(sky, f"_making-{version}")
    shutil.rmtree(work, ignore_errors=True)
    os.makedirs(work)
    made = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    infos, files = {}, []
    for s in SETTINGS:
        src = os.path.join(from_sky, s)
        if not os.path.exists(os.path.join(src, "suns.json")):
            continue
        d = os.path.join(work, s)
        os.makedirs(d)
        for f in ["dome.exr"] + [os.path.basename(p) for p in glob.glob(os.path.join(src, "aerial-*.npz"))]:
            link_or_copy(os.path.join(src, f), os.path.join(d, f))
        with open(os.path.join(src, "suns.json"), encoding="utf-8") as f:
            info = json.load(f)
        if recipe and s in recipe.get("camera", {}).get("meterEvComp", {}):
            info["meterEvComp"] = recipe["camera"]["meterEvComp"][s]
        with open(os.path.join(d, "suns.json"), "w", encoding="utf-8") as f:
            json.dump(info, f, indent=1)
        shade = os.path.join(staging, s, f"shade-{tile}.npz")
        if not os.path.exists(shade):
            raise SystemExit(f"no shade map: {shade}")
        shutil.copyfile(shade, os.path.join(d, os.path.basename(shade)))
        infos[s] = info
        files += sorted(os.listdir(d))
    os.makedirs(os.path.join(work, "rigs"))
    for s, info in infos.items():
        with open(os.path.join(work, "rigs", f"{s}.usda"), "w", encoding="utf-8", newline="\n") as f:
            f.write(rig_text(s, info, made))
    with open(os.path.join(work, "sky.usd"), "w", encoding="utf-8", newline="\n") as f:
        f.write(sky_text(infos, made))
    sand = {}
    if os.path.isdir(os.path.join(staging, "sand")):
        os.makedirs(os.path.join(work, "sand"))
        for p in sorted(glob.glob(os.path.join(staging, "sand", "*.usdc"))):
            shot = os.path.basename(p)[:-5]
            shutil.copyfile(p, os.path.join(work, "sand", f"{shot}.usdc"))
            j = p[:-5] + ".json"
            if os.path.exists(j):
                shutil.copyfile(j, os.path.join(work, "sand", f"{shot}.json"))
                with open(j, encoding="utf-8") as f:
                    sand[shot] = json.load(f)
    meta = {
        "version": version, "made": made, "by": "tat-weather", "tile": tile, "note": note,
        "settings": {s: {"levelLux": i["levelLux"], "weather": i.get("weather"), "aod550": i.get("aod550"),
                         "suns": [{k: x[k] for k in ("name", "elevationDeg", "azimuthDeg", "normalLux")} for x in i["suns"]],
                         "airTables": sorted(os.path.basename(p) for p in glob.glob(os.path.join(work, s, "aerial-*.npz"))),
                         "shade": f"{s}/shade-{tile}.npz", "rig": f"rigs/{s}.usda"} for s, i in infos.items()},
        "sand": {k: {"points": v.get("points"), "camera": v.get("camera"), "hopHeightM": v.get("hopHeightM"),
                     "shutterS": 0.004, "layer": f"sand/{k}.usdc"} for k, v in sand.items()},
        "use": {"stage": "sublayer sky/sky.usd and pick /World/Sky's variant 'setting', or sublayer rigs/<setting>.usda alone",
                "air": "apply_aerial.for_frame(master, setting, cameraHeightM) gives the table and the shade; pass cam_pos and shade to apply()",
                "camera": "camera.develop(rgb_cdm2, levelLux): incident meter, Daylight 5,500 K, the photographic tone",
                "sand": "sublayer sand/<shot>.usdc above the stage for that shot, with a 1/250 s shutter"},
    }
    with open(os.path.join(work, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=1)
    os.rename(work, final)
    # the pointers: a small text USD and current.json, each written beside and renamed over
    old = os.path.join(sky, "old")
    os.makedirs(old, exist_ok=True)
    ptr = os.path.join(sky, "sky.usd")
    if os.path.exists(ptr):
        shutil.copyfile(ptr, os.path.join(old, f"sky.{time.strftime('%Y%m%d-%H%M%S')}.usd"))
    write_new(ptr, pointer_text(version, made))
    write_new(os.path.join(sky, "current.json"), json.dumps({"version": version, "tile": tile, "made": made, "path": f"sky/{version}"}, indent=1))
    return final, meta


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--master", required=True)
    ap.add_argument("--version", required=True)
    ap.add_argument("--from-sky", required=True, help="where the domes, suns and air tables are now (sky/ or a version)")
    ap.add_argument("--staging", required=True, help="<setting>/shade-<tile>.npz and sand/<shot>.usdc, .json")
    ap.add_argument("--tile", default="mouth-v2")
    ap.add_argument("--note", default="")
    ap.add_argument("--recipe", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "recipes", "tatooine", "sky.json"))
    a = ap.parse_args()
    with open(a.recipe, encoding="utf-8") as f:
        recipe = json.load(f)
    path, meta = publish(a.master, a.version, a.from_sky, a.staging, a.tile, a.note, recipe)
    print(path, json.dumps({s: v["airTables"] for s, v in meta["settings"].items()}))


if __name__ == "__main__":
    main()
