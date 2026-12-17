"""The galaxy's gas as a flow on a grid, solved on the graphics card by Houdini's Copernicus (run by hython).

The particle gas (galaxy_sim.py) collapsed into strings a few pixels thick and gave a few dozen beads, not arms.
Here the gas is a 2D isothermal flow on an N x N grid in the frame that turns with the spiral (so the potential
stands still), solved by one Copernicus OpenCL node a chunk of steps:

  d Sigma / dt + div(Sigma v) = 0
  d (Sigma v) / dt + div(Sigma v v + c^2 Sigma I) = -Sigma grad(Phi - Omega_p^2 r^2 / 2) - 2 Sigma Omega_p z x v

Phi is the cored logarithmic halo (a flat rotation curve) plus the spiral's potential (galaxy_sim.Pattern), grown
in over `ramp`. Second order: slopes limited by the monotonised-central limiter on (Sigma, vx, vy), HLL fluxes,
and Heun's two stages as the node's kernel and write-back passes. No self-gravity: a resolved shock grows its
own feathers (the wiggle instability), as the manager's review asked. Outside the disc the gas is held to its
start, so the grid's edge sends nothing back.

Snapshots of Sigma and the velocity are read back every `snap` of time over the last `history`; the stars are
made from them afterwards (galaxy_flow_stars.py).

  hython scripts/houdini/space/galaxies/galaxy_flow.py --out C:/houdini-space/galaxies/flow/spiral-m2
    [--n 2048] [--arms 2] [--pitch 20] [--eps 0.025] [--corotation 0.8] [--t-end 8] [--snap 0.1] [--history 2.2]

Units: the disc's radius 1, the flat rotation speed 1 (220 km/s), a unit of time the radius crossed at it (51 Myr
for M51's 37,000 ly). Writes flow.npz (the snapshots, float16, and the last state float32), flow.json, a preview
of log Sigma, and the .hipnc that ran it.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import time

import numpy as np

KERNEL = r"""
#bind layer &state float4
#bind layer &stage float4

#define N {n}
#define EXT {extent:.8f}f
#define DX (2.0f * EXT / (float)N)
#define DT {dt:.10f}f
#define CS {sound:.8f}f
#define CS2 (CS * CS)
#define OMP {omega:.8f}f
#define RC {rc:.8f}f
#define MARMS {m:.1f}f
#define TANP {tanp:.8f}f
#define EPS {eps:.8f}f
#define RS {r_scale:.8f}f
#define ROUT {r_out:.8f}f
#define RAMP {ramp:.8f}f
#define SCALE {scale:.8f}f
#define RIN {inner:.8f}f
#define RGAS {outer:.8f}f
#define FLOOR {floor:.10f}f
#define DAMPR {damp_r:.8f}f
#define DAMPT {damp_t:.8f}f
#define PHASE {phase:.8f}f

static float2 cellpos(int2 ij) {{ return (convert_float2(ij) + 0.5f) * DX - EXT; }}
static float smooth01(float x) {{ x = clamp(x, 0.0f, 1.0f); return x * x * (3.0f - 2.0f * x); }}
static float sigma0(float r) {{
    return max(exp(-r / SCALE) * smooth01((r - RIN) / RIN) * smooth01((RGAS - r) / 0.12f), FLOOR);
}}
static float vcirc(float r) {{ return r / sqrt(r * r + RC * RC); }}
static float4 start(float2 p) {{
    float r = max(length(p), 1e-6f);
    float s = sigma0(r);
    // the gas's own pressure holds a little of it up: v_phi^2 = v_c^2 + c^2 r dln(Sigma)/dr
    float vphi = sqrt(max(vcirc(r) * vcirc(r) - CS2 * r / SCALE, 0.0f));
    float vrot = vphi - OMP * r;
    return (float4)(s, -s * vrot * p.y / r, s * vrot * p.x / r, 0.0f);
}}
static float2 pull(float2 p, float t) {{
    // grad(Phi_eff): the halo, the turning frame's outward throw, and the spiral grown in
    float r2 = dot(p, p);
    float r = sqrt(r2);
    float2 g = p / (r2 + RC * RC) - OMP * OMP * p;
    float grow = smooth01(t / RAMP);
    float rs = max(r, 1e-6f);
    float rise = clamp((r - RS) / (0.6f * RS), 0.0f, 1.0f);
    float fall = clamp((ROUT - r) / 0.15f, 0.0f, 1.0f);
    float srise = rise * rise * (3.0f - 2.0f * rise), sfall = fall * fall * (3.0f - 2.0f * fall);
    float drise = 6.0f * rise * (1.0f - rise) / (0.6f * RS), dfall = -6.0f * fall * (1.0f - fall) / 0.15f;
    float amp = -EPS * srise * sfall;
    float da_r = -EPS * (drise * sfall + srise * dfall) / rs;
    float a_r2 = amp / (rs * rs);
    float dpsi_r_r = r > 1e-3f ? MARMS / (TANP * rs * rs) : 0.0f;
    float psi = MARMS * (atan2(p.y, p.x) - PHASE) + MARMS * log(max(r, 1e-3f)) / TANP;
    float c = cos(psi), s = sin(psi);
    float radial = da_r * c - a_r2 * r2 * s * dpsi_r_r;
    float around = -a_r2 * s * MARMS;
    return g + grow * (float2)(radial * p.x - around * p.y, radial * p.y + around * p.x);
}}
static float3 prim(float4 u) {{ float s = max(u.x, FLOOR); return (float3)(s, u.y / s, u.z / s); }}
static float mc(float a, float b) {{
    if (a * b <= 0.0f) return 0.0f;
    float c = 0.5f * (a + b);
    return copysign(min(fabs(c), 2.0f * min(fabs(a), fabs(b))), c);
}}
static float3 slope(float3 l, float3 c, float3 r) {{
    return (float3)(mc(c.x - l.x, r.x - c.x), mc(c.y - l.y, r.y - c.y), mc(c.z - l.z, r.z - c.z));
}}
// HLL flux across a face normal to x, of left and right states (Sigma, v_normal, v_along)
static float3 hll(float3 L, float3 R) {{
    float3 FL = (float3)(L.x * L.y, L.x * L.y * L.y + CS2 * L.x, L.x * L.y * L.z);
    float3 FR = (float3)(R.x * R.y, R.x * R.y * R.y + CS2 * R.x, R.x * R.y * R.z);
    float sl = min(L.y, R.y) - CS, sr = max(L.y, R.y) + CS;
    if (sl >= 0.0f) return FL;
    if (sr <= 0.0f) return FR;
    float3 UL = (float3)(L.x, L.x * L.y, L.x * L.z), UR = (float3)(R.x, R.x * R.y, R.x * R.z);
    return (sr * FL - sl * FR + sl * sr * (UR - UL)) / (sr - sl);
}}
static float3 swapv(float3 q) {{ return (float3)(q.x, q.z, q.y); }}
static float3 rate(float3 c0, float3 xm2, float3 xm1, float3 xp1, float3 xp2, float3 ym2, float3 ym1, float3 yp1, float3 yp2, float2 p, float t) {{
    float3 sx0 = slope(xm1, c0, xp1), sxm = slope(xm2, xm1, c0), sxp = slope(c0, xp1, xp2);
    float3 Fm = hll(xm1 + 0.5f * sxm, c0 - 0.5f * sx0);
    float3 Fp = hll(c0 + 0.5f * sx0, xp1 - 0.5f * sxp);
    float3 sy0 = slope(ym1, c0, yp1), sym = slope(ym2, ym1, c0), syp = slope(c0, yp1, yp2);
    float3 Gm = swapv(hll(swapv(ym1 + 0.5f * sym), swapv(c0 - 0.5f * sy0)));
    float3 Gp = swapv(hll(swapv(c0 + 0.5f * sy0), swapv(yp1 - 0.5f * syp)));
    float2 g = pull(p, t);
    float3 src = (float3)(0.0f, c0.x * (-g.x + 2.0f * OMP * c0.z), c0.x * (-g.y - 2.0f * OMP * c0.y));
    return -(Fp - Fm + Gp - Gm) / DX + src;
}}
static int2 at(int2 ij, int dx, int dy) {{ return clamp(ij + (int2)(dx, dy), (int2)(0, 0), (int2)(N - 1, N - 1)); }}
static float4 settle(float4 u, float2 p) {{
    // outside the disc the gas is held to its start, so the grid's edge sends nothing back
    float r = length(p);
    float w = smooth01((r - DAMPR) / 0.08f) * min(DT / DAMPT, 1.0f);
    float4 u0 = start(p);
    u = u + w * (u0 - u);
    u.x = max(u.x, FLOOR);
    return u;
}}

@KERNEL
{{
    float2 p = cellpos(@ixy);
    float4 u = @state;
    float t = u.w;
    float3 c0 = prim(u);
    float3 d = rate(c0,
        prim(@state.bufferIndex(at(@ixy, -2, 0))), prim(@state.bufferIndex(at(@ixy, -1, 0))),
        prim(@state.bufferIndex(at(@ixy, 1, 0))), prim(@state.bufferIndex(at(@ixy, 2, 0))),
        prim(@state.bufferIndex(at(@ixy, 0, -2))), prim(@state.bufferIndex(at(@ixy, 0, -1))),
        prim(@state.bufferIndex(at(@ixy, 0, 1))), prim(@state.bufferIndex(at(@ixy, 0, 2))), p, t);
    float4 u1 = (float4)(u.x + DT * d.x, u.y + DT * d.y, u.z + DT * d.z, t + DT);
    u1.x = max(u1.x, FLOOR);
    @stage.set(u1);
}}

@WRITEBACK
{{
    float2 p = cellpos(@ixy);
    float4 u = @state;
    float4 u1 = @stage;
    float3 c1 = prim(u1);
    float3 d = rate(c1,
        prim(@stage.bufferIndex(at(@ixy, -2, 0))), prim(@stage.bufferIndex(at(@ixy, -1, 0))),
        prim(@stage.bufferIndex(at(@ixy, 1, 0))), prim(@stage.bufferIndex(at(@ixy, 2, 0))),
        prim(@stage.bufferIndex(at(@ixy, 0, -2))), prim(@stage.bufferIndex(at(@ixy, 0, -1))),
        prim(@stage.bufferIndex(at(@ixy, 0, 1))), prim(@stage.bufferIndex(at(@ixy, 0, 2))), p, u1.w);
    float4 n = (float4)(0.5f * (u.x + u1.x + DT * d.x), 0.5f * (u.y + u1.y + DT * d.y), 0.5f * (u.z + u1.z + DT * d.z), u.w + DT);
    float tn = n.w;
    n = settle(n, p);
    n.w = tn;
    @state.set(n);
}}
"""

START_BODY = """
@KERNEL
{
    float4 u = start(cellpos(@ixy));
    @state.set(u);
    @stage.set(u);
}
"""


def kernel_source(cfg):
    return KERNEL.format(**cfg)


def start_source(cfg):
    # the start kernel shares the solver's bindings and helpers: everything of its source before its kernels
    return kernel_source(cfg).split("@KERNEL")[0] + START_BODY


def config(a):
    n = a.n
    extent = 1.1
    dx = 2 * extent / n
    # the fastest signal on the disc's grid: the turning frame's speed at the damped corner, and sound
    fastest = a.omega_frame * extent * math.sqrt(2) + 1.0 + a.sound
    return {
        "n": n, "extent": extent, "dt": a.cfl * dx / fastest, "sound": a.sound, "omega": a.omega_frame, "rc": 0.06,
        "m": a.arms, "tanp": math.tan(math.radians(a.pitch)), "eps": a.eps, "r_scale": a.r_scale, "r_out": 0.95,
        "ramp": a.ramp, "scale": a.scale, "inner": 0.04, "outer": 1.0, "floor": 1e-5, "damp_r": 1.0, "damp_t": 0.2,
        "phase": 0.0,
    }


def solve(a):
    import hou  # only under hython

    cfg = config(a)
    os.makedirs(a.out, exist_ok=True)
    hou.hipFile.clear(suppress_save_prompt=True)
    net = hou.node("/obj").createNode("copnet", "flow")
    net.parm("setres").set(1)
    net.parm("res1").set(a.n)
    net.parm("res2").set(a.n)
    net.parm("setprecision").set(1)
    net.parm("precision").set("b32")

    def opencl(name, code, iterations, upstream, outputs=(0, 1)):
        """A chunk of steps: inputs `state` and `stage` from the upstream node's outputs `outputs`."""
        k = net.createNode("opencl", name)
        k.parm("kernelcode").set(code)
        k.parm("inputs").set(2)
        k.parm("outputs").set(2)
        for i, layer in ((1, "state"), (2, "stage")):
            k.parm(f"input{i}_name").set(layer)
            k.parm(f"input{i}_type").set("float4")
            k.parm(f"output{i}_name").set(layer)
            k.parm(f"output{i}_type").set("float4")
            k.setInput(i - 1, upstream, outputs[i - 1])
        k.parm("options_iterations").set(iterations)
        k.parm("usewritebackkernel").set(1 if "@WRITEBACK" in code else 0)
        return k

    blank = net.createNode("constant", "blank")
    blank.parm("signature").set("f4")
    first = opencl("start", start_source(cfg), 1, blank, outputs=(0, 0))

    code = kernel_source(cfg)
    dt = cfg["dt"]
    t_hist = max(a.t_end - a.history, 0.0)
    warm = int(round(t_hist / dt))
    per = max(1, int(round(a.snap / dt)))
    count = int(round((a.t_end - t_hist) / (per * dt)))
    snaps_s, snaps_v, times = [], [], []
    t0 = time.time()
    node = opencl("warm", code, max(warm, 1), first)
    log = open(os.path.join(a.out, "flow.log"), "a", encoding="utf-8")

    def read(k):
        k.cook(force=False)
        if k.errors():
            raise RuntimeError(f"{k.path()}: {k.errors()}")
        buf = np.frombuffer(k.layer().allBufferElements(), np.float32).reshape(a.n, a.n, 4)
        return buf

    buf = read(node)
    log.write(f"warm {warm} steps of {dt:.3e} to t {buf[0, 0, 3]:.3f} in {time.time() - t0:.1f} s\n")
    log.flush()
    for i in range(count):
        node = opencl(f"snap{i:02d}", code, per, node)
        buf = read(node)
        s = np.maximum(buf[..., 0], cfg["floor"])
        snaps_s.append(s.astype(np.float16))
        snaps_v.append(np.stack([buf[..., 1] / s, buf[..., 2] / s]).astype(np.float16))
        times.append(float(buf[0, 0, 3]))
        log.write(f"snap {i} t {times[-1]:.3f} at {time.time() - t0:.1f} s; Sigma {float(s.min()):.2e} to {float(s.max()):.2e}\n")
        log.flush()
    net.layoutChildren()
    hou.hipFile.save(os.path.join(a.out, "flow.hipnc").replace("\\", "/"))
    last = buf
    np.savez_compressed(os.path.join(a.out, "flow.npz"), sigma=np.stack(snaps_s), velocity=np.stack(snaps_v),
                        times=np.array(times), last=last)
    meta = {"config": cfg, "steps": warm + per * count, "snapshots": len(times), "times": times,
            "seconds": round(time.time() - t0, 1), "frame": "turning with the pattern at omega",
            "units": "radius 1, flat rotation speed 1, time the radius crossed at it"}
    json.dump(meta, open(os.path.join(a.out, "flow.json"), "w"), indent=1)
    preview(last[..., 0], os.path.join(a.out, "sigma.png"))
    return meta


def preview(sigma, path, size=1024):
    from PIL import Image

    v = np.log10(np.maximum(sigma, 1e-6))
    lo, hi = np.percentile(v, 2), np.percentile(v, 99.9)
    img = np.clip((v - lo) / max(hi - lo, 1e-6), 0, 1)
    im = Image.fromarray((img[::-1] * 255).astype(np.uint8))
    im.save(path.replace(".png", "-full.png"))
    im.resize((size, size), Image.LANCZOS).save(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--n", type=int, default=2048)
    ap.add_argument("--arms", type=int, default=2)
    ap.add_argument("--pitch", type=float, default=20.0)
    ap.add_argument("--eps", type=float, default=0.025, help="the spiral potential's depth, v0^2: a force ratio m eps / tan(pitch) of 0.14")
    ap.add_argument("--corotation", type=float, default=0.8, help="corotation radius: the pattern speed is 1 / it")
    ap.add_argument("--r-scale", type=float, default=0.15)
    ap.add_argument("--sound", type=float, default=0.035)
    ap.add_argument("--scale", type=float, default=0.45, help="the gas disc's scale length")
    ap.add_argument("--ramp", type=float, default=1.5)
    ap.add_argument("--t-end", type=float, default=8.0, help="two to three turns of the middle disc after the arms grow")
    ap.add_argument("--snap", type=float, default=0.1, help="5 Myr for a 37,000 ly disc")
    ap.add_argument("--history", type=float, default=2.2, help="the last 110 Myr")
    ap.add_argument("--cfl", type=float, default=0.4)
    a = ap.parse_args()
    a.omega_frame = 1.0 / a.corotation
    print(json.dumps(solve(a))[:400])


if __name__ == "__main__":
    main()
