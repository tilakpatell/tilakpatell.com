"""The plants of a salt desert's edge, grown by rule: scrub, dead brush, tufts.

Run inside Blender (5.2):

    blender -b -t 5 --python plants.py -- [--recipe models.json] [--kind scrub,brush,tuft]
        [--only N] [--out <shared>/models]

What grows round the Tunisian chotts, and what the recipe's `plants` make:

- `scrub`: low cushions of jointed, fleshy stems (Halocnemum, Arthrocnemum,
  Zygophyllum): many short branches from one woody base, each tip a string
  of swollen beads, grey-green going brown and red where it is drying.
- `brush`: dead shrubs (Nitraria, Tamarix, Retama after the drought): an
  open crown of bleached, fibrous twigs, tips snapped, no leaves.
- `tuft`: clumps of stiff desert grass (Stipagrostis, Lygeum): dozens of
  blades from a matted base, straw at the tips, grey-dead within.

A branch is grown as a chain of segments: it bends toward the light and
away from straight by a little at every step; children leave at the
recipe's angles; a child is thinner (da Vinci's rule: the areas of the
children make the parent's) and shorter. Wood is a tube whose rings follow
the branch (parallel transport), its UVs along the bark; beads and blades
are their own small meshes. The finished folder is the same as every model's:
`<name>.usda`, `<name>.gltf`, `textures/`, `credit.json`, `meta.json`, and a
`work/grown.blend` that turntable.py reads.
"""

import argparse
import json
import math
import os
import random
import sys

import bmesh
import bpy
import mathutils
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE = os.path.normpath(os.path.join(HERE, "..", "recipes", "tatooine", "models.json"))


def parse():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--recipe", default=RECIPE)
    p.add_argument("--kind", default="")
    p.add_argument("--only", type=int, default=0)
    p.add_argument("--out", default=None)
    return p.parse_args(argv)


# ------------------------------------------------------------- growing

def perpendicular(d):
    a = Vector((1, 0, 0)) if abs(d.x) < 0.9 else Vector((0, 1, 0))
    return d.cross(a).normalized()


def grow(rng, k, start, direction, length, radius, depth, out, tips):
    """One branch and its children. out: list of (points, radii); tips: (point, dir, radius)."""
    seg = max(length / max(4, int(length / k["segment"])), 1e-3)
    n = max(2, int(round(length / seg)))
    pts, rads = [start.copy()], [radius]
    d = direction.normalized()
    p = start.copy()
    up = Vector((0, 0, 1))
    children = []
    for i in range(1, n + 1):
        t = i / n
        wob = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))) * k["wander"]
        d = (d + up * k["light"] + Vector((0, 0, -k["droop"] * t)) + wob).normalized()
        p = p + d * seg
        r = radius * (1.0 - t * (1.0 - k["taper"]))
        pts.append(p.copy())
        rads.append(r)
        if depth < k["depth"] and i < n and rng.random() < k["fork"] * seg / k["segment"]:
            children.append((p.copy(), d.copy(), r, t))
    out.append((pts, rads))
    tips.append((p.copy(), d.copy(), rads[-1], depth))
    for cp, cd, r, t in children:
        ang = math.radians(rng.uniform(*k["angle"]))
        axis = perpendicular(cd)
        axis.rotate(mathutils.Quaternion(cd, rng.uniform(0, 2 * math.pi)))
        nd = cd.copy()
        nd.rotate(mathutils.Quaternion(axis, ang))
        share = rng.uniform(0.45, 0.75)
        cr = max(r * math.sqrt(share), k["min_radius"])
        cl = length * (1.0 - t) * rng.uniform(*k["child_length"])
        if cl > k["segment"] * 1.5:
            grow(rng, k, cp, nd, cl, cr, depth + 1, out, tips)


def tube(bm, pts, rads, sides, uv_layer, bark_m):
    """A tube along pts, rings by parallel transport, closed at its tip."""
    if len(pts) < 2:
        return
    tangents = [(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(len(pts))]
    nrm = perpendicular(tangents[0])
    rings = []
    vlen = 0.0
    for i, (p, r, t) in enumerate(zip(pts, rads, tangents)):
        if i:
            prev = tangents[i - 1]
            q = prev.rotation_difference(t)
            nrm = (q @ nrm).normalized()
            vlen += (pts[i] - pts[i - 1]).length
        b = t.cross(nrm)
        ring = []
        for s in range(sides):
            a = 2 * math.pi * s / sides
            ring.append(bm.verts.new(p + (nrm * math.cos(a) + b * math.sin(a)) * r))
        rings.append((ring, vlen))
    tip = bm.verts.new(pts[-1] + tangents[-1] * rads[-1] * 1.5)
    circ = 2 * math.pi * max(rads[0], 1e-4)
    for (ra, va), (rb, vb) in zip(rings, rings[1:]):
        for s in range(sides):
            s2 = (s + 1) % sides
            f = bm.faces.new((ra[s], ra[s2], rb[s2], rb[s]))
            for loop, (u, v) in zip(f.loops, ((s, va), (s + 1, va), (s + 1, vb), (s, vb))):
                loop[uv_layer].uv = (u / sides * circ / bark_m, v / bark_m)
    last, vl = rings[-1]
    for s in range(sides):
        f = bm.faces.new((last[s], last[(s + 1) % sides], tip))
        for loop in f.loops:
            loop[uv_layer].uv = (0.0, vl / bark_m)


def ellipsoid(bm, centre, axis, rx, rz, uv_layer, segs=8, rings=5):
    q = Vector((0, 0, 1)).rotation_difference(axis.normalized())
    grid = []
    for j in range(rings + 1):
        th = math.pi * j / rings
        row = []
        for i in range(segs):
            ph = 2 * math.pi * i / segs
            v = Vector((rx * math.sin(th) * math.cos(ph), rx * math.sin(th) * math.sin(ph), rz * math.cos(th)))
            row.append(bm.verts.new(centre + q @ v))
        grid.append(row)
    for j in range(rings):
        for i in range(segs):
            i2 = (i + 1) % segs
            try:
                f = bm.faces.new((grid[j][i], grid[j][i2], grid[j + 1][i2], grid[j + 1][i]))
            except ValueError:
                continue
            for loop, (u, v) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                loop[uv_layer].uv = (u / segs, v / rings)


def blade(bm, base, direction, length, width, rng, uv_layer, k):
    """A grass blade: a ribbon that arches and twists, narrowing to its tip."""
    n = 10
    d = direction.normalized()
    side = perpendicular(d)
    p = base.copy()
    prev = None
    curl = rng.uniform(*k["curl"])
    for i in range(n + 1):
        t = i / n
        w = width * (1 - t) ** 0.8 + width * 0.05
        a = bm.verts.new(p - side * w / 2)
        b = bm.verts.new(p + side * w / 2)
        if prev:
            f = bm.faces.new((prev[0], prev[1], b, a))
            for loop, (u, v) in zip(f.loops, ((0, t - 1 / n), (1, t - 1 / n), (1, t), (0, t))):
                loop[uv_layer].uv = (u, v)
        prev = (a, b)
        d = (d + Vector((0, 0, -curl / n))).normalized()
        side.rotate(mathutils.Quaternion(d, rng.uniform(-0.15, 0.15)))
        p = p + d * (length / n)


# ------------------------------------------------------------- materials

def plant_material(name, look, part):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord")

    def node(kind, **inputs):
        n = N.new(kind)
        for k, v in inputs.items():
            n.inputs[k].default_value = v
        return n

    def mix(fac, a, c, blend="MIX"):
        n = N.new("ShaderNodeMix")
        n.data_type = "RGBA"
        n.blend_type = blend
        for sock, v in ((n.inputs["Factor"], fac), (n.inputs[6], a), (n.inputs[7], c)):
            if isinstance(v, bpy.types.NodeSocket):
                L.new(v, sock)
            else:
                sock.default_value = v if not isinstance(v, (list, tuple)) or len(v) == 4 else tuple(v) + (1.0,)
        return n.outputs[2]

    cols = look[part]
    if part == "wood":
        # bark: fibres along the stem (v of the UVs), split by fine fissures
        mp = node("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (1.0, 0.08, 1.0)
        L.new(tc.outputs["UV"], mp.inputs["Vector"])
        fib = node("ShaderNodeTexNoise", Scale=40.0, Detail=10.0, Roughness=0.75)
        L.new(mp.outputs["Vector"], fib.inputs["Vector"])
        fis = node("ShaderNodeTexVoronoi", Scale=55.0)
        fis.feature = "DISTANCE_TO_EDGE"
        L.new(mp.outputs["Vector"], fis.inputs["Vector"])
        grain = fib.outputs["Fac"]
        crack = N.new("ShaderNodeMapRange")
        L.new(fis.outputs["Distance"], crack.inputs["Value"])
        crack.inputs["From Min"].default_value, crack.inputs["From Max"].default_value = 0.0, 0.08
        height = crack.outputs["Result"]
    else:
        grain_n = node("ShaderNodeTexNoise", Scale=25.0, Detail=8.0, Roughness=0.6)
        L.new(tc.outputs["Object"], grain_n.inputs["Vector"])
        grain = grain_n.outputs["Fac"]
        height = grain
    ramp = N.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.3, 0.7
    ramp.color_ramp.elements[0].color = tuple(cols[0]) + (1,)
    ramp.color_ramp.elements[1].color = tuple(cols[1]) + (1,)
    L.new(grain, ramp.inputs["Fac"])
    col = ramp.outputs["Color"]
    # patches over the whole plant: older wood, a drier stem
    patch = node("ShaderNodeTexNoise", Scale=4.0, Detail=3.0)
    L.new(tc.outputs["Object"], patch.inputs["Vector"])
    col = mix(patch.outputs["Fac"], col, mix(0.5, col, (0.5, 0.5, 0.5, 1), "MULTIPLY"), "MIX")
    if part == "wood":
        col = mix(height, (0.08, 0.06, 0.05, 1), col)  # the fissures dark
    # crotches and the inside of the cushion are dark; tops carry dust
    ao = N.new("ShaderNodeAmbientOcclusion")
    ao.inputs["Distance"].default_value = 0.05
    col = mix(ao.outputs["AO"], mix(1.0, col, (0.45, 0.42, 0.38, 1), "MULTIPLY"), col)
    sep = N.new("ShaderNodeSeparateXYZ")
    L.new(N.new("ShaderNodeNewGeometry").outputs["Normal"], sep.inputs[0])
    up = N.new("ShaderNodeMapRange")
    L.new(sep.outputs["Z"], up.inputs["Value"])
    up.inputs["From Min"].default_value, up.inputs["From Max"].default_value = 0.35, 0.95
    up.inputs["To Max"].default_value = look.get("dust", 0.45)
    col = mix(up.outputs["Result"], col, (0.55, 0.45, 0.34, 1))
    L.new(col, b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = look.get("rough", 0.8)
    bump = node("ShaderNodeBump", Distance=0.0004, Strength=0.8)
    L.new(height, bump.inputs["Height"])
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
    if part in ("bead", "blade"):
        b.inputs["Subsurface Weight"].default_value = 0.15 if part == "bead" else 0.05
        if "Transmission Weight" in b.inputs and part == "blade":
            b.inputs["Transmission Weight"].default_value = 0.0
    return m


# ------------------------------------------------------------- one plant

def make_plant(kind, k, look, seed):
    rng = random.Random(seed)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    meshes = {}

    def new_bm():
        bm = bmesh.new()
        return bm, bm.loops.layers.uv.new("UVMap")

    wood_bm, wood_uv = new_bm()
    extra_bm, extra_uv = new_bm()
    height = rng.uniform(*k["height"])
    if kind in ("scrub", "brush"):
        stems = rng.randint(*k["stems"])
        out, tips = [], []
        for s in range(stems):
            az = rng.uniform(0, 2 * math.pi)
            lean = math.radians(rng.uniform(*k["lean"]))
            d = Vector((math.cos(az) * math.sin(lean), math.sin(az) * math.sin(lean), math.cos(lean)))
            base = Vector((rng.gauss(0, k["spread"]), rng.gauss(0, k["spread"]), -0.03))
            grow(rng, k, base, d, height * rng.uniform(0.7, 1.15), k["radius"] * rng.uniform(0.7, 1.1), 0, out, tips)
        for pts, rads in out:
            sides = 8 if rads[0] > 0.006 else 6 if rads[0] > 0.002 else 4
            tube(wood_bm, pts, rads, sides, wood_uv, k["bark_metres"])
        if kind == "scrub":
            # the fine stems are strings of fleshy joints along their outer half
            for pts, rads in out:
                if rads[0] > k["radius"] * 0.6:
                    continue
                for i in range(len(pts) // 2, len(pts) - 1):
                    d = (pts[i + 1] - pts[i])
                    rr = max(rads[i] * 1.7, k["bead_radius"] * 0.7)
                    ellipsoid(extra_bm, (pts[i] + pts[i + 1]) / 2, d, rr, d.length * 0.55, extra_uv, segs=6, rings=4)
            for p, d, r, depth in tips:
                n = rng.randint(*k["beads"])
                q = p.copy()
                for i in range(n):
                    rr = k["bead_radius"] * rng.uniform(0.7, 1.2) * (1 - 0.35 * i / max(n, 1))
                    ellipsoid(extra_bm, q + d * rr, d, rr, rr * 1.6, extra_uv)
                    q = q + d * rr * 2.6
                    d = (d + Vector((rng.gauss(0, 0.25), rng.gauss(0, 0.25), 0.15))).normalized()
        else:
            # snapped tips: a few stubs left square
            pass
    elif kind == "litter":
        # a loose dead piece lying on the ground: a snapped twig with a fork or
        # two, a twisted root, or a straight jointed stalk
        what = k["pieces"][seed % len(k["pieces"])]
        length = height
        flat = Vector((math.cos(rng.uniform(0, 6.28)), math.sin(rng.uniform(0, 6.28)), 0.0)).normalized()
        sub = dict(k)
        r0 = rng.uniform(*k["radius"]) * (0.5 + length / 0.4)
        if what == "root":
            sub.update(wander=0.35, fork=0.15, depth=2, taper=0.15, light=0.0, droop=0.0, segment=0.008)
        elif what == "stalk":
            sub.update(wander=0.03, fork=0.0, depth=0, taper=0.7, light=0.0, droop=0.0, segment=0.01)
            r0 *= 0.6
        else:
            sub.update(wander=0.12, fork=0.25, depth=2, taper=0.3, light=0.0, droop=0.0, segment=0.01)
        out, tips = [], []
        grow(rng, sub, Vector((0, 0, r0)), flat, length, r0, 0, out, tips)
        for pts, rads in out:
            # lying: every point at its own radius above the ground, give or take
            pts[:] = [Vector((p.x, p.y, max(r, p.z * 0.15 + r))) for p, r in zip(pts, rads)]
            sides = 6 if rads[0] > 0.003 else 4
            tube(wood_bm, pts, rads, sides, wood_uv, k["bark_metres"])
            if what == "stalk":
                # nodes every few centimetres, as on a dead grass or reed stalk
                for i in range(3, len(pts) - 1, 4):
                    d = pts[i + 1] - pts[i]
                    ellipsoid(wood_bm, pts[i], d, rads[i] * 1.25, rads[i] * 0.8, wood_uv, segs=6, rings=3)
    else:  # tuft
        blades = rng.randint(*k["blades"])
        for i in range(blades):
            az = rng.uniform(0, 2 * math.pi)
            lean = math.radians(abs(rng.gauss(0, k["lean"][1] / 2)) + k["lean"][0])
            d = Vector((math.cos(az) * math.sin(lean), math.sin(az) * math.sin(lean), math.cos(lean)))
            base = Vector((rng.gauss(0, k["spread"]), rng.gauss(0, k["spread"]), -0.02))
            blade(extra_bm, base, d, height * rng.uniform(0.5, 1.1), rng.uniform(*k["blade_width"]), rng, extra_uv, k)
        # the matted base: short dead stubs
        for i in range(blades // 3):
            az = rng.uniform(0, 2 * math.pi)
            d = Vector((math.cos(az) * 0.5, math.sin(az) * 0.5, 0.8))
            base = Vector((rng.gauss(0, k["spread"] * 0.8), rng.gauss(0, k["spread"] * 0.8), -0.02))
            blade(wood_bm, base, d, height * rng.uniform(0.08, 0.2), rng.uniform(*k["blade_width"]) * 1.4, rng, wood_uv, k)

    objs = []
    for part, bm in (("wood", wood_bm), ("bead" if kind == "scrub" else "blade", extra_bm)):
        if not bm.verts:
            bm.free()
            continue
        me = bpy.data.meshes.new(part)
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new(part, me)
        bpy.context.scene.collection.objects.link(o)
        o.data.materials.append(plant_material(f"{kind}_{part}", look, part if part != "bead" else "bead"))
        for poly in me.polygons:
            poly.use_smooth = True
        objs.append(o)
    return objs


def main():
    a = parse()
    with open(a.recipe) as f:
        recipe = json.load(f)
    out_root = a.out or os.path.join(recipe["shared"], "models")
    only = set(x for x in a.kind.split(",") if x)
    for kind, k in recipe["plants"]["kinds"].items():
        if only and kind not in only:
            continue
        for i in range(a.only or k["count"]):
            name = f"{kind}-{i + 1:02d}"
            objs = make_plant(kind, k, k["look"], k["seed"] * 1000 + i)
            lo = Vector((min(v.co.x for o in objs for v in o.data.vertices), min(v.co.y for o in objs for v in o.data.vertices), min(v.co.z for o in objs for v in o.data.vertices)))
            hi = Vector((max(v.co.x for o in objs for v in o.data.vertices), max(v.co.y for o in objs for v in o.data.vertices), max(v.co.z for o in objs for v in o.data.vertices)))
            tris = sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
            work = os.path.join(out_root, name, "work")
            os.makedirs(work, exist_ok=True)
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(work, "grown.blend"))
            meta = {"name": name, "kind": kind, "what": k["what"], "seed": k["seed"] * 1000 + i, "size": [hi.x - lo.x, hi.y - lo.y, hi.z], "triangles": tris, "sink": 0.03}
            with open(os.path.join(work, "meta.json"), "w") as f:
                json.dump(meta, f, indent=1)
            print(f"{name}: {hi.x - lo.x:.2f} x {hi.y - lo.y:.2f} m, {hi.z:.2f} m tall, {tris} triangles")


main()
