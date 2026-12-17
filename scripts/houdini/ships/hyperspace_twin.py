"""The hyperspace tunnel's path-traced twin: the same Pyro solve the site marches
(hyperspace_bake.py --vdb), rendered by Karma from the tunnel's axis, so the
site's frame can be held against a reference of the same gas.

The camera stands on the axis looking down it, its lens the site's mapping (a
pixel r half-heights from the middle sees the wall at depth 0.5 / r: a pinhole
whose half height is tan 63.4 degrees). The light is the tunnel's own: a thin
cylinder of light down the axis (the heart's glow the bake's light comes
from) and a sphere far down it (the white heart). The gas scatters
ultramarine, as the films' walls do.

  hython scripts/houdini/ships/hyperspace_twin.py --vdb <dir>/tunnel.vdb --out <file>.exr
      [--w 1920 --h 1080] [--spp 64] [--engine xpu] [--density 8 --axis 40 --heart 300]
      [--exposure 3] [--inspect]
"""

import argparse
import os
import time

import hou

ap = argparse.ArgumentParser()
ap.add_argument("--vdb", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--w", type=int, default=1920)
ap.add_argument("--h", type=int, default=1080)
ap.add_argument("--spp", type=int, default=64)
ap.add_argument("--engine", default="xpu")
ap.add_argument("--z", type=float, default=2.0, help="where on the axis the camera stands")
ap.add_argument("--density", type=float, default=8.0, help="the pyro shader's density scale")
ap.add_argument("--axis", type=float, default=40.0, help="the axis light's intensity")
ap.add_argument("--heart", type=float, default=300.0, help="the heart's intensity")
ap.add_argument("--exposure", type=float, default=3.0, help="the PNG beside the EXR: linear scale before the 2.2 gamma")
ap.add_argument("--inspect", action="store_true", help="print the stage's prims and bindings, render nothing")
ap.add_argument("--core", type=float, default=0.5, help="the clear core's radius (the bake's rhoIn): the site reads no gas inside it")
args = ap.parse_args()
t0 = time.time()


def find(node, *words):
    """The first parm whose name has every word (LOP parms carry encoded USD names)."""
    for p in node.parms():
        n = p.name().lower()
        if all(w in n for w in words) and "control" not in n:
            return p
    raise KeyError(f"{node.path()}: no parm with {words}")


def tuple_of(node, *words):
    for t in node.parmTuples():
        n = t.name().lower()
        if all(w in n for w in words) and "control" not in n:
            return t
    raise KeyError(f"{node.path()}: no parm tuple with {words}")


geo = hou.node("/obj").createNode("geo", "gas")
f = geo.createNode("file", "read")
f.parm("file").set(args.vdb.replace("\\", "/"))
# (the site's march starts at rhoIn: gas the solve carried into the core is
# not drawn there, so it is not drawn here)
clip = geo.createNode("volumewrangle", "core")
clip.setInput(0, f)
clip.parm("snippet").set(
    f"float rho = length(set(@P.x, @P.y)); f@density *= smooth({args.core - 0.06}, {args.core}, rho);"
)
f = clip

st = hou.node("/stage")
imp = st.createNode("sopimport", "gas")
imp.parm("soppath").set(f.path())
imp.parm("primpath").set("/tunnel/gas")
imp.parm("pathprefix").set("/tunnel/gas/")  # (the volume's own prims go under it; else /gas)

lib = st.createNode("materiallibrary", "shaders")
lib.setInput(0, imp)
pyro = lib.createNode("kma_pyroshader", "walls")
pyro.parm("densityscale").set(args.density)
for c, v in zip("rgb", (0.06, 0.16, 1.0)):  # ultramarine gas (the films' walls)
    pyro.parm(f"smokecolor{c}").set(v)
pyro.parm("enablefire").set(0)
lib.parm("matpathprefix").set("/tunnel/materials/")
lib.parm("matflag1").set(0)  # (a bare shader carries no material flag: take every node)
assign = st.createNode("assignmaterial", "assign")
assign.setInput(0, lib)
find(assign, "primpattern").set("/tunnel/gas/**")
find(assign, "matspecpath").set("/tunnel/materials/walls") if any("matspecpath" in p.name() for p in assign.parms()) else None

cam = st.createNode("camera", "axis")
cam.setInput(0, assign)
cam.parm("primpath").set("/tunnel/cam")
cam.parmTuple("t").set((0, 0, args.z)) if cam.parmTuple("t") else [cam.parm(a).set(v) for a, v in (("tx", 0), ("ty", 0), ("tz", args.z))]
for a, v in (("rx", 0), ("ry", 180), ("rz", 0)):  # a USD camera looks down -z: turn it down the tube (+z)
    cam.parm(a).set(v)
focal = 10.0
find(cam, "focallength").set(focal)
find(cam, "verticalaperture").set(4.0 * focal)  # tan(half fov) = 2: the site's mapping
find(cam, "horizontalaperture").set(4.0 * focal * args.w / args.h)
tuple_of(cam, "clippingrange").set((0.01, 1000))

axis = st.createNode("light::2.0", "heart_glow")
axis.setInput(0, cam)
axis.parm("primpath").set("/tunnel/lights/axis")
axis.parm("lighttype").set("UsdLuxCylinderLight")
find(axis, "inputslength").set(60.0)
find(axis, "inputsradius").set(0.04)
find(axis, "inputsintensity").set(args.axis)
tuple_of(axis, "inputscolor").set((0.7, 0.85, 1.0))
axis.parmTuple("t").set((0, 0, 30)) if axis.parmTuple("t") else None
axis.parm("ry").set(90)  # (a cylinder light lies along x: turn it down the tube)

heart = st.createNode("light::2.0", "heart")
heart.setInput(0, axis)
heart.parm("primpath").set("/tunnel/lights/heart")
heart.parm("lighttype").set("UsdLuxSphereLight")
find(heart, "inputsradius").set(0.6)
find(heart, "inputsintensity").set(args.heart)
tuple_of(heart, "inputscolor").set((0.95, 0.97, 1.0))
heart.parmTuple("t").set((0, 0, 40)) if heart.parmTuple("t") else None

k = st.createNode("karma", "render")
k.setInput(0, heart)
k.parm("camera").set("/tunnel/cam")
k.parm("resolutionx").set(args.w)
k.parm("resolutiony").set(args.h)
k.parm("engine").set(args.engine)
k.parm("samplesperpixel").set(args.spp)
k.parm("picture").set(args.out.replace("\\", "/"))
if args.inspect:
    from pxr import UsdShade
    for prim in heart.stage().Traverse():
        rel = UsdShade.MaterialBindingAPI(prim).GetDirectBindingRel()
        print(prim.GetPath(), prim.GetTypeName(), rel.GetTargets() if rel else "")
    raise SystemExit(0)
os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
print(f"[{time.time() - t0:6.1f}s] rendering {args.w}x{args.h} at {args.spp} spp on {args.engine}", flush=True)
rop = k.node("rop") or next((n for n in k.allSubChildren() if n.type().name() in ("usdrender_rop", "usdrender")), None)
k.parm("execute").pressButton()
print(f"[{time.time() - t0:6.1f}s] wrote {args.out}", flush=True)
# (a PNG to look at, tone-mapped plainly: iconvert normalises to the frame's
# brightest pixel, which made a dark render look like white fog)
import subprocess

png = os.path.splitext(args.out)[0] + ".png"
tool = os.path.join(os.environ["HFS"], "bin", "hoiiotool")
subprocess.run([tool, args.out, "--ch", "R,G,B", "--mulc", str(args.exposure), "--powc", "0.4545", "-d", "uint8", "-o", png], check=True)
print(f"[{time.time() - t0:6.1f}s] wrote {png}", flush=True)
