"""An explosion solved in Houdini and baked as a flipbook the site can light.

Two families, because the physics differ:
  vacuum  a flash, burning fuel and gas that swells evenly with no rise and
          thins fast; nothing slows it, nothing lifts it. Pyro with no
          buoyancy and no gravity: the swell is driven by divergence sourced
          in the first frames (the gas's own pressure), broken by the fuel
          tanks and bays that let go first (lobes thrown out faster than the
          rest), and it thins by dissipation as it spreads.
  air     a ball that rolls and climbs, smoke that hangs and drifts with the
          wind: buoyancy, a wind, slower cooling and slower dissipation.
Three sizes each (`fighter`, `freighter`, `section` of a capital ship), told
apart by how long they burn and how many lobes they throw; the solve itself
is in units of the blast's own final radius, so its look does not depend on
its size, and the site scales it.

Rendered in Karma XPU through an orthographic camera looking down -Z, as the
site draws the flipbook on a card that faces the eye:
  pos  lit from +X (red), +Y (green), +Z (blue: the eye's side), one render
  neg  lit from -X, -Y, -Z, one render
  (a grey medium lit by three coloured lights is three renders in one: the
  channels never mix). Its alpha is the opacity.
Worked out from the same volumes in numpy, on the same grid:
  heat    the fire's own light, from the gas's temperature, dimmed by the gas
          in front of it (the shader maps it through the blackbody's colours)
  motion  where each pixel's gas is going on screen, weighted by how much of
          it is seen, in tiles per frame: what the player uses to slide
          between two frames, so 48 frames play smooth at any speed

Each frame is one tile of an atlas of `cols` x `rows` tiles. The atlases:
  <name>-pos.png  R +X, G +Y, B +Z, A opacity          (sqrt-encoded light)
  <name>-neg.png  R -X, G -Y, B -Z, A heat             (sqrt-encoded)
  <name>-mv.png   R, G motion (0.5 is still), B the gas's thickness, A the temperature seen (colours the fire)
  <name>.json     the grid, the frame rate, the scales, the solve's settings

  hython scripts/houdini/ships/blast_bake.py --out <dir> [--family vacuum]
      [--size fighter] [--take 1] [--frames 48] [--fps 30] [--tile 512]
      [--voxel 0.012] [--opencl] [--spp 64] [--hip]

Writes <dir>/<family>-<size>-<take>{-pos,-neg,-mv}.png and .json, the
frames' EXRs under <dir>/frames/, and a sheet of the lit frames for judging
(<dir>/<name>-sheet.png). scripts/ships/blast-pack.mjs makes the WebPs.
"""

import argparse
import json
import math
import os
import time

import numpy as np

import hou
import OpenImageIO as oiio

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--family", choices=("vacuum", "air"), default="vacuum")
ap.add_argument("--size", choices=("fighter", "freighter", "section"), default="fighter")
ap.add_argument("--take", type=int, default=1)
ap.add_argument("--frames", type=int, default=48)
ap.add_argument("--fps", type=float, default=30)
ap.add_argument("--tile", type=int, default=512)
ap.add_argument("--voxel", type=float, default=0.012, help="the voxel, in final radii (the log says it in metres)")
ap.add_argument("--radius", type=float, default=None, help="the fireball's final radius in metres (default: its size's, RADIUS_M)")
ap.add_argument("--opencl", action="store_true")
ap.add_argument("--spp", type=int, default=64)
ap.add_argument("--cpu", action="store_true", help="render in Karma CPU (no card: for checking the pipeline on a probe's solve)")
ap.add_argument("--hip", action="store_true")
ap.add_argument("--skip-solve", action="store_true", help="read the cache from a last run")
ap.add_argument("--skip-render", action="store_true", help="read the frames from a last run")
ap.add_argument("--set", action="append", default=[], help="key=value: change one of the family's or the size's numbers (for tuning)")
ap.add_argument("--probe", action="store_true", help="solve on the CPU, print each frame's size, density and heat, write a quick sheet without Karma, stop")
args = ap.parse_args()

NAME = f"{args.family}-{args.size}-{args.take}"
OUT = args.out.replace("\\", "/")
CACHE = f"{OUT}/cache/{NAME}"
FRAMES = f"{OUT}/frames/{NAME}"
for d in (OUT, CACHE, FRAMES):
    os.makedirs(d, exist_ok=True)
# The solve is in metres. Its source is shaped in units of R_UNIT, the radius the gas reaches (its 90% radius as
# it goes dark, measured by --probe), and L is the metres in one of those units, so that radius comes out at the
# size's RADIUS_M: the CCPS fireball law (diameter 5.8 M^(1/3) m, duration 0.45 M^(1/3) s below 30 t,
# 2.6 M^(1/6) s above, for a burning mass M kg), from the dead ship's burning mass (on #3307).
RADIUS_M = {"fighter": 11.4, "freighter": 90.0, "section": 290.0}
R_UNIT = 1.25
L = (args.radius or RADIUS_M[args.size]) / R_UNIT
# the domain's half width: room for the lobes, and the gas thinned away before the walls (no tile cut by its box)
HALF_U = 2.0
HALF = HALF_U * L
# Karma reads density as the medium's extinction, per metre; SIGMA sets how thick the blast reads (14 over a unit)
SIGMA = 14.0 / L
t0 = time.time()


def say(*a):
    print(f"[{time.time() - t0:7.1f}s]", *a, flush=True)


# what tells the sizes and the families apart (the shape and the source in units of R_UNIT / 1.25; the solver in metres)
SIZES = {
    # lobes: fuel and bays that let go first; pops: small bursts round the core, each lit at its own moment; burn: how long the fire lasts, in seconds; swell: how fast it grows
    "fighter": dict(lobes=9, pops=6, burn=0.55, swell=1.0, grain=1.0),
    "freighter": dict(lobes=12, pops=10, burn=0.9, swell=0.8, grain=1.3),
    "section": dict(lobes=16, pops=14, burn=1.3, swell=0.65, grain=1.7),
}
FAMILY = {
    # dissipation and cooling: 1 or more empties the field at once; dissipation 0.35 takes about 30% a frame at 30 fps
    # (measured by --probe), and the solver's own advection already thins a swelling gas by about 13% a frame
    # r0, reach, tau, coast: the radius reached, R(t) = r0 + reach (1 - e^(-t/tau)) + coast t, in final radii and
    # seconds (in vacuum nothing stops the gas, so it coasts; in air it stops); lobing: how much harder the lobes
    # swell; thinning: the power of (R before / R now) the density is multiplied by each frame, beyond the thinning
    # the solver's own advection already gives a swelling gas (it gives most of it: 0 is right so far)
    # hot: how long, in seconds, the core keeps burning through the middle after the first flash (a fireball's hot
    # heart shows through its sooty rind); soot: how unevenly the soot is laid down (0 even); tear: how much the
    # lobes' edges are broken; delay: the latest a lobe lets go, in seconds (bays and tanks going one after another)
    "vacuum": dict(buoyancy=0.0, wind=0.0, dissipation=0.03, cooling=0.6, disturbance=0.35, turbulence=0.25,
                   r0=0.12, reach=0.75, tau=0.22, coast=0.22, lobing=2.0, thinning=0.0,
                   hot=0.35, soot=1.2, tear=0.22, delay=0.12),
    "air": dict(buoyancy=1.2, wind=0.15, dissipation=0.01, cooling=0.35, disturbance=0.45, turbulence=0.35,
                r0=0.12, reach=0.85, tau=0.3, coast=0.04, lobing=0.6, thinning=0.0,
                hot=0.5, soot=0.9, tear=0.15, delay=0.08),
}
S = dict(SIZES[args.size])
S["lobes"], S["pops"] = int(S["lobes"]), int(S["pops"])
F = dict(FAMILY[args.family])
for kv in args.set:
    k, v = kv.split("=")
    (S if k in S else F)[k] = float(v)
hou.setFps(args.fps)
hou.playbar.setFrameRange(1, args.frames)

# ---------------------------------------------------------------- the solve
obj = hou.node("/obj")
geo = obj.createNode("geo", "blast")


def volume(name, rank="scalar", div=None):
    v = geo.createNode("volume", f"src_{name}")
    v.parm("name").set(name)
    v.parm("rank").set(rank)
    v.parmTuple("size").set((2 * HALF, 2 * HALF, 2 * HALF))
    v.parm("uniformsamples").set("size")
    v.parm("divsize").set(div or args.voxel * 2 * L)
    return v


fields = [volume("density"), volume("temperature"), volume("flame"), volume("divergence"), volume("v", "vector"), volume("thin")]
merge = geo.createNode("merge", "sources")
for i, v in enumerate(fields):
    merge.setInput(i, v)

# The source: a lumpy core of fuel and gas at a tenth of the final radius, lit
# in the first frames; and the swell, every frame. Gas let loose swells as long
# as nothing holds it: the solver gets it as a divergence of 3 R'/R over the
# gas, R the radius it has reached (a fast start, then, in vacuum, a steady
# coast; in air, a stop), harder in the `lobes` (a tank, a bay, a magazine
# that let go first) and broken by noise. As it swells it thins: each frame
# its density is multiplied by (R before / R now) ** thinning.
rng = np.random.default_rng(1000 * args.take + {"fighter": 1, "freighter": 2, "section": 3}[args.size] + (0 if args.family == "vacuum" else 50))
dirs = rng.normal(size=(S["lobes"], 3))
dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
gains = 0.3 + 1.9 * rng.random(S["lobes"]) ** 1.5
# (balanced, so the lobes do not carry the blast's middle away from where the ship was: nudge the directions
# until their gain-weighted sum is near nothing)
for _ in range(40):
    net = (gains[:, None] * dirs).sum(0) / gains.sum()
    dirs = dirs - 0.5 * net
    dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
widths = 0.12 + 0.33 * rng.random(S["lobes"]) ** 1.3
delays = F["delay"] * rng.random(S["lobes"])
delays[int(np.argmax(gains))] = 0.0  # (the strongest goes first)
lobe_code = "\n".join(
    f"    {{ vector d = set({d[0]:.4f}, {d[1]:.4f}, {d[2]:.4f}); float c = dot(normalize(P + 1e-6), d) + {F['tear']:.3f} * cn;"
    f" float w = smooth({math.cos(w):.4f}, 1.0, c) * smooth({dl:.3f}, {dl + 0.03:.3f}, t); lobe = max(lobe, w * {g:.3f}); push += d * w * {g:.3f}; }}"
    for d, g, w, dl in zip(dirs, gains, widths, delays)
)
# the pops: small bursts round the core (a tank, a cell, a magazine going on its own), each of its own size, lit at
# its own moment in the first fifth of a second, laying down hot gas and swelling it where it is
pop_code = "\n".join(
    f"    {{ float dd = length(P - set({d[0] * rp:.4f}, {d[1] * rp:.4f}, {d[2] * rp:.4f})); float b = 1.0 - smooth({0.55 * sz:.4f}, {sz:.4f}, dd + 0.015 * n);"
    f" popb = max(popb, b * (t >= {tp:.3f} && t < {tp + 0.067:.3f} ? 1.0 : 0.0)); popd += b * smooth({tp:.3f}, {tp + 0.02:.3f}, t) * exp(-max(t - {tp:.3f}, 0.0) / 0.12) * {g:.2f}; }}"
    for d, rp, sz, tp, g in zip(
        (lambda v: v / np.linalg.norm(v, axis=1, keepdims=True))(rng.normal(size=(S["pops"], 3))),
        0.06 + 0.11 * rng.random(S["pops"]), 0.025 + 0.04 * rng.random(S["pops"]), 0.02 + 0.2 * rng.random(S["pops"]), 0.6 + 0.8 * rng.random(S["pops"]))
)
seed = 17.0 * args.take + 3.0 * list(SIZES).index(args.size)
# (the solver swells a sourced divergence about three times harder than 3 R'/R gives: measured by --probe)
DIV_GAIN = 0.28
CORE_DENSITY = 1.6
FLAME_GLOW = 0.3
# The fire's light comes from the temperature: hot gas glows above a threshold, steeply (a blackbody's output goes
# as T^4; this curve is that shape over the solve's 0..1.6), and the solver's own flame field, which does not
# swell with the gas, is not used for it. TOP is the hottest the source makes.
GLOW_FROM, TOP = 0.35, 1.6
# the fire's light passes the smoke more easily than the sun's does (the hot gas inside shows through the cooler
# rind, as it does in a fireball): its extinction is the smoke's times this
SEE_THROUGH = 0.3


def glow(t):
    return 2.5 * np.clip((t - GLOW_FROM) / (TOP - GLOW_FROM), 0, 1) ** 2.5


def fire_light(emit, d, cellw):
    """The fire's light reaching the eye, down axis 0 (nearest first): each voxel glows by its soot (d, its
    extinction over a voxel) and a little on its own, dimmed by the soot in front, seen through as SEE_THROUGH."""
    de = d * SEE_THROUGH
    ve = np.exp(-(np.cumsum(de, 0) - 0.5 * de))
    return (emit * (d + FLAME_GLOW * cellw) * ve).sum(0), emit * (d + FLAME_GLOW * cellw) * ve
src_frames = 3 if args.size == "fighter" else 5
R_CODE = (f"float R(float t) {{ float u = t * {S['swell']:.3f}; return {F['r0']:.3f} + {F['reach']:.3f} * (1.0 - exp(-u / {F['tau']:.3f})) + {F['coast']:.3f} * u; }}\n"
          f"float dR(float t) {{ float u = t * {S['swell']:.3f}; return {S['swell']:.3f} * ({F['reach']:.3f} / {F['tau']:.3f} * exp(-u / {F['tau']:.3f}) + {F['coast']:.3f}); }}\n")
wr = geo.createNode("volumewrangle", "shape")
wr.setInput(0, merge)
wr.parm("snippet").set(R_CODE + f"""
float seed = {seed:.3f};
float t = (@Frame - 1) / {args.fps:.3f};
float dt = 1.0 / {args.fps:.3f};
float L = {L:.4f};
vector P = @P / L;  // (the source is shaped in units; the solve is in metres)
float r = length(P);
float lobe = 0; vector push = 0;
// (the cones' edges broken by noise, so the lobes do not show as wedges)
float cn = onoise(normalize(P + 1e-6) * 5.0 + seed * 1.7, 3, 0.55, 1.0);
{lobe_code}
// a lumpy core: three octaves of noise on its radius, finer for the bigger blasts
float n = onoise(P * 6.0 * {S['grain']:.2f} + seed, 3, 0.6, 1.0) * 0.5;
// (VEX smooth() wants its edges in order: 1 - smooth(inner, outer, r) is 1 inside, 0 outside)
float popb = 0; float popd = 0;
{pop_code}
float core = 1.0 - smooth(0.07, 0.13 + 0.05 * lobe, r + 0.04 * n);
float lobed = (1.0 - smooth(0.1, 0.24, r - 0.08 * lobe + 0.05 * n)) * min(lobe, 1.0);
float body = max(core, lobed);
// (each pop sourced for its own two frames)
float fed = max(body * (@Frame <= {src_frames} ? 1.0 : 0.0), popb);
float sn = onoise(P * 11.0 * {S['grain']:.2f} + seed * 2.3, 3, 0.6, 1.0);
f@density = fed * {CORE_DENSITY:.2f} * max(0.15, 1.0 + {F['soot']:.2f} * sn);
// (the heart: a small hot core that goes on burning after the flash, fading over `hot` seconds)
float heart = (1.0 - smooth(0.03, 0.08, r + 0.03 * n)) * clamp(1.0 - t / {F['hot']:.3f}, 0.0, 1.0);
f@temperature = max(fed, heart) * 1.6;
f@flame = fed;
// the swell: over the gas and a little beyond it, none far out
float Rt = R(t);
float reach = 1.0 - smooth(Rt * 1.15, Rt * 1.7, r);
f@divergence = {DIV_GAIN:.3f} * (3.0 * dR(t) / Rt * (1.0 + {F['lobing']:.2f} * lobe) * (1.0 + 0.5 * n) * reach + 8.0 * popd);
// (no kick of its own: whatever the lobes threw one way would carry the whole ball the other, and in vacuum the
// blast's middle stays where the ship was; the lobes are all in the swell)
v@v = 0;
// the thinning
// (and near the box's walls the gas is thinned away, so none is cut by them: to a third a frame at the wall)
float wall = max(max(abs(P.x), abs(P.y)), abs(P.z));
f@thin = pow(R(max(t - dt, 0.0)) / Rt, {F['thinning']:.2f}) * (1.0 - 0.65 * smooth({0.78 * HALF_U:.3f}, {0.97 * HALF_U:.3f}, wall));
""")

solve = geo.createNode("pyrosolver", "solve")
solve.setInput(0, wr)
solve.parm("divsize").set(args.voxel * L)
solve.parm("startframe").set(1)
solve.parm("resize_padding").set(0.3 * L)  # (in metres: the default is a third of a unit)
solve.parm("srclimitframerange").set(0)
solve.parm("enable_buoyancy").set(1 if F["buoyancy"] > 0 else 0)
if F["buoyancy"] > 0:
    solve.parm("buoyancylift").set(F["buoyancy"] * L)
solve.parm("enable_density_gravity").set(0)
solve.parm("enable_dissipation").set(1)
solve.parm("dissipation").set(F["dissipation"])
solve.parm("dissipation_clampbelow").set(1e-4)  # (the default, 0.005, cuts off thin gas that still shows)
solve.parm("tempcooling").set(F["cooling"])
solve.parm("flames_lifespan").set(S["burn"])
solve.parm("enable_disturbance").set(1)
solve.parm("disturbance").set(F["disturbance"] * L)
solve.parm("disturbance_refscale").set(0.4 * L)
solve.parm("disturbance_blocksize").set(max(0.02 * S["grain"], 2 * args.voxel) * L)  # (never under two voxels: finer is speckle)
# (the default range, 0.05 to 0, puts the most disturbance in the thinnest gas, which breaks a thinning rim into dots:
# here it grows with the gas instead, and the thin rim fades smoothly)
solve.parm("disturbance_threshold1").set(0.01)
solve.parm("disturbance_threshold2").set(0.3)
solve.parm("disturbance_thresholdfield").set("density")
solve.parm("enable_turbulence").set(1)
solve.parm("turbulence").set(F["turbulence"] * L)
solve.parm("turbulence_swirlsize").set(0.25 * L)
solve.parm("turbulence_levels").set(3)
solve.parm("turbulence_seed").set(args.take)
solve.parm("enable_shredding").set(1)
solve.parm("shredding").set(1.0)
if F["wind"] > 0:
    solve.parm("enable_wind").set(1)
    solve.parm("wind_strength").set(F["wind"] * L)
    solve.parmTuple("wind_direction").set((1, 0, 0.3))
if args.opencl:
    solve.parm("solver").set("gpu")
src = {1: ("density", "add", "scalar"), 2: ("temperature", "max", "scalar"), 3: ("flame", "max", "scalar"), 4: ("divergence", "copy", "scalar"), 5: ("v", "add", "vector"), 6: ("thin", "mul", "scalar")}
solve.parm("numsources").set(len(src))
for i, (name, op, rank) in src.items():
    solve.parm(f"source_activate{i}").set(1)
    solve.parm(f"source_volume{i}").set(name)
    solve.parm(f"source_vfield{i}").set({"v": "vel", "thin": "density"}.get(name, name))
    solve.parm(f"source_rank{i}").set(rank)
    solve.parm(f"source_voperator{i}").set(op)

# the cache: what the render reads (density, temperature, flame as VDBs) and what numpy reads (those and vel)
keep = geo.createNode("blast", "keep")
keep.setInput(0, solve)
keep.parm("group").set("@name=density @name=temperature @name=flame @name=vel.x @name=vel.y @name=vel.z @name=vel")
keep.parm("negate").set(1)
rop = geo.createNode("rop_geometry", "cache")
rop.setInput(0, keep)
rop.parm("sopoutput").set(f"{CACHE}/blast.$F4.bgeo.sc")
rop.parm("trange").set("normal")
rop.parmTuple("f").deleteAllKeyframes()
rop.parmTuple("f").set((1, args.frames, 1))
if args.hip:
    hou.hipFile.save(f"{OUT}/{NAME}.hip")
if not args.skip_solve:
    say(f"solving {args.frames} frames at {args.voxel} units, {args.voxel * L:.3f} m, in a box {2 * HALF:.1f} m a side, for a fireball {R_UNIT * L:.1f} m in radius ({args.family}, {args.size}, take {args.take}, opencl={args.opencl})")
    rop.render(verbose=False)
    say("solved")

# ---------------------------------------------------------------- reading the cache
reader = geo.createNode("file", "read")
reader.parm("file").set(f"{CACHE}/blast.$F4.bgeo.sc")


def dense(frame):
    """The frame's fields, each as (its voxels (z, y, x), its own box): density, temperature, flame, vel.x/y/z.
    (Each field has a box of its own: the sparse solver sizes them apart.) The second value is the density's box,
    None when the frame has no volumes."""
    hou.setFrame(frame)
    g = reader.geometry()
    out = {}
    for p in g.prims():
        if p.type() != hou.primType.Volume:
            continue
        name = p.attribValue("name")
        res = p.resolution()
        out[name] = (np.frombuffer(p.allVoxelsAsString(), dtype=np.float32).reshape(res[2], res[1], res[0]), p.boundingBox())
    return out, (out["density"][1] if "density" in out else None)


def field(fld, name, n, hw=None):
    """One field of a frame resampled onto an n-cube (zero when the frame has none of it): over the domain, or, given
    hw, over hw either side of the middle in x and y (a frame's own extent) and the whole domain in z."""
    if name not in fld:
        return np.zeros((n, n, n), np.float32)
    a, box = fld[name]
    return to_grid(a, box, n, hw)


def to_grid(a, box, n, hw=None):
    """A (z, y, x) field resampled onto an n x n x n grid, x and y over hw either side of the middle (the domain's
    half width if None), z over the whole domain (nearest in z, linear in x and y)."""
    mn, mx = np.array(box.minvec()), np.array(box.maxvec())
    res = np.array(a.shape[::-1])
    size = (mx - mn) / res
    xy = (np.arange(n) + 0.5) / n * 2 * (hw or HALF) - (hw or HALF)
    zs = (np.arange(n) + 0.5) / n * 2 * HALF - HALF
    fx = np.clip((xy - mn[0]) / size[0] - 0.5, -1, res[0])
    fy = np.clip((xy - mn[1]) / size[1] - 0.5, -1, res[1])
    fz = np.clip((zs - mn[2]) / size[2] - 0.5, -1, res[2])
    pad = np.pad(a, 1)  # (zero outside the solve's box)
    iz = np.clip(np.rint(fz).astype(int) + 1, 0, res[2] + 1)
    x0 = np.floor(fx).astype(int)
    y0 = np.floor(fy).astype(int)
    wx = (fx - x0)[None, None, :]
    wy = (fy - y0)[None, :, None]
    x0 = np.clip(x0 + 1, 0, res[0] + 1)
    y0 = np.clip(y0 + 1, 0, res[1] + 1)
    x1 = np.clip(x0 + 1, 0, res[0] + 1)
    y1 = np.clip(y0 + 1, 0, res[1] + 1)
    s = pad[iz]
    return ((s[:, y0][:, :, x0] * (1 - wx) + s[:, y0][:, :, x1] * wx) * (1 - wy) + (s[:, y1][:, :, x0] * (1 - wx) + s[:, y1][:, :, x1] * wx) * wy).astype(np.float32)


# ---------------------------------------------------------------- each frame's own extent
# Each frame's tile frames only its gas, so a small early frame is drawn as sharp as a big late one: its half width,
# in metres, out to where the gas shows at all (a column's optical depth over 0.003), with a margin, never shrinking
# (the gas in vacuum only grows while it thins), at least an eighth of the box. The player sizes the card by it.
def frame_extents(n=96):
    cz = 2 * HALF / n
    xs = (np.arange(n) + 0.5) / n * 2 * HALF - HALF
    rxy = np.sqrt(xs[None, :] ** 2 + xs[:, None] ** 2)
    out, run = [], 0.125 * HALF
    for f in range(1, args.frames + 1):
        fld, box = dense(f)
        if box is not None:
            od = (field(fld, "density", n) * SIGMA * cz).sum(0)
            m = od > 0.003
            if m.any():
                run = max(run, min(HALF, float(rxy[m].max()) * 1.06 + 2 * cz))
        out.append(run)
    return out


EXT = frame_extents()
say("extents (units)", " ".join(f"{e / L:.2f}" for e in EXT))


def dotted(alpha):
    """The share of the lit pixels with black on two sides or more (a rim broken into dots: it should stay low)."""
    lit, black = alpha > 0.05, alpha < 0.01
    nb = sum(np.roll(black, s, a).astype(int) for a in (0, 1) for s in (-1, 1))
    return float((lit & (nb >= 2)).sum() / max(1, lit.sum()))


# ---------------------------------------------------------------- the probe
def blackbody(t):
    """A rough blackbody's colour for a heat in 0..1 (deep red, orange, yellow, white), for the probe's sheet."""
    t = np.clip(t, 0, 1)[..., None]
    return np.clip(np.concatenate([t * 3.0, t * 3.0 - 0.9, t * 3.0 - 2.0], -1), 0, 1)


if args.probe:
    P = 128
    pc = 2 * HALF / P
    xs = (np.arange(P) + 0.5) / P * 2 * HALF - HALF
    rr = np.sqrt(xs[None, None, :] ** 2 + xs[None, :, None] ** 2 + xs[:, None, None] ** 2)
    tiles, heats = [], []
    for f in range(1, args.frames + 1):
        fld, box = dense(f)
        if box is None:
            say(f"frame {f}: empty"); tiles.append(np.zeros((P, P, 3))); heats.append(np.zeros((P, P))); continue
        dn = field(fld, "density", P)
        tp = field(fld, "temperature", P)
        fl = field(fld, "flame", P)
        tot = dn.sum() + 1e-9
        order = np.argsort(rr.ravel())
        cum = np.cumsum(dn.ravel()[order]) / tot
        r90 = float(rr.ravel()[order][min(np.searchsorted(cum, 0.9), cum.size - 1)])
        speed = 0.0
        if "vel.x" in fld:
            vm = np.sqrt(sum(field(fld, k, P) ** 2 for k in ("vel.x", "vel.y", "vel.z")))
            speed = float((vm * dn).sum() / tot)
        d = dn[::-1] * SIGMA * pc
        vis = np.exp(-(np.cumsum(d, 0) - 0.5 * d))
        seen = (1 - np.exp(-d)) * vis
        alpha = 1 - np.exp(-d.sum(0))
        # lit from above: how much of the light from +Y reaches each voxel
        dy = dn * SIGMA * pc
        sun = np.exp(-(np.cumsum(dy[:, ::-1], 1)[:, ::-1] - 0.5 * dy))[::-1]
        lit = (seen * sun).sum(0)
        em = glow(tp[::-1])
        heat, _ = fire_light(em, d, pc)
        _, wl = fire_light(em, d, pc)
        ts = (wl * tp[::-1]).sum(0) / (wl.sum(0) + 1e-9)
        rgb = lit[..., None] * np.array([0.33, 0.32, 0.31]) * (1 - np.clip(heat, 0, 1))[..., None] + blackbody(ts / TOP) * np.clip(heat * 1.5, 0, 4)[..., None]
        tiles.append(rgb[::-1])
        heats.append(heat[::-1])
        tt = (f - 1) / args.fps * S["swell"]
        plan = F["r0"] + F["reach"] * (1 - math.exp(-tt / F["tau"])) + F["coast"] * tt
        def centroid(a):
            w = a.sum() + 1e-9
            return [float((a * xs[None, None, :]).sum() / w), float((a * xs[None, :, None]).sum() / w), float((a * xs[:, None, None]).sum() / w)]
        fcum = np.cumsum(fl.ravel()[order]) / (fl.sum() + 1e-9)
        fr90 = float(rr.ravel()[order][min(np.searchsorted(fcum, 0.9), fcum.size - 1)]) / L
        say(f"   flame r90 {fr90:.2f} at {np.round(centroid(fl), 2)}; density at {np.round(centroid(dn), 2)}; temp r90-ish max where {np.unravel_index(tp.argmax(), tp.shape)}")
        say(f"frame {f:2d}: R {plan:.2f} r90 {r90 / L:.2f} ({r90:.1f} m)  mass {tot * (pc / L) ** 3:.4f}  dens max {dn.max():.2f}  temp max {tp.max():.2f}  flame max {fl.max():.2f}  heat max {heat.max():.3f}  cover {(alpha > 0.05).mean():.3f}  dots {dotted(alpha):.3f}  extent {EXT[f - 1] / L:.2f}  speed {speed / L:.2f}  box {box.sizevec()[0] / L:.2f}")
    cols = int(math.ceil(math.sqrt(args.frames)))
    rows = int(math.ceil(args.frames / cols))
    sheet = np.zeros((rows * P, cols * P, 3))
    for i, t in enumerate(tiles):
        sheet[(i // cols) * P:(i // cols + 1) * P, (i % cols) * P:(i % cols + 1) * P] = t
    img = np.rint(np.clip(sheet, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
    o = oiio.ImageBuf(oiio.ImageSpec(img.shape[1], img.shape[0], 3, oiio.UINT8))
    o.set_pixels(oiio.ROI(), np.ascontiguousarray(img))
    o.write(f"{OUT}/{NAME}-probe.png")
    hs = np.zeros((rows * P, cols * P))
    for i, h in enumerate(heats):
        hs[(i // cols) * P:(i // cols + 1) * P, (i % cols) * P:(i % cols + 1) * P] = h
    hi = np.rint(np.sqrt(np.clip(hs / (hs.max() + 1e-9), 0, 1)) * 255).astype(np.uint8)[..., None].repeat(3, -1)
    o = oiio.ImageBuf(oiio.ImageSpec(hi.shape[1], hi.shape[0], 3, oiio.UINT8))
    o.set_pixels(oiio.ROI(), np.ascontiguousarray(hi))
    o.write(f"{OUT}/{NAME}-probe-heat.png")
    say("probe sheet", f"{OUT}/{NAME}-probe.png")
    raise SystemExit(0)

# ---------------------------------------------------------------- the render
vdb = geo.createNode("convertvdb", "to_vdb")
vdb.setInput(0, reader)
vdb.parm("conversion").set("vdb")
dens_only = geo.createNode("blast", "dens_only")
dens_only.setInput(0, vdb)
dens_only.parm("group").set("@name=density")
dens_only.parm("negate").set(1)
wr2 = geo.createNode("volumewrangle", "sigma")
wr2.setInput(0, dens_only)
wr2.parm("snippet").set(f"f@density *= {SIGMA:.2f};")
out_sop = geo.createNode("null", "RENDER")
out_sop.setInput(0, wr2)

stage = hou.node("/stage")


def lit_render(tag, lights):
    """Render the frames lit by `lights` [(rx, ry, (r, g, b))], each a distant light; → the EXR path pattern."""
    imp = stage.createNode("sopimport", f"imp_{tag}")
    imp.parm("soppath").set(out_sop.path())
    cam = stage.createNode("camera", f"cam_{tag}")
    cam.setInput(0, imp)
    cam.parm("primpath").set("/cam")
    cam.parm("tz").set(HALF * 4)
    cam.parm("projection").set("orthographic")
    # (an orthographic aperture is in tenths of a unit; the LOP's own parm in hundredths of that)
    # (framed frame by frame to the gas's own extent)
    for parm in ("horizontalAperture", "verticalAperture"):
        for f, e in enumerate(EXT, 1):
            k = hou.Keyframe()
            k.setFrame(f)
            k.setValue(2 * e * 1000)
            k.setExpression("constant()")
            cam.parm(parm).setKeyframe(k)
    last = cam
    for i, (rx, ry, col) in enumerate(lights):
        lt = stage.createNode("distantlight::2.0", f"{tag}_l{i}")
        lt.setInput(0, last)
        lt.parm("primpath").set(f"/lights/{tag}{i}")
        lt.parm("rx").set(rx)
        lt.parm("ry").set(ry)
        lt.parm("xn__inputsintensity_i0a").set(math.pi)
        for c, k in zip(col, "rgb"):
            lt.parm(f"xn__inputscolor_zta{k}").set(c)
        last = lt
    kp = stage.createNode("karmarenderproperties", f"karma_{tag}")
    kp.setInput(0, last)
    kp.parm("camera").set("/cam")
    kp.parm("engine").set("cpu" if args.cpu else "xpu")
    kp.parm("res_mode").set("autoheight")
    kp.parm("resolutionx").set(args.tile)
    kp.parm("aspectRatioConformPolicy").set("adjustApertureHeight")
    kp.parm("samplesperpixel").set(args.spp)
    kp.parm("volumelimit").set(6)
    pattern = f"{FRAMES}/{tag}.$F4.exr"
    # (escaped: one husk renders the whole range and expands the frame itself, so the name reaches it unexpanded)
    kp.parm("picture").set(pattern.replace("$F4", "\\$F4"))
    r = stage.createNode("usdrender_rop", f"rop_{tag}")
    r.setInput(0, kp)
    r.parm("renderer").set("BRAY_HdKarma" if args.cpu else "BRAY_HdKarmaXPU")
    r.parm("outputimage").set(pattern.replace("$F4", "\\$F4"))
    r.parm("override_res").set("specific")
    r.parm("res_user1").set(args.tile)
    r.parm("res_user2").set(args.tile)
    r.parm("trange").set("normal")
    r.parm("allframesatonce").set(1)  # (one husk for the range: its start-up was most of each frame's time)
    r.parmTuple("f").deleteAllKeyframes()
    r.parmTuple("f").set((1, args.frames, 1))
    if not args.skip_render:
        say(f"rendering {tag}")
        r.render(verbose=False)
    return f"{FRAMES}/{tag}." + "{:04d}.exr"


# a distant light shines down its own -Z: ry 90 sends it toward -X (lit from +X), rx -90 toward -Y (lit from +Y)
pos = lit_render("pos", [(0, 90, (1, 0, 0)), (-90, 0, (0, 1, 0)), (0, 0, (0, 0, 1))])
neg = lit_render("neg", [(0, -90, (1, 0, 0)), (90, 0, (0, 1, 0)), (0, 180, (0, 0, 1))])
say("rendered")


def read_exr(path):
    buf = oiio.ImageBuf(path)
    spec = buf.spec()
    a = buf.get_pixels(oiio.FLOAT).reshape(spec.height, spec.width, spec.nchannels)
    return a


# ---------------------------------------------------------------- heat, motion, thickness
T = args.tile
cz = 2 * HALF / T  # (metres a voxel along the view: the whole box; across, each frame's own extent)
heat_all, mv_all, thick_all, pos_all, neg_all, tseen_all = [], [], [], [], [], []
for f in range(1, args.frames + 1):
    fld, box = dense(f)
    if box is None:
        raise SystemExit(f"frame {f}: no volumes in the cache")
    hw = EXT[f - 1]
    dens = field(fld, "density", T, hw) * SIGMA
    temp = field(fld, "temperature", T, hw)
    vx = field(fld, "vel.x", T, hw)
    vy = field(fld, "vel.y", T, hw)
    # down the view (-Z from +Z: the grid's last z first): transmittance to the eye
    d = dens[::-1] * cz
    tau = np.cumsum(d, axis=0) - 0.5 * d
    vis = np.exp(-tau)  # (how much of each voxel the eye sees)
    seen = (1 - np.exp(-d)) * vis  # (how much light each voxel gives the eye, per unit emission)
    # the fire's light: hot gas glows, more the hotter and where the flame is (a blackbody's output climbs steeply)
    emit = glow(temp[::-1])
    # (hot soot glows as much as it absorbs, Kirchhoff's law: its light is weighted like the light it stops; thin
    # burning gas with little soot in it glows a little on its own)
    h, wl = fire_light(emit, d, cz)
    heat_all.append(h)
    # (the temperature the eye sees, weighted by the light each voxel gives it: what colours the fire)
    tseen_all.append((wl * temp[::-1]).sum(0) / (wl.sum(0) + 1e-9))
    w = seen.sum(0) + 1e-6
    # (screen-space motion: tiles' widths a frame, so the player can slide a tile by it)
    mv_all.append(np.stack([(vx[::-1] * seen).sum(0) / w, (vy[::-1] * seen).sum(0) / w], -1) / args.fps / (2 * hw))
    thick_all.append(d.sum(0))
    pos_all.append(read_exr(pos.format(f)))
    neg_all.append(read_exr(neg.format(f)))
    if f % 8 == 0:
        say(f"frame {f}: density max {dens.max():.2f}, heat max {heat_all[-1].max():.3f}")

heat_all = np.stack(heat_all)
tseen_all = np.stack(tseen_all)[:, ::-1]
mv_all = np.stack(mv_all)
thick_all = np.stack(thick_all)
pos_all = np.stack(pos_all)
neg_all = np.stack(neg_all)
# (rows of an image run down: the grid's y runs up)
heat_all = heat_all[:, ::-1]
mv_all = mv_all[:, ::-1] * np.array([1, 1])
thick_all = thick_all[:, ::-1]
say(f"pos {pos_all.shape}, light max {pos_all[..., :3].max():.3f}/{neg_all[..., :3].max():.3f}, heat max {heat_all.max():.3f}, motion max {np.abs(mv_all).max():.4f}")

# ---------------------------------------------------------------- packing
light_top = float(max(np.percentile(pos_all[..., :3], 99.9), np.percentile(neg_all[..., :3], 99.9), 1e-6))
heat_top = float(max(np.percentile(heat_all, 99.95), 1e-6))
mv_top = float(max(np.abs(mv_all).max(), 1e-6))
thick_top = float(max(np.percentile(thick_all, 99.9), 1e-6))


def sq(a, top):
    return np.clip(np.rint(np.sqrt(np.clip(a / top, 0, 1)) * 255), 0, 255).astype(np.uint8)


cols = int(math.ceil(math.sqrt(args.frames)))
rows = int(math.ceil(args.frames / cols))


def atlas(tiles):
    """(frames, T, T, 4) uint8 → one (rows·T, cols·T, 4) image, frame 0 at the top left."""
    a = np.zeros((rows * T, cols * T, 4), np.uint8)
    for i, t in enumerate(tiles):
        c, r = i % cols, i // cols
        a[r * T:(r + 1) * T, c * T:(c + 1) * T] = t
    return a


def write(path, img):
    h, w, ch = img.shape
    o = oiio.ImageBuf(oiio.ImageSpec(w, h, ch, oiio.UINT8))
    o.set_pixels(oiio.ROI(), np.ascontiguousarray(img))
    o.write(path)


n = args.frames
p8 = np.zeros((n, T, T, 4), np.uint8)
p8[..., :3] = sq(pos_all[..., :3], light_top)
p8[..., 3] = np.clip(np.rint(pos_all[..., 3] * 255), 0, 255).astype(np.uint8)
n8 = np.zeros((n, T, T, 4), np.uint8)
n8[..., :3] = sq(neg_all[..., :3], light_top)
n8[..., 3] = sq(heat_all, heat_top)
m8 = np.zeros((n, T, T, 4), np.uint8)
m8[..., 0] = np.clip(np.rint((0.5 + 0.5 * mv_all[..., 0] / mv_top) * 255), 0, 255)
m8[..., 1] = np.clip(np.rint((0.5 + 0.5 * mv_all[..., 1] / mv_top) * 255), 0, 255)
m8[..., 2] = sq(thick_all, thick_top)
m8[..., 3] = np.clip(np.rint(np.clip(tseen_all / TOP, 0, 1) * 255), 0, 255)
write(f"{OUT}/{NAME}-pos.png", atlas(p8))
write(f"{OUT}/{NAME}-neg.png", atlas(n8))
write(f"{OUT}/{NAME}-mv.png", atlas(m8))

# a sheet to judge by: each frame lit from the upper left and the eye, with its fire, over black
key = np.array([0.55, 0.55, 0.62])
lit = np.clip(pos_all[..., 0] * 0 + neg_all[..., 0] * key[0] + pos_all[..., 1] * key[1] + pos_all[..., 2] * key[2], 0, None) / light_top
fire = (heat_all / heat_top)[..., None] * np.array([1.0, 0.55, 0.18]) * 3.0
rgb = np.clip((lit[..., None] * np.array([0.42, 0.40, 0.38]) + fire), 0, 1) ** (1 / 2.2)
sheet = np.zeros((n, T, T, 4), np.uint8)
sheet[..., :3] = np.rint(rgb * 255)
sheet[..., 3] = 255
write(f"{OUT}/{NAME}-sheet.png", atlas(sheet))

meta = {
    "name": NAME, "family": args.family, "size": args.size, "take": args.take,
    "frames": n, "fps": args.fps, "cols": cols, "rows": rows, "tile": T,
    "light": light_top, "heat": heat_top, "motion": mv_top, "thickness": thick_top,
    "halfWidth": HALF_U, "unitMetres": L, "radiusMetres": R_UNIT * L, "extentMetres": [2 * max(EXT)] * 2 + [2 * HALF], "frameMetres": [round(2 * e, 4) for e in EXT], "voxelMetres": args.voxel * L, "top": TOP, "glowFrom": GLOW_FROM, "sigma": SIGMA, "voxel": args.voxel, "spp": args.spp,
    "encoding": {"pos": "R +X, G +Y, B +Z (sqrt of light/light), A opacity", "neg": "R -X, G -Y, B -Z (sqrt of light/light), A sqrt(heat/heat)", "mv": "RG 0.5 + 0.5 * motion/motion (tiles a frame, +x right, +y up), B sqrt(thickness/thickness), A the temperature the eye sees, / top"},
    "houdini": hou.applicationVersionString(), "renderer": "Karma XPU", "solver": "Pyro Solver SOP (" + solve.parm("solver").evalAsString() + ")",
    "licence": "Houdini Education: non-commercial",
}
with open(f"{OUT}/{NAME}.json", "w") as fh:
    json.dump(meta, fh, indent=1)
say("wrote", NAME, meta)
