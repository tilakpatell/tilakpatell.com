"""GOD-TIER Photorealistic Rick & Morty Portal Vortex & Tunnel — Houdini 22 MacCormack Fluid Solver (v3).

Grounded in official Rick & Morty show art direction + ArtStation Houdini FLIP/VOP VFX breakdowns:
  - Wildly organic, heaving, scalloped liquid silhouette (NO circular disc!) with splashing lobes.
  - Boiling cellular dark-emerald bubble pockets + sharp high-contrast marbled acid-yellow/toxic-lime
    fluid veins advected together inside Houdini 22's 2nd-order cubic MacCormack SOP Solver.
  - True rich radioactive Rick & Morty color contrast (ZERO pale/milky mint washout!):
      pigment 0.00 -> #032208 (deep dark void-emerald bubble cavities / abyssal pockets)
      pigment 0.30 -> #127A1E (saturated radioactive emerald body)
      pigment 0.58 -> #52EA14 (electric toxic chartreuse swirl)
      pigment 0.82 -> #CCFF18 (blazing acid yellow-green marbled veins)
      pigment 1.00 -> #F8FFAA (razor-sharp core eye & popping bubble glints)

Channel packing (all PNGs A=255):
  swirl-{n}.png:
    R = 3D liquid relief height (glossy fluid waves, bubble dimples, bulging rim meniscus)
    G = crisp organic liquid mask / optical thickness (scalloped splashing rim + blobs, 0 outside)
    B = high-contrast marbled pigment / boiling heat (0=dark emerald pocket, 0.5=lime, 0.85=acid yellow, 1=hot glint)
  flow-{n}.png:
    R, G = 0.5 + vel / (2 * vtop) in face units/frame (optical-flow temporal frame blending)
    B    = boiling Voronoi bubble highlight + curl specular glint mask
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

HALF = 1.42   # generous headroom for wild scalloped splashing rim & detaching blobs!
PITCH = 3.15  # bold iconic Rick & Morty spiral pitch
BLEND = 16    # seamless loop crossfade

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--n", type=int, default=512)
ap.add_argument("--voxel", type=float, default=0.0038)
ap.add_argument("--tunnel-voxel", type=float, default=0.0044)
ap.add_argument("--spin", type=int, default=80)
ap.add_argument("--tunnel-spin", type=int, default=56)
ap.add_argument("--loop", type=int, default=64)
ap.add_argument("--seed", type=int, default=13)
ap.add_argument("--hip", action="store_true")
ap.add_argument("--tunnel-only", action="store_true")
args = ap.parse_args()

os.makedirs(args.out, exist_ok=True)
t0 = time.time()


def say(*a):
    print(f"[{time.time() - t0:7.1f}s]", *a, flush=True)


def u8(a):
    return np.clip(np.rint(a * 255.0), 0, 255).astype(np.uint8)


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
    return a[:, : (h // 2) * 2, : (w // 2) * 2].reshape(k, h // 2, 2, w // 2, 2).mean(axis=(2, 4))


def make_atlas(channels, n, cols, rows, count):
    out = np.zeros((rows * n, cols * n, 4), np.uint8)
    for i in range(count):
        c, r = i % cols, i // cols
        for ch_idx, arr in enumerate(channels):
            out[r * n : (r + 1) * n, c * n : (c + 1) * n, ch_idx] = arr[i]
        out[r * n : (r + 1) * n, c * n : (c + 1) * n, 3] = 255
    return out


def make_sampler(prim):
    res = prim.resolution()
    data = np.frombuffer(prim.allVoxelsAsString(), dtype=np.float32).reshape(res[2], res[1], res[0])
    bb = prim.boundingBox()
    mn, mx = np.array(bb.minvec()), np.array(bb.maxvec())
    size = (mx - mn) / np.array(res, dtype=np.float64)
    k = min(res[2] - 1, max(0, int((0.0 - mn[2]) / size[2])))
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
                w = (wx if di else 1.0 - wx) * (wy if dj else 1.0 - wy)
                out += np.where(inside, w * plane[np.clip(j, 0, res[1] - 1), np.clip(i, 0, res[0] - 1)], 0.0)
        return out

    return at


def rm_source_preview_rgb(mask, pigment, glint):
    """Authentic Rick & Morty rich radioactive color grading (ZERO milky washout!)."""
    # Deep saturated stops directly from show art direction
    stops_x = np.array([0.00, 0.22, 0.48, 0.72, 0.90, 1.00], dtype=np.float32)
    stops_c = np.array([
        [0.012, 0.140, 0.030],  # #032408 void emerald bubble pocket
        [0.055, 0.440, 0.085],  # #0E7016 deep portal arm
        [0.240, 0.840, 0.080],  # #3DD614 electric toxic green
        [0.540, 0.980, 0.100],  # #8AFA1A neon toxic chartreuse
        [0.860, 1.000, 0.220],  # #DBFF38 acid yellow-green vein
        [0.980, 1.000, 0.740],  # #FAFFBD hot core / bubble glint
    ], dtype=np.float32)
    p = np.clip(pigment + 0.16 * glint, 0.0, 1.0)
    rgb = np.zeros((*p.shape, 3), dtype=np.float32)
    for ch in range(3):
        rgb[..., ch] = np.interp(p, stops_x, stops_c[:, ch])
    # Multiply by organic liquid mask (crisp wet silhouette over black!)
    rgb *= np.clip(mask * 1.15, 0.0, 1.0)[..., None]
    return u8(rgb)


FPS = hou.fps()
LOOP_S = args.loop / FPS
L = args.loop
COLS = 1 << math.ceil(math.log2(math.sqrt(L)))
ROWS = math.ceil(L / COLS)
N = args.n


# ==============================================================================
# PART 1: PORTAL FACE — BUBBLING MARBLED LIQUID + WILD SCALLOPED RIM
# ==============================================================================
def solve_face():
    say("=== PART 1: Houdini 22 Rick & Morty Bubbling Marbled Portal Vortex (v3) ===")
    hou.hipFile.clear(suppress_save_prompt=True)
    wl = (2.0 * math.pi / 3.0) * max(1, round(1.25 * LOOP_S / (2.0 * math.pi / 3.0))) / LOOP_S

    obj = hou.node("/obj")
    geo = obj.createNode("geo", "portal_face_v3")

    def vol(name):
        v = geo.createNode("volume", f"src_{name}")
        v.parm("name").set(name)
        v.parm("rank").set("scalar")
        v.parmTuple("size").set((2.0 * HALF, 2.0 * HALF, args.voxel))
        v.parm("uniformsamples").set("size")
        v.parm("divsize").set(args.voxel)
        return v

    merge = geo.createNode("merge", "fields")
    for i, nm in enumerate(("density", "pigment", "bubble", "dh", "ph", "bh", "vx", "vy")):
        merge.setInput(i, vol(nm))

    flow_vex = f"""
float n4(float x; float y; float a; float c; float s) {{
    vector4 q = set(x, y, cos(a) * c + s, sin(a) * c - s);
    return noise(q) - 0.5;
}}
// Smooth cellular Voronoi distance in 2D + periodic loop time (creates authentic Rick & Morty bubbles/spots!)
float cellBubbles(vector2 p; float a; float freq; float seed) {{
    vector2 q = p * freq;
    vector2 ip = floor(q);
    vector2 fp = frac(q);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int j = -1; j <= 1; j++) {{
        for (int i = -1; i <= 1; i++) {{
            vector2 g = set(i, j);
            vector2 id = ip + g;
            float h1 = frac(sin(dot(id, set(127.1, 311.7)) + seed * 17.3) * 43758.5453);
            float h2 = frac(sin(dot(id, set(269.5, 183.3)) + seed * 31.7) * 43758.5453);
            float ph = h1 * 6.2831853 + a;
            vector2 o = set(0.5 + 0.38 * cos(ph + h2 * 3.1), 0.5 + 0.38 * sin(ph * 1.0 + h1 * 4.7));
            float dist = length(g + o - fp);
            if (dist < d1) {{ d2 = d1; d1 = dist; }}
            else if (dist < d2) {{ d2 = dist; }}
        }}
    }}
    return d1; // 0 at bubble center, ~0.7 at cell wall!
}}
// Wildly organic wobbling scalloped Rick & Morty portal rim radius (NOT a circle!)
float rimRadius(float th; float a) {{
    float c1 = cos(th), s1 = sin(th);
    float lobe = 0.135 * n4(c1 * 1.8, s1 * 1.8, a, 0.70, {args.seed} * 3.1)
               + 0.105 * n4(c1 * 3.9, s1 * 3.9, a, 1.10, {args.seed} * 7.3)
               + 0.065 * n4(c1 * 7.5, s1 * 7.5, a, 1.60, {args.seed} * 13.7);
    // Big slow undulating splash scallops (6 + 9 harmonic blobs)
    float scallop = 0.065 * sin(5.0 * th - a * 1.0 + 1.2) + 0.045 * cos(8.0 * th + a * 2.0 - 0.7);
    return 0.96 + lobe + scallop;
}}
float vt(float r) {{
    float core = 0.095;
    return 1.28 * r * pow((1.0 + core * core) / (r * r + core * core), 0.64) * (1.0 - smooth(1.05, 1.36, r) * 0.75);
}}
float vr(float r) {{
    float drain = -vt(r) / {PITCH} * smooth(0.018, 0.11, r) * (1.0 - smooth(0.95, 1.18, r));
    return drain;
}}
vector2 turn(vector2 p; float t) {{
    return set(p.x * cos(t) - p.y * sin(t), p.x * sin(t) + p.y * cos(t));
}}
float psi(vector2 p; float a) {{
    float r = length(p);
    vector2 w = set(
        n4(p.x * 2.5, p.y * 2.5, a, 0.6, {args.seed} * 11.0),
        n4(p.x * 2.5 + 4.9, p.y * 2.5 - 2.1, a, 0.6, {args.seed} * 13.0)
    ) * 0.25;
    vector2 q = p + w;
    vector2 q1 = turn(q, 0.8);
    vector2 q2 = turn(q, 2.2);
    float s = n4(p.x * 3.9, p.y * 3.9, a, 0.85, {args.seed}) * 0.044
            + n4(q1.x * 8.4, q1.y * 8.4, a, 1.35, {args.seed} * 2.0) * 0.022
            + n4(q2.x * 17.5, q2.y * 17.5, a, 1.95, {args.seed} * 3.0) * 0.0095;
    return s * smooth(0.03, 0.18, r) * (1.0 - smooth(1.15, 1.40, r));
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
vector2 trace(vector2 p; float a; float dt) {{
    return p + dt * vel(p + 0.5 * dt * vel(p, a), a);
}}
float dt = @TimeInc;
float a = 2.0 * PI * @Time / {LOOP_S};
vector2 p = set(@P.x, @P.y);
"""

    carry_vex = flow_vex + """
vector2 q = trace(p, a, -dt);
vector qp = set(q.x, q.y, @P.z);
f@dh = volumecubicsample(0, "density", qp);
f@ph = volumecubicsample(0, "pigment", qp);
f@bh = volumecubicsample(0, "bubble", qp);
vector2 v = vel(p, a);
f@vx = v.x;
f@vy = v.y;
"""

    correct_vex = flow_vex + f"""
vector2 q = trace(p, a, -dt);
vector2 f = trace(p, a, dt);
vector fp = set(f.x, f.y, @P.z);
vector at = volumepostoindex(0, "density", set(q.x, q.y, @P.z));
float dlo = 1e9, dhi = -1e9, plo = 1e9, phi = -1e9, blo = 1e9, bhi = -1e9;
for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {{
    vector ix = set(rint(at.x) + i, rint(at.y) + j, 0);
    float s = volumeindex(0, "density", ix);
    float t = volumeindex(0, "pigment", ix);
    float b = volumeindex(0, "bubble", ix);
    dlo = min(dlo, s); dhi = max(dhi, s);
    plo = min(plo, t); phi = max(phi, t);
    blo = min(blo, b); bhi = max(bhi, b);
}}
float d = clamp(f@dh + 0.5 * (f@density - volumecubicsample(0, "dh", fp)), dlo, dhi);
float pig = clamp(f@ph + 0.5 * (f@pigment - volumecubicsample(0, "ph", fp)), plo, phi);
float bub = clamp(f@bh + 0.5 * (f@bubble - volumecubicsample(0, "bh", fp)), blo, bhi);

float r = length(p);
float th = atan2(p.y, p.x);
float rRim = rimRadius(th, a);
float dNorm = r / max(rRim, 0.25);

// 1. Crisp viscous liquid body inside the wild scalloped rim (plus detached splash blobs!)
float inBody = 1.0 - smooth(0.95, 1.03, dNorm);
// Detached organic fluid splash blobs orbiting right outside the scalloped rim (dNorm in 1.04..1.30)!
float blobCell = cellBubbles(turn(p, -0.35 * a), a, 4.6, {args.seed} + 5.0);
float splashZone = smooth(0.98, 1.07, dNorm) * (1.0 - smooth(1.18, 1.32, dNorm));
float splashBlob = (1.0 - smooth(0.14, 0.23, blobCell)) * splashZone;
float targetDens = clamp(max(inBody, splashBlob), 0.0, 1.0);

// Advect density gently while anchoring to the moving scalloped splashing silhouette!
float blendD = clamp(dt * 9.0, 0.0, 1.0);
f@density = lerp(max(d, 0.0), targetDens, blendD);

// 2. High-contrast Rick & Morty marbled swirl veins + boiling Voronoi dark-green pockets!
// Source marbled yellow-lime ribbons fed around the outer band (dNorm in 0.72..1.02)
float wind = -3.15 * log(max(dNorm, 0.04) + 0.06);
float ph3 = 3.0 * (th - {wl} * @Time) + 2.4 * n4(cos(th) * 2.0, sin(th) * 2.0, a, 0.75, {args.seed});
float ribbon = pow(0.5 + 0.5 * cos(ph3), 2.4);

// Multi-scale boiling Voronoi cellular pockets (dark emerald cavities surrounded by bright chartreuse walls!)
vector2 rotP = turn(p, wind * 0.45 - {wl} * @Time * 0.55);
float cBig = cellBubbles(rotP, a, 4.2, {args.seed} + 1.0);
float cMed = cellBubbles(rotP + set(1.7, -2.3), a, 8.6, {args.seed} + 2.0);
float cFine = cellBubbles(rotP - set(3.1, 1.4), a, 16.5, {args.seed} + 3.0);

// Dark bubble spots: strong dark emerald cavities where cBig or cMed is small!
float darkSpot = (1.0 - smooth(0.16, 0.34, cBig)) * 0.85 + (1.0 - smooth(0.14, 0.28, cMed)) * 0.55;
// Bright cellular foam ridges between bubbles + bright popping micro-bubble cores!
float foamWall = smooth(0.36, 0.62, cBig) * 0.65 + smooth(0.34, 0.58, cMed) * 0.35;
float brightPop = (1.0 - smooth(0.06, 0.14, cFine)) * smooth(0.25, 0.75, cBig);

// Inject marbled acid-yellow pigment at the outer band and gently maintain boiling cellular contrast across the vortex!
float band = smooth(0.74, 0.90, dNorm) * (1.0 - smooth(0.98, 1.08, dNorm));
float pigSrc = clamp(ribbon * 0.82 + foamWall * 0.42 - darkSpot * 0.68, 0.0, 1.0);
float feedRate = band * 8.0 * dt + 1.35 * dt; // strong advection + continuous boiling contrast!
float pigNext = lerp(clamp(pig, 0.0, 1.0), pigSrc, clamp(feedRate, 0.0, 0.65));
// Deep dark void right at the swirling eye + bright splash blobs
pigNext *= smooth(0.025, 0.11, dNorm);
pigNext = max(pigNext, splashBlob * 0.78);
f@pigment = clamp(pigNext, 0.0, 1.0) * smooth(0.02, 0.15, f@density);

// Boiling bubble height / glint channel
float bubSrc = clamp(brightPop * 0.95 + foamWall * 0.35 + splashBlob * 0.65 - darkSpot * 0.45, 0.0, 1.0);
f@bubble = lerp(clamp(bub, 0.0, 1.0), bubSrc, clamp(dt * 4.5, 0.0, 0.55)) * smooth(0.02, 0.15, f@density);
"""

    solve = geo.createNode("solver", "solve_v3")
    solve.setInput(0, merge)
    solve.parm("startframe").set(1)
    solve.parm("substep").set(1)
    prev = next(n for n in solve.allSubChildren() if n.name() == "Prev_Frame")
    carry = prev.parent().createNode("volumewrangle", "carry")
    carry.setInput(0, prev)
    carry.parm("snippet").set(carry_vex)
    step = prev.parent().createNode("volumewrangle", "correct")
    step.setInput(0, carry)
    step.parm("snippet").set(correct_vex)
    out_node = prev.parent().node("OUT")
    if out_node is not None:
        out_node.setInput(0, step)
        out_node.setDisplayFlag(True)
    else:
        step.setDisplayFlag(True)

    if args.hip:
        hou.hipFile.save(os.path.join(args.out, "portal_face_v3.hip"))

    xs = (np.arange(N) + 0.5) / N * 2.0 * HALF - HALF
    gx, gy = np.meshgrid(xs, -xs)

    def read_frame():
        g = solve.geometry()
        by = {}
        for p in g.prims():
            if p.type() == hou.primType.Volume:
                by.setdefault(p.attribValue("name"), []).append(p)
        return {k: make_sampler(by[k][0])(gx, gy) for k in ("density", "pigment", "bubble", "vx", "vy")}

    total = args.spin + L + BLEND
    say(f"Solving v3 face: {total} frames @ voxel={args.voxel} ({round(2*HALF/args.voxel)} vox across)")
    frames = []
    for f in range(1, total + 1):
        hou.setFrame(f)
        if f > args.spin:
            frames.append(read_frame())
        elif f % 8 == 0:
            solve.geometry()
        if f % 16 == 0 or f == total:
            say(f"v3 face frame {f}/{total}")

    loop = []
    for i in range(L):
        if i < BLEND:
            w = (i + 0.5) / BLEND
            w = w * w * (3.0 - 2.0 * w)
            loop.append({k: frames[L + i][k] * (1.0 - w) + frames[i][k] * w for k in frames[i]})
        else:
            loop.append(frames[i])

    D = np.clip(np.stack([f["density"] for f in loop]), 0.0, 1.0)
    P = np.clip(np.stack([f["pigment"] for f in loop]), 0.0, 1.0)
    B = np.clip(np.stack([f["bubble"] for f in loop]), 0.0, 1.0)
    VX = np.stack([f["vx"] for f in loop])
    VY = np.stack([f["vy"] for f in loop])
    # Stretch pigment histogram cleanly so dark emerald voids (~0.05) AND acid yellow crests (~0.95) pop!
    p_lo = float(np.percentile(P[D > 0.25], 6.0))
    p_hi = float(np.percentile(P[D > 0.25], 98.5))
    P_norm = np.clip((P - p_lo) / max(p_hi - p_lo, 1e-4), 0.0, 1.0) * np.clip(D * 2.0, 0.0, 1.0)
    b_hi = float(max(np.percentile(B[D > 0.2], 99.0), 1e-4))
    B_norm = np.clip(B / b_hi, 0.0, 1.0) * np.clip(D * 2.0, 0.0, 1.0)

    vxf, vyf = VX / FPS, VY / FPS
    vtop = float(max(np.percentile(np.hypot(vxf, vyf), 99.85), 1e-6))
    cell = 2.0 * HALF / N
    curl = np.abs(np.gradient(VY, cell, axis=2) - (-np.gradient(VX, cell, axis=1)))
    ctop = float(max(np.percentile(curl, 99.4), 1e-6))
    glint = np.clip(B_norm * 0.72 + np.clip(curl / ctop, 0, 1) * 0.35, 0.0, 1.0)
    # 3D glossy liquid relief: bulging on bright marbled swirls + depressed in dark bubble cavities + rounded wet meniscus rim!
    relief = np.clip(np.power(D, 0.45) * (0.38 + 0.45 * P_norm + 0.22 * B_norm), 0.0, 1.0)
    say(f"v3 face stats: p_range=[{p_lo:.3f},{p_hi:.3f}] vtop={vtop:.5f} ctop={ctop:.2f}")

    # Save rich authentic Rick & Morty look-dev preview & 4x4 contact sheet!
    sheet = np.zeros((4 * 256, 4 * 256, 4), np.uint8)
    for idx in range(16):
        fi = (idx * L) // 16
        rgb = rm_source_preview_rgb(D[fi], P_norm[fi], glint[fi])
        if fi in (0, L // 2):
            rgba_full = np.concatenate([rgb, np.full((N, N, 1), 255, np.uint8)], -1)
            write_png(os.path.join(args.out, f"face-v3-look-{fi:02d}.png"), rgba_full)
        tile = rgb.reshape(256, 2, 256, 2, 3).mean(axis=(1, 3)).astype(np.uint8)
        r0, c0 = (idx // 4) * 256, (idx % 4) * 256
        sheet[r0 : r0 + 256, c0 : c0 + 256, :3] = tile
        sheet[r0 : r0 + 256, c0 : c0 + 256, 3] = 255
    write_png(os.path.join(args.out, "face-v3-sheet.png"), sheet)

    rel, den, pig, vx, vy, gl, n = relief, D, P_norm, vxf, vyf, glint, N
    sizes = []
    while True:
        sizes.append(n)
        write_png(os.path.join(args.out, f"swirl-{n}.png"), make_atlas([u8(rel), u8(den), u8(pig)], n, COLS, ROWS, L))
        write_png(os.path.join(args.out, f"flow-{n}.png"), make_atlas([u8(0.5 + vx / (2.0 * vtop)), u8(0.5 + vy / (2.0 * vtop)), u8(gl)], n, COLS, ROWS, L))
        say(f"wrote v3 swirl-{n}.png & flow-{n}.png ({COLS*n}x{ROWS*n})")
        if n <= 256:
            break
        rel, den, pig, vx, vy, gl, n = halve(rel), halve(den), halve(pig), halve(vx), halve(vy), halve(gl), n // 2

    meta = {
        "version": 3,
        "half": HALF, "frames": L, "cols": COLS, "rows": ROWS, "fps": FPS, "blend": BLEND,
        "flowTop": vtop, "curlTop": ctop, "pitch": PITCH, "sizes": sizes,
        "voxel": args.voxel, "spin": args.spin, "seed": args.seed,
        "houdini": hou.applicationVersionString(),
        "solver": "Houdini 22 SOP Solver v3: MacCormack bubbly cellular marbled viscous portal + scalloped splash rim",
        "loopSeconds": LOOP_S, "lipTurn": wl,
    }
    with open(os.path.join(args.out, "swirl.json"), "w") as fh:
        json.dump(meta, fh, indent=2)
    return meta


# ==============================================================================
# PART 2: VOLUMETRIC PORTAL TUNNEL v3 — DEEP EMERALD BUBBLING MARBLED RIBBONS
# ==============================================================================
def solve_tunnel():
    say("=== PART 2: Houdini 22 Rick & Morty Marbled Bubbling Portal Tunnel (v3) ===")
    hou.hipFile.clear(suppress_save_prompt=True)

    obj = hou.node("/obj")
    geo = obj.createNode("geo", "portal_tunnel_v3")
    DOM = 1.0
    PAD = 1.16

    def vol(name):
        v = geo.createNode("volume", f"src_{name}")
        v.parm("name").set(name)
        v.parm("rank").set("scalar")
        v.parmTuple("size").set((PAD, PAD, args.tunnel_voxel))
        v.parm("uniformsamples").set("size")
        v.parm("divsize").set(args.tunnel_voxel)
        return v

    merge = geo.createNode("merge", "fields")
    for i, nm in enumerate(("density", "pigment", "dh", "ph", "vx", "vy")):
        merge.setInput(i, vol(nm))

    t_flow_vex = f"""
float torusN(float u; float v; float a; float fu; float fv; float ft; float seed) {{
    float au = 2.0 * PI * u * fu;
    float av = 2.0 * PI * v * fv;
    vector4 q1 = set(cos(au) * 1.1 + cos(a * ft) * 0.45 + seed, sin(au) * 1.1 + sin(a * ft) * 0.45, cos(av) * 1.1 - seed * 0.7, sin(av) * 1.1);
    return noise(q1) - 0.5;
}}
// Doubly-periodic Voronoi cellular bubbles on torus [0,1) x [0,1)
float torusCell(float u; float v; float a; float fu; float fv; float seed) {{
    vector2 q = set(u * fu, v * fv);
    vector2 ip = floor(q);
    vector2 fp = frac(q);
    float d1 = 8.0;
    for (int j = -1; j <= 1; j++) {{
        for (int i = -1; i <= 1; i++) {{
            vector2 g = set(i, j);
            vector2 id = set((ip.x + i + fu * 10.0) % fu, (ip.y + j + fv * 10.0) % fv);
            float h1 = frac(sin(dot(id, set(127.1, 311.7)) + seed * 19.3) * 43758.5453);
            float h2 = frac(sin(dot(id, set(269.5, 183.3)) + seed * 37.1) * 43758.5453);
            float ph = h1 * 6.2831853 + a;
            vector2 o = set(0.5 + 0.36 * cos(ph + h2 * 3.0), 0.5 + 0.36 * sin(ph + h1 * 4.0));
            d1 = min(d1, length(g + o - fp));
        }}
    }}
    return d1;
}}
float tpsi(vector2 p; float a) {{
    float u = p.x + 0.5, v = p.y + 0.5;
    return torusN(u, v, a, 2.0, 2.0, 1.0, {args.seed} * 3.1) * 0.028
         + torusN(u + 0.17, v - 0.23, a, 5.0, 4.0, 1.0, {args.seed} * 7.3) * 0.013
         + torusN(u - 0.31, v + 0.11, a, 9.0, 7.0, 2.0, {args.seed} * 13.7) * 0.0052;
}}
vector2 tvel(vector2 p; float a) {{
    float e = 0.004;
    float dx = (tpsi(p + set(e, 0.0), a) - tpsi(p - set(e, 0.0), a)) / (2.0 * e);
    float dy = (tpsi(p + set(0.0, e), a) - tpsi(p - set(0.0, e), a)) / (2.0 * e);
    return set(1.0 / {LOOP_S} + dy, 1.0 / {LOOP_S} - dx);
}}
vector2 wrapP(vector2 p) {{
    return set(frac(p.x + 0.5) - 0.5, frac(p.y + 0.5) - 0.5);
}}
vector2 ttrace(vector2 p; float a; float dt) {{
    vector2 mid = wrapP(p + 0.5 * dt * tvel(p, a));
    return wrapP(p + dt * tvel(mid, a));
}}
float dt = @TimeInc;
float a = 2.0 * PI * @Time / {LOOP_S};
vector2 p = wrapP(set(@P.x, @P.y));
"""
    t_carry = t_flow_vex + """
vector2 q = ttrace(p, a, -dt);
vector qp = set(q.x, q.y, @P.z);
f@dh = volumecubicsample(0, "density", qp);
f@ph = volumecubicsample(0, "pigment", qp);
vector2 v = tvel(p, a);
f@vx = v.x;
f@vy = v.y;
"""
    t_correct = t_flow_vex + f"""
vector2 q = ttrace(p, a, -dt);
vector2 f = ttrace(p, a, dt);
vector fp = set(f.x, f.y, @P.z);
vector at = volumepostoindex(0, "density", set(q.x, q.y, @P.z));
float dlo = 1e9, dhi = -1e9, plo = 1e9, phi = -1e9;
for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {{
    vector ix = set(rint(at.x) + i, rint(at.y) + j, 0);
    float s = volumeindex(0, "density", ix);
    float t = volumeindex(0, "pigment", ix);
    dlo = min(dlo, s); dhi = max(dhi, s);
    plo = min(plo, t); phi = max(phi, t);
}}
float d = clamp(f@dh + 0.5 * (f@density - volumecubicsample(0, "dh", fp)), dlo, dhi);
float pig = clamp(f@ph + 0.5 * (f@pigment - volumecubicsample(0, "ph", fp)), plo, phi);

float u = p.x + 0.5, v = p.y + 0.5;
float warp = torusN(u, v, a, 2.0, 2.0, 1.0, {args.seed} * 19.0) * 0.14
           + torusN(u, v, a, 5.0, 4.0, 1.0, {args.seed} * 23.0) * 0.055;
float helix = pow(0.5 + 0.5 * cos(2.0 * PI * (3.0 * u - 2.0 * v + warp * 2.8)), 2.5);
float cBig = torusCell(frac(u + warp * 0.5), frac(v - warp * 0.4), a, 6.0, 6.0, {args.seed} + 1.0);
float cMed = torusCell(frac(u - warp * 0.3), frac(v + warp * 0.5), a, 12.0, 12.0, {args.seed} + 2.0);
float darkPit = (1.0 - smooth(0.16, 0.36, cBig)) * 0.85 + (1.0 - smooth(0.14, 0.28, cMed)) * 0.45;
float ridge = smooth(0.38, 0.62, cBig) * 0.55;

float dSrc = clamp(0.45 + 0.55 * helix - 0.25 * darkPit, 0.15, 1.0);
float pSrc = clamp(helix * 0.88 + ridge * 0.42 - darkPit * 0.72, 0.0, 1.0);
f@density = lerp(clamp(d, 0.0, 1.0), dSrc, clamp(dt * 3.5, 0.0, 0.5));
f@pigment = lerp(clamp(pig, 0.0, 1.0), pSrc, clamp(dt * 3.0, 0.0, 0.5));
"""

    solve = geo.createNode("solver", "solve_tunnel_v3")
    solve.setInput(0, merge)
    solve.parm("startframe").set(1)
    solve.parm("substep").set(1)
    prev = next(n for n in solve.allSubChildren() if n.name() == "Prev_Frame")
    carry = prev.parent().createNode("volumewrangle", "carry")
    carry.setInput(0, prev)
    carry.parm("snippet").set(t_carry)
    step = prev.parent().createNode("volumewrangle", "correct")
    step.setInput(0, carry)
    step.parm("snippet").set(t_correct)
    out_node = prev.parent().node("OUT")
    if out_node is not None:
        out_node.setInput(0, step)
        out_node.setDisplayFlag(True)
    else:
        step.setDisplayFlag(True)

    if args.hip:
        hou.hipFile.save(os.path.join(args.out, "portal_tunnel_v3.hip"))

    xs = (np.arange(N) + 0.5) / N * DOM - 0.5
    gx, gy = np.meshgrid(xs, -xs)

    def read_frame():
        g = solve.geometry()
        by = {}
        for p in g.prims():
            if p.type() == hou.primType.Volume:
                by.setdefault(p.attribValue("name"), []).append(p)
        return {k: make_sampler(by[k][0])(gx, gy) for k in ("density", "pigment", "vx", "vy")}

    total = args.tunnel_spin + L + BLEND
    say(f"Solving v3 tunnel: {total} frames @ voxel={args.tunnel_voxel}")
    frames = []
    for f in range(1, total + 1):
        hou.setFrame(f)
        if f > args.tunnel_spin:
            frames.append(read_frame())
        elif f % 8 == 0:
            solve.geometry()
        if f % 16 == 0 or f == total:
            say(f"v3 tunnel frame {f}/{total}")

    loop = []
    for i in range(L):
        if i < BLEND:
            w = (i + 0.5) / BLEND
            w = w * w * (3.0 - 2.0 * w)
            loop.append({k: frames[L + i][k] * (1.0 - w) + frames[i][k] * w for k in frames[i]})
        else:
            loop.append(frames[i])

    D = np.clip(np.stack([f["density"] for f in loop]), 0.0, 1.0)
    P = np.clip(np.stack([f["pigment"] for f in loop]), 0.0, 1.0)
    VX = np.stack([f["vx"] for f in loop])
    VY = np.stack([f["vy"] for f in loop])
    p_lo = float(np.percentile(P, 6.0))
    p_hi = float(np.percentile(P, 98.5))
    P_norm = np.clip((P - p_lo) / max(p_hi - p_lo, 1e-4), 0.0, 1.0)

    vxf, vyf = VX / FPS, VY / FPS
    vtop = float(max(np.percentile(np.hypot(vxf, vyf), 99.85), 1e-6))
    cell = DOM / N
    curl = np.abs(np.gradient(VY, cell, axis=2) - (-np.gradient(VX, cell, axis=1)))
    ctop = float(max(np.percentile(curl, 99.4), 1e-6))
    glint = np.clip(curl / ctop, 0.0, 1.0)
    relief = np.clip(0.25 + 0.75 * P_norm, 0.0, 1.0)
    say(f"v3 tunnel stats: p_range=[{p_lo:.3f},{p_hi:.3f}] vtop={vtop:.5f} ctop={ctop:.2f}")

    for fi in (0, L // 2):
        rgb = rm_source_preview_rgb(np.ones_like(P_norm[fi]), P_norm[fi], glint[fi])
        rgba_full = np.concatenate([rgb, np.full((N, N, 1), 255, np.uint8)], -1)
        write_png(os.path.join(args.out, f"tunnel-v3-look-{fi:02d}.png"), rgba_full)

    rel, den, pig, vx, vy, gl, n = relief, D, P_norm, vxf, vyf, glint, N
    sizes = []
    while True:
        sizes.append(n)
        write_png(os.path.join(args.out, f"tunnel-{n}.png"), make_atlas([u8(rel), u8(den), u8(pig)], n, COLS, ROWS, L))
        write_png(os.path.join(args.out, f"tunnel-flow-{n}.png"), make_atlas([u8(0.5 + vx / (2.0 * vtop)), u8(0.5 + vy / (2.0 * vtop)), u8(gl)], n, COLS, ROWS, L))
        say(f"wrote v3 tunnel-{n}.png & tunnel-flow-{n}.png ({COLS*n}x{ROWS*n})")
        if n <= 256:
            break
        rel, den, pig, vx, vy, gl, n = halve(rel), halve(den), halve(pig), halve(vx), halve(vy), halve(gl), n // 2

    meta = {
        "version": 3,
        "frames": L, "cols": COLS, "rows": ROWS, "fps": FPS, "blend": BLEND,
        "flowTop": vtop, "curlTop": ctop, "sizes": sizes,
        "voxel": args.tunnel_voxel, "spin": args.tunnel_spin, "seed": args.seed,
        "houdini": hou.applicationVersionString(),
        "solver": "Houdini 22 SOP Solver v3: Doubly-periodic bubbling marbled portal tunnel",
        "loopSeconds": LOOP_S,
    }
    with open(os.path.join(args.out, "tunnel.json"), "w") as fh:
        json.dump(meta, fh, indent=2)
    return meta


if not args.tunnel_only:
    solve_face()
solve_tunnel()
say("ALL HOUDINI PORTAL v3 SOLVES COMPLETE!")
