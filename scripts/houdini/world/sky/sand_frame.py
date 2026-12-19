"""A shot with the published blown sand in it: the scene's own stage for that shot, the sand layer of the
published sky above it, a 1/250 s stills shutter, Karma XPU; then the air and the camera (redevelop.py).

  python scripts/houdini/world/sky/sand_frame.py --from renders/<date>-<shot>-<light>-land2 --out renders/<new> \
      [--res 960 540] [--spp 64] [--light morning]

Takes the stage the scene rendered (its stage.usda, which names every layer's version) so the frame differs
from the scene's by the sand alone. One frame, `--frame 1 --frame-count 1`, with
KARMA_XPU_DISABLE_EMBREE_DEVICE=1, as the plan asks. Run it through the queue's take_place.py.
"""
import argparse
import json
import os
import subprocess
import time

HERE = os.path.dirname(os.path.abspath(__file__))
HUSK = r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\husk.exe"
HYTHON = r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\hython.exe"


def render_layer(shot, light, sand_rel, res, spp, exr, shutter_frames):
    return f'''#usda 1.0
(
    subLayers = [{"" if sand_rel == "stage.usda" else "@" + sand_rel + "@, "}@stage.usda@]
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
    over "Cameras"
    {{
        over "{shot}"
        {{
            double shutter:open = {-shutter_frames / 2:.6f}
            double shutter:close = {shutter_frames / 2:.6f}
        }}
    }}
}}

def Scope "Render"
{{
    def RenderSettings "frame"
    {{
        rel camera = </World/Cameras/{shot}>
        int2 resolution = ({res[0]}, {res[1]})
        float pixelAspectRatio = 1
        int karma:global:pathtracedsamples = {spp}
        int karma:global:diffuselimit = 4
        int karma:global:volumelimit = 2
        int karma:global:reflectlimit = 6
        float karma:global:colorlimit = 1000
        int karma:global:randomseed = 1
        rel products = </Render/frame/product>

        def RenderProduct "product"
        {{
            token productName = "{exr}"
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
                string driver:parameters:aov:husk:name = "C"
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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="src", required=True, help="the scene's render folder for the shot")
    ap.add_argument("--out", required=True)
    ap.add_argument("--master", default=r"C:\Users\tilak\tatooine-master")
    ap.add_argument("--light", default=None)
    ap.add_argument("--res", nargs=2, type=int, default=[960, 540])
    ap.add_argument("--spp", type=int, default=64)
    ap.add_argument("--shutter", type=float, default=0.004)
    ap.add_argument("--timeout", type=float, default=900)
    ap.add_argument("--no-sand", action="store_true", help="the scene's stage in another light, without the sand")
    a = ap.parse_args()
    with open(os.path.join(a.src, "settings.json"), encoding="utf-8") as f:
        s = json.load(f)
    shot, light = s["shot"], a.light or s.get("light")
    os.makedirs(a.out, exist_ok=True)
    stage_src = os.path.join(a.src, "stage.usda")
    text = open(stage_src, encoding="utf-8").read()
    # the scene's stage names its layers relative to renders/<folder>/: the same depth here
    open(os.path.join(a.out, "stage.usda"), "w", encoding="utf-8", newline="\n").write(text)
    cur = json.load(open(os.path.join(a.master, "sky", "current.json"), encoding="utf-8"))
    sand_rel = f"../../sky/{cur['version']}/sand/{shot}.usdc"
    if a.no_sand:
        sand_rel = "stage.usda"
    elif not os.path.exists(os.path.join(a.out, sand_rel)):
        raise SystemExit(f"no sand for {shot} in sky {cur['version']}")
    exr = os.path.join(a.out, "frame.exr").replace("\\", "/")
    layer = os.path.join(a.out, "render.usda")
    open(layer, "w", encoding="utf-8", newline="\n").write(render_layer(shot, light, sand_rel, a.res, a.spp, exr, a.shutter * 24.0))
    env = dict(os.environ, KARMA_XPU_DISABLE_EMBREE_DEVICE="1")
    t0 = time.time()
    with open(os.path.join(a.out, "husk.log"), "w") as log:
        r = subprocess.run([HUSK, "-R", "BRAY_HdKarmaXPU", "-s", "/Render/frame", "--frame", "1", "--frame-count", "1", "-V", "2", layer],
                           stdout=log, stderr=subprocess.STDOUT, env=env, timeout=a.timeout)
    secs = time.time() - t0
    if r.returncode or not os.path.exists(exr):
        raise SystemExit(f"husk failed ({r.returncode}) after {secs:.0f} s: see husk.log")
    # the depth for redevelop.py, from the EXR's second part
    subprocess.run([HYTHON, "-c", (
        "import OpenImageIO as o, numpy as np\n"
        "for k in range(0, 4):\n"
        f"    b=o.ImageBuf(r'{exr}',k,0)\n"
        "    if b.has_error or not b.spec().channelnames: break\n"
        "    if any(c.startswith('depth') for c in b.spec().channelnames):\n"
        f"        np.save(r'{os.path.join(a.out, 'depth.npy')}', b.get_pixels(o.FLOAT)[...,list(b.spec().channelnames).index([c for c in b.spec().channelnames if c.startswith('depth')][0])].astype(np.float32)); break\n")],
        check=True)
    out = dict(s, light=light, width=a.res[0], height=a.res[1], spp=a.spp, seconds=round(secs, 1), shutterS=a.shutter,
               sand=None if a.no_sand else f"sky/{cur['version']}/sand/{shot}.usdc", fromScene=a.src, madeBy="scripts/houdini/world/sky/sand_frame.py")
    json.dump(out, open(os.path.join(a.out, "settings.json"), "w", encoding="utf-8"), indent=1)
    subprocess.run([HYTHON, os.path.join(HERE, "redevelop.py"), a.out, "--master", a.master, "--name", "frame", "--beside"], check=True)
    print(a.out, f"{secs:.0f} s")


if __name__ == "__main__":
    main()
