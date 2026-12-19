"""Sting, built in Blender from nothing: the leaf blade, its silver fittings and
its wrapped grip, with folded-steel albedo, micro-normal, ORM and the rune mask
painted here. The same profile as src/components/middleearth/redbook/stingBlade.js.

  blender -b --factory-startup --python scripts/middleearth/build_sting_glb.py

Writes public/models/middleearth/sting.glb (WebP maps); then
  node scripts/middleearth/pack_sting.mjs   (meshopt)
"""
import math
import os
import random

import bmesh
import bpy
import numpy as np

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "public", "models", "middleearth", "sting.glb")
W, H = 512, 1024
# the blade from the guard (z = -0.21) to the point (+0.21): (t, half-width)
PROFILE = [(0.0, 0.019), (0.08, 0.0172), (0.24, 0.0162), (0.44, 0.0215), (0.62, 0.0265), (0.76, 0.0232), (0.9, 0.0128), (1.0, 0.0)]
THICK = 0.0045
# across the width: (x of the half-width, z of the thickness): edge, bevel, ridge, fuller
CROSS = [(-1.0, 0.0), (-0.68, 0.62), (-0.26, 1.0), (0.0, 0.52), (0.26, 1.0), (0.68, 0.62), (1.0, 0.0)]


def width_at(t):
    for (a, wa), (b, wb) in zip(PROFILE, PROFILE[1:]):
        if a <= t <= b:
            k = (t - a) / (b - a)
            k = k * k * (3 - 2 * k) if b < 1 else k ** 1.35
            return wa + (wb - wa) * k
    return 0.0


def make(name, verts, faces, uvs, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        poly.use_smooth = True
        for li in poly.loop_indices:
            layer.data[li].uv = uvs[mesh.loops[li].vertex_index]
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def blade(mat, rows=72):
    verts, faces, uvs = [], [], []
    for side in (1, -1):  # front and back apart, so the edges stay keen
        base = len(verts)
        for i in range(rows + 1):
            t = i / rows
            hw = width_at(t)
            fade = 1.0 if t < 0.72 else max(0.0, (0.92 - t) / 0.2)
            th = THICK * (1 - 0.7 * t ** 3) * (1 if t < 1 else 0)
            for x, z in CROSS:
                zz = z + (1.0 - z) * (1 - fade) if x == 0 else z
                verts.append((x * hw, -side * zz * th, -0.21 + 0.42 * t))
                uvs.append((0.5 + x * hw / 0.06, t))
        n = len(CROSS)
        for i in range(rows):
            for j in range(n - 1):
                a = base + i * n + j
                quad = [a, a + 1, a + n + 1, a + n]
                faces.append(quad if side > 0 else quad[::-1])
    return make("Blade", verts, faces, uvs, mat)


def tube(points, radii, sides, verts, faces, uvs):
    base = len(verts)
    for i, p in enumerate(points):
        d = np.subtract(points[min(i + 1, len(points) - 1)], points[max(i - 1, 0)])
        d /= np.linalg.norm(d) or 1
        a = np.cross(d, (0, 1, 0) if abs(d[1]) < 0.9 else (1, 0, 0))
        a /= np.linalg.norm(a)
        b = np.cross(d, a)
        for k in range(sides):
            ang = 2 * math.pi * k / sides
            verts.append(tuple(np.add(p, (a * math.cos(ang) + b * math.sin(ang)) * radii[i])))
            uvs.append((k / sides, i / max(1, len(points) - 1)))
    for i in range(len(points) - 1):
        for k in range(sides):
            a0 = base + i * sides + k
            a1 = base + i * sides + (k + 1) % sides
            faces.append([a0, a1, a1 + sides, a0 + sides])


def lathe(profile, sides, verts, faces, uvs, squash=1.0):
    base = len(verts)
    for i, (r, z) in enumerate(profile):
        for k in range(sides + 1):
            a = 2 * math.pi * k / sides
            verts.append((r * math.cos(a), r * math.sin(a) * squash, z))
            uvs.append((k / sides, i / (len(profile) - 1)))
    for i in range(len(profile) - 1):
        for k in range(sides):
            a0 = base + i * (sides + 1) + k
            faces.append([a0, a0 + 1, a0 + sides + 2, a0 + sides + 1])


def fittings(mat):
    verts, faces, uvs = [], [], []
    # the quillons: one vine, 0.11 across, its ends lifting toward the point
    pts, rad = [], []
    for i in range(33):
        s = i / 16 - 1
        pts.append((s * 0.055, 0.0, -0.214 + 0.02 * s * s * s * s))
        rad.append(0.0058 - 0.0034 * abs(s))
    tube(pts, rad, 10, verts, faces, uvs)
    for side in (-1, 1):  # a leaf at each end
        leaf = [(side * (0.052 + 0.012 * k / 8), 0.0, -0.194 + 0.018 * k / 8) for k in range(9)]
        tube(leaf, [0.0005 + 0.0042 * math.sin(math.pi * k / 8) for k in range(9)], 8, verts, faces, uvs)
    # the filigreed collar
    lathe([(0.006, -0.222), (0.0125, -0.219), (0.0105, -0.213), (0.0128, -0.208), (0.012, -0.203), (0.007, -0.199), (0.0, -0.198)], 24, verts, faces, uvs, 0.62)
    for k in (-1, 1):
        ring = [(0.0122 * math.cos(2 * math.pi * i / 24), 0.0076 * math.sin(2 * math.pi * i / 24), -0.2105 + k * 0.004 + 0.0012 * math.sin(12 * math.pi * i / 24)) for i in range(25)]
        tube(ring, [0.0009] * 25, 6, verts, faces, uvs)
    # the tulip pommel
    lathe([(0.0, -0.342), (0.004, -0.341), (0.0125, -0.336), (0.0138, -0.329), (0.0095, -0.321), (0.0068, -0.316), (0.0098, -0.312), (0.0075, -0.308)], 24, verts, faces, uvs, 0.72)
    # silver wire, two helices down the grip
    for phase in (0.0, math.pi):
        wire = []
        for i in range(121):
            t = i / 120
            a = phase + t * 2 * math.pi * 5
            r = 0.0086 + 0.0016 * math.sin(math.pi * t)
            wire.append((r * math.cos(a), r * 0.78 * math.sin(a), -0.309 + 0.087 * t))
        tube(wire, [0.00085] * 121, 5, verts, faces, uvs)
    return make("Fittings", verts, faces, uvs, mat)


def grip(mat):
    verts, faces, uvs = [], [], []
    rows = 24
    profile = [(0.0082 + 0.0016 * math.sin(math.pi * i / rows), -0.31 + 0.095 * i / rows) for i in range(rows + 1)]
    lathe(profile, 20, verts, faces, uvs, 0.78)
    return make("Grip", verts, faces, uvs, mat)


def vnoise(rng, w, h, gx, gy):
    g = rng.random((gy + 1, gx + 1))
    y = np.linspace(0, gy - 1e-4, h)
    x = np.linspace(0, gx - 1e-4, w)
    y0, x0 = y.astype(int), x.astype(int)
    fy, fx = (y - y0)[:, None], (x - x0)[None, :]
    a = g[y0][:, x0] * (1 - fx) + g[y0][:, x0 + 1] * fx
    b = g[y0 + 1][:, x0] * (1 - fx) + g[y0 + 1][:, x0 + 1] * fx
    return a * (1 - fy) + b * fy


def runes():
    """A line of flowing Elvish-style letters up the fuller, for
    'Maegnas aen estar nin, dagnir in yngyl im': a stem, one or two bows, a mark."""
    img = np.zeros((H, W))
    rnd = random.Random(17)

    def stroke(pts, r):
        # a quadratic curve, stamped, thinning to its ends
        (ax, ay), (bx, by), (cx, cy) = pts
        for i in range(40):
            t = i / 39
            x = (1 - t) ** 2 * ax + 2 * t * (1 - t) * bx + t * t * cx
            y = (1 - t) ** 2 * ay + 2 * t * (1 - t) * by + t * t * cy
            rr = r * (0.45 + 0.55 * math.sin(math.pi * (0.1 + 0.8 * t)))
            x0, y0 = int(x - rr - 1), int(y - rr - 1)
            yy, xx = np.mgrid[y0:y0 + int(2 * rr) + 3, x0:x0 + int(2 * rr) + 3]
            d = np.hypot(xx - x, yy - y)
            ys, xs = np.clip(yy, 0, H - 1), np.clip(xx, 0, W - 1)
            img[ys, xs] = np.maximum(img[ys, xs], np.clip(rr - d + 0.5, 0, 1))

    # (letters read up the blade: "across" runs along v, "up" along u)
    mid = W / 2
    y = H * 0.07
    for word in "Maegnas aen estar nin dagnir in yngyl im".split():
        for _ in word[: max(2, len(word) - 1)]:
            up = rnd.choice((-1, 1))
            stroke([(mid - 9, y), (mid + 4, y + 1), (mid + 9 + up * 7, y - 2)], 2.1)
            for k in range(rnd.choice((1, 1, 2))):
                o = y + 2 + k * 8
                stroke([(mid - 5, o), (mid + 12, o + 9), (mid - 7, o + 9)], 1.7)
            if rnd.random() < 0.6:
                stroke([(mid + 16, y + 3), (mid + 23, y + 8), (mid + 15, y + 12)], 1.2)
            y += 18
        y += 12
    return img


def image(name, rgb, srgb):
    img = bpy.data.images.new(name, W, H, alpha=True)
    img.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    px = np.ones((H, W, 4), dtype=np.float32)
    px[..., :3] = rgb
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


def paint():
    rng = np.random.default_rng(7)
    u = np.linspace(0, 1, W)[None, :]
    v = np.linspace(0, 1, H)[:, None]
    warp = vnoise(rng, W, H, 6, 14) * 2.2 + vnoise(rng, W, H, 14, 40) * 0.6
    folds = np.sin((u * 26 + v * 5 + warp * 3.2) * math.pi)
    fine = vnoise(rng, W // 2, H // 2, 64, 128).repeat(2, 0).repeat(2, 1)
    tone = 0.74 + folds * 0.035 + (fine - 0.5) * 0.035
    albedo = np.dstack([tone * 0.97, tone, tone * 1.04])
    height = folds * 0.35 + fine * 0.25
    dx = np.gradient(height, axis=1)
    dy = np.gradient(height, axis=0)
    normal = np.dstack([-dx * 0.9, -dy * 0.9, np.ones_like(dx)])
    normal /= np.linalg.norm(normal, axis=2, keepdims=True)
    normal = normal * 0.5 + 0.5
    rough = 0.2 + folds * 0.035 + (fine - 0.5) * 0.05
    orm = np.dstack([np.ones_like(rough), rough, np.full_like(rough, 0.95)])
    r = runes()
    albedo = albedo * (1 - 0.35 * r[..., None])
    return (
        image("sting_albedo", albedo, True),
        image("sting_normal", normal, False),
        image("sting_orm", orm, False),
        image("sting_runes", np.dstack([r, r, r]), True),
    )


def material(name, colour, metal, rough, maps=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*colour, 1)
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    if not maps:
        return mat
    albedo, normal, orm, rune = maps

    def tex(img):
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = img
        return node

    nt.links.new(tex(albedo).outputs["Color"], bsdf.inputs["Base Color"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tex(normal).outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    split = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex(orm).outputs["Color"], split.inputs["Color"])
    nt.links.new(split.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(split.outputs["Blue"], bsdf.inputs["Metallic"])
    nt.links.new(tex(rune).outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.0
    return mat


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    steel = material("Steel", (0.72, 0.75, 0.8), 0.95, 0.2, paint())
    silver = material("Silver", (0.78, 0.74, 0.62), 1.0, 0.28)
    leather = material("Leather", (0.045, 0.022, 0.012), 0.0, 0.7)
    objs = [blade(steel), fittings(silver), grip(leather)]
    for obj in objs:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        if obj.name != "Blade":
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(obj.data)
        bm.free()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_image_format="WEBP", export_image_quality=72, export_yup=True, export_apply=True)
    tris = sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)
    print("STING tris", tris, "bytes", os.path.getsize(OUT))


main()
