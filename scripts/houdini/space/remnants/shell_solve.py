"""Solve a supernova remnant's shell in Houdini: a thin sheet driven out by
the hot bubble inside it, sweeping up the clumpy gas it runs into.

    hython scripts/houdini/space/remnants/shell_solve.py --seed 1 --n 256 --res 256 --out C:/houdini-space/remnants/bake

The physics (the thin-shell picture of a remnant past its free expansion:
Ostriker & McKee 1988; the instability, Vishniac 1983): every piece of the
sheet carries the mass it has swept up and its momentum. The bubble's
pressure pushes each piece along its own normal, P (V0 / V)^(5/3) on its
area (the hot gas inside, adiabatic); the gas ahead (`ism`, the families'
turbulent, lognormal medium with its gradient and cloudlets) adds mass at
rest as the piece runs into it. So a piece that meets a dense clump gains
mass fast and stalls, its neighbours race on through the gaps and wrap
round it, and where the sheet is dented its pieces are pushed sideways
into the dent and pile up there. The sheet buckles and folds by itself:
nothing is drawn on it.

The network, /obj/remnant_<seed> (open the saved .hip to see it):
  ism (Volume) -> medium (Volume Wrangle: MEDIUM, with families/vex.py's turbulence)
  seed (Python: a sphere of six faces, n by n points each, round the blast)
  -> sheet (SOP Solver, a step a frame):
       measure (each point's area and normal), bubble (the enclosed volume,
       the pressure, the step), push (the swept mass and the momentum),
       move (the step, the mesh kept even along the sheet)
  -> OUT
Stops when its outer pieces (opts outer, a percentile) reach the box's reach;
the sheet's mean radius then is its 
each in solve.json.

Writes <out>/remnant-<seed>/: shell.npz (each face's n by n points in order:
P, N, the shock's speed `vs`, the gas met `rho`, the swept mass a unit area
`sigma`), shell.bgeo.sc, remnant-<seed>.hip, solve.json.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SPACE = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(SPACE, "families"))
sys.path.insert(0, SPACE)
import layouts  # noqa: E402
import vex  # noqa: E402

import hou  # noqa: E402

# the cube's six faces: the two axes across it, the axis it faces, its side
FACES = ((0, 1, 2, 1), (0, 1, 2, -1), (1, 2, 0, 1), (1, 2, 0, -1), (2, 0, 1, 1), (2, 0, 1, -1))


def cube_sphere(n):
    """Six faces of n by n points over the unit sphere (equal angle, so the
    cells are near even), the points the faces share made one. Returns the
    unique directions, the map (face, row, column) -> point and the quads."""
    s = np.tan(np.linspace(-1.0, 1.0, n) * math.pi / 4)
    grid = np.zeros((6, n, n, 3))
    for f, (a, b, c, sgn) in enumerate(FACES):
        jj, ii = np.meshgrid(s, s, indexing="ij")
        grid[f, :, :, a] = ii
        grid[f, :, :, b] = jj
        grid[f, :, :, c] = sgn
    flat = grid.reshape(-1, 3)
    key = np.round(flat * 1e7).astype(np.int64)
    uniq, first, index = np.unique(key, axis=0, return_index=True, return_inverse=True)
    dirs = flat[first]
    dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    index = index.reshape(6, n, n)
    quads = []
    for f in range(6):
        k = index[f]
        q = np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], axis=-1).reshape(-1, 4)
        # (each face's quads wound so their normal points out)
        p0, p1, p3 = dirs[q[0, 0]], dirs[q[0, 1]], dirs[q[0, 3]]
        if np.dot(np.cross(p1 - p0, p3 - p0), p0) < 0:
            q = q[:, ::-1]
        quads.append(q)
    return dirs.astype(np.float32), index, np.concatenate(quads)


SEED_SOP = r"""
import numpy as np
import hou
geo = hou.pwd().geometry()
data = np.load(%(path)r)
dirs, quads = data["dirs"], data["quads"]
centre, r0, v0, sigma0 = np.array(%(centre)r, np.float32), %(r0)r, %(v0)r, %(sigma0)r
geo.createPoints([(0.0, 0.0, 0.0)] * len(dirs))
geo.setPointFloatAttribValuesFromString("P", (centre + dirs * r0).astype(np.float32).tobytes())
geo.addAttrib(hou.attribType.Point, "v", (0.0, 0.0, 0.0))
geo.setPointFloatAttribValuesFromString("v", (dirs * v0).astype(np.float32).tobytes())
for name in ("m", "area", "rho", "vs"):
    geo.addAttrib(hou.attribType.Point, name, 0.0)
geo.addAttrib(hou.attribType.Point, "N", (0.0, 0.0, 0.0))
geo.createPolygons([tuple(int(i) for i in q) for q in quads])
# (Houdini winds a polygon the other way round from its normal: checked on the first one)
first = geo.prims()[0]
if first.normal().dot(hou.Vector3(*[float(x) for x in dirs[quads[0][0]]])) < 0:
    geo.clear()
    geo.createPoints([(0.0, 0.0, 0.0)] * len(dirs))
    geo.setPointFloatAttribValuesFromString("P", (centre + dirs * r0).astype(np.float32).tobytes())
    geo.addAttrib(hou.attribType.Point, "v", (0.0, 0.0, 0.0))
    geo.setPointFloatAttribValuesFromString("v", (dirs * v0).astype(np.float32).tobytes())
    for name in ("m", "area", "rho", "vs"):
        geo.addAttrib(hou.attribType.Point, name, 0.0)
    geo.addAttrib(hou.attribType.Point, "N", (0.0, 0.0, 0.0))
    geo.createPolygons([tuple(int(i) for i in q[::-1]) for q in quads])
for name, value in (("V0", 0.0), ("V", 0.0), ("t", 0.0), ("dt", 0.0), ("pressure", %(p0)r), ("radius", %(r0)r), ("vmean", %(v0)r), ("sigma0", %(sigma0)r)):
    geo.addAttrib(hou.attribType.Global, name, value)
"""

MEASURE = r"""
// each point's share of the sheet's area, and its normal (area-weighted)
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
float sigma0 = detail(0, "sigma0");
if (f@m <= 0) f@m = sigma0 * f@area;
"""

BUBBLE = r"""
// the volume the sheet holds (the divergence theorem over its points), the
// hot bubble's pressure, adiabatic, and the step: a fixed share of the time
// the sheet takes to run its own radius
vector c = %(centre)s;
float V = 0, flow = 0, total = 0;
for (int i = 0; i < @numpt; i++) {
    vector p = point(0, "P", i), n = point(0, "N", i);
    float a = point(0, "area", i);
    V += dot(p - c, n) * a / 3.0;
    flow += dot(vector(point(0, "v", i)), n) * a;
    total += a;
}
if (f@V0 <= 0) f@V0 = V;
f@V = V;
f@radius = pow(3.0 * V / (4.0 * PI), 1.0 / 3.0);
f@vmean = flow / max(total, 1e-9);
f@pressure = %(p0)r * pow(f@V0 / V, 5.0 / 3.0);
f@dt = %(share)r * f@radius / max(f@vmean, 1e-4);
f@t += f@dt;
"""

PUSH = r"""
// the bubble's push on this piece, and the gas it sweeps up (at rest: it
// adds mass, not momentum), so a piece that meets a clump stalls
float dt = detail(0, "dt");
float rho = max(medium(@P), 1.0);
float vs = dot(v@v, @N);
float swept = rho * f@area * max(vs, 0) * dt;
float pressure = detail(0, "pressure");
vector momentum = f@m * v@v + @N * (pressure * f@area * dt);
f@m += swept;
v@v = momentum / f@m;
f@rho = rho;
f@vs = vs;
"""

MOVE = r"""
// the step, and the mesh kept even along the sheet (its points slid toward
// their neighbours' middle across it, never through it but for a grid-scale
// damping), the pieces' speeds a little shared
float dt = detail(0, "dt");
int nb[] = neighbours(0, @ptnum);
vector mid = 0, vmid = 0;
foreach (int q; nb) { mid += point(0, "P", q); vmid += point(0, "v", q); }
mid /= max(len(nb), 1);
vmid /= max(len(nb), 1);
vector d = mid - @P;
vector across = @N * dot(d, @N);
@P += v@v * dt + %(even)r * (d - across) + %(damp)r * across;
v@v = lerp(v@v, vmid, %(share_v)r);
"""

MEDIUM = r"""
// The gas the blast runs into: the thin cavity its star's wind blew, then
// the cavity's wall, clumpy (lognormal turbulence) and nearer on some sides
// than others, denser toward the layout's gradient, with its cloudlets. A
// function, so the sheet reads it where each piece is, at every octave (a
// volume of it is only for looking at in the .hip).
function float medium(vector q) {
float seed = %(seed)r;
vector c = %(centre)s;
vector o = q - c;
float r = length(o);
vector dir = o / max(r, 1e-5);
vector star = dir;
""" + vex.TURBULENCE + r"""
// (f, this medium's turbulence, is narrow: over the wall its median is 0.40 and
// its spread 0.07 (probe_f, 17 Dec), so the gas's contrast is reckoned in
// spreads, z, or a wall of exp(3 f) is within twice its mean everywhere and no
// piece stalls more than its neighbour)
float z = (f - 0.396) / 0.07;
float bumps = (noise(dir * 1.3 + seed * 1.7) - 0.5) * 2 + 0.5 * (noise(dir * 3.1 + seed * 2.9) - 0.5) * 2;
float wall_at = %(reach)r * (%(wall)r + %(bumps)r * bumps);
float into = (r - wall_at) / %(thick)r;
float in_wall = smooth(-0.6, 0.6, into + 0.5 * z);
// (the wall: thin gas between clumps, lognormal, z spreads of it a factor of e^contrast)
float rho = 1.0 + in_wall * %(dense)r * exp(%(contrast)r * z - 0.5 * %(contrast)r * %(contrast)r) * exp(%(rise)r * dot(dir, %(gradient)s));
vector ats[] = %(ats)s;
float radii[] = %(radii)s;
float denses[] = %(denses)s;
for (int i = 0; i < len(ats); i++)
    rho += %(dense)r * denses[i] * exp(0.5 * %(contrast)r * z) * (1 - smooth(-0.4 * radii[i], 0.25 * radii[i], length(q - ats[i]) - radii[i] - radii[i] * 0.06 * z));
return rho;
}
"""

DEFAULTS = {"r0": 0.3, "v0": 1.0, "p0": 1.2, "share": 0.004, "even": 0.35, "damp": 0.004, "share_v": 0.0, "frames": 2000,
            # the medium: where the wall starts (of the reach), how much that wanders, how thick its face, its mean
            # density, and its clumps' contrast (the log of the density's spread, in the turbulence's own spreads)
            "wall": 1.0, "bumps": 0.45, "thick": 0.06, "dense": 14.0, "contrast": 1.8,
            # it stops when this percentile of its pieces' distance out reaches the reach
            "outer": 85.0}


def wrangle(net, name, upstream, code, cls, second=None):
    node = net.createNode("attribwrangle", name)
    node.setInput(0, upstream)
    if second is not None:
        node.setInput(1, second)
    node.parm("class").set(cls)
    node.parm("snippet").set(code)
    return node


def cook(node):
    try:
        node.cook(force=True)
    except hou.OperationFailed:
        for n in node.parent().allSubChildren() if node.parent() else []:
            if n.errors():
                print("%s: %s" % (n.path(), " | ".join(n.errors())[:1500]), file=sys.stderr)
        raise


def attr(geo, name, width):
    return np.frombuffer(geo.pointFloatAttribValuesAsString(name), np.float32).reshape(-1, width) if width > 1 else np.frombuffer(geo.pointFloatAttribValuesAsString(name), np.float32)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--n", type=int, default=256, help="points along a face's side")
    ap.add_argument("--res", type=int, default=256, help="the medium's voxels along the box")
    ap.add_argument("--set", action="append", default=[], metavar="NAME=VALUE")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    opts = dict(DEFAULTS, **{k: float(v) for k, v in (pair.split("=") for pair in args.set)})
    layout = layouts.LAYOUTS["shells"](args.seed)
    medium = dict(vex.DEFAULTS["shells"])
    # (the sheet runs to the layout's radius, scaled to fill the box: the site sets its size)
    reach = 0.86
    scale = reach / layout["radius"]
    tag = "remnant-%d" % args.seed
    folder = os.path.join(args.out, tag)
    os.makedirs(folder, exist_ok=True)

    started = time.time()
    dirs, index, quads = cube_sphere(args.n)
    mesh_path = os.path.join(folder, "mesh.npz").replace("\\", "/")
    np.savez(mesh_path, dirs=dirs, quads=quads.astype(np.int32))
    print("mesh: %d points, %d quads, %.1f s" % (len(dirs), len(quads), time.time() - started), flush=True)

    geo = hou.node("/obj").createNode("geo", "remnant_%d" % args.seed)
    vol = geo.createNode("volume", "ism")
    vol.parm("name").set("ism")
    for axis in "xyz":
        vol.parm("size" + axis).set(2.0)
    menu = vol.parm("uniformsamples")
    menu.set(next(i for i in menu.menuItems() if "max" in i.lower()))
    vol.parm("samplediv").set(args.res)
    med = geo.createNode("volumewrangle", "medium")
    med.setInput(0, vol)
    # (the layout's places scaled with the sheet, so its cloudlets still sit where the front now is)
    scaled = dict(layout, centre=[x * scale for x in layout["centre"]],
                  clouds=[dict(c, at=[x * scale for x in c["at"]], radius=c["radius"] * scale) for c in layout["clouds"]])
    fn = (MEDIUM % dict(medium, contrast=opts["contrast"], seed=float(layout["seed"]), centre=vex.vec(scaled["centre"]),
                                          reach=reach, wall=opts["wall"], bumps=opts["bumps"], thick=opts["thick"], dense=opts["dense"],
                                          rise=layout["rise"], gradient=vex.vec(layout["gradient"]),
                                          ats=vex.vecs([c["at"] for c in scaled["clouds"]]), radii=vex.nums([c["radius"] for c in scaled["clouds"]]),
                                          denses=vex.nums([c["dense"] for c in scaled["clouds"]])))
    med.parm("snippet").set(fn + "\n@ism = medium(@P);\n")

    centre = [float(x) for x in scaled["centre"]]
    r0 = opts["r0"] * reach
    seed = geo.createNode("python", "seed")
    seed.parm("python").set(SEED_SOP % {"path": mesh_path, "centre": centre, "r0": r0, "v0": opts["v0"], "sigma0": r0 / 3.0, "p0": opts["p0"]})

    solver = geo.createNode("solver", "sheet")
    solver.setInput(0, seed)
    solver.setInput(1, med)
    for parm, value in (("cachesim", 0), ("substep", 1), ("startframe", 1)):
        if solver.parm(parm) is not None:
            solver.parm(parm).set(value)
    inner = solver.node("d/s")
    prev = inner.node("Prev_Frame")
    ism_in = inner.node("Input_2")
    node = wrangle(inner, "measure", prev, MEASURE, 2)
    node = wrangle(inner, "bubble", node, BUBBLE % {"centre": vex.vec(centre), "p0": opts["p0"], "share": opts["share"]}, 0)
    node = wrangle(inner, "push", node, fn + PUSH, 2, ism_in)
    node = wrangle(inner, "move", node, MOVE % {"even": opts["even"], "damp": opts["damp"], "share_v": opts["share_v"]}, 2)
    inner.node("OUT").setInput(0, node)
    inner.layoutChildren()
    out = geo.createNode("null", "OUT")
    out.setInput(0, solver)
    out.setDisplayFlag(True)
    out.setRenderFlag(True)
    geo.layoutChildren()

    cook(med)
    print("medium: %.1f s" % (time.time() - started), flush=True)
    last = int(opts["frames"])
    hou.playbar.setFrameRange(1, last)
    frame = 1
    history = []
    for frame in range(1, last + 1):
        hou.setFrame(frame)
        cook(out)
        g = out.geometry()
        if g.findGlobalAttrib("radius") is None:
            for n in geo.allSubChildren():
                if n.errors() or n.warnings():
                    print("%s: %s %s" % (n.path(), n.errors(), n.warnings()), file=sys.stderr)
            print("globals:", [a.name() for a in g.globalAttribs()], "points:", len(g.points()), file=sys.stderr)
            raise RuntimeError("the sheet has no radius at frame %d" % frame)
        radius = g.floatAttribValue("radius")
        history.append([frame, round(g.floatAttribValue("t"), 5), round(radius, 5), round(g.floatAttribValue("vmean"), 5)])
        if frame % 25 == 0:
            print("frame %d: radius %.4f, mean speed %.4f, %.0f s" % (frame, radius, g.floatAttribValue("vmean"), time.time() - started), flush=True)
        # (it stops when its outer pieces, those still running through thin gas, reach the reach: the rest have stalled
        # in the wall short of it, and the sheet's own mean radius is what the site scales by)
        if frame % 5 == 0:
            P = attr(g, "P", 3) - np.array(centre, np.float32)
            outer = float(np.percentile(np.linalg.norm(P, axis=1), opts["outer"]))
            if outer >= reach:
                break
    g = out.geometry()
    g.saveToFile(os.path.join(folder, "shell.bgeo.sc"))
    hou.hipFile.save(os.path.join(folder, tag + ".hip"))

    def image(name, width):
        values = attr(g, name, width)
        return values[index.reshape(-1)].reshape((6, args.n, args.n) + ((width,) if width > 1 else ()))

    area = image("area", 1)
    np.savez_compressed(os.path.join(folder, "shell.npz"), P=image("P", 3), N=image("N", 3), vs=image("vs", 1), rho=image("rho", 1),
                        sigma=image("m", 1) / np.maximum(area, 1e-12), centre=np.array(centre, np.float32))
    solve = {"seed": args.seed, "n": args.n, "res": args.res, "frames": frame, "seconds": round(time.time() - started, 1),
             "opts": opts, "medium": medium, "layout": layout, "scale": scale, "reach": round(radius, 5), "box_reach": reach, "history": history,
             "houdini": hou.applicationVersionString()}
    with open(os.path.join(folder, "solve.json"), "w") as f:
        json.dump(solve, f, indent=1)
    print(json.dumps({"folder": folder, "frames": frame, "seconds": solve["seconds"]}), flush=True)


if __name__ == "__main__":
    main()
