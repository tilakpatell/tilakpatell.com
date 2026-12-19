"""The hyperspace tunnel's walls, simulated in Houdini and baked for the site.

A Pyro solve of a tube of gas swirling about its axis: every source field is
a function of the angle round it and of the depth down it with a period of
PERIOD, the gas rings turning at different rates at different radii (the
shear rolls them into billows), a drift down the tube that varies round it
(so a billow is drawn out about twice as long as it is wide, as the films'
are), with Pyro's disturbance and turbulence breaking them to the finest
voxel. No buoyancy: in hyperspace there is no up.

The solve is then read in the tunnel's own coordinates, the cube the site
streams: x round the tube (0..1 a whole turn), y down it, z out from the axis
(RHO). Down the tube is longer than the cube is deep, so the cube holds it in
SEGMENTS: segment k of the depth is the k-th block of z (RHO_N voxels out from
the axis each). Its ends are made to meet (the depth's last BLEND of the
solve is faded into its first), so the walls come on for ever.

Each voxel stores, as the site's slice atlases do (src/lib/three/sliceAtlas.js):
  R  sqrt(density / densityMax)
  G  sqrt(light / lightMax): the light reaching it from the tunnel's heart,
     through the gas between it and the axis (single scattering, baked)
  B  the gas's temperature, 0..1: the shader's hue (ultramarine, azure, the
     odd lavender wisp)
  A  255

  hython scripts/houdini/ships/hyperspace_bake.py --out <dir> [--n 256]
      [--frames 72] [--voxel 0.02] [--opencl] [--seed 7] [--hip]

Writes <dir>/tunnel-<n>.png and tunnel-<n>.json (its scales), for n and each
half of it down to 128 (scripts/ships/hyperspace-pack.mjs makes the lossless
WebPs the site streams), walls-unrolled.png for the notes and, with --vdb,
<dir>/tunnel.vdb (the solve's last frame in world space, for the Karma twin:
hyperspace_twin.py).
"""

import argparse
import json
import math
import os
import struct
import sys
import time
import zlib

import numpy as np

import hou

PERIOD = 24.0  # the walls' period down the tube, in tube radii
METRES = 100.0  # a tube radius in metres: the ships at their own sizes in it (tunnelStage.js's BLUE_SIZE)
BLEND = 2.0  # how much more is solved, to fade its end into its start
R_IN, R_OUT = 0.5, 1.2  # the shell the cube holds, in tube radii
SEGMENTS = 4  # depth blocks stacked out along the cube's z

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--n", type=int, default=256)
ap.add_argument("--frames", type=int, default=72)
ap.add_argument("--voxel", type=float, default=0.02)
ap.add_argument("--opencl", action="store_true", help="solve on the GPU (the gpu solver, OpenCL)")
ap.add_argument("--seed", type=int, default=7)
ap.add_argument("--hip", action="store_true")
ap.add_argument("--vdb", action="store_true")
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
N = args.n
RHO_N = N // SEGMENTS
LENGTH = PERIOD + BLEND
t0 = time.time()


def say(*a):
    print(f"[{time.time() - t0:7.1f}s]", *a, flush=True)


# ---------------------------------------------------------------- the solve
obj = hou.node("/obj")
geo = obj.createNode("geo", "tunnel")
half = R_OUT + 0.08


def volume(name, rank="scalar"):
    v = geo.createNode("volume", f"src_{name}")
    v.parm("name").set(name)
    v.parm("rank").set(rank)
    v.parmTuple("size").set((2 * half, 2 * half, LENGTH))
    v.parmTuple("t").set((0, 0, LENGTH / 2))
    v.parm("uniformsamples").set("size")
    v.parm("divsize").set(args.voxel * 2)  # sources need not be as fine as the solve
    return v


dens, temp, vel = volume("density"), volume("temperature"), volume("v", "vector")
merge = geo.createNode("merge", "sources")
for i, v in enumerate((dens, temp, vel)):
    merge.setInput(i, v)

# Every field periodic round (theta) and down (z, PERIOD); `pn` is periodic
# noise on that torus, so the solve starts from walls whose ends already meet.
wr = geo.createNode("volumewrangle", "shape")
wr.setInput(0, merge)
wr.parm("snippet").set(f"""
float P = {PERIOD};
float seed = {args.seed};
float rho = length(set(@P.x, @P.y));
float th = atan2(@P.y, @P.x);
vector2 ring = set(cos(th), sin(th));
float zp = @P.z / P * 2 * PI;
// a 4D torus: round the tube and down its period
function float pn(vector2 ring; float zp; float k; float rad; float s) {{
    vector4 q = set(ring.x * k, ring.y * k, cos(zp) * rad, sin(zp) * rad);
    return noise(q + s);
}}
// the shell: thickest at 0.95 radii, ragged in and out with the gas's billows
float lump = pn(ring, zp, 2.4, 7.0, seed) * 0.6 + pn(ring, zp, 6.0, 19.0, seed + 3.1) * 0.4;
float inner = 0.62 + 0.18 * lump;
float shell = smooth(inner, inner + 0.12, rho) * (1 - smooth(1.02, 1.16, rho));
// big masses with dark gaps between them (the films' walls are lit billows over black)
float body = smooth(0.48, 0.66, pn(ring, zp, 2.6, 9.0, seed + 7.7) * 0.75 + pn(ring, zp, 7.0, 26.0, seed + 2.2) * 0.25);
// sourced on the first frame only: the solve shapes what it was given
f@density = shell * body * (@Frame < 1.5);
// temperature: the hue the shader paints (the odd wisp lavender, hotter)
f@temperature = shell * smooth(0.45, 0.85, pn(ring, zp, 1.8, 5.0, seed + 13.0)) * (@Frame < 1.5);
// the swirl: the rings turn faster inside than out (shear rolls them into billows),
// with a slow wobble round and down so no two rings are the same
float omega = 0.32 * (1.0 + 0.9 * (1.0 - smooth(0.6, 1.1, rho))) * (1.0 + 0.35 * (pn(ring, zp, 1.2, 3.0, seed + 21.0) - 0.5));
vector tang = set(-sin(th), cos(th), 0) * omega * rho;
// a drift down the tube that varies round it: draws a billow out along it
float drift = 4.6 * (pn(ring, zp, 2.6, 3.0, seed + 31.0) - 0.5);
// and a little in and out, so the walls breathe
vector radial = set(cos(th), sin(th), 0) * 0.5 * (pn(ring, zp, 3.0, 9.0, seed + 41.0) - 0.5);
v@v = tang + set(0, 0, drift) + radial;
""")

# H22 Pyro silently drops 3 scalar Volumes (v.x, v.y, v.z) from a vector Volume SOP:
# convert sources to VDB and merge v.{x,y,z} into one vector VDB named `v`.
tovdb_src = geo.createNode("convertvdb", "src_to_vdb")
tovdb_src.setInput(0, wr)
tovdb_src.parm("conversion").set("vdb")
vmerge = geo.createNode("vdbvectormerge", "src_vec_merge")
vmerge.setInput(0, tovdb_src)

solve = geo.createNode("pyrosolver", "solve")
solve.setInput(0, vmerge)
solve.parm("divsize").set(args.voxel)
solve.parm("startframe").set(1)
solve.parm("enable_buoyancy").set(0)
solve.parm("srclimitframerange").set(0)
solve.parm("enable_dissipation").set(1)
solve.parm("dissipation").set(0.01)
solve.parm("enable_disturbance").set(1)
solve.parm("disturbance").set(0.20)
solve.parm("disturbance_refscale").set(0.3)
solve.parm("disturbance_blocksize").set(0.05)
solve.parm("disturbance_thresholdfield").set("density")
solve.parm("enable_turbulence").set(1)
solve.parm("turbulence").set(0.42)
solve.parm("turbulence_swirlsize").set(0.35)
solve.parm("turbulence_levels").set(3)
solve.parm("turbulence_seed").set(args.seed)
solve.parm("turbulence_usecontrol").set(0)
if args.opencl:
    solve.parm("solver").set("gpu")  # the sparse solver runs on the CPU only
# sources: density and temperature once, the swirl's velocity copied in every frame (the shear is driven)
src = {1: ("density", "add", "scalar"), 2: ("temperature", "max", "scalar"), 3: ("v", "copy", "vector")}
solve.parm("numsources").set(len(src))
for i, (name, op, rank) in src.items():
    solve.parm(f"source_activate{i}").set(1)
    solve.parm(f"source_volume{i}").set(name)
    solve.parm(f"source_vfield{i}").set("vel" if name == "v" else name)
    solve.parm(f"source_rank{i}").set(rank)
    solve.parm(f"source_voperator{i}").set(op)

if args.hip:
    hou.hipFile.save(os.path.join(args.out, "hyperspace.hip"))

say(f"solving {args.frames} frames at {args.voxel} voxels, opencl={args.opencl}")
for f in range(1, args.frames + 1):
    hou.setFrame(f)
    g = solve.geometry()
    if g is None:
        raise SystemExit(f"frame {f}: the solve failed: " + " ".join(e for n in solve.allSubChildren() for e in n.errors())[:600])
    if f % 8 == 0 or f == args.frames:
        say(f"frame {f}: {len(g.prims())} prims")

g = solve.geometry()
fields = {p.attribValue("name"): p for p in g.prims() if p.type() == hou.primType.Volume or p.type() == hou.primType.VDB}
say("fields:", sorted(fields))
if any(p.type() == hou.primType.VDB for p in fields.values()):
    tovol = geo.createNode("convertvdb", "to_volume")
    tovol.setInput(0, solve)
    tovol.parm("conversion").set("volume")
    g_vol = tovol.geometry()
    fields = {p.attribValue("name"): p for p in g_vol.prims() if p.type() == hou.primType.Volume}
if args.vdb:
    keep = geo.createNode("blast", "keep")
    keep.setInput(0, solve)
    keep.parm("group").set("@name=density @name=temperature")
    keep.parm("negate").set(1)
    # (a .vdb holds VDB primitives only: Pyro's fields are Houdini volumes)
    tovdb = geo.createNode("convertvdb", "to_vdb")
    tovdb.setInput(0, keep)
    tovdb.parm("conversion").set("vdb")
    rop = geo.createNode("rop_geometry", "write")
    rop.setInput(0, tovdb)
    rop.parm("sopoutput").set(os.path.join(args.out, "tunnel.vdb").replace("\\", "/"))
    rop.parm("trange").set(0)
    rop.render()
    say("wrote tunnel.vdb")


# ---------------------------------------------------------------- the cube
def sampler(prim):
    """Trilinear samples of a solve field at world points (k, 3) -> (k,)."""
    if prim.type() == hou.primType.VDB:
        # VDB primitives answer one point at a time; read them into a dense array once
        raise SystemExit("the solve came back as VDB: convert to volumes first")
    res = prim.resolution()
    data = np.frombuffer(prim.allVoxelsAsString(), dtype=np.float32).reshape(res[2], res[1], res[0])
    lo = np.array(prim.vertex(0).point().position()) if False else None
    bb = prim.boundingBox()
    mn, mx = np.array(bb.minvec()), np.array(bb.maxvec())
    size = (mx - mn) / np.array(res, dtype=np.float64)

    def at(pts):
        # voxel centres sit at mn + (i + 0.5) * size
        f = (pts - mn) / size - 0.5
        i0 = np.floor(f).astype(np.int64)
        w = f - i0
        out = np.zeros(len(pts), np.float32)
        for dz in (0, 1):
            for dy in (0, 1):
                for dx in (0, 1):
                    ix = np.clip(i0[:, 0] + dx, 0, res[0] - 1)
                    iy = np.clip(i0[:, 1] + dy, 0, res[1] - 1)
                    iz = np.clip(i0[:, 2] + dz, 0, res[2] - 1)
                    ww = (w[:, 0] if dx else 1 - w[:, 0]) * (w[:, 1] if dy else 1 - w[:, 1]) * (w[:, 2] if dz else 1 - w[:, 2])
                    inside = (i0[:, 0] + dx >= 0) & (i0[:, 0] + dx < res[0]) & (i0[:, 1] + dy >= 0) & (i0[:, 1] + dy < res[1]) & (i0[:, 2] + dz >= 0) & (i0[:, 2] + dz < res[2])
                    out += np.where(inside, ww * data[iz, iy, ix], 0).astype(np.float32)
        return out

    return at


dens_at, temp_at = sampler(fields["density"]), sampler(fields["temperature"])
Z_N = N * SEGMENTS  # voxels down the whole period
th = (np.arange(N) + 0.5) / N * 2 * math.pi
zs = (np.arange(Z_N) + 0.5) / Z_N * PERIOD
rhos = R_IN + (np.arange(RHO_N) + 0.5) / RHO_N * (R_OUT - R_IN)


def tube(at):
    """(rho, z, theta) samples of a field over the whole period, ends faded into each other."""
    out = np.zeros((RHO_N, Z_N, N), np.float32)
    T = np.cos(th)[None, :], np.sin(th)[None, :]
    for k, rho in enumerate(rhos):
        x = np.broadcast_to(rho * T[0], (Z_N, N))
        y = np.broadcast_to(rho * T[1], (Z_N, N))
        z = np.broadcast_to(zs[:, None], (Z_N, N))
        a = at(np.stack([x.ravel(), y.ravel(), z.ravel()], 1)).reshape(Z_N, N)
        # g(z) = f(z) past BLEND; before it, f(z + PERIOD) faded into f(z): g(0) = f(PERIOD)
        zb = z + PERIOD
        b = at(np.stack([x.ravel(), y.ravel(), zb.ravel()], 1)).reshape(Z_N, N)
        w = np.clip(zs / BLEND, 0, 1)[:, None]
        w = w * w * (3 - 2 * w)
        out[k] = b * (1 - w) + a * w
    return out


say("reading the solve in the tunnel's coordinates")
D = tube(dens_at)
T = tube(temp_at)

# light from the tunnel's heart: the axis is lit, light goes out through the gas
# (transmittance inward along rho, single scattering), plus a little from the walls
# opposite (the sky of the tunnel, a soft ambient through the whole of it)
dr = (R_OUT - R_IN) / RHO_N
tau = np.cumsum(D, axis=0) * dr - 0.5 * D * dr
# Calibrate KAPPA so inner cloud crests genuinely shadow outer folds (KAPPA * tau ~ 0.5..2.5 across the shell)
tau_ref = float(np.quantile(tau[-1], 0.85))
KAPPA = round(2.0 / max(tau_ref, 1e-4), 3)
tau_opt = KAPPA * tau
light = D * (np.exp(-tau_opt) + 0.12)
dq, lq = float(np.quantile(D, 0.999)), float(np.quantile(light, 0.999))
say(
    f"density max {D.max():.3f} q999 {dq:.3f} mean {D.mean():.4f}; "
    f"light max {light.max():.3f} q999 {lq:.3f} mean {light.mean():.4f}; "
    f"KAPPA {KAPPA:.2f}, tau_opt[-1] q50/75/90/99 = "
    + "/".join(f"{q:.2f}" for q in np.quantile(tau_opt[-1], [0.5, 0.75, 0.9, 0.99]))
)
# Radial profile of density (D) vs lit gas (light) from inner wall to outer wall
step = max(1, RHO_N // 8)
for k in range(0, RHO_N, step):
    dk, lk = float(D[k].mean()), float(light[k].mean())
    say(f"  rho[{k:2d}]={rhos[k]:.2f}: mean D={dk:.4f}, mean light={lk:.4f}, ratio={lk / max(dk, 1e-6):.3f}")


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


def halve(a):
    """(rho, z, theta) box-filtered to half on every axis, in linear values."""
    r, z, t = (d // 2 for d in a.shape)
    return a[:2 * r, :2 * z, :2 * t].reshape(r, 2, z, 2, t, 2).mean(axis=(1, 3, 5))


def write_cube(D, light, T, n):
    """One cube of n: the atlas PNG and its scales (tunnel-<n>.png, tunnel-<n>.json)."""
    rho_n = n // SEGMENTS
    assert D.shape == (rho_n, n * SEGMENTS, n), D.shape
    dtop = float(np.quantile(D, 0.999)) or 1.0
    ltop = float(np.quantile(light, 0.999)) or 1.0
    tnorm = T / max(float(T.max()), 1e-6)
    # (rho, z, theta) -> the cube: x = theta, y = z within a segment, z = segment * rho_n + rho
    cube = np.zeros((n, n, n, 4), np.uint8)  # (z, y, x, c)
    for s in range(SEGMENTS):
        zsl = slice(s * n, (s + 1) * n)
        block = slice(s * rho_n, (s + 1) * rho_n)
        cube[block, :, :, 0] = enc(D[:, zsl], dtop)
        cube[block, :, :, 1] = enc(light[:, zsl], ltop)
        cube[block, :, :, 2] = np.clip(np.rint(tnorm[:, zsl] * 255), 0, 255).astype(np.uint8)
    cube[..., 3] = 255
    cols = 1 << math.ceil(math.log2(math.sqrt(n)))
    rows = math.ceil(n / cols)
    atlas = np.zeros((rows * n, cols * n, 4), np.uint8)
    for z in range(n):
        c, r = z % cols, z // cols
        atlas[r * n:(r + 1) * n, c * n:(c + 1) * n] = cube[z]
    write_png(os.path.join(args.out, f"tunnel-{n}.png"), atlas)
    meta = {
        "size": n, "cols": cols, "rows": rows, "segments": SEGMENTS, "period": PERIOD, "metres": {"unit": METRES, "note": "one tube radius is METRES m (src/components/hyperspace3d/tunnelStage.js's BLUE_SIZE)"},
        "rhoIn": R_IN, "rhoOut": R_OUT, "densityMax": dtop, "lightMax": ltop, "kappa": KAPPA,
        "frames": args.frames, "voxel": args.voxel, "seed": args.seed,
        "houdini": hou.applicationVersionString(), "solver": "Pyro Solver SOP (" + solve.parm("solver").evalAsString() + ")",
    }
    with open(os.path.join(args.out, f"tunnel-{n}.json"), "w") as f:
        json.dump(meta, f, indent=1)
    say("wrote", f"tunnel-{n}.png", f"mean R={cube[..., 0].mean() / 255:.3f} G={cube[..., 1].mean() / 255:.3f}", meta)
    return dtop


# the asked cube, and each half of it down to 128 (Low and Mid draw the same walls from a smaller cube)
dtop = write_cube(D, light, T, N)
n, d, l, t = N, D, light, T
while n > 128:
    n, d, l, t = n // 2, halve(d), halve(l), halve(t)
    write_cube(d, l, t, n)
# an unrolled look at the walls, for the notes: a middle radius, the whole period
flat = np.concatenate([enc(D[RHO_N // 2, s * N:(s + 1) * N], dtop) for s in range(SEGMENTS)], axis=0)
write_png(os.path.join(args.out, "walls-unrolled.png"), np.stack([flat, flat, flat, np.full(flat.shape, 255, np.uint8)], -1))
