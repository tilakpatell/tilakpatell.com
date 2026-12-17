"""Solve a young supernova's ejecta in Houdini: the star's thrown-out gas, a
thin sheet coasting out and slowing on the wind its star blew, tearing into
fingers as it slows.

    hython scripts/houdini/space/remnants/ejecta_solve.py --seed 1 --n 129 --out C:/houdini-space/remnants/bake

The physics (the young remnant, years to a few hundred years: Chevalier 1982;
the fingers, Rayleigh-Taylor at the ejecta's face, Chevalier, Blondin &
Emmering 1992): the explosion is not round. Its sheet starts with its mass
and speed uneven (a random field on the sphere, its power falling with its
wavenumber: the core's convection and nickel bubbles) and coasts. It sweeps
up the red supergiant's wind ahead of it (rho ~ 1/r^2, clumpy: Chevalier &
Oishi 2003 for Cassiopeia A) at rest, so it slows; a heavier piece slows
less and runs ahead. Seen from the slowing sheet there is a pull outward,
its deceleration, so its gas slides along the sheet toward the parts that
lead (each piece's velocity gains its deceleration times the sheet's tilt
from the radial): those grow heavier still and run further. That is the
instability: fingers out of the sheet, nothing drawn on it.

The network, /obj/ejecta_<seed>:
  wind (Volume) -> medium (Volume Wrangle: the wind, for looking at)
  seed (Python: a sphere of six faces, n by n points, the explosion's uneven mass and speed)
  -> sheet (SOP Solver, a step a frame):
       measure (each point's area and normal), step (the sheet's mean radius and speed, the step),
       push (the swept wind, the slide toward the leading parts), move (the step, the mesh kept even)
  -> OUT
Stops when its outer pieces (opts outer, a percentile) reach the box's reach.

Writes <out>/ejecta-<seed>/: frames/fNN.npz (kept as its mean radius
climbs a ladder: P, N, vs, rho, sigma, the time), shell.npz (the last, for
preview.py), ejecta-<seed>.hip, solve.json.
"""
import argparse
import json
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from shell_solve import attr, cook, cube_sphere, vex, wrangle  # noqa: E402

import hou  # noqa: E402

SEED_SOP = r"""
import numpy as np
import hou
geo = hou.pwd().geometry()
data = np.load(%(path)r)
dirs, quads, w, speed = data["dirs"], data["quads"], data["w"], data["speed"]
centre, r0 = np.array(%(centre)r, np.float32), %(r0)r
geo.createPoints([(0.0, 0.0, 0.0)] * len(dirs))
geo.setPointFloatAttribValuesFromString("P", (centre + dirs * r0).astype(np.float32).tobytes())
geo.addAttrib(hou.attribType.Point, "v", (0.0, 0.0, 0.0))
geo.setPointFloatAttribValuesFromString("v", (dirs * speed[:, None]).astype(np.float32).tobytes())
for name in ("m", "area", "rho", "vs", "w"):
    geo.addAttrib(hou.attribType.Point, name, 0.0)
geo.setPointFloatAttribValuesFromString("w", w.astype(np.float32).tobytes())
geo.addAttrib(hou.attribType.Point, "N", (0.0, 0.0, 0.0))
geo.createPolygons([tuple(int(i) for i in q) for q in quads])
if geo.prims()[0].normal().dot(hou.Vector3(*[float(x) for x in dirs[quads[0][0]]])) < 0:
    geo.deletePrims(geo.prims())
    geo.createPolygons([tuple(int(i) for i in q[::-1]) for q in quads])
for name, value in (("t", 0.0), ("dt", 0.0), ("radius", %(r0)r), ("vmean", 1.0)):
    geo.addAttrib(hou.attribType.Global, name, value)
"""

MEASURE = r"""
int prs[] = pointprims(0, @ptnum);
vector n = 0;
float a = 0;
foreach (int pr; prs) {
    float ar = primintrinsic(0, "measuredarea", pr);
    a += ar;
    n += prim_normal(0, pr, 0.5, 0.5) * ar;
}
f@area = a * 0.25;
@N = normalize(n);
// (the explosion's mass, uneven: a unit area's mass times its weight)
if (f@m <= 0) f@m = f@area * f@w;
"""

STEP = r"""
// the sheet's mean radius and outward speed, and the step: a fixed share of the time it takes to run its own radius
vector c = %(centre)s;
float rsum = 0, vsum = 0;
for (int i = 0; i < @numpt; i++) {
    vector p = point(0, "P", i);
    rsum += length(p - c);
    vsum += dot(vector(point(0, "v", i)), normalize(p - c));
}
f@radius = rsum / max(@numpt, 1);
f@vmean = vsum / max(@numpt, 1);
f@dt = %(share)r * f@radius / max(f@vmean, 1e-4);
f@t += f@dt;
"""

PUSH = r"""
// the wind swept up at rest (mass, not momentum), and the slide: in the slowing sheet's frame the pull is outward,
// at its deceleration, so its gas runs along the sheet toward the parts that lead
float dt = detail(0, "dt");
vector c = %(centre)s;
vector dir = normalize(@P - c);
float rho = medium(@P);
float vs = dot(v@v, @N);
float swept = rho * f@area * max(vs, 0) * dt;
vector before = v@v;
v@v = f@m * v@v / (f@m + swept);
f@m += swept;
float decel = max(dot(before - v@v, @N), 0) / max(dt, 1e-9);
v@v += %(slide)r * decel * dt * (dir - @N * dot(dir, @N));
f@rho = rho;
f@vs = vs;
"""

MOVE = r"""
float dt = detail(0, "dt");
int nb[] = neighbours(0, @ptnum);
vector mid = 0;
foreach (int q; nb) mid += point(0, "P", q);
mid /= max(len(nb), 1);
vector d = mid - @P;
vector across = @N * dot(d, @N);
@P += v@v * dt + %(even)r * (d - across) + %(damp)r * across;
"""

MEDIUM = r"""
// The red supergiant's wind: rho ~ 1/r^2, clumpy (lognormal turbulence, in its own spreads), at its
// strength so the sheet has swept up its own mass by the radius `turn`
function float medium(vector q) {
float seed = %(seed)r;
vector c = %(centre)s;
vector o = q - c;
float r = max(length(o), 1e-3);
vector star = o / r;
""" + vex.TURBULENCE + r"""
float z = (f - 0.396) / 0.07;
return %(wind)r / (r * r) * exp(%(contrast)r * z - 0.5 * %(contrast)r * %(contrast)r);
}
"""

DEFAULTS = {"r0": 0.04, "share": 0.004, "even": 0.08, "damp": 0.004, "frames": 3000, "outer": 85.0,
            # the explosion's own unevenness: its mass's log spread, its speed's spread, the field's power slope
            "lump": 0.8, "vspread": 0.1, "slope": 1.0,
            # the wind: where the swept mass equals the ejecta's (of the reach), and its clumps' contrast
            "turn": 0.25, "contrast": 1.2,
            # the slide's strength (1: the deceleration as it is)
            "slide": 1.0,
            # frames kept, on a ladder of mean radii from r0 to the reach
            "keep": 12}


def field(dirs, rng, slope, waves=480):
    """A smooth random field on the sphere, mean 0 and spread 1: plane waves in random directions, their
    amplitudes falling with their wavenumber as k^-slope."""
    ks = rng.normal(size=(waves, 3))
    ks /= np.linalg.norm(ks, axis=1, keepdims=True)
    freq = 1.2 * 2.0 ** rng.uniform(0, 4.5, waves)
    amp = freq ** -slope
    phase = rng.uniform(0, 2 * np.pi, waves)
    z = (np.cos((dirs @ ks.T) * freq + phase) * amp).sum(axis=1)
    return (z - z.mean()) / z.std()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--n", type=int, default=129)
    ap.add_argument("--set", action="append", default=[], metavar="NAME=VALUE")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    opts = dict(DEFAULTS, **{k: float(v) for k, v in (pair.split("=") for pair in args.set)})
    reach = 0.86
    centre = [0.0, 0.0, 0.0]
    tag = "ejecta-%d" % args.seed
    folder = os.path.join(args.out, tag)
    os.makedirs(os.path.join(folder, "frames"), exist_ok=True)
    started = time.time()

    dirs, index, quads = cube_sphere(args.n)
    rng = np.random.default_rng(args.seed)
    z_mass = field(dirs, rng, opts["slope"])
    z_speed = 0.6 * z_mass + 0.8 * field(dirs, rng, opts["slope"])
    w = np.exp(opts["lump"] * z_mass - 0.5 * opts["lump"] ** 2)
    speed = 1.0 + opts["vspread"] * z_speed
    mesh_path = os.path.join(folder, "mesh.npz").replace("\\", "/")
    np.savez(mesh_path, dirs=dirs, quads=quads.astype(np.int32), w=w, speed=speed)
    r0 = opts["r0"] * reach
    # (the ejecta's mass is 4 pi r0^2 a unit area at weight 1; the wind's 4 pi A r swept by r, so A = r0^2 / turn)
    wind = r0 ** 2 / (opts["turn"] * reach)
    print("mesh: %d points, wind %.3g, %.1f s" % (len(dirs), wind, time.time() - started), flush=True)

    geo = hou.node("/obj").createNode("geo", "ejecta_%d" % args.seed)
    fn = MEDIUM % dict(vex.DEFAULTS["shells"], seed=float(args.seed), centre=vex.vec(centre), wind=wind, contrast=opts["contrast"])
    vol = geo.createNode("volume", "wind")
    vol.parm("name").set("wind")
    for axis in "xyz":
        vol.parm("size" + axis).set(2.0)
    menu = vol.parm("uniformsamples")
    menu.set(next(i for i in menu.menuItems() if "max" in i.lower()))
    vol.parm("samplediv").set(96)
    med = geo.createNode("volumewrangle", "medium")
    med.setInput(0, vol)
    med.parm("snippet").set(fn + "\n@wind = medium(@P);\n")

    seed = geo.createNode("python", "seed")
    seed.parm("python").set(SEED_SOP % {"path": mesh_path, "centre": centre, "r0": r0})
    solver = geo.createNode("solver", "sheet")
    solver.setInput(0, seed)
    for parm, value in (("cachesim", 0), ("substep", 1), ("startframe", 1)):
        if solver.parm(parm) is not None:
            solver.parm(parm).set(value)
    inner = solver.node("d/s")
    node = wrangle(inner, "measure", inner.node("Prev_Frame"), MEASURE, 2)
    node = wrangle(inner, "step", node, STEP % {"centre": vex.vec(centre), "share": opts["share"]}, 0)
    node = wrangle(inner, "push", node, fn + PUSH % {"centre": vex.vec(centre), "slide": opts["slide"]}, 2)
    node = wrangle(inner, "move", node, MOVE % {"even": opts["even"], "damp": opts["damp"]}, 2)
    inner.node("OUT").setInput(0, node)
    inner.layoutChildren()
    out = geo.createNode("null", "OUT")
    out.setInput(0, solver)
    out.setDisplayFlag(True)
    geo.layoutChildren()

    def save(g, path, extra):
        def image(name, width):
            values = attr(g, name, width)
            return values[index.reshape(-1)].reshape((6, args.n, args.n) + ((width,) if width > 1 else ()))
        area = image("area", 1)
        np.savez_compressed(path, P=image("P", 3), N=image("N", 3), vs=image("vs", 1), rho=image("rho", 1),
                            sigma=image("m", 1) / np.maximum(area, 1e-12), centre=np.array(centre, np.float32), **extra)

    keep = int(opts["keep"])
    ladder = list(r0 * (reach / r0) ** (np.arange(1, keep + 1) / keep))
    kept, history = [], []
    last = int(opts["frames"])
    hou.playbar.setFrameRange(1, last)
    frame = 1
    for frame in range(1, last + 1):
        hou.setFrame(frame)
        cook(out)
        g = out.geometry()
        radius, t, vmean = g.floatAttribValue("radius"), g.floatAttribValue("t"), g.floatAttribValue("vmean")
        history.append([frame, round(t, 5), round(radius, 5), round(vmean, 5)])
        if frame % 50 == 0:
            print("frame %d: radius %.4f, mean speed %.4f, %.0f s" % (frame, radius, vmean, time.time() - started), flush=True)
        if ladder and radius >= ladder[0]:
            name = "f%02d.npz" % len(kept)
            save(g, os.path.join(folder, "frames", name), {"t": t, "radius": radius, "vmean": vmean})
            kept.append({"file": name, "frame": frame, "t": round(t, 5), "radius": round(radius, 5), "vmean": round(vmean, 5)})
            ladder.pop(0)
        if frame % 5 == 0:
            P = attr(g, "P", 3) - np.array(centre, np.float32)
            if float(np.percentile(np.linalg.norm(P, axis=1), opts["outer"])) >= reach:
                break
    g = out.geometry()
    save(g, os.path.join(folder, "shell.npz"), {"t": g.floatAttribValue("t")})
    hou.hipFile.save(os.path.join(folder, tag + ".hip"))
    solve = {"kind": "ejecta", "seed": args.seed, "n": args.n, "frames": frame, "seconds": round(time.time() - started, 1),
             "opts": opts, "wind": wind, "box_reach": reach, "kept": kept, "history": history,
             "houdini": hou.applicationVersionString()}
    with open(os.path.join(folder, "solve.json"), "w") as f:
        json.dump(solve, f, indent=1)
    print(json.dumps({"folder": folder, "frames": frame, "kept": len(kept), "seconds": solve["seconds"]}), flush=True)


if __name__ == "__main__":
    main()
