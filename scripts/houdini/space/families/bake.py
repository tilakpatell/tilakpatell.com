"""Bake one member of a solved family in Houdini: walls, globules or shells.

    hython scripts/houdini/space/families/bake.py --family walls --seed 1 --res 256 --out <dir> [--cpu]
    node scripts/houdini/space/webp.mjs <dir>/walls-1

The network, /obj/family_<family> (open the saved .hip to see it):
  walls, globules
    density (Volume) -> cloud (Volume Wrangle: vex.CLOUD_*, the cloud before the light)
    -> photoevaporation (DOP network): Pyro, OpenCL unless --cpu; each step
       the optical depth to the light by doubling (nebula_pyro's TAU_*), the
       dust each voxel loses to the light it absorbs and the hot gas that
       makes (vex.EVAPORATE), the hot gas driven off the lit faces, dense dust
       held (nebula_pyro.FLOW)
    -> solved (DOP Import Field: the last frame)
    -> settle (Volume Wrangle: vex.SETTLE): dust, the glowing gas, the light left
  shells
    ism, arrive, gas, dust, ion, lit (Volumes) -> ism (the gas the blast meets)
    -> arrive (the blast's arrival time along the straight way)
    -> relax_1 .. relax_N (Huygens: round the side of a cloudlet)
    -> shock (the shell at the time its mean radius is the layout's)
  -> OUT
Writes <out>/<family>-<seed>/: atlas-<n>.png for n = res, res/2, ... down to
64 (webp.mjs makes the lossless WebP the site reads), meta.json with the
member's `tune`, preview-natural.png and preview-hubble.png (offline working
notes, never a picture of the site) and <family>-<seed>.hip.
"""
import argparse
import json
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import layouts  # noqa: E402
import nebula_lib as lib  # noqa: E402
import nebula_pyro as pyro  # noqa: E402
import vex  # noqa: E402

import hou  # noqa: E402


def volume(geo, name, res):
    node = geo.createNode("volume", name)
    node.parm("name").set(name)
    for axis in "xyz":
        node.parm("size" + axis).set(2.0)
    menu = node.parm("uniformsamples")
    menu.set(next(i for i in menu.menuItems() if "max" in i.lower()))
    node.parm("samplediv").set(res)
    return node


def wrangle(geo, name, upstream, code):
    node = geo.createNode("volumewrangle", name)
    node.setInput(0, upstream)
    node.parm("snippet").set(code)
    return node


def fields_merge(geo, names, res):
    merge = geo.createNode("merge", "fields")
    for i, name in enumerate(names):
        merge.setInput(i, volume(geo, name, res))
    return merge


def solve(geo, cloud, star, res, opts, opencl):
    """nebula_pyro.build with this family's evaporation (its diffuse light). Dense
    on either chip: the smoke object is not sparse, so neither is the solve."""
    sx, sy, sz = star
    net = geo.createNode("dopnet", "photoevaporation")
    size = 2.0
    box = net.createNode("smokeobject_sparse", "cloud")
    pyro.set_parms(box, divsize=size / res, clampsize=1, maxsizex=size, maxsizey=size, maxsizez=size, addflamefield=0, sparsesolve=0)
    source = net.createNode("volumesource", "first_frame")
    pyro.set_parms(source, input="sop", soppath=cloud.path(), resizefields=1, numvolumes=1)
    source.parm("activation").setExpression("$SF <= 2")
    pyro.set_parms(source, volume1="density", vfield1="density")
    source.parm("voperator1").set("copy")
    steps = [source]
    for name in ("tau", "lit"):
        match = net.createNode("gasmatchfield", "make_" + name)
        pyro.set_parms(match, field=name, reffield="density")
        steps.append(match)
    h = size / res
    steps.append(pyro.field_wrangle(net, "tau_0", pyro.TAU_FIRST % {"sigma": opts["sigma"], "h": h}))
    reach, k = h, 0
    while reach < 2.4:
        k += 1
        steps.append(pyro.field_wrangle(net, "tau_%d" % k, pyro.TAU_PASS % {"x": sx * reach, "y": sy * reach, "z": sz * reach}))
        reach *= 2
    steps.append(pyro.field_wrangle(net, "evaporate", vex.EVAPORATE % opts))
    chain = net.createNode("merge", "light_and_front")
    for node in steps:
        chain.setNextInput(node)
    flow = pyro.field_wrangle(net, "flow", pyro.FLOW % dict(opts, x=sx, y=sy, z=sz, e=h * 2))
    solver = net.createNode("pyrosolver_sparse", "pyro")
    pyro.set_parms(solver, opencl=1 if opencl else 0, sparse_dosolve=0, buoyancylift=0, gravaccel=0, tempcooling=opts["cooling"],
                   enable_dissipation=0, enable_disturbance=1, disturbance=opts["disturbance"], disturbance_thresholdfield="temperature",
                   enable_turbulence=1, turbulence=opts["turbulence"], turbulence_swirlsize=0.22, turbulence_usecontrol=0,
                   resize_field="density temperature", resize_padding=0.1)
    solver.setInput(0, box)
    solver.setInput(2, chain)
    solver.setInput(3, flow)
    net.node("file_output").setInput(0, solver)
    net.layoutChildren()
    return net


def build_solved(geo, layout, res, opts, opencl):
    cloud = wrangle(geo, "cloud", volume(geo, "density", res), vex.cloud(layout, opts))
    net = solve(geo, cloud, layout["star"], res, opts, opencl)
    solved = pyro.last_frame(geo, net)
    node = wrangle(geo, "settle", fields_merge(geo, ("gas", "dust", "ion", "lit"), res), vex.settle(layout, opts))
    node.setInput(1, solved)
    last = int(opts["frames"])
    hou.setFps(24)
    hou.playbar.setFrameRange(1, last)
    started = time.time()
    for f in range(1, last + 1):
        hou.setFrame(f)
        cook(solved)
        if f % 12 == 0:
            print("frame %d of %d, %.0f s" % (f, last, time.time() - started), flush=True)
    return node


def build_shell(geo, layout, res, opts):
    h = 2.0 / res
    node = wrangle(geo, "ism", fields_merge(geo, ("ism", "arrive", "gas", "dust", "ion", "lit"), res), vex.cloud(layout, opts))
    node = wrangle(geo, "arrive", node, vex.ARRIVE % {"centre": vex.vec(layout["centre"]), "h": h})
    for i in range(int(opts["relax"])):
        node = wrangle(geo, "relax_%d" % (i + 1), node, vex.RELAX % {"e": h * (4, 2, 1)[i % 3]})
    cook(node)
    arrive = cube(node, "arrive", res)
    # the time now: when the blast's mean reach is the layout's radius
    x = (np.arange(res) + 0.5) * h - 1
    zz, yy, xx = np.meshgrid(x, x, x, indexing="ij")
    c = layout["centre"]
    r = np.sqrt((xx - c[0]) ** 2 + (yy - c[1]) ** 2 + (zz - c[2]) ** 2)
    tnow = float(np.median(arrive[np.abs(r - layout["radius"]) < h]))
    # (but never past where the front would leave a ball of radius 0.88 round the box's middle)
    rim = np.sqrt(xx ** 2 + yy ** 2 + zz ** 2)
    tnow = min(tnow, 0.97 * float(arrive[np.abs(rim - 0.88) < h].min()))
    shock = vex.SHOCK % dict(opts, tnow=tnow, layer=max(opts["layer"], 1.5 * h))
    return wrangle(geo, "shock", node, shock), {"tnow": tnow}


def cook(node):
    """Cook, and on failure say which nodes failed and why."""
    try:
        node.cook(force=True)
    except hou.OperationFailed:
        for n in node.parent().allSubChildren():
            if n.errors():
                print("%s: %s" % (n.path(), " | ".join(n.errors())[:1500]), file=sys.stderr)
        raise


def cube(node, name, res):
    prim = next(p for p in node.geometry().prims() if p.attribValue("name") == name)
    if tuple(prim.resolution()) != (res, res, res):
        raise RuntimeError("%s is %r, not %d cubed" % (name, prim.resolution(), res))
    out = np.array(prim.allVoxels(), np.float32).reshape(res, res, res)  # (z, y, x): x varies fastest
    if abs(out[res - 5, res // 2, 3] - prim.voxel((3, res // 2, res - 5))) > 1e-5:
        raise RuntimeError("voxel order is not z, y, x")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--family", choices=layouts.FAMILIES, required=True)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--res", type=int, default=128)
    ap.add_argument("--cpu", action="store_true", help="solve on the processor (Pyro's OpenCL off)")
    ap.add_argument("--set", action="append", default=[], metavar="NAME=VALUE", help="one of the family's settings (vex.DEFAULTS)")
    ap.add_argument("--tune", help="gas,dust,face,size for the site, written to meta.json (default: layouts.TUNE)")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    layout = layouts.LAYOUTS[args.family](args.seed)
    opts = dict(vex.DEFAULTS[args.family], **{k: float(v) for k, v in (pair.split("=") for pair in args.set)})
    if args.tune:
        layout["tune"] = [float(v) for v in args.tune.split(",")]
    tag = "%s-%d" % (args.family, args.seed)
    folder = os.path.join(args.out, tag)
    os.makedirs(folder, exist_ok=True)

    obj = hou.node("/obj")
    geo = obj.createNode("geo", "family_" + args.family)
    started = time.time()
    extra = {}
    if args.family == "shells":
        last, extra = build_shell(geo, layout, args.res, opts)
        scheme = "a blast's arrival time through uneven gas (Kompaneets, with a Huygens relaxation), in Volume Wrangles"
    else:
        last = build_solved(geo, layout, args.res, opts, not args.cpu)
        scheme = "photoevaporation in Houdini Pyro (%s)" % ("CPU" if args.cpu else "OpenCL")
    out = geo.createNode("null", "OUT")
    out.setInput(0, last)
    out.setDisplayFlag(True)
    out.setRenderFlag(True)
    geo.layoutChildren()
    cook(out)
    cooked = time.time() - started
    cubes = {name: cube(out, name, args.res) for name in ("gas", "dust", "ion", "lit")}
    hou.hipFile.save(os.path.join(folder, tag + ".hip"))

    gas, dust = np.maximum(cubes["gas"], 0), np.maximum(cubes["dust"], 0)
    # (a few voxels of a knot or a shock would otherwise take all 255 steps)
    if np.any(gas > 1e-5):
        gas = np.minimum(gas, np.percentile(gas[gas > 1e-5], 99.8))
    if np.any(dust > 0.05):
        dust = np.minimum(dust, np.percentile(dust[dust > 0.05], 99.0))
    ion, lit = np.clip(cubes["ion"], 0, 1), np.clip(cubes["lit"], 0, 1)
    tiers = []
    n = args.res
    while True:
        atlas, scale = lib.pack_atlas(gas, dust, ion)
        name = "atlas-%d.png" % n
        lib.write_png(os.path.join(folder, name), atlas)
        tiers.append(dict(scale, file=name))
        if n == args.res:  # the preview reads the atlas back: what the browser gets
            back = lib.unpack_atlas(atlas, n)
            g = lib.decode(back[..., 0], scale["gasMax"]) / max(scale["gasMax"], 1e-9)
            d = lib.decode(back[..., 1], scale["dustMax"])
            i = back[..., 2].astype(np.float32) / 255
            for label, palette in (("natural", lib.NATURAL), ("hubble", lib.HUBBLE)):
                img = lib.march(g, d, i, lit, palette, star=layout["star"])
                lib.write_png(os.path.join(folder, "preview-%s.png" % label), np.dstack([img, np.full((n, n), 255, np.uint8)]))
        if n // 2 < 64:
            break
        gas, dust, ion, lit, n = lib.halve(gas), lib.halve(dust), lib.halve(ion), lib.halve(lit), n // 2

    blue = "how fresh the shock is (1 at the front, [O III]; 0 cooled, H-alpha)" if args.family == "shells" else "the light left (lit)"
    meta = {
        "family": args.family, "seed": args.seed, "layout": layout, "tune": layout["tune"],
        "channels": {"r": "gas", "g": "dust", "b": blue, "a": "255"},
        "encode": "r and g are sqrt(value / max); b is linear 0..1",
        "box": [-1, 1], "solve": dict(opts, scheme=scheme, **extra), "tiers": tiers,
        "houdini": hou.applicationVersionString(), "cookSeconds": round(cooked, 1),
    }
    with open(os.path.join(folder, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    print(json.dumps({"folder": folder, "cookSeconds": round(cooked, 1), "tiers": [t["file"] for t in tiers]}))


main()
