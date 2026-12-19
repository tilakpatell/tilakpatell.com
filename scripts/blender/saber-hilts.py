# The two saber fighters' hilts, modelled by hand in Blender: turned metal,
# black grips, worn edges, at their true size (docs/health/SCALE.md: metres,
# the hilt along +Y in the file, its origin at the hilt's middle, a node
# `emitter` where the blade leaves it).
#
#   vader:   the owner's own hilt for Vader (the 2017 game's hiltvader.glb,
#            248 triangles, too light at half a metre) rebuilt from its own
#            layout and profile, pommel to emitter: a grooved pommel, seven
#            lengthwise grips, the clamp with its lever and panel, the body,
#            the emitter's crown of plates and its nut, the emitter. 0.29 m
#            long; all a hand holds is 0.04 m across (the order's sizes:
#            two hands fit on it; its own file's order along its length).
#   duelist: our own design for the game's duelist, who has no hilt file:
#            gunmetal, a grip wrapped in black cord, a ringed pommel, a
#            crown of vents at the emitter. 0.29 m, 0.04 m across.
#
# Each is meshes in metres with their own UVs and maps made here (colour,
# roughness and metal, normal; --tex by twice it for the turned steel, 1024
# by 2048 as shipped): no light painted in, nothing baked from a render. The
# file this writes is raw; scripts/saber-hilts.mjs runs it for both hilts and
# packs what it writes as every model on the site is packed (welded,
# meshopt-compressed), into public/models/seven-forms/.
#
#   blender -b --python-exit-code 1 -P scripts/blender/saber-hilts.py -- --which vader --out hilt-vader.glb [--tex 1024]

import argparse
import math
import os
import sys

import bmesh
import bpy
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--which", choices=["vader", "duelist"], required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--tex", type=int, default=1024)
args = ap.parse_args(argv)

MM = 0.001
TAU = 2 * math.pi
RNG = np.random.default_rng(17 if args.which == "vader" else 29)

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
for m in list(bpy.data.meshes):
    bpy.data.meshes.remove(m)
bpy.context.scene.unit_settings.system = "METRIC"
bpy.context.scene.unit_settings.scale_length = 1.0


# ---------------------------------------------------------------- maps

def image(name, w, h, rgba, non_color=False):
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=False)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(np.ascontiguousarray(rgba, dtype=np.float32).ravel())
    img.pack()
    return img


def blur1(a, k, axis):
    if k < 1:
        return a
    kern = np.exp(-0.5 * (np.arange(-3 * k, 3 * k + 1) / k) ** 2)
    kern /= kern.sum()
    return np.apply_along_axis(lambda r: np.convolve(np.pad(r, 3 * k, mode="wrap"), kern, mode="valid"), axis, a)


def noise(h, w, k):
    # smooth noise of feature size ~k px: small grids blurred, then drawn up (bilinear, wrapping)
    if k <= 3:
        return blur1(blur1(RNG.standard_normal((h, w)), k, 0), k, 1)
    sh, sw = max(4, h // k), max(4, w // k)
    small = blur1(blur1(RNG.standard_normal((sh, sw)), 1, 0), 1, 1)
    ys = np.arange(h) * sh / h
    xs = np.arange(w) * sw / w
    y0, x0 = np.floor(ys).astype(int), np.floor(xs).astype(int)
    fy, fx = (ys - y0)[:, None], (xs - x0)[None, :]
    y1, x1 = (y0 + 1) % sh, (x0 + 1) % sw
    a, b = small[y0][:, x0], small[y0][:, x1]
    c, d = small[y1][:, x0], small[y1][:, x1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def normalise(a):
    a = a - a.min()
    return a / (a.max() or 1)


def scratches(h, w, n, length, aniso=0.0):
    # short thin strokes: handled steel's scuffs, mostly across the turning (aniso pulls them along u)
    s = np.zeros((h, w), np.float32)
    for _ in range(n):
        y, x = RNG.uniform(0, h), RNG.uniform(0, w)
        a = RNG.normal(0, 0.35) + (math.pi / 2 if RNG.random() > aniso else 0)
        L = RNG.uniform(0.3, 1.0) * length
        strength = RNG.uniform(0.3, 1.0)
        for t in np.linspace(0, L, int(L) + 1):
            yy, xx = int(y + math.sin(a) * t) % h, int(x + math.cos(a) * t) % w
            s[yy, xx] = max(s[yy, xx], strength)
    return s


def normal_from(height, strength):
    gy, gx = np.gradient(height)
    n = np.stack([-gx * strength, -gy * strength, np.ones_like(height)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def rgba(*chans):
    h, w = chans[0].shape
    out = np.ones((h, w, 4), np.float32)
    for i, c in enumerate(chans):
        out[..., i] = c
    return out


def steel_maps(name, w, h, grime_rows, edge_rows, tint, base_rough):
    # turned steel: fine turning rings along v, scuffs, grime in the inside corners (grime_rows: v in
    # 0..1 and a width), polish on the outside edges (edge_rows); image rows run bottom (v=0) to top
    v = (np.arange(h) + 0.5) / h
    turn = np.sin(v * h * math.pi * 0.9)[:, None] * 0.5 + 0.5  # a ring every ~2 px
    turn = turn * np.ones((1, w))
    turn = 0.6 * turn + 0.4 * normalise(noise(h, w, 1)) * turn
    grime = np.zeros(h)
    for gv, gw in grime_rows:
        grime = np.maximum(grime, np.exp(-0.5 * ((v - gv) / gw) ** 2))
    grime = grime[:, None] * (0.6 + 0.4 * normalise(noise(h, w, 6)))
    edge = np.zeros(h)
    for ev, ew in edge_rows:
        edge = np.maximum(edge, np.exp(-0.5 * ((v - ev) / ew) ** 2))
    edge = edge[:, None] * normalise(noise(h, w, 3)) ** 0.7
    scr = blur1(scratches(h, w, int(w * h / 2200), w / 90, aniso=0.25), 1, 0)
    blotch = normalise(noise(h, w, 40))
    rough = base_rough + 0.06 * turn + 0.1 * blotch + 0.18 * scr + 0.32 * grime - 0.12 * edge
    col = 1 - 0.55 * grime - 0.08 * scr - 0.06 * blotch + 0.05 * edge
    cols = [np.clip(col * t, 0, 1) for t in tint]
    rgb = rgba(*cols)
    orm = rgba(np.clip(1 - 0.5 * grime, 0, 1), np.clip(rough, 0.04, 1), np.ones((h, w)))
    nrm = rgba(*np.moveaxis(normal_from(0.35 * turn - 0.8 * scr, 0.9), -1, 0))
    return image(name + "_col", w, h, rgb), image(name + "_orm", w, h, orm, True), image(name + "_nrm", w, h, nrm, True)


def rubber_maps(name, w, h, base, rough0):
    # a black rubber or cord: fine grain, a sheen worn onto the high middle of each strip
    grain = normalise(noise(h, w, 1))
    blot = normalise(noise(h, w, 25))
    u = (np.arange(w) + 0.5) / w
    top = np.exp(-0.5 * ((u - 0.5) / 0.12) ** 2)[None, :] * np.ones((h, 1))
    wear = top * normalise(noise(h, w, 8)) ** 1.5
    col = base * (1 + 0.25 * blot + 0.12 * grain) + 0.025 * wear
    rough = rough0 + 0.08 * grain + 0.06 * blot - 0.22 * wear
    rgb = rgba(col, col, col)
    orm = rgba(np.ones((h, w)), np.clip(rough, 0.05, 1), np.zeros((h, w)))
    nrm = rgba(*np.moveaxis(normal_from(grain * 0.6, 1.2), -1, 0))
    return image(name + "_col", w, h, rgb), image(name + "_orm", w, h, orm, True), image(name + "_nrm", w, h, nrm, True)


def material(name, maps=None, color=(0.5, 0.5, 0.5), metal=0.0, rough=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    if maps is None:
        bsdf.inputs["Base Color"].default_value = (*color, 1)
        bsdf.inputs["Metallic"].default_value = metal
        bsdf.inputs["Roughness"].default_value = rough
        return m
    col, orm, nrm = maps
    tc = nt.nodes.new("ShaderNodeTexImage")
    tc.image = col
    nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])
    to = nt.nodes.new("ShaderNodeTexImage")
    to.image = orm
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(to.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = nrm
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return m


# ---------------------------------------------------------------- geometry

def obj_from(bm, name, mat):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def lathe(name, mat, profile, seg=160, z0=0.0):
    """profile: [(z mm, r mm, hard)], from the bottom; a hard point starts a new ring, so the faces either
    side of it shade apart. v runs along the profile's own length, so a step gets texels too."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    pts = [(z * MM + z0, r * MM) for z, r, _ in profile]
    lens = [0.0]
    for a, b in zip(pts, pts[1:]):
        lens.append(lens[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    total = lens[-1] or 1
    rings = []
    prev = None
    for k, ((z, r), (_, _, hard)) in enumerate(zip(pts, profile)):
        ring = [bm.verts.new((r * math.cos(TAU * i / seg), r * math.sin(TAU * i / seg), z)) for i in range(seg)]
        if prev is not None:
            a_ring, a_v = prev
            for i in range(seg):
                j = (i + 1) % seg
                f = bm.faces.new((a_ring[i], a_ring[j], ring[j], ring[i]))
                for loop, (uu, vv) in zip(f.loops, ((i / seg, a_v), ((i + 1) / seg, a_v), ((i + 1) / seg, lens[k] / total), (i / seg, lens[k] / total))):
                    loop[uv].uv = (uu, vv)
        if hard and 0 < k < len(pts) - 1:
            ring2 = [bm.verts.new(v.co) for v in ring]
            prev = (ring2, lens[k] / total)
        else:
            prev = (ring, lens[k] / total)
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if v.co.xy.length < 1e-7], dist=1e-7)
    return obj_from(bm, name, mat), [l / total for l in lens]


def sweep(name, mat, section, z_lo, z_hi, angle, ends=1.5, steps=60):
    """a strip along the axis: `section` [(t mm across, r mm out)] closed, at `angle`, from z_lo to z_hi
    (mm), its ends eased down over `ends` mm onto the surface it sits on"""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    n = len(section)
    ca, sa = math.cos(angle), math.sin(angle)
    r_in = min(r for _, r in section)
    rings = []
    for s in range(steps + 1):
        z = z_lo + (z_hi - z_lo) * s / steps
        d = min(z - z_lo, z_hi - z) / ends
        ease = math.sin(min(1.0, max(0.0, d)) * math.pi / 2) ** 0.5
        ring = []
        for t, r in section:
            rr = r_in + (r - r_in) * ease
            tt = t * (0.55 + 0.45 * ease)
            ring.append(bm.verts.new(((rr * ca - tt * sa) * MM, (rr * sa + tt * ca) * MM, z * MM)))
        rings.append(ring)
    for s in range(steps):
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((rings[s][i], rings[s][j], rings[s + 1][j], rings[s + 1][i]))
            for loop, (uu, vv) in zip(f.loops, ((i / n, s / steps), ((i + 1) / n, s / steps), ((i + 1) / n, (s + 1) / steps), (i / n, (s + 1) / steps))):
                loop[uv].uv = (uu, vv)
    for ring in (rings[0], rings[-1]):
        bm.faces.new(ring if ring is rings[-1] else list(reversed(ring)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from(bm, name, mat)


def rounded_box(name, mat, size, at, angle, bevel, segs=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0] * MM
        v.co.y *= size[1] * MM
        v.co.z *= size[2] * MM
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel * MM, segments=segs, affect="EDGES", profile=0.5)
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        nrm = f.normal
        ax = max(range(3), key=lambda i: abs(nrm[i]))
        a, b = [i for i in range(3) if i != ax]
        for loop in f.loops:
            loop[uv].uv = (loop.vert.co[a] * 8 + 0.5, loop.vert.co[b] * 8 + 0.5)
    o = obj_from(bm, name, mat)
    o.rotation_euler = (0, 0, angle)
    r, z = at
    o.location = (r * MM * math.cos(angle), r * MM * math.sin(angle), z * MM)
    return o


def cylinder(name, mat, radius, depth, at, axis_angle, out_angle, segs=32, bevel=0.3):
    """a short cylinder standing out of the surface: its axis along the radial direction at out_angle"""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=radius * MM, radius2=radius * MM, depth=depth * MM)
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and abs(e.link_faces[0].normal.z - e.link_faces[1].normal.z) > 0.5], offset=bevel * MM, segments=2, affect="EDGES")
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for loop in f.loops:
            c = loop.vert.co
            loop[uv].uv = (math.atan2(c.y, c.x) / TAU + 0.5, c.z * 20 + 0.5)
    o = obj_from(bm, name, mat)
    r, z = at
    o.rotation_euler = (0, math.pi / 2, out_angle)
    o.location = ((r + depth / 2) * MM * math.cos(out_angle), (r + depth / 2) * MM * math.sin(out_angle), z * MM)
    return o


def hex_bolt(name, mat, across, height, at, out_angle):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=across / math.sqrt(3) * MM, radius2=across / math.sqrt(3) * MM * 0.92, depth=height * MM)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.25 * MM, segments=2, affect="EDGES")
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for loop in f.loops:
            c = loop.vert.co
            loop[uv].uv = (c.x * 30 + 0.5, c.y * 30 + 0.5)
    o = obj_from(bm, name, mat)
    r, z = at
    o.rotation_euler = (0, math.pi / 2, out_angle)
    o.location = ((r + height / 2 - 0.4) * MM * math.cos(out_angle), (r + height / 2 - 0.4) * MM * math.sin(out_angle), z * MM)
    return o


def ring_pts(z, r_out, r_in, w, ch=0.4):
    """a raised band from z to z+w (mm) out to r_out over a surface at r_in, its edges chamfered"""
    return [(z, r_in, True), (z, r_out - ch, True), (z + ch, r_out, True), (z + w - ch, r_out, True), (z + w, r_out - ch, True), (z + w, r_in, True)]


# ---------------------------------------------------------------- the two hilts

def vader():
    L = 290.0
    # pommel to emitter, mm from the pommel's end; (z, r, hard). The owner's file's own order and
    # proportions along its length (its 268 mm drawn out to 290): a grooved pommel, the ridged grips, a
    # dark clamp band with its card, the bright body with two screws, then the emitter's crown of plates
    # round a ring with its nut, and the emitter. Everything a hand holds (11 to 186 mm) is 40 mm across.
    prof = [
        (0.0, 0.0, True), (0.0, 12.5, True), (0.6, 15.0, True), (1.4, 19.0, True), (2.2, 20.0, True), (2.2, 20.6, True),
        (2.7, 21.1, True), (4.2, 21.1, True), (4.5, 20.4, True), (5.4, 20.4, True), (5.7, 21.1, True), (7.9, 21.1, True),
        (8.2, 20.4, True), (9.1, 20.4, True), (9.4, 21.1, True), (10.4, 21.1, True), (11.0, 20.5, True), (11.0, 18.6, True),
        (12.2, 17.4, True), (95.6, 17.4, True), (96.0, 20.0, True), (96.4, 20.4, True), (98.6, 20.4, True), (99.0, 20.0, True),
        (99.0, 19.8, True), (99.3, 20.1, True), (146.7, 20.1, True), (147.0, 19.8, True), (147.0, 20.0, True), (147.4, 20.4, True),
        (149.6, 20.4, True), (150.0, 20.0, True), (150.0, 19.7, True), (150.3, 20.0, True), (185.6, 20.0, True), (186.0, 20.6, True),
        (187.0, 21.6, True), (199.6, 21.6, True), (200.0, 22.2, True), (200.4, 22.8, True), (215.6, 22.8, True), (216.0, 22.2, True),
        (216.4, 21.6, True), (262.0, 21.6, True), (263.0, 21.0, True), (263.0, 19.2, True), (264.0, 18.8, True), (282.0, 18.8, True),
        (282.4, 19.6, True), (287.4, 19.6, True), (288.2, 18.9, True), (290.0, 18.4, True), (290.0, 14.4, True), (289.0, 13.8, True),
        (284.5, 13.8, True), (284.5, 0.0, True),
    ]
    grime_rows = [(zz / L, 0.0025) for zz in (11.0, 12.2, 95.6, 99.0, 147.0, 150.0, 186.0, 200.0, 216.4, 263.0, 282.0, 288.2)]
    edge_rows = [(zz / L, 0.002) for zz in (2.2, 4.2, 7.9, 10.4, 98.6, 149.6, 187.0, 215.6, 262.0, 287.4)]
    t = args.tex
    steel = material("steel", steel_maps("vader_steel", t, t * 2, grime_rows, edge_rows, (0.58, 0.58, 0.6), 0.2))
    rubber = material("grips", rubber_maps("vader_grips", t // 4, t // 2, 0.022, 0.5))
    parts_steel = material("steel_parts", steel_maps("vader_parts", t // 2, t // 2, [], [], (0.58, 0.58, 0.6), 0.22))
    blacked = material("clamp", steel_maps("vader_clamp", t // 2, t, [], [(0.02, 0.01), (0.98, 0.01)], (0.07, 0.07, 0.075), 0.34))
    red = material("button", None, (0.55, 0.02, 0.02), 0.0, 0.32)
    dark = material("emitter", None, (0.08, 0.08, 0.085), 1.0, 0.45)
    z0 = -L / 2 * MM
    c = lambda z: z - L / 2  # mm from the pommel's end to mm from the middle
    parts = []
    body, _ = lathe("body", steel, prof, seg=192, z0=z0)
    parts.append(body)
    # the clamp band, blackened, over the body between its collars
    band, _ = lathe("band", blacked, [(99.3, 20.12, True), (99.3, 20.25, True), (99.7, 20.5, True), (146.3, 20.5, True), (146.7, 20.25, True), (146.7, 20.12, True)], seg=192, z0=z0)
    parts.append(band)
    well, _ = lathe("well", dark, [(284.6, 0.0, True), (284.6, 13.7, True), (289.5, 13.7, True)], seg=96, z0=z0)
    parts.append(well)
    # seven lengthwise grips, each with a groove down its middle (a T-track)
    sec = []
    w, h0, h1 = 5.4, 17.2, 20.0
    for k in range(17):
        a = math.pi * k / 16
        sec.append((-w * math.cos(a), h1 - 0.5 * (1 - math.sin(a)) ** 2))
    sec = [(-w, h0)] + sec + [(w, h0)]
    groove = [(-0.7, h1 - 0.05), (-0.45, h1 - 0.65), (0.45, h1 - 0.65), (0.7, h1 - 0.05)]
    mid = len(sec) // 2
    sec = sec[:mid] + groove + sec[mid + 1 :]
    for k in range(7):
        parts.append(sweep(f"grip{k}", rubber, sec, c(13.0), c(94.6), TAU * k / 7 + math.pi / 7, ends=1.6, steps=80))
    # the clamp's card, low on the side away from the palm (-y here, +z in the file), with its two slotted
    # screws as the owner's file has them, and the activation button beside it
    away = -math.pi / 2
    parts.append(rounded_box("card", blacked, (2.4, 12.0, 30.0), (20.9, c(116.0)), away, 0.6))
    for k, zz in enumerate((109.0, 121.0)):
        parts.append(cylinder(f"screw{k}", parts_steel, 3.2, 1.2, (22.0, c(zz)), 0, away, segs=32, bevel=0.35))
        parts.append(rounded_box(f"slot{k}", dark, (0.6, 5.6, 0.7), (23.3, c(zz)), away, 0.1, segs=1))
        parts[-1].rotation_euler = (0, 0.6 + k * 0.9, away)
    parts.append(cylinder("button", red, 2.4, 1.6, (20.4, c(136.0)), 0, away, segs=32, bevel=0.45))
    # the body's two screws (socket heads), on the sides
    for k, a in enumerate((0.0, math.pi)):
        parts.append(cylinder(f"cap{k}", parts_steel, 2.6, 0.9, (19.8, c(168.0)), 0, a, segs=32, bevel=0.35))
        parts.append(hex_bolt(f"socket{k}", dark, 1.8, 0.8, (20.4, c(168.0)), a))
    # the emitter's crown: four plates standing out round the ring, a nut on the ring between two of them
    for k in range(4):
        a = TAU * k / 4 + math.pi / 4
        parts.append(rounded_box(f"plate{k}", parts_steel, (5.0, 9.0, 30.0), (24.0, c(246.0)), a, 0.8))
    parts.append(hex_bolt("nut", parts_steel, 7.0, 3.2, (22.6, c(208.0)), 0.0))
    parts.append(cylinder("nut_pin", parts_steel, 1.5, 4.4, (22.6, c(208.0)), 0, 0.0, segs=20, bevel=0.3))
    parts.append(hex_bolt("nut2", parts_steel, 7.0, 3.2, (22.6, c(208.0)), math.pi))
    return parts, L


def duelist():
    L = 290.0
    # our own design: a flared, ringed pommel, the grip wound in black cord, a gunmetal body with a brass
    # inlay and a guarded stud, a stepped neck, and a crown of eight vents round the emitter. Everything a
    # hand holds (16 to 186 mm) is 40 mm across.
    prof = [
        (0.0, 0.0, True), (0.0, 10.0, True), (0.8, 12.5, True), (0.8, 16.0, True), (1.6, 19.6, True), (3.0, 21.2, False), (6.0, 21.6, False),
        (9.0, 21.2, True), (10.0, 20.0, True), (10.0, 18.6, True), (12.0, 18.6, True), (12.4, 19.4, True), (14.0, 19.4, True), (14.4, 18.6, True),
        (16.0, 18.6, True), (16.0, 16.8, True), (17.0, 16.4, True), (96.0, 16.4, True), (97.0, 16.8, True), (97.0, 19.8, True), (97.6, 20.4, True),
        (101.4, 20.4, True), (102.0, 19.8, True), (102.0, 19.6, True), (102.4, 20.0, True), (139.6, 20.0, True), (140.0, 19.6, True),
        (140.4, 20.4, True), (143.6, 20.4, True), (144.0, 19.6, True), (144.4, 20.0, True), (185.6, 20.0, True), (186.0, 20.6, True),
        (189.0, 22.0, True), (232.0, 22.0, True), (233.0, 21.2, True), (233.0, 19.4, True), (238.0, 19.4, True), (238.0, 22.2, True),
        (238.6, 22.8, True), (264.0, 22.8, True), (268.0, 23.6, True), (284.0, 23.6, True), (285.2, 22.8, True), (290.0, 21.2, True),
        (290.0, 15.6, True), (289.0, 15.1, True), (284.0, 15.1, True), (284.0, 0.0, True),
    ]
    grime_rows = [(zz / L, 0.0025) for zz in (10.0, 16.0, 97.0, 102.0, 140.0, 144.0, 186.0, 233.0, 238.0, 284.0)]
    edge_rows = [(zz / L, 0.002) for zz in (1.6, 9.0, 14.0, 101.4, 143.6, 189.0, 238.6, 264.0, 285.2, 290.0)]
    t = args.tex
    steel = material("gunmetal", steel_maps("duelist_steel", t, t * 2, grime_rows, edge_rows, (0.34, 0.345, 0.36), 0.26))
    parts_steel = material("gunmetal_parts", steel_maps("duelist_parts", t // 2, t // 2, [], [], (0.34, 0.345, 0.36), 0.28))
    cord = material("cord", rubber_maps("duelist_cord", t // 4, t // 2, 0.018, 0.62))
    dark = material("emitter", None, (0.06, 0.06, 0.065), 1.0, 0.5)
    brass = material("inlay", None, (0.78, 0.6, 0.32), 1.0, 0.3)
    z0 = -L / 2 * MM
    c = lambda z: z - L / 2
    parts = []
    body, _ = lathe("body", steel, prof, seg=192, z0=z0)
    parts.append(body)
    well, _ = lathe("well", dark, [(284.2, 0.0, True), (284.2, 14.9, True), (289.5, 14.9, True)], seg=96, z0=z0)
    parts.append(well)
    # the grip: black cord wound round it, 22 turns, each a round strand
    turns, z_lo, z_hi, r0, rc = 22, 18.0, 95.0, 16.4, 1.78
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    steps, n = turns * 48, 10
    rings = []
    for st in range(steps + 1):
        f = st / steps
        a = TAU * turns * f
        z = z_lo + (z_hi - z_lo) * f
        cx, cy = (r0 + rc) * math.cos(a), (r0 + rc) * math.sin(a)
        ring = []
        for i in range(n):
            b = TAU * i / n
            ring.append(bm.verts.new(((cx + rc * math.cos(b) * math.cos(a)) * MM, (cy + rc * math.cos(b) * math.sin(a)) * MM, (z + rc * math.sin(b) * 0.98) * MM + z0)))
        rings.append(ring)
    for st in range(steps):
        v0, v1 = (st % 48) / 48, (st % 48 + 1) / 48
        for i in range(n):
            j = (i + 1) % n
            fa = bm.faces.new((rings[st][i], rings[st][j], rings[st + 1][j], rings[st + 1][i]))
            for loop, (uu, vv) in zip(fa.loops, ((i / n, v0), ((i + 1) / n, v0), ((i + 1) / n, v1), (i / n, v1))):
                loop[uv].uv = (uu, vv)
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts.append(obj_from(bm, "cord", cord))
    # a crown of eight vents at the emitter, a brass inlay band, and a stud between two guards
    for k in range(8):
        parts.append(rounded_box(f"vent{k}", dark, (1.4, 3.0, 12.0), (23.0, c(276.0)), TAU * k / 8, 0.4))
    inlay, _ = lathe("inlay", brass, [(120.0, 19.9, True), (120.0, 20.3, True), (120.3, 20.6, True), (123.7, 20.6, True), (124.0, 20.3, True), (124.0, 19.9, True)], seg=192, z0=z0)
    parts.append(inlay)
    away = -math.pi / 2
    parts.append(cylinder("stud", brass, 2.2, 1.6, (20.0, c(164.0)), 0, away, segs=32, bevel=0.4))
    parts.append(rounded_box("guard", parts_steel, (2.0, 9.0, 3.0), (20.6, c(170.0)), away, 0.6))
    parts.append(rounded_box("guard2", parts_steel, (2.0, 9.0, 3.0), (20.6, c(158.0)), away, 0.6))
    return parts, L


parts, L = vader() if args.which == "vader" else duelist()
root = bpy.data.objects.new("hilt", None)
bpy.context.scene.collection.objects.link(root)
for p in parts:
    p.parent = root
emitter = bpy.data.objects.new("emitter", None)
bpy.context.scene.collection.objects.link(emitter)
emitter.parent = root
emitter.location = (0, 0, L / 2 * MM)
root["length"] = L * MM
root["across"] = 0.04
root["note"] = "+y along the hilt toward the blade, origin at its middle; the blade leaves at `emitter`"

# one mesh a material: fewer draws
bpy.ops.object.select_all(action="DESELECT")
by_mat = {}
for p in parts:
    by_mat.setdefault(p.data.materials[0].name, []).append(p)
for name, objs in by_mat.items():
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    # (the `emitter` name is the empty's, where the blade leaves: the emitter's dark well is `well`)
    objs[0].name = "well" if name == "emitter" else name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=os.path.abspath(args.out), export_format="GLB", use_selection=True, export_image_format="WEBP", export_image_quality=90, export_apply=True, export_extras=True, export_yup=True)
print(f"wrote {args.out}: {tris} triangles, {len(by_mat)} materials, length {L} mm", flush=True)
