"""Before and after: one small frame of a place without the wear and one with it.

    hython look.py prepare --name bank-ground --eye X,Z,UP --target X,Z,UP
        --base a.usd b.usd ... --wear w.usd ... [--focal 35] [--size 960x540]
        [--spp 64] [--light morning] [--crop x0,y0,size]
    hython look.py develop --name bank-ground

`prepare` writes <master>/weathering/out/renders/<date>-<name>/ with
before.usda and after.usda (the same stage, the camera and the size; after has
the wear layers on top) and husk.sh, which runs both through husk with the
lane's settings (--frame 1 --frame-count 1, KARMA_XPU_DISABLE_EMBREE_DEVICE=1).
Start husk.sh through the queue's take_place.py. `develop` then sends both
frames through the stage's one development (stage/render.py develop(): tat-
weather's camera.py and apply_aerial.py) and writes before.png/.jpg and
after.png/.jpg, and side.jpg with the two side by side.

X, Z are region metres (east, north); UP is metres above the ground that
things stand on there (canyon.ground_height: the drawn patch where it
reaches, else the land).
"""
import argparse
import datetime
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import canyon  # noqa: E402

MASTER = canyon.MASTER
HOUDINI_BIN = "C:/Program Files/Side Effects Software/Houdini 22.0.508/bin"
STAGE_TOOLS = os.path.join(os.path.expanduser("~"), "src", "tilakpatell.com", ".claude", "worktrees", "tatooine-stage-3",
                           "scripts", "houdini", "world", "stage")


def ground_at(master, x, z):
    R = json.load(open(canyon.RECIPE))["canyon"]
    land = canyon.Land(os.path.join(master, R["land"]))
    pts = canyon.patches_of(master, R)
    h, _ = canyon.ground_height(land, pts, np.array([float(x)]), np.array([float(z)]))
    return float(h[0])


def point(master, spec):
    """x,z,up (metres above the ground there) or x,z,=y (y in metres)."""
    x, z, up = spec.split(",")
    x, z = float(x), float(z)
    y = float(up[1:]) if up.startswith("=") else ground_at(master, x, z) + float(up)
    return np.array([x, y, -z])


def camera_matrix(eye, target):
    f = target - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, [0.0, 1.0, 0.0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    rows = [list(r) + [0], list(u) + [0], list(-f) + [0], list(eye) + [1]]
    return "(" + ", ".join("(" + ", ".join(f"{v:.6f}" for v in row) + ")" for row in rows) + ")"


def render_layer(subs, light, w, h, spp, eye, target, focal, crop):
    window = ""
    if crop:
        x0, y0, s = crop
        sy = s * w / h
        window = f"        float4 dataWindowNDC = ({x0:.4f}, {1 - y0 - sy:.4f}, {x0 + s:.4f}, {1 - y0:.4f})\n"
    sl = ",\n        ".join(f"@{s}@" for s in subs)
    return f'''#usda 1.0
(
    defaultPrim = "World"
    metersPerUnit = 1
    upAxis = "Y"
    subLayers = [
        {sl}
    ]
)

over "World"
{{
    over "Sky" (
        variants = {{
            string setting = "{light}"
        }}
    )
    {{
    }}
    def Scope "LookCam"
    {{
        def Camera "cam"
        {{
            float focalLength = {focal}
            float horizontalAperture = 36
            float verticalAperture = {36 * h / w:.4f}
            float2 clippingRange = (0.02, 200000)
            matrix4d xformOp:transform = {camera_matrix(eye, target)}
            uniform token[] xformOpOrder = ["xformOp:transform"]
        }}
    }}
}}

def Scope "Render"
{{
    def RenderSettings "frame"
    {{
        rel camera = </World/LookCam/cam>
        int2 resolution = ({w}, {h})
        float pixelAspectRatio = 1
{window}        int karma:global:diffuselimit = 4
        int karma:global:volumelimit = 2
        int karma:global:reflectlimit = 6
        float karma:global:colorlimit = 1000
        int karma:global:randomseed = 1
        rel products = </Render/frame/product>
        def RenderProduct "product"
        {{
            rel orderedVars = [</Render/frame/vars/C>, </Render/frame/vars/depth>]
        }}
        def Scope "vars"
        {{
            def RenderVar "C"
            {{
                uniform string sourceName = "C.*[LO]"
                uniform token sourceType = "lpe"
                uniform token dataType = "color4f"
                string driver:parameters:aov:name = "C"
                token driver:parameters:aov:husk:format = "color4f"
                bool driver:parameters:aov:husk:multiSampled = 1
            }}
            def RenderVar "depth"
            {{
                uniform string sourceName = "Pz"
                uniform token sourceType = "raw"
                uniform token dataType = "float"
                string driver:parameters:aov:name = "depth"
            }}
        }}
    }}
}}
'''


def prepare(a):
    out = os.path.join(a.master, "weathering", "out", "renders", f"{datetime.date.today().isoformat()}-{a.name}")
    os.makedirs(out, exist_ok=True)
    eye, target = point(a.master, a.eye), point(a.master, a.target)
    w, h = [int(v) for v in a.size.lower().split("x")]
    crop = tuple(float(v) for v in a.crop.split(",")) if a.crop else None
    sky = os.path.join(a.master, "sky", "sky.usd")
    rel = lambda p: os.path.relpath(p, out).replace("\\", "/")  # noqa: E731
    base = [rel(sky)] + [rel(p) for p in a.base]
    wear = [rel(p) for p in a.wear]
    for stem, subs in (("before", base), ("after", wear + base)):
        with open(os.path.join(out, f"{stem}.usda"), "w", newline="\n") as f:
            f.write(render_layer(subs, a.light, w, h, a.spp, eye, target, a.focal, crop))
    lines = ["#!/bin/bash", f'cd "{out}"', "export KARMA_XPU_DISABLE_EMBREE_DEVICE=1 HOUDINI_MAXTHREADS=4 OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4",
             "export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'   # Git Bash would turn /Render/frame into a Windows path",
             "set -e"]
    for stem in ("before", "after"):
        lines.append(f'nice -n 10 "{HOUDINI_BIN}/husk.exe" --renderer BRAY_HdKarmaXPU --settings /Render/frame --pixel-samples {a.spp} '
                     f'--frame 1 --frame-count 1 --output {stem}.exr --verbose 2 --make-output-path {stem}.usda > husk-{stem}.log 2>&1')
    lines.append(f'nice -n 10 "{HOUDINI_BIN}/hython.exe" "{os.path.abspath(__file__)}" develop --name {a.name} --master "{a.master}" > develop.log 2>&1')
    with open(os.path.join(out, "husk.sh"), "w", newline="\n") as f:
        f.write("\n".join(lines) + "\n")
    s = dict(name=a.name, eye=eye.tolist(), target=target.tolist(), focal=a.focal, size=[w, h], crop=crop, spp=a.spp, light=a.light,
             base=a.base, wear=a.wear, made=datetime.datetime.now().isoformat(timespec="seconds"),
             husk="BRAY_HdKarmaXPU, --frame 1 --frame-count 1, KARMA_XPU_DISABLE_EMBREE_DEVICE=1")
    json.dump(s, open(os.path.join(out, "settings.json"), "w"), indent=1)
    print(out)


def develop(a):
    from PIL import Image
    out = os.path.join(a.master, "weathering", "out", "renders", f"{datetime.date.today().isoformat()}-{a.name}")
    s = json.load(open(os.path.join(out, "settings.json")))
    sys.path.insert(0, STAGE_TOOLS)
    import render as R  # the stage's one development: tat-weather's camera.py and apply_aerial.py
    w, h = s["size"]
    eye, target = np.array(s["eye"]), np.array(s["target"])
    f = target - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, [0.0, 1.0, 0.0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)
    tx = 18.0 / s["focal"]
    ty = tx * h / w
    xs = ((np.arange(w) + 0.5) / w) * 2 - 1
    ys = (1 - (np.arange(h) + 0.5) / h) * 2 - 1
    X, Y = np.meshgrid(xs * tx, ys * ty)
    d = f[None, None] + X[..., None] * r + Y[..., None] * u
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    height = float(eye[1] - ground_at(a.master, eye[0], -eye[2]))
    view = dict(dirs=d, cos=d @ f, height=height, eye=eye)
    dev = {}
    for stem in ("before", "after"):
        dev[stem] = R.develop(os.path.join(out, f"{stem}.exr"), os.path.join(out, f"{stem}.png"), a.master, s["light"], view=view)
    A = Image.open(os.path.join(out, "before.png"))
    B = Image.open(os.path.join(out, "after.png"))
    side = Image.new("RGB", (A.width + B.width + 8, max(A.height, B.height)), (255, 255, 255))
    side.paste(A, (0, 0))
    side.paste(B, (A.width + 8, 0))
    side.save(os.path.join(out, "side.jpg"), quality=92)
    s["develop"] = {k: {kk: vv for kk, vv in v.items() if kk in ("response", "source", "levelLux", "air")} for k, v in dev.items()}
    json.dump(s, open(os.path.join(out, "settings.json"), "w"), indent=1)
    print(out)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=("prepare", "develop"))
    ap.add_argument("--name", required=True)
    ap.add_argument("--master", default=MASTER)
    ap.add_argument("--eye")
    ap.add_argument("--target")
    ap.add_argument("--focal", type=float, default=35.0)
    ap.add_argument("--size", default="960x540")
    ap.add_argument("--spp", type=int, default=64)
    ap.add_argument("--light", default="morning")
    ap.add_argument("--crop", default=None)
    ap.add_argument("--base", nargs="*", default=[])
    ap.add_argument("--wear", nargs="*", default=[])
    a = ap.parse_args(argv)
    prepare(a) if a.mode == "prepare" else develop(a)


if __name__ == "__main__":
    main()
