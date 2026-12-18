"""Rick's portal's swirl, solved in Houdini and baked for the site.

A solve of a sheet of glowing goo going down a plughole, across the portal's
face (x, y in lip radii: the lip at 1), in a Houdini SOP Solver. The goo is fed
at the lip in three lumps that ride round it, so it winds into the show's three
arms; it is carried round a drain (a swirl that turns faster the nearer the
eye, drawn in along a spiral of the face's own pitch: 3.5 turns of angle for
each e-fold inward) and leaves at the eye, down the throat. Eddies (the curl of
a warped noise in four octaves at no whole ratio) fold the arms down to a few voxels, and the turning
shears every fold into a thread. Each step carries the goo back along the flow
to second order and samples it cubically, so the folds stay sharp. The goo's
heat is fed with it and cools as it goes in: fresh at the lip, it glows.
Everything that drives the solve comes round with the loop, so once the goo
from before the loop has drained, the solve repeats itself.
The solve is read back frame by frame, into a flipbook
whose ends meet (its last BLEND frames faded into its first), each frame:

  swirl-<n>.png   R relief: the sheet's height, sqrt of its thickness, eased
                  G thickness: density / densityMax
                  B glow: temperature / temperatureMax
                  A 255 (a browser premultiplies nothing)
  flow-<n>.png    R, G the goo's velocity in the face's plane, 0.5 + v / (2 vMax),
                  in face units a frame: what the shader blends two frames along
                  B the curl's magnitude / its max (the folds' own shine), A 255

as an atlas of COLS x ROWS frames of n x n (n and each half of it down to 128:
Low draws the same swirl from a smaller one), and swirl.json with the scales.

  hython scripts/houdini/ships/portal_swirl.py --out <dir> [--n 512] [--voxel 0.0035]
      [--spin 96] [--loop 64] [--seed 3] [--hip]

scripts/ships/portal-pack.mjs makes the WebPs the site streams.
Houdini Education: non-commercial, as the site is.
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

HALF = 1.32  # the face's square, in lip radii: the lip's lumps and what it throws stand out past 1
PITCH = 3.5  # the spiral's turns of angle for each e-fold inward (rickPortal.js's wind: -3.5 log d)
BLEND = 16  # frames solved past the loop, faded into its start

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--n", type=int, default=512)
ap.add_argument("--voxel", type=float, default=0.0035)
ap.add_argument("--spin", type=int, default=96, help="frames solved before the loop: the arms wound in")
ap.add_argument("--loop", type=int, default=64)
ap.add_argument("--seed", type=int, default=3)
ap.add_argument("--door", type=float, default=9.0, help="the door, in metres across, whose goo this is: its texel and its folds' size in metres are written for it")
ap.add_argument("--hip", action="store_true")
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
t0 = time.time()


def say(*a):
    print(f"[{time.time() - t0:7.1f}s]", *a, flush=True)


FPS = hou.fps()
LOOP_S = args.loop / FPS
# the lip's lumps go round a third of a turn (or a whole number of thirds) in one loop, so they meet
WL = (2 * math.pi / 3) * max(1, round(1.15 * LOOP_S / (2 * math.pi / 3))) / LOOP_S
obj = hou.node("/obj")
geo = obj.createNode("geo", "portal")


def volume(name):
    v = geo.createNode("volume", f"src_{name}")
    v.parm("name").set(name)
    v.parm("rank").set("scalar")
    v.parmTuple("size").set((2 * HALF, 2 * HALF, args.voxel))
    v.parm("uniformsamples").set("size")
    v.parm("divsize").set(args.voxel)
    return v


merge = geo.createNode("merge", "fields")
for i, name in enumerate(("density", "heat", "dh", "hh", "vx", "vy")):
    merge.setInput(i, volume(name))

# the drain's flow at a place and moment: the swirl, the drawing in, and the eddies
FLOW = f"""
float vt(float r) {{
    float core = 0.11;
    return 1.15 * r * pow((1.0 + core * core) / (r * r + core * core), 0.62) * (1.0 - smooth(1.0, 1.25, r) * 0.85);
}}
float vr(float r) {{
    return -vt(r) / {PITCH} * smooth(0.02, 0.12, r) * (1.0 - smooth(1.0, 1.2, r));
}}
float n4(float x; float y; float a; float c; float s) {{
    vector4 q = set(x, y, cos(a) * c + s, sin(a) * c - s);
    return noise(q) - 0.5;
}}
// the eddies: the curl of a noise that comes round with the loop. Four octaves at no whole ratio to each other,
// each turned its own way and the finer ones warped by the coarser, their strength wandering over the face, so
// the shear never lines them up into a row of like teeth along an arm (the after2 frames: a comb)
vector2 turn(vector2 p; float t) {{
    return set(p.x * cos(t) - p.y * sin(t), p.x * sin(t) + p.y * cos(t));
}}
float psi(vector2 p; float a) {{
    float r = length(p);
    vector2 w = set(n4(p.x * 2.3, p.y * 2.3, a, 0.5, {args.seed} * 11.0), n4(p.x * 2.3 + 5.2, p.y * 2.3 - 1.7, a, 0.5, {args.seed} * 13.0)) * 0.22;
    vector2 q = p + w;
    float patch = 0.55 + 0.9 * (n4(p.x * 1.7, p.y * 1.7, a, 0.4, {args.seed} * 17.0) + 0.5);
    vector2 q1 = turn(q, 0.7);
    vector2 q2 = turn(q, 2.1);
    vector2 q3 = turn(q, 4.0);
    float s = n4(p.x * 4.1, p.y * 4.1, a, 0.8, {args.seed}) * 0.034
            + n4(q1.x * 8.7, q1.y * 8.7, a, 1.3, {args.seed} * 2.0) * 0.016 * patch
            + n4(q2.x * 17.9, q2.y * 17.9, a, 1.9, {args.seed} * 3.0) * 0.0068 * patch
            + n4(q3.x * 37.3, q3.y * 37.3, a, 2.6, {args.seed} * 4.0) * 0.0027 * (1.6 - patch * 0.6);
    return s * smooth(0.04, 0.22, r) * (1.0 - smooth(1.05, 1.28, r));
}}
vector2 vel(vector2 p; float a) {{
    float r = max(length(p), 1e-5);
    vector2 er = p / r;
    vector2 et = set(-er.y, er.x);
    float e = 0.003;
    float dx = (psi(p + set(e, 0.0), a) - psi(p - set(e, 0.0), a)) / (2.0 * e);
    float dy = (psi(p + set(0.0, e), a) - psi(p - set(0.0, e), a)) / (2.0 * e);
    return er * vr(r) + et * vt(r) + set(dy, -dx);
}}
// where what is here came from, a step ago (and went to, a step on), to second order
vector2 trace(vector2 p; float a; float dt) {{
    return p + dt * vel(p + 0.5 * dt * vel(p, a), a);
}}
float dt = @TimeInc;
float a = 2.0 * PI * @Time / {LOOP_S};
vector2 p = set(@P.x, @P.y);
"""
# MacCormack: carried back (dh), carried forward again and compared with where it
# started, half the difference put back, held inside what it was carried from (so
# it neither rings nor goes negative): far less smearing than carrying back alone
CARRY = FLOW + """
vector2 q = trace(p, a, -dt);
vector qp = set(q.x, q.y, @P.z);
f@dh = volumecubicsample(0, "density", qp);
f@hh = volumecubicsample(0, "heat", qp);
vector2 v = vel(p, a);
f@vx = v.x;
f@vy = v.y;
"""
CORRECT = FLOW + f"""
vector2 q = trace(p, a, -dt);
vector2 f = trace(p, a, dt);
vector fp = set(f.x, f.y, @P.z);
vector at = volumepostoindex(0, "density", set(q.x, q.y, @P.z));
float lo = 1e9, hi = -1e9, hlo = 1e9, hhi = -1e9;
for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {{
    vector ix = set(rint(at.x) + i, rint(at.y) + j, 0);
    float s = volumeindex(0, "density", ix);
    float t = volumeindex(0, "heat", ix);
    lo = min(lo, s); hi = max(hi, s); hlo = min(hlo, t); hhi = max(hhi, t);
}}
float d = clamp(f@dh + 0.5 * (f@density - volumecubicsample(0, "dh", fp)), lo, hi);
float h = clamp(f@hh + 0.5 * (f@heat - volumecubicsample(0, "hh", fp)), hlo, hhi);
float r = length(p);
float th = atan2(p.y, p.x);
// fed in a ragged band just inside the lip, in three lumps riding round it, torn into strands
float arms = 0.5 + 0.5 * cos(3.0 * (th - {WL} * @Time) + 3.0 * n4(cos(th) * 2.0, sin(th) * 2.0, a, 0.7, {args.seed}));
float band = smooth(0.8, 0.9, r) * (1.0 - smooth(0.98, 1.05, r));
// (torn into strands by a warped noise at no whole ratio, how many wandering round the lip: no regular row)
vector2 gw = p + set(n4(p.x * 3.1, p.y * 3.1, a, 0.6, {args.seed} * 19.0), n4(p.x * 3.1 - 4.4, p.y * 3.1 + 2.9, a, 0.6, {args.seed} * 23.0)) * 0.12;
float grain = 0.5 + n4(gw.x * 7.3, gw.y * 7.3, a, 1.1, {args.seed} * 5.0) + 0.65 * n4(gw.x * 19.7, gw.y * 19.7, a, 1.7, {args.seed} * 7.0)
            + 0.3 * n4(gw.x * 43.0, gw.y * 41.0, a, 2.3, {args.seed} * 29.0);
float torn = 0.22 + 0.2 * (n4(cos(th) * 1.3, sin(th) * 1.3, a, 0.5, {args.seed} * 31.0) + 0.5);
float feed = band * (0.08 + 0.92 * pow(arms, 3.0)) * max(grain - torn, 0.0) * 9.0 * dt;
// down the throat at the eye; thinned past the lip; the heat it brought cools as it goes in
float keep = exp(-dt * (2.2 * (1.0 - smooth(0.03, 0.14, r)) + 1.2 * smooth(1.06, 1.25, r)));
f@density = (max(d, 0.0) + feed) * keep;
f@heat = (max(h, 0.0) * exp(-dt * 0.5) + feed) * keep;
"""

solve = geo.createNode("solver", "solve")
solve.setInput(0, merge)
for nm, val in (("startframe", 1), ("substep", 1)):
    if solve.parm(nm) is None:
        raise SystemExit(f"the solver has no {nm}: {[p.name() for p in solve.parms()][:60]}")
    solve.parm(nm).set(val)
prev = next(n for n in solve.allSubChildren() if n.name() == "Prev_Frame")
carry = prev.parent().createNode("volumewrangle", "carry")
carry.setInput(0, prev)
carry.parm("snippet").set(CARRY)
step = prev.parent().createNode("volumewrangle", "correct")
step.setInput(0, carry)
step.parm("snippet").set(CORRECT)
out_ = prev.parent().node("OUT")
if out_ is not None:
    out_.setInput(0, step)
    out_.setDisplayFlag(True)
else:
    step.setDisplayFlag(True)
tovol = solve

if args.hip:
    hou.hipFile.save(os.path.join(args.out, "portal_swirl.hip"))

N = args.n
xs = (np.arange(N) + 0.5) / N * 2 * HALF - HALF
GX, GY = np.meshgrid(xs, -xs)  # image rows top-down: y up on the face


def sampler(prim):
    res = prim.resolution()
    data = np.frombuffer(prim.allVoxelsAsString(), dtype=np.float32).reshape(res[2], res[1], res[0])
    bb = prim.boundingBox()
    mn, mx = np.array(bb.minvec()), np.array(bb.maxvec())
    size = (mx - mn) / np.array(res, dtype=np.float64)
    k = min(res[2] - 1, max(0, int(((0.0 - mn[2]) / size[2]))))
    plane = data[k]

    def at(x, y):
        fx = (x - mn[0]) / size[0] - 0.5
        fy = (y - mn[1]) / size[1] - 0.5
        i0 = np.floor(fx).astype(np.int64)
        j0 = np.floor(fy).astype(np.int64)
        wx, wy = fx - i0, fy - j0
        out = np.zeros(x.shape, np.float32)
        for dj in (0, 1):
            for di in (0, 1):
                i = i0 + di
                j = j0 + dj
                inside = (i >= 0) & (i < res[0]) & (j >= 0) & (j < res[1])
                w = (wx if di else 1 - wx) * (wy if dj else 1 - wy)
                out += np.where(inside, w * plane[np.clip(j, 0, res[1] - 1), np.clip(i, 0, res[0] - 1)], 0)
        return out

    return at


def read_frame():
    g = tovol.geometry()
    if g is None:
        raise SystemExit("the solve failed: " + " ".join(e for n in solve.allSubChildren() for e in n.errors())[:600])
    by = {}
    for p in g.prims():
        if p.type() == hou.primType.Volume:
            nm = p.attribValue("name")
            by.setdefault(nm, []).append(p)
    if not all(k in by for k in ("density", "heat", "vx", "vy")):
        raise SystemExit(f"the solve's fields: {sorted(by)}; errors: {step.errors()}")
    out = {k: sampler(by[k][0])(GX, GY) for k in ("density", "heat", "vx", "vy")}
    # the goo's own heat (what it carries over how much of it there is): fresh, it glows
    out["temperature"] = np.clip(out.pop("heat") / np.maximum(out["density"], 1e-4), 0, 1) * np.clip(out["density"] * 40, 0, 1)
    return out


total = args.spin + args.loop + BLEND
say(f"solving {total} frames at {args.voxel} ({round(2 * HALF / args.voxel)} voxels across)")
frames = []
for f in range(1, total + 1):
    hou.setFrame(f)
    if f == 3:
        g = tovol.geometry()
        dens = [p for p in g.prims() if p.type() == hou.primType.Volume and p.attribValue("name") == "density"]
        top = max(np.frombuffer(dens[0].allVoxelsAsString(), dtype=np.float32)) if dens else None
        if not top:
            raise SystemExit(f"nothing solved by frame 3 (density top {top}): step {step.errors()} {step.warnings()}; solver {solve.errors()} {solve.warnings()}; inside {[(n.path(), n.isDisplayFlagSet()) for n in prev.parent().children()]}")
    if f > args.spin:
        frames.append(read_frame())
    elif f % 8 == 0:
        tovol.geometry()  # (cook up to here)
    if f % 8 == 0 or f == total:
        say(f"frame {f}")

# the loop: its first BLEND frames are the frames past its end faded into them
L = args.loop
loop = []
for i in range(L):
    if i < BLEND:
        w = (i + 0.5) / BLEND
        w = w * w * (3 - 2 * w)
        loop.append({k: frames[L + i][k] * (1 - w) + frames[i][k] * w for k in frames[i]})
    else:
        loop.append(frames[i])

D = np.stack([f["density"] for f in loop])
T = np.stack([f["temperature"] for f in loop])
VX = np.stack([f["vx"] for f in loop])
VY = np.stack([f["vy"] for f in loop])
dtop = float(np.percentile(D, 99.7))
ttop = float(max(np.percentile(T, 99.7), 1e-6))
fps = hou.fps()
# the velocity in face pixels-per-frame is the shader's business: here, face units a frame
VXf, VYf = VX / fps, VY / fps
vtop = float(max(np.percentile(np.hypot(VXf, VYf), 99.9), 1e-6))
cell = 2 * HALF / N
curl = np.abs(np.gradient(VY, cell, axis=2) - (-np.gradient(VX, cell, axis=1)))
ctop = float(max(np.percentile(curl, 99.5), 1e-6))
RR = np.hypot(GX, GY)
for rr in (0.2, 0.4, 0.6, 0.8, 0.95, 1.1):
    ring = (np.abs(RR - rr) < 0.03)
    ux, uy = GX[ring] / RR[ring], GY[ring] / RR[ring]
    vr_ = (VX[:, ring] * ux + VY[:, ring] * uy).mean()
    vt_ = (-VX[:, ring] * uy + VY[:, ring] * ux).mean()
    say(f"r {rr}: solved vr {vr_:+.3f} vt {vt_:+.3f} (per second), density {D[:, ring].mean():.4f}")
say(f"density top {dtop:.4f}, temperature top {ttop:.4f}, flow top {vtop:.5f} face units a frame, curl top {ctop:.2f}")


def u8(a):
    return np.clip(np.rint(a * 255), 0, 255).astype(np.uint8)


def write_png(path, rgba):
    h, w, _ = rgba.shape
    raw = b"".join(b"\x00" + rgba[y].tobytes() for y in range(h))
    chunk = lambda tag, data: struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    with open(path, "wb") as fh:
        fh.write(b"\x89PNG\r\n\x1a\n")
        fh.write(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)))
        fh.write(chunk(b"IDAT", zlib.compress(raw, 6)))
        fh.write(chunk(b"IEND", b""))


def halve(a):
    k, h, w = a.shape
    return a[:, : h // 2 * 2, : w // 2 * 2].reshape(k, h // 2, 2, w // 2, 2).mean(axis=(2, 4))


COLS = 1 << math.ceil(math.log2(math.sqrt(L)))
ROWS = math.ceil(L / COLS)


def atlas(ch, n):
    out = np.zeros((ROWS * n, COLS * n, 4), np.uint8)
    for i in range(L):
        c, r = i % COLS, i // COLS
        for k, a in enumerate(ch):
            out[r * n:(r + 1) * n, c * n:(c + 1) * n, k] = a[i]
        out[r * n:(r + 1) * n, c * n:(c + 1) * n, 3] = 255
    return out


def write_set(d, t, vx, vy, cu, n):
    thick = np.clip(d / dtop, 0, 1)
    relief = np.sqrt(thick)
    write_png(os.path.join(args.out, f"swirl-{n}.png"), atlas([u8(relief), u8(thick), u8(np.clip(t / ttop, 0, 1))], n))
    write_png(os.path.join(args.out, f"flow-{n}.png"), atlas([u8(0.5 + vx / (2 * vtop)), u8(0.5 + vy / (2 * vtop)), u8(np.clip(cu / ctop, 0, 1))], n))
    say(f"wrote swirl-{n}.png and flow-{n}.png ({COLS * n} x {ROWS * n})")


# a look for the notes: the loop's first and middle frames, the goo green by its thickness, its glow paler
for k in (0, L // 2):
    th_ = np.clip(D[k] / dtop, 0, 1)
    gl_ = np.clip(T[k] / ttop, 0, 1) * th_
    look = np.stack([0.25 * th_ + 0.6 * gl_, 0.85 * th_ + 0.15 * gl_, 0.1 * th_ + 0.35 * gl_], -1)
    write_png(os.path.join(args.out, f"look-{k}.png"), np.concatenate([u8(np.clip(look, 0, 1)), np.full((N, N, 1), 255, np.uint8)], -1))

d, t, vx, vy, cu, n = D, T, VXf, VYf, curl, N
while True:
    write_set(d, t, vx, vy, cu, n)
    if n <= 128:
        break
    d, t, vx, vy, cu, n = halve(d), halve(t), halve(vx), halve(vy), halve(cu), n // 2

meta = {
    "half": HALF, "frames": L, "cols": COLS, "rows": ROWS, "fps": fps, "blend": BLEND,
    "flowTop": vtop, "densityTop": dtop, "temperatureTop": ttop, "curlTop": ctop, "pitch": PITCH,
    "sizes": [N >> k for k in range(int(math.log2(N // 128)) + 1)],
    "voxel": args.voxel, "spin": args.spin, "seed": args.seed,
    "houdini": hou.applicationVersionString(), "solver": "SOP Solver: MacCormack advection, second-order traces, cubic samples", "loopSeconds": LOOP_S, "lipTurn": WL,
    "doorMetres": args.door, "texelMetres": 2 * HALF * (args.door / 2) / args.n, "sheetMetres": 0.35,
    "licence": "Houdini Education: non-commercial",
}

with open(os.path.join(args.out, "swirl.json"), "w") as fh:
    json.dump(meta, fh, indent=1)
say("done", meta)
