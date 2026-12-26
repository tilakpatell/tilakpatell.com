"""The burn round a ship coming into a planet's air, made in Houdini for the site.

In the ship's own frame, at its own size in metres (its length from src/data/hulls.js), with its nose
to -z as the site mounts it (shipModelsCore.js: centred on its box, turned by NOSE, its longest side
across the deck its length) and the air streaming past it to +z:

  the shock  drawn from the measured law, not solved (no solver here solves a shock): it stands off
             each leading face by D0, Billig's 0.143 R e^(3.24 / M^2) for the hull's nose radius R,
             and opens downstream at the angle BETA, so it wraps the hull as an envelope a little off
             its faces and goes on behind it as a cone. Stored as the signed distance to it.
  the layer  the hot gas between the shock and the hull, fed into a Pyro solve as its source:
             hottest where the faces meet the air square on, cooler down the flanks; and hotter
             still, a little, along the hull's edges where the flow leaves it (what tears off them).
  the wake   solved: the hull a collider, the air its wind, the layer's gas stripped off the edges,
             rolled up and torn into streaks by the shear (disturbance, turbulence, shredding), cooling
             as it trails. Run to a steady state; then its mean over the last LOOP frames.

Each output voxel, as the site's slice atlases are (src/lib/three/sliceAtlas.js), in two cubes:
  field  R sqrt(density / densityMax), G temperature / temperatureMax, B the hull's signed distance,
         128 + 127 * d / HULL_RANGE (in metres, outside positive; the shock is that less D0 and the cone), A 255
  flow   R, G, B the mean velocity, 128 + 127 * v / speedMax on each axis, A 255
The box round the ship is longer down the flow than across it, so the cube holds it in SEGMENTS: the
box's z is split into SEGMENTS runs of n, stacked along the cube's z, each run's y squeezed into n /
SEGMENTS (src/components/universe/entryBurn.js reads it back so).

  hython scripts/houdini/ships/entry_burn_bake.py --ship xwing --model public/models/galaxy/hero/xwing.glb
      --length 13.4 --nose 0 --radius 0.12 --out C:/houdini-ships/entry/burn/xwing [--n 128] [--frames 96]
      [--voxel 0.0125] [--opencl] [--seed 3] [--hip]
  --nose: the turn about y that puts its nose to -z (NOSE in shipModelsCore.js); --radius: its nose's
  radius as a share of its length (a blunt saucer about 0.3, a pointed fighter 0.04, a box 0.15)

Writes <out>/entry-burn-<ship>-<n>-field.png, -flow.png and .json (its size in metres, its box, its
scales) for n and each half down to 64 (scripts/ships/entry-burn-pack.mjs makes the lossless WebPs), and
look-<ship>.png, the wake seen from the side and from above, for the notes.

Houdini Education: non-commercial, as the site is (docs/decisions/2026-12-16-made-ahead-of-time-with-the-best-tool.md).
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

ap = argparse.ArgumentParser()
ap.add_argument("--ship", required=True)
ap.add_argument("--model", required=True)
ap.add_argument("--length", type=float, required=True, help="metres, nose to tail (src/data/hulls.js)")
ap.add_argument("--nose", type=float, default=0.0, help="radians about y that put its nose to -z")
ap.add_argument("--radius", type=float, default=0.15, help="its nose's radius, a share of its length")
ap.add_argument("--out", required=True)
ap.add_argument("--n", type=int, default=128)
ap.add_argument("--frames", type=int, default=96)
ap.add_argument("--voxel", type=float, default=0.0125, help="the solve's voxel, a share of its length")
ap.add_argument("--opencl", action="store_true")
ap.add_argument("--seed", type=int, default=3)
ap.add_argument("--hip", action="store_true")
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
t0 = time.time()
L = args.length
N = args.n

# the box round the ship, in ship lengths: across, up and down, and from ahead of the nose to the wake's end
HALF_X, HALF_Y = 0.8, 0.5
Z0, Z1 = -0.85, 3.45
SEGMENTS = 2
MACH = 25.0  # a way in from orbit, about 7.5 km/s
BETA = math.radians(10.0)  # how fast the shock opens past the nose, near the hull
SPEED = 4.0  # the air past the ship in the solve, lengths a second (the site plays it at its own pace)
LOOP = 24  # frames the mean is taken over
HULL_RANGE = 0.4  # the hull's distance kept, a share of its length (past the shock's cone half a length past the tail)


def say(*a):
    print(f"[{time.time() - t0:7.1f}s]", *a, flush=True)


# ---------------------------------------------------------------- the hull, as the site mounts it
obj = hou.node("/obj")
geo = obj.createNode("geo", f"burn_{args.ship}")
gl = geo.createNode("gltf", "hull_in")
gl.parm("gltffile").set(os.path.abspath(args.model).replace("\\", "/"))
unpack = geo.createNode("unpack", "unpacked")
unpack.setInput(0, gl)
clean = geo.createNode("attribdelete", "plain")
clean.setInput(0, unpack)
clean.parm("ptdel").set("* ^P")
clean.parm("vtxdel").set("*")
clean.parm("primdel").set("*")
clean.parm("dtldel").set("*")
g0 = clean.geometry()
if g0 is None or not g0.prims():
    raise SystemExit(f"no geometry in {args.model}: " + " ".join(gl.errors() + unpack.errors()))
bb = g0.boundingBox()
dims = bb.sizevec()
mid = bb.center()
scale = L / max(dims[0], dims[2])
# centred on its box, then scaled to its length and turned nose to -z (translate, scale, rotate)
xf = geo.createNode("xform", "mounted")
xf.setInput(0, clean)
xf.parm("xOrd").set("tsr")
xf.parmTuple("t").set((-mid[0], -mid[1], -mid[2]))
xf.parm("scale").set(scale)
xf.parmTuple("r").set((0, math.degrees(args.nose), 0))
hull = xf.geometry()
hb = hull.boundingBox()
say(f"hull: {len(hull.prims())} prims, box {tuple(round(v, 2) for v in hb.sizevec())} m, z {hb.minvec()[2]:.2f} .. {hb.maxvec()[2]:.2f}")
zn = hb.minvec()[2]  # the nose
R_NOSE = args.radius * L
D0 = 0.143 * R_NOSE * math.exp(3.24 / MACH**2)
say(f"nose radius {R_NOSE:.2f} m, shock stand-off {D0:.2f} m")

# the hull as a signed distance (outside positive), for the layer, the shock and the collider
sdf = geo.createNode("vdbfrompolygons", "hull_sdf")
sdf.setInput(0, xf)
sdf.parm("voxelsize").set(args.voxel * L * 0.5)
sdf.parm("builddistance").set(1)
sdf.parm("distancename").set("surface")
BAND_VOXELS = max(8, int(math.ceil((D0 + 0.3 * L) / (args.voxel * L * 0.5))))
BAND = BAND_VOXELS * args.voxel * L * 0.5  # metres the distance is known out to
sdf.parm("exteriorband").set(BAND_VOXELS)
sdf.parm("fillinterior").set(1)


# ---------------------------------------------------------------- the solve
def volume(name, rank="scalar", lo=(-HALF_X, -HALF_Y, Z0), hi=(HALF_X, HALF_Y, 0.6)):
    v = geo.createNode("volume", f"src_{name}")
    v.parm("name").set(name)
    v.parm("rank").set(rank)
    v.parmTuple("size").set(tuple((h - l) * L for l, h in zip(lo, hi)))
    v.parmTuple("t").set(tuple((h + l) / 2 * L for l, h in zip(lo, hi)))
    v.parm("uniformsamples").set("size")
    v.parm("divsize").set(args.voxel * L)
    return v


dens, temp = volume("density"), volume("temperature")
vel = volume("v", "vector", lo=(-HALF_X, -HALF_Y, Z0), hi=(HALF_X, HALF_Y, Z1))
merge = geo.createNode("merge", "sources")
for i, v in enumerate((dens, temp, vel)):
    merge.setInput(i, v)
wr = geo.createNode("volumewrangle", "layer")
wr.setInput(0, merge)
wr.setInput(1, sdf)
wr.parm("snippet").set(f"""
float L = {L};
float zn = {zn};
float D0 = {D0};
float tb = {math.tan(BETA)};
float h = volumesample(1, "surface", @P);
vector gr = volumegradient(1, "surface", @P);
// (only inside the distance's band is it a distance: past it the gradient is nothing, and nothing is sourced)
if (length(gr) < 0.5 || h >= {BAND} * 0.98) {{
    f@density = 0; f@temperature = 0;
    v@v = set(0, 0, {SPEED} * L) * (@Frame < 1.5);
    return;
}}
vector n = normalize(gr);
// the shock: D0 off the faces at the nose, opening downstream
float D = D0 + max(0.0, @P.z - zn) * tb;
// the layer between it and the hull, thickest just inside the shock
float layer = smooth(0.0, 0.25 * D, h) * (1.0 - smooth(0.75 * D, D, h)) * (h > 0.0);
// hottest where the faces meet the air square on (the nose is to -z, so a leading face's normal is -z)
float lead = max(0.0, -n.z);
// the edges where the flow leaves the hull: the flanks, side on to the air, a little way off them
float edge = (1.0 - smooth(0.0, 0.35, abs(n.z))) * (1.0 - smooth(0.0, 0.03 * L, h)) * (h > 0.0) * (@P.z > zn + 0.05 * L);
// broken up, so what comes off them is streaks and not a sheet
float tear = smooth(0.45, 0.75, noise(@P / L * set(9.0, 9.0, 2.0) + {args.seed}));
f@density = layer * (0.35 + 0.65 * lead) + 1.6 * edge * tear;
f@temperature = layer * (0.25 + 0.75 * pow(lead, 1.5)) + 1.2 * edge * tear;
// the air past the ship, the whole box on the first frame (it starts in the stream)
v@v = set(0, 0, {SPEED} * L) * (@Frame < 1.5) * (h > 0.0);
""")

solve = geo.createNode("pyrosolver", "solve")
solve.setInput(0, wr)
solve.setInput(1, xf)
solve.parm("divsize").set(args.voxel * L)
solve.parm("startframe").set(1)
solve.parm("enable_buoyancy").set(0)
solve.parm("srclimitframerange").set(0)
solve.parm("enable_wind").set(1)
for a, v in zip("xyz", (0, 0, 1)):
    solve.parm(f"wind_direction{a}").set(v)
solve.parm("wind_strength").set(SPEED * L)
solve.parm("enable_dissipation").set(1)
solve.parm("dissipation").set(0.08)
solve.parm("tempcooling").set(0.9)
solve.parm("enable_disturbance").set(1)
solve.parm("disturbance").set(0.35)
solve.parm("disturbance_refscale").set(0.04 * L)
solve.parm("disturbance_blocksize").set(0.02 * L)
solve.parm("disturbance_thresholdfield").set("density")
solve.parm("enable_turbulence").set(1)
solve.parm("turbulence").set(0.6)
solve.parm("turbulence_swirlsize").set(0.12 * L)
solve.parm("turbulence_levels").set(3)
solve.parm("turbulence_seed").set(args.seed)
solve.parm("turbulence_usecontrol").set(0)
if solve.parm("enable_shredding"):
    solve.parm("enable_shredding").set(1)
# the box it may grow to, no further: the wake ends at the box's end
solve.parm("clampsize").set(1)
solve.parm("maxsizex").set(2 * HALF_X * L)
solve.parm("maxsizey").set(2 * HALF_Y * L)
solve.parm("maxsizez").set((Z1 - Z0) * L)
if args.opencl:
    solve.parm("solver").set("gpu")
src = {1: ("density", "add", "scalar"), 2: ("temperature", "max", "scalar"), 3: ("v", "copy", "vector")}
solve.parm("numsources").set(len(src))
for i, (name, op, rank) in src.items():
    solve.parm(f"source_activate{i}").set(1)
    solve.parm(f"source_volume{i}").set(name)
    solve.parm(f"source_vfield{i}").set("vel" if name == "v" else name)
    solve.parm(f"source_rank{i}").set(rank)
    solve.parm(f"source_voperator{i}").set(op)
if args.hip:
    hou.hipFile.save(os.path.join(args.out, f"entry-burn-{args.ship}.hip"))


# ---------------------------------------------------------------- the output box
NZ = N * SEGMENTS  # voxels down the box
NY = N // SEGMENTS  # and up it
xs = ((np.arange(N) + 0.5) / N * 2 - 1) * HALF_X * L
ys = ((np.arange(NY) + 0.5) / NY * 2 - 1) * HALF_Y * L
zs = (Z0 + (np.arange(NZ) + 0.5) / NZ * (Z1 - Z0)) * L
Zg, Yg, Xg = np.meshgrid(zs, ys, xs, indexing="ij")
PTS = np.stack([Xg.ravel(), Yg.ravel(), Zg.ravel()], 1)


def sampler(prim):
    """Trilinear samples of a Houdini volume at world points (k, 3) -> (k,)."""
    res = prim.resolution()
    data = np.frombuffer(prim.allVoxelsAsString(), dtype=np.float32).reshape(res[2], res[1], res[0])
    b = prim.boundingBox()
    mn, mx = np.array(b.minvec()), np.array(b.maxvec())
    size = (mx - mn) / np.array(res, dtype=np.float64)

    def at(pts):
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

    return at


def fields_of(g):
    out = {}
    for p in g.prims():
        if p.type() == hou.primType.Volume:
            out[p.attribValue("name")] = p
    return out


say(f"solving {args.frames} frames at {args.voxel * L:.3f} m voxels, opencl={args.opencl}")
acc = {k: np.zeros(len(PTS), np.float64) for k in ("density", "temperature", "vel.x", "vel.y", "vel.z")}
taken = 0
for f in range(1, args.frames + 1):
    hou.setFrame(f)
    g = solve.geometry()
    if g is None:
        raise SystemExit(f"frame {f}: the solve failed: " + " ".join(e for n in solve.allSubChildren() for e in n.errors())[:600])
    if f % 8 == 0:
        bbg = g.boundingBox()
        say(f"frame {f}: box z {bbg.minvec()[2]:.1f} .. {bbg.maxvec()[2]:.1f} m")
    if f > args.frames - LOOP:
        fl = fields_of(g)
        for k in acc:
            if k in fl:
                acc[k] += sampler(fl[k])(PTS)
        taken += 1
say(f"mean over {taken} frames; fields {sorted(fields_of(solve.geometry()))}")
mean = {k: (v / max(taken, 1)).astype(np.float32).reshape(NZ, NY, N) for k, v in acc.items()}

# the shock's signed distance: the hull's distance less the stand-off at that depth (outside positive)
sdf_vol = geo.createNode("convertvdb", "sdf_volume")
sdf_vol.setInput(0, sdf)
sdf_vol.parm("conversion").set("volume")
hdist = sampler(fields_of(sdf_vol.geometry())["surface"])(PTS).reshape(NZ, NY, N)
# (outside the SDF's volume the sampler gives 0, and at its band's edge the distance stops growing: both are
# far from the hull, past any shock this side of the tail)
far = (hdist == 0) | (hdist >= BAND * 0.98)
hdist = np.where(far, BAND * 4, hdist)
# the shock runs on as a cone behind the hull, fading as it goes oblique; kept to half a length past the tail
tail = hb.maxvec()[2]
shock = hdist - (D0 + np.maximum(0.0, Zg - zn) * math.tan(BETA))
shock = np.where(Zg > tail + 0.5 * L, 1.0 * L, shock)  # (for the look below)


# ---------------------------------------------------------------- the cubes
def write_png(path, rgba):
    h, w, _ = rgba.shape
    raw = b"".join(b"\x00" + rgba[y].tobytes() for y in range(h))
    chunk = lambda tag, data: struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    with open(path, "wb") as fh:
        fh.write(b"\x89PNG\r\n\x1a\n")
        fh.write(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)))
        fh.write(chunk(b"IDAT", zlib.compress(raw, 6)))
        fh.write(chunk(b"IEND", b""))


def u8(a):
    return np.clip(np.rint(a), 0, 255).astype(np.uint8)


def to_cube(chans, n):
    """(z, y, x) arrays of the box (NZ = n * SEGMENTS, NY = n / SEGMENTS, n) -> an n-cube atlas, x fastest."""
    ny = n // SEGMENTS
    cube = np.zeros((n, n, n, 4), np.uint8)  # (cube z, cube y, x, c)
    for s in range(SEGMENTS):
        run = slice(s * n, (s + 1) * n)
        for c, a in enumerate(chans):
            # the box's z run is the cube's y; its y the cube's z, segment s's block of it
            cube[s * ny:(s + 1) * ny, :, :, c] = np.transpose(a[run], (1, 0, 2))
    cube[..., 3] = 255
    cols = 1 << math.ceil(math.log2(math.sqrt(n)))
    rows = math.ceil(n / cols)
    atlas = np.zeros((rows * n, cols * n, 4), np.uint8)
    for z in range(n):
        atlas[(z // cols) * n:(z // cols + 1) * n, (z % cols) * n:(z % cols + 1) * n] = cube[z]
    return atlas, cols, rows


def halve(a):
    z, y, x = (d // 2 for d in a.shape)
    return a[:2 * z, :2 * y, :2 * x].reshape(z, 2, y, 2, x, 2).mean(axis=(1, 3, 5))


def write_set(m, hd, n):
    dtop = float(m["density"].max())
    ttop = float(m["temperature"].max())
    vtop = float(max(np.abs(m[k]).max() for k in ("vel.x", "vel.y", "vel.z")))
    rng = HULL_RANGE * L
    field = [
        u8(np.sqrt(np.clip(m["density"] / max(dtop, 1e-9), 0, 1)) * 255),
        u8(np.clip(m["temperature"] / max(ttop, 1e-9), 0, 1) * 255),
        # the hull's own distance, not the shock's: the shock is that less the stand-off and the cone at
        # that depth (worked out where it's drawn, from the meta), and the march stops where it goes inside
        u8(128 + 127 * np.clip(hd / rng, -1, 1)),
    ]
    flow = [u8(128 + 127 * np.clip(m[k] / max(vtop, 1e-9), -1, 1)) for k in ("vel.x", "vel.y", "vel.z")]
    stem = os.path.join(args.out, f"entry-burn-{args.ship}-{n}")
    a, cols, rows = to_cube(field, n)
    write_png(f"{stem}-field.png", a)
    a, _, _ = to_cube(flow, n)
    write_png(f"{stem}-flow.png", a)
    meta = {
        "ship": args.ship, "size": n, "cols": cols, "rows": rows, "segments": SEGMENTS,
        "metres": L, "box": {"x": [-HALF_X * L, HALF_X * L], "y": [-HALF_Y * L, HALF_Y * L], "z": [Z0 * L, Z1 * L]},
        "hull": [hb.minvec()[2], hb.maxvec()[2]],  # its reach down the flow: entryBurnBox.js fits the box by it
        "nose": zn, "noseRadius": R_NOSE, "standOff": D0, "beta": BETA, "mach": MACH,
        "densityMax": dtop, "temperatureMax": ttop, "speedMax": vtop, "hullRange": rng, "tail": tail, "speed": SPEED * L,
        "frames": args.frames, "loop": LOOP, "voxel": args.voxel * L, "seed": args.seed, "model": args.model.replace("\\", "/"),
        "houdini": hou.applicationVersionString(), "solver": "Pyro Solver SOP (" + solve.parm("solver").evalAsString() + ")",
    }
    with open(f"{stem}.json", "w") as fh:
        json.dump(meta, fh, indent=1)
    say("wrote", os.path.basename(stem), {k: meta[k] for k in ("densityMax", "temperatureMax", "speedMax")})


write_set(mean, hdist, N)
m, s, n = mean, hdist, N
while n > 64:
    m = {k: halve(v) for k, v in m.items()}
    s, n = halve(s), n // 2
    write_set(m, s, n)

# a look for the notes: the hot gas seen from the side (x summed) and from above (y summed), the shock's sheet over it
glow = mean["density"] * mean["temperature"]
sheet = np.exp(-((shock / (0.01 * L)) ** 2))
say(f"gas in {np.mean(mean['density'] > 1e-3):.3f} of the box, hot {np.mean(mean['temperature'] > 1e-3):.3f}; the shock's sheet in {np.mean(sheet > 0.5):.4f}; hull inside {np.mean(hdist < 0):.4f}")


def view(a, axis):
    s = a.sum(axis=axis)
    return s / max(s.max(), 1e-9)


# red the hot gas, green the shock's sheet, blue the hull, each seen from the side (x summed) and from above (y summed)
rows = []
for axis in (2, 1):
    rows.append(np.stack([view(glow, axis), sheet.max(axis=axis), (hdist < 0).max(axis=axis).astype(np.float32)], -1))
    rows.append(np.zeros((NZ, 4, 3), np.float32))
look = np.concatenate(rows[:-1], axis=1).transpose(1, 0, 2)  # z across, the two views stacked
look = u8(np.sqrt(np.clip(look, 0, 1)) * 255)
write_png(os.path.join(args.out, f"look-{args.ship}.png"), np.concatenate([look, np.full(look.shape[:2] + (1,), 255, np.uint8)], -1))
say("done")
