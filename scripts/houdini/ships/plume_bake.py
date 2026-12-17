"""An engine's plume, solved in Houdini and baked for the site.

One kind of engine (src/lib/flight/engineKinds.js) in one medium (vacuum or
air) at each of three thrusts (idle, cruise, boost: engineKinds.js's LEVELS),
each a Pyro solve of the gas leaving a nozzle one radius wide: hot gas fed in
across the mouth every frame at the kind's exit speed and temperature, with
the kind's expansion (Pyro's Add Expansion, from the `flame` field: the hot
gas swells as it leaves, hard into vacuum, hardly at all into air at its own
pressure), its shear broken by Pyro's disturbance and turbulence, no
buoyancy (a ship's plume has no up). The solve's lengths are nozzle radii.

What the site needs of it is read in the plume's own coordinates, s along
the axis from the mouth and r out from it:

  the mean (s, r) for each thrust: the solve averaged round the axis and over
    its settled frames. Its channels, in <kind>-<medium>-mean.png (s across,
    r down, the thrusts stacked; 8 bits, the square root of each share):
      R  emission: the glowing gas, sqrt(flame * temperature^2 / its top) (a hot gas glows far harder
         as it heats: the square keeps the throat's white and lets the cooled plume fade)
      G  temperature, as a share of the exit's
      B  density (the smoke an air plume carries), sqrt(density / its top)
      A  the plume's half-width at s, as a share of the domain's (constant down r)
  the detail (theta, r over the half-width, s) of the boost's solve: the
    turbulence as a ratio to the mean, made periodic down s (the last BLEND of
    the window is faded into its first) so the site scrolls it down the plume
    at the gas's speed with no seam. <kind>-<medium>-detail.png, an atlas of
    s slices (theta across, r down), R the emission's ratio / 2, G the
    temperature's / 2 (0.5 is the mean).

Shock diamonds: Pyro solves an incompressible gas, so an under-expanded jet's
shock cells are not in it. Where the kind has them (engineKinds.js's
plumeIn.air.diamonds) they are put into the mean from the jet's own Mach
number (Prandtl's cell length, 1.31 x the jet's diameter x sqrt(M^2 - 1),
each cell weaker by DIAMOND_FADE), multiplied into the solved emission, and
the JSON says so.

  hython scripts/houdini/ships/plume_bake.py --kind ion --medium vacuum --out <dir>
      [--voxel 0.06] [--frames 120] [--opencl] [--seed 3] [--hip]

Writes <dir>/<kind>-<medium>-mean.png, -detail.png and .json (sizes, ranges,
the solve's settings, Houdini's version), and <kind>-<medium>-look.png, the
mean of each thrust unrolled, for the notes. scripts/ships/plume-pack.mjs makes
the lossless WebPs the site streams.
"""

import argparse
import json
import math
import os
import struct
import time
import zlib

import numpy as np

import hou

# What each kind's gas does as it leaves a nozzle one radius wide, at full thrust. Lengths in nozzle radii,
# speeds in radii a second (scaled so the gas crosses the domain in about a second: what reads, not a real
# exhaust's km/s), `expand` Pyro's expansion rate in vacuum and in air, `length` and `width` the domain.
# Throttle scales the feed: speed by the thrust's square root, the hot gas fed by the thrust.
KINDS = {
    # an ion drive: a thin, fast, very hot gas, glowing at the mouth and gone within a few bell widths
    "ion": {"speed": 14.0, "expand": {"vacuum": 3.5, "air": 0.6}, "length": {"vacuum": 8.0, "air": 8.0}, "width": {"vacuum": 5.0, "air": 3.0}, "smoke": 0.0, "mach": 0.0, "cool": {"vacuum": 0.9, "air": 0.6}, "life": {"vacuum": 0.45, "air": 0.22}},
    # a chemical rocket: dense hot gas; in vacuum a wide, fading plume, in air a long tight column with diamonds
    "rocket": {"speed": 18.0, "expand": {"vacuum": 5.0, "air": 0.3}, "length": {"vacuum": 12.0, "air": 24.0}, "width": {"vacuum": 6.0, "air": 3.5}, "smoke": 0.35, "mach": 2.6, "cool": {"vacuum": 1.2, "air": 0.55}, "life": {"vacuum": 0.5, "air": 1.1}},
    # an atmospheric jet: little glow, a hot transparent column that shimmers
    "jet": {"speed": 12.0, "expand": {"vacuum": 4.0, "air": 0.2}, "length": {"vacuum": 6.0, "air": 10.0}, "width": {"vacuum": 4.0, "air": 2.6}, "smoke": 0.0, "mach": 0.0, "cool": {"vacuum": 2.0, "air": 1.6}, "life": {"vacuum": 0.3, "air": 0.5}},
    # Rick's portal-fluid drive: a dense glowing fluid, standing shocks in air
    "plasma": {"speed": 12.0, "expand": {"vacuum": 3.5, "air": 0.4}, "length": {"vacuum": 9.0, "air": 14.0}, "width": {"vacuum": 4.5, "air": 2.6}, "smoke": 0.0, "mach": 1.8, "cool": {"vacuum": 1.0, "air": 0.8}, "life": {"vacuum": 0.5, "air": 0.8}},
}
LEVELS = {"idle": 0.2, "cruise": 0.6, "boost": 1.0}  # engineKinds.js's LEVELS (nozzle.js's thrust)
DIAMOND_FADE = 0.72  # each shock cell's strength against the last's
S_N, R_N = 256, 64  # the mean's samples down and out
D_TH, D_R, D_S = 64, 32, 128  # the detail's: round, out (to 1.6 half-widths), down its window
D_RMAX = 1.6
BLEND = 0.2  # the share of the detail's window faded into its start

ap = argparse.ArgumentParser()
ap.add_argument("--kind", required=True, choices=sorted(KINDS))
ap.add_argument("--medium", required=True, choices=["vacuum", "air"])
ap.add_argument("--out", required=True)
ap.add_argument("--voxel", type=float, default=0.06)
ap.add_argument("--frames", type=int, default=120)
ap.add_argument("--settle", type=float, default=0.5, help="the share of the frames left out of the mean, while the jet forms")
ap.add_argument("--opencl", action="store_true")
ap.add_argument("--seed", type=int, default=3)
ap.add_argument("--hip", action="store_true")
ap.add_argument("--radius", type=float, default=None, help="the nozzle's exit radius in metres, measured on its own model: the bake is solved in nozzle radii and carries its size in metres for that nozzle")
ap.add_argument("--ship", default=None, help="whose nozzle the metres are (written to the notes)")
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
K = KINDS[args.kind]
M = args.medium
L, W = K["length"][M], K["width"][M]
t0 = time.time()


def say(*a):
    print(f"[{time.time() - t0:7.1f}s]", *a, flush=True)


def solve_one(level, thrust):
    """A Pyro solve of the jet at one thrust -> the fields' sampler and the solver's settings."""
    obj = hou.node("/obj")
    geo = obj.createNode("geo", f"plume_{level}")
    speed = K["speed"] * math.sqrt(thrust)
    # the feed: a disc across the mouth, a little deep, the hot gas hottest on the axis
    src = geo.createNode("volume", "src")
    src.parm("name").set("flame")
    src.parmTuple("size").set((2.4, 2.4, 1.2))
    src.parmTuple("t").set((0, 0, -0.3))
    src.parm("uniformsamples").set("size")
    src.parm("divsize").set(args.voxel)
    fields = geo.createNode("volumewrangle", "feed")
    fields.setInput(0, src)
    # (the other fields as copies of the first, renamed)
    names = ["density", "temperature", "vel"]
    last = fields
    made = []
    for n in names:
        c = geo.createNode("volume", f"src_{n}")
        c.parm("name").set(n)
        c.parm("rank").set("vector" if n == "vel" else "scalar")
        c.parmTuple("size").set((2.4, 2.4, 1.2))
        c.parmTuple("t").set((0, 0, -0.3))
        c.parm("uniformsamples").set("size")
        c.parm("divsize").set(args.voxel)
        made.append(c)
    merge = geo.createNode("merge", "sources")
    merge.setInput(0, src)
    for i, c in enumerate(made):
        merge.setInput(i + 1, c)
    fields.setInput(0, merge)
    fields.parm("snippet").set(f"""
float r = length(set(@P.x, @P.y));
float disc = 1 - smooth(0.82, 1.0, r);
float core = 1 - smooth(0.0, 1.0, r);
// a ragged feed, so the shear layer has something to roll up from (it moves with the frame: the feed flickers)
float n = noise(set(@P.x * 3.1, @P.y * 3.1, @Frame * 0.37 + {args.seed}));
f@flame = disc * {thrust:.4f} * (0.75 + 0.5 * n);
f@temperature = disc * (0.55 + 0.45 * core);
// (the gas itself: Pyro's sparse solve keeps only the tiles density marks, so every kind feeds it; the smoke an
// air plume carries is this times the kind's smoke, in the bake)
f@density = disc * {thrust:.4f};
// out of the mouth along +z, with the lip's fan: the gas at the rim already turning outward
float fan = {0.55 if M == 'vacuum' else 0.08} * smooth(0.5, 1.0, r);
v@vel = set(@P.x, @P.y, 0) / max(r, 1e-3) * fan * {speed:.4f} + set(0, 0, {speed:.4f}) * (0.85 + 0.15 * core);
""")
    # (as VDBs, the velocity one vector VDB: the solver's vector source reads a vector VDB, not three volumes)
    tovdb = geo.createNode("convertvdb", "to_vdb")
    tovdb.setInput(0, fields)
    tovdb.parm("conversion").set("vdb")
    vec = geo.createNode("vdbvectormerge", "vel")
    vec.setInput(0, tovdb)
    vec.parm("usexname").set(1)
    solve = geo.createNode("pyrosolver", "solve")
    solve.setInput(0, vec)
    if os.environ.get("PLUME_DEBUG"):
        say("feed:", [(p.attribValue("name"), str(p.type())) for p in vec.geometry().prims()])
    solve.parm("divsize").set(args.voxel)
    solve.parm("startframe").set(1)
    solve.parm("enable_buoyancy").set(0)
    solve.parm("tempcooling").set(K["cool"][M])
    solve.parm("enable_dissipation").set(1)
    solve.parm("dissipation").set(0.25 if M == "air" else 0.05)
    solve.parm("div_doadd").set(1)
    solve.parm("srclimitframerange").set(0)
    solve.parm("div_amount").set(K["expand"][M])
    solve.parm("flames_lifespan").set(K["life"][M])
    solve.parm("enable_disturbance").set(1)
    solve.parm("disturbance").set(0.35 if M == "air" else 0.12)
    solve.parm("disturbance_refscale").set(0.4)
    solve.parm("disturbance_blocksize").set(args.voxel * 2)
    solve.parm("enable_turbulence").set(1)
    solve.parm("turbulence").set((0.6 if M == "air" else 0.2) * speed / K["speed"])
    solve.parm("turbulence_swirlsize").set(0.5)
    solve.parm("turbulence_levels").set(3)
    solve.parm("turbulence_seed").set(args.seed)
    if args.opencl:
        solve.parm("solver").set("gpu")
    src_map = {1: ("density", "add", "scalar"), 2: ("temperature", "max", "scalar"), 3: ("flame", "max", "scalar"), 4: ("vel", "copy", "vector")}
    solve.parm("numsources").set(len(src_map))
    for i, (name, op, rank) in src_map.items():
        solve.parm(f"source_activate{i}").set(1)
        solve.parm(f"source_volume{i}").set(name)
        solve.parm(f"source_vfield{i}").set(name)
        solve.parm(f"source_rank{i}").set(rank)
        solve.parm(f"source_voperator{i}").set(op)
    if args.hip:
        hou.hipFile.save(os.path.join(args.out, f"{args.kind}-{M}-{level}.hip"))

    say(f"{level}: thrust {thrust}, speed {speed:.2f}, {args.frames} frames at voxel {args.voxel}")
    first = int(args.frames * args.settle)
    acc = None
    last_fields = None
    for f in range(1, args.frames + 1):
        hou.setFrame(f)
        g = solve.geometry()
        if g is None:
            raise SystemExit(f"frame {f}: the solve failed: " + " ".join(e for n in solve.allSubChildren() for e in n.errors())[:600])
        if f >= first:
            fl = read(g)
            m = unrolled_mean(fl)
            acc = m if acc is None else {k: acc[k] + m[k] for k in acc}
            last_fields = fl
        if f % 20 == 0:
            boxes = {p.attribValue("name"): (tuple(round(x, 2) for x in p.boundingBox().minvec()), tuple(round(x, 2) for x in p.boundingBox().maxvec()), round(float(np.frombuffer(p.allVoxelsAsString(), np.float32).max()), 3)) for p in g.prims() if p.type() == hou.primType.Volume and p.attribValue("name") in ("flame", "temperature", "vel.z", "density")}
            say(f"  frame {f}: {len(g.prims())} prims", boxes if os.environ.get("PLUME_DEBUG") else "")
            if os.environ.get("PLUME_DEBUG"):
                vz = {p.attribValue("name"): p for p in g.prims() if p.type() == hou.primType.Volume}
                axis = [(z, round(vz["vel.z"].sample((0, 0, z)), 2), round(vz["flame"].sample((0, 0, z)), 3), round(vz["temperature"].sample((0, 0, z)), 3)) for z in (-0.6, 0, 0.5, 1, 2, 3, 5, 7)]
                say("   axis (z, vel.z, flame, temperature):", axis, "names:", sorted(vz))
    n = args.frames - first + 1
    mean = {k: smooth_s(v / n) for k, v in acc.items()}
    return mean, last_fields, {"speed": speed, "thrust": thrust}


def read(g):
    """The solve's fields at this frame, as samplers at world points."""
    out = {}
    for p in g.prims():
        if p.type() != hou.primType.Volume:
            continue
        name = p.attribValue("name")
        if name not in ("flame", "temperature", "density"):
            continue
        res = p.resolution()
        data = np.frombuffer(p.allVoxelsAsString(), dtype=np.float32).reshape(res[2], res[1], res[0]).copy()
        bb = p.boundingBox()
        out[name] = (data, np.array(bb.minvec()), np.array(bb.maxvec()), np.array(res))
    return out


def sample(field, pts):
    """Trilinear samples of one field at world points (k, 3); nothing outside it."""
    if field is None:
        return np.zeros(len(pts), np.float32)
    data, mn, mx, res = field
    size = (mx - mn) / res
    f = (pts - mn) / size - 0.5
    i0 = np.floor(f).astype(np.int64)
    w = f - i0
    out = np.zeros(len(pts), np.float32)
    for dz in (0, 1):
        for dy in (0, 1):
            for dx in (0, 1):
                ix, iy, iz = i0[:, 0] + dx, i0[:, 1] + dy, i0[:, 2] + dz
                inside = (ix >= 0) & (ix < res[0]) & (iy >= 0) & (iy < res[1]) & (iz >= 0) & (iz < res[2])
                ww = (w[:, 0] if dx else 1 - w[:, 0]) * (w[:, 1] if dy else 1 - w[:, 1]) * (w[:, 2] if dz else 1 - w[:, 2])
                v = data[np.clip(iz, 0, res[2] - 1), np.clip(iy, 0, res[1] - 1), np.clip(ix, 0, res[0] - 1)]
                out += np.where(inside, ww * v, 0).astype(np.float32)
    return out


SS = (np.arange(S_N) + 0.5) / S_N * L
RR = (np.arange(R_N) + 0.5) / R_N * W
TH = (np.arange(16) + 0.5) / 16 * 2 * math.pi


def unrolled_mean(fl):
    """The fields averaged round the axis, on the (s, r) grid: { name: (R_N, S_N) }."""
    x = RR[:, None, None] * np.cos(TH)[None, None, :]
    y = RR[:, None, None] * np.sin(TH)[None, None, :]
    z = np.broadcast_to(SS[None, :, None], (R_N, S_N, len(TH)))
    xb = np.broadcast_to(x, (R_N, S_N, len(TH)))
    yb = np.broadcast_to(y, (R_N, S_N, len(TH)))
    pts = np.stack([xb.ravel(), yb.ravel(), z.ravel()], 1)
    out = {}
    for name in ("flame", "temperature", "density"):
        out[name] = sample(fl.get(name), pts).reshape(R_N, S_N, len(TH)).mean(axis=2)
    out["emission"] = (sample(fl.get("flame"), pts) * sample(fl.get("temperature"), pts) ** 2).reshape(R_N, S_N, len(TH)).mean(axis=2)
    return out


def smooth_s(a, sigma=4.0, keep=8):
    """The mean smoothed down s (a Gaussian `sigma` samples wide) past its first `keep` samples, the lip's own:
    the feed is sourced a frame at a time, and its pulses stand in even a long average as stripes across s."""
    k = np.arange(-3 * int(sigma), 3 * int(sigma) + 1)
    w = np.exp(-0.5 * (k / sigma) ** 2)
    w /= w.sum()
    pad = np.pad(a, ((0, 0), (len(k) // 2, len(k) // 2)), mode="edge")
    out = np.stack([np.convolve(row, w, mode="valid") for row in pad])
    blend = np.clip((np.arange(a.shape[1]) - keep) / keep, 0, 1)[None, :]
    return a * (1 - blend) + out * blend


def half_width(em):
    """The plume's half-width at each s: where its emission round the axis falls to a tenth of the axis's."""
    w = np.zeros(S_N)
    for j in range(S_N):
        col = em[:, j]
        top = max(col[0], 1e-9)
        below = np.nonzero(col < 0.1 * top)[0]
        w[j] = RR[below[0]] if len(below) else W
    # (smoothed and never narrower than the mouth's own half-width near it)
    k = np.ones(9) / 9
    w = np.convolve(np.pad(w, 4, mode="edge"), k, mode="valid")
    return np.maximum(w, 0.5)


def diamonds(thrust):
    """The shock cells of an under-expanded jet in air down the axis (s, r) -> a factor on the emission."""
    mach = K["mach"]
    if M != "air" or mach <= 1 or thrust <= 0.5:
        return np.ones((R_N, S_N)), None
    k = (thrust - 0.5) * 2  # (none under half thrust, as engineKinds.js's plumeAt)
    cell = 1.31 * 2.0 * math.sqrt(mach * mach - 1)  # Prandtl: 1.31 D sqrt(M^2 - 1), D two radii
    phase = SS / cell
    n = np.floor(phase)
    within = phase - n
    # each cell a bright disc where its shock stands (the Mach disc) and a dimmer barrel; weaker downstream
    ring = np.exp(-((within - 0.62) / 0.08) ** 2)
    strength = DIAMOND_FADE ** n
    axis = np.exp(-(RR[:, None] / 0.55) ** 2)
    f = 1 + 1.6 * k * axis * (ring * strength)[None, :]
    return f, {"cell": cell, "mach": mach, "fade": DIAMOND_FADE}


def enc(a, top):
    return np.clip(np.rint(np.sqrt(np.clip(a / top, 0, 1)) * 255), 0, 255).astype(np.uint8) if top > 0 else np.zeros(a.shape, np.uint8)


def write_png(path, rgba):
    h, w, _ = rgba.shape
    raw = b"".join(b"\x00" + rgba[y].tobytes() for y in range(h))
    chunk = lambda tag, data: struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(raw, 6)))
        f.write(chunk(b"IEND", b""))


# ---------------------------------------------------------------- the solves
means, widths, shocks, solves = {}, {}, {}, {}
boost_fields = None
for level, thrust in LEVELS.items():
    mean, fl, info = solve_one(level, thrust)
    f, shock = diamonds(thrust)
    mean["emission"] = mean["emission"] * f
    means[level] = mean
    widths[level] = half_width(mean["emission"])
    shocks[level] = shock
    solves[level] = info
    if level == "boost":
        boost_fields = fl
    hou.hipFile.clear(suppress_save_prompt=True)

# one scale for every thrust: idle is dimmer than boost in the data itself
etop = max(float(m["emission"].max()) for m in means.values())
dtop = max(float(m["density"].max()) for m in means.values())
mean_png = np.zeros((R_N * len(LEVELS), S_N, 4), np.uint8)
for i, level in enumerate(LEVELS):
    m = means[level]
    rows = slice(i * R_N, (i + 1) * R_N)
    mean_png[rows, :, 0] = enc(m["emission"], etop)
    mean_png[rows, :, 1] = np.clip(np.rint(np.clip(m["temperature"], 0, 1) * 255), 0, 255).astype(np.uint8)
    mean_png[rows, :, 2] = enc(m["density"], dtop)
    mean_png[rows, :, 3] = np.clip(np.rint(widths[level] / W * 255), 0, 255).astype(np.uint8)[None, :]
base = f"{args.kind}-{M}"
write_png(os.path.join(args.out, f"{base}-mean.png"), mean_png)
say(f"wrote {base}-mean.png: emission top {etop:.4f}, density top {dtop:.4f}")

# ---------------------------------------------------------------- the detail
# the boost's last frame in the plume's own coordinates: round, out by the half-width, down a window of the plume
# past its first radius (where it has formed), as the ratio to the mean; periodic down the window
S0, S1 = 1.0, min(L, 1.0 + 0.6 * L)
win = S1 - S0
ds = (np.arange(D_S) + 0.5) / D_S * win
dth = (np.arange(D_TH) + 0.5) / D_TH * 2 * math.pi
drn = (np.arange(D_R) + 0.5) / D_R * D_RMAX
wb = widths["boost"]


def ratio_volume(name_num, mean_field, s_shift):
    """(D_S, D_R, D_TH) ratio of a field (or the emission) to its mean, down the window from S0 + s_shift."""
    s = S0 + s_shift + ds
    hw = np.interp(s, SS, wb)
    r = drn[None, :] * hw[:, None]  # (D_S, D_R)
    x = r[:, :, None] * np.cos(dth)[None, None, :]
    y = r[:, :, None] * np.sin(dth)[None, None, :]
    z = np.broadcast_to(np.clip(s, 0, L)[:, None, None], x.shape)
    pts = np.stack([x.ravel(), y.ravel(), z.ravel()], 1)
    if name_num == "emission":
        v = sample(boost_fields.get("flame"), pts) * sample(boost_fields.get("temperature"), pts) ** 2
    else:
        v = sample(boost_fields.get(name_num), pts)
    v = v.reshape(x.shape)
    # the mean at the same (s, r), from the (r, s) grid
    ri = np.clip(r / W * R_N - 0.5, 0, R_N - 1)
    si = np.clip(s / L * S_N - 0.5, 0, S_N - 1)
    mf = mean_field[np.rint(ri).astype(int), np.rint(si).astype(int)[:, None]]
    return v / np.maximum(mf[:, :, None], 1e-4 * max(float(mean_field.max()), 1e-9))


def periodic(name_num, mean_field):
    a = ratio_volume(name_num, mean_field, 0.0)
    b = ratio_volume(name_num, mean_field, win)  # (the next window: its start fades into this one's)
    w = np.clip(ds / (BLEND * win), 0, 1)[:, None, None]
    w = w * w * (3 - 2 * w)
    # g(s) = f(s) past the blend; before it, f(s + win) faded into f(s): g(0) = f(win), the window's end
    return b * (1 - w) + a * w


say("reading the boost's detail in the plume's coordinates")
de = periodic("emission", means["boost"]["emission"])
dt = periodic("temperature", means["boost"]["temperature"])
cols = 16
rows = math.ceil(D_S / cols)
atlas = np.zeros((rows * D_R, cols * D_TH, 4), np.uint8)
for k in range(D_S):
    c, r = k % cols, k // cols
    tile = atlas[r * D_R:(r + 1) * D_R, c * D_TH:(c + 1) * D_TH]
    tile[..., 0] = np.clip(np.rint(np.clip(de[k] / 2, 0, 1) * 255), 0, 255)
    tile[..., 1] = np.clip(np.rint(np.clip(dt[k] / 2, 0, 1) * 255), 0, 255)
    tile[..., 2] = 0
    tile[..., 3] = 255
write_png(os.path.join(args.out, f"{base}-detail.png"), atlas)
say(f"wrote {base}-detail.png: emission ratio mean {de.mean():.3f}, sd {de.std():.3f}")

# ---------------------------------------------------------------- the notes and the look
meta = {
    "kind": args.kind, "medium": M, "length": L, "width": W, "levels": LEVELS,
    "mean": {"s": S_N, "r": R_N, "emissionTop": etop, "densityTop": dtop, "encoding": "R sqrt(emission/top), G temperature share, B sqrt(density/top), A half-width / width; thrusts stacked down, idle first"},
    "detail": {"theta": D_TH, "r": D_R, "s": D_S, "rMax": D_RMAX, "from": S0, "window": win, "cols": cols, "rows": rows, "blend": BLEND, "encoding": "R emission ratio / 2, G temperature ratio / 2; r in half-widths; periodic down s"},
    "halfWidth": {lv: [round(float(x), 4) for x in widths[lv][:: S_N // 32]] for lv in LEVELS},
    "diamonds": shocks.get("boost"),
    "solve": {"voxel": args.voxel, "frames": args.frames, "settle": args.settle, "seed": args.seed, "speeds": {lv: round(solves[lv]["speed"], 3) for lv in LEVELS}, "expand": K["expand"][M], "cool": K["cool"][M]},
    # (its size in metres, for the nozzle it was solved for: the solve itself is in that nozzle's radii)
    "metres": None if args.radius is None else {"ship": args.ship, "exitRadius": args.radius, "exitDiameter": round(2 * args.radius, 4), "length": round(L * args.radius, 3), "width": round(W * args.radius, 3)},
    "houdini": hou.applicationVersionString(), "solver": "Pyro Solver SOP (" + ("gpu" if args.opencl else "sparse") + "), Houdini Education: non-commercial",
}
with open(os.path.join(args.out, f"{base}.json"), "w") as f:
    json.dump(meta, f, indent=1)

# the look: each thrust's emission mirrored about the axis, s across, for the notes
look = []
for level in LEVELS:
    e = np.sqrt(np.clip(means[level]["emission"] / etop, 0, 1))
    e = np.concatenate([e[::-1], e], 0)
    look.append(e)
img = np.concatenate(look, 0)
rgba = np.zeros(img.shape + (4,), np.uint8)
rgba[..., 0] = np.rint(img * 255)
rgba[..., 1] = np.rint(img ** 1.6 * 255)
rgba[..., 2] = np.rint(img ** 3 * 255)
rgba[..., 3] = 255
write_png(os.path.join(args.out, f"{base}-look.png"), rgba)
say("done", json.dumps({k: meta[k] for k in ("kind", "medium", "length", "width")}))
