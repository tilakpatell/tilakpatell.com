"""Single clasts out of a scan of many loose stones: each its own model, at rest, with its own small maps.

Run inside Blender (5.2):

    blender -b --python clasts.py -- --source <scan .gltf> --credit <source.json> --colour <recoloured map>
        --out-root <shared>/models --prefix <name> --bed <bed> [--count 20] [--res 1024]
        [--light-tris 300] [--light-res 512] [--hull 48]

For desert pavement and gravel: a scan such as Poly Haven's `namaqualand_stones_01`
holds dozens of separate stones in one mesh. Each loose part big enough to
keep (`--min-c`) becomes `<prefix>-NN`:

- laid on the face where its centre stands lowest (its flattest), c axis up;
- given its own UVs, and colour, roughness and normal baked from the scan onto
  them at `--res`; the colour darkened and warmed on what faces up (varnish
  grows in the sun) and paler beneath, as clasts of a desert pavement are;
- a light version of `--light-tris` triangles with `--light-res` maps, and a
  convex hull of about `--hull` triangles;
- `meta.json` with family `clast`, axes a >= b >= c, b/a and c/b, and
  `credit.json`. Placement scales them by b, so the scan's own size is kept
  and written, not forced.

Clasts are chosen for shape: b/a within `--ba`, c/b within `--cb`, those
nearest the middle of both first; if too few fit, the nearest of the rest.
"""

import argparse
import json
import math
import os
import shutil
import sys

import bpy
import numpy as np
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from usdout import log, prim_name, convex_proxy, texels_per_metre, export_usd, write_proxy, bounds  # noqa: E402


def parse():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--source", required=True)
    p.add_argument("--credit", required=True)
    p.add_argument("--colour", required=True)
    p.add_argument("--out-root", required=True)
    p.add_argument("--prefix", required=True)
    p.add_argument("--bed", required=True)
    p.add_argument("--count", type=int, default=20)
    p.add_argument("--min-c", type=float, default=0.005)
    p.add_argument("--ba", type=float, nargs=2, default=(0.4, 0.8))
    p.add_argument("--cb", type=float, nargs=2, default=(0.4, 0.7))
    p.add_argument("--res", type=int, default=1024)
    p.add_argument("--light-tris", type=int, default=300)
    p.add_argument("--light-res", type=int, default=512)
    p.add_argument("--hull", type=int, default=48)
    p.add_argument("--varnish", type=float, default=0.25, help="how much darker and warmer what faces up is")
    return p.parse_args(argv)


def rest_rotation(P, seed):
    """The rotation (3x3, column convention) that lays a stone where its centre stands lowest."""
    rng = np.random.default_rng(seed)
    Q = P - P.mean(axis=0)

    def best(D):
        h = (Q @ D.T).max(axis=0)
        k = int(np.argmin(h))
        return D[k], h[k]

    D = rng.standard_normal((2000, 3))
    D /= np.linalg.norm(D, axis=1, keepdims=True)
    d, h = best(D)
    for s in (0.12, 0.03):
        E = d + s * rng.standard_normal((400, 3))
        E /= np.linalg.norm(E, axis=1, keepdims=True)
        d2, h2 = best(np.vstack([E, d[None]]))
        if h2 <= h:
            d, h = d2, h2
    down = np.array([0.0, 0.0, -1.0])  # Blender's down
    v = np.cross(d, down)
    c = float(np.dot(d, down))
    if np.linalg.norm(v) < 1e-9:
        R = np.eye(3) if c > 0 else np.diag([1.0, -1.0, -1.0])
    else:
        vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
        R = np.eye(3) + vx + vx @ vx / (1 + c)
    # the long side along x
    S = Q @ R.T
    w, vec = np.linalg.eigh(np.cov(S[:, :2].T))
    ax = vec[:, 1]
    ang = -math.atan2(ax[1], ax[0])
    Rz = np.array([[math.cos(ang), -math.sin(ang), 0], [math.sin(ang), math.cos(ang), 0], [0, 0, 1]])
    return Rz @ R


def axes_of(P):
    Q = P - P.mean(axis=0)
    _, vec = np.linalg.eigh(np.cov(Q.T))
    S = Q @ vec
    c, b, a = sorted((S.max(axis=0) - S.min(axis=0)).tolist())
    return a, b, c


def gpu_cycles():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 4
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        sc.cycles.device = "GPU"
    except Exception as e:  # noqa: BLE001
        log("GPU not available:", e)


def varnish(mat, amount):
    """Darker and warmer on what faces up, paler beneath: put between the colour map and the shader."""
    nt = mat.node_tree
    b = next(n for n in nt.nodes if n.bl_idname == "ShaderNodeBsdfPrincipled")
    if not b.inputs["Base Color"].is_linked:
        return
    src = b.inputs["Base Color"].links[0].from_socket
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geo.outputs["Normal"], sep.inputs[0])
    up = nt.nodes.new("ShaderNodeMapRange")
    nt.links.new(sep.outputs["Z"], up.inputs["Value"])
    up.inputs["From Min"].default_value, up.inputs["From Max"].default_value = -0.6, 0.9
    top = nt.nodes.new("ShaderNodeMix")
    top.data_type = "RGBA"
    top.blend_type = "MULTIPLY"
    top.inputs["Factor"].default_value = 1.0
    nt.links.new(src, top.inputs[6])
    top.inputs[7].default_value = (1 - amount, 1 - amount * 1.25, 1 - amount * 1.5, 1)  # darker, warmer: varnish
    under = nt.nodes.new("ShaderNodeMix")
    under.data_type = "RGBA"
    under.blend_type = "MULTIPLY"
    under.inputs["Factor"].default_value = 1.0
    nt.links.new(src, under.inputs[6])
    under.inputs[7].default_value = (1.12, 1.12, 1.1, 1)  # paler beneath
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    nt.links.new(up.outputs["Result"], mix.inputs["Factor"])
    nt.links.new(under.outputs[2], mix.inputs[6])
    nt.links.new(top.outputs[2], mix.inputs[7])
    nt.links.new(mix.outputs[2], b.inputs["Base Color"])


def bake_to(src, dst, kind, res, path, colour):
    img = bpy.data.images.new(os.path.basename(path), res, res, alpha=False, float_buffer=(kind == "NORMAL"))
    if not colour:
        img.colorspace_settings.name = "Non-Color"
    mat = dst.data.materials[0]
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = img
    mat.node_tree.nodes.active = node
    sc = bpy.context.scene
    sc.cycles.samples = 1 if kind == "NORMAL" else 4
    sc.render.bake.use_selected_to_active = True
    size = max(src.dimensions)
    sc.render.bake.cage_extrusion = 0.02 * size
    sc.render.bake.max_ray_distance = 0.05 * size
    sc.render.bake.margin = 4
    if kind == "DIFFUSE":
        sc.render.bake.use_pass_direct = False
        sc.render.bake.use_pass_indirect = False
        sc.render.bake.use_pass_color = True
    bpy.ops.object.select_all(action="DESELECT")
    src.select_set(True)
    dst.select_set(True)
    bpy.context.view_layer.objects.active = dst
    if kind == "NORMAL":
        bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT")
    else:
        bpy.ops.object.bake(type=kind)
    img.filepath_raw = path
    img.file_format = "JPEG" if colour else "PNG"
    if kind == "NORMAL":
        sc.render.image_settings.color_depth = "16"
    img.save()
    mat.node_tree.nodes.remove(node)
    return path


def finished_material(name, files):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    def tex(p, colour):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(p)
        if not colour:
            t.image.colorspace_settings.name = "Non-Color"
        return t
    nt.links.new(tex(files["colour"], True).outputs["Color"], b.inputs["Base Color"])
    nt.links.new(tex(files["roughness"], False).outputs["Color"], b.inputs["Roughness"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tex(files["normal"], False).outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    b.inputs["Metallic"].default_value = 0.0
    return m


def unwrap(obj, res):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    while obj.data.uv_layers:
        obj.data.uv_layers.remove(obj.data.uv_layers[0])
    obj.data.uv_layers.new(name="UVMap")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=4.0 / res)
    bpy.ops.object.mode_set(mode="OBJECT")


def main():
    a = parse()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gpu_cycles()
    bpy.ops.import_scene.gltf(filepath=a.source)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    scan = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in [o for o in bpy.data.objects if o.type != "MESH"]:
        bpy.data.objects.remove(o, do_unlink=True)
    # the recoloured colour, and varnish by facing
    mat = scan.material_slots[0].material
    b = next(n for n in mat.node_tree.nodes if n.bl_idname == "ShaderNodeBsdfPrincipled")
    cn = b.inputs["Base Color"].links[0].from_node
    cn.image = bpy.data.images.load(a.colour)
    varnish(mat, a.varnish)

    bpy.ops.object.select_all(action="DESELECT")
    scan.select_set(True)
    bpy.context.view_layer.objects.active = scan
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.separate(type="LOOSE")
    bpy.ops.object.mode_set(mode="OBJECT")
    parts = [o for o in bpy.data.objects if o.type == "MESH"]
    log(f"{len(parts)} loose parts in the scan")

    # measure and choose by shape
    cand = []
    for o in parts:
        P = np.array([o.matrix_world @ v.co for v in o.data.vertices])
        if len(P) < 60:
            continue
        ax = axes_of(P)
        if ax[2] < a.min_c:
            continue
        ba, cb = ax[1] / ax[0], ax[2] / ax[1]
        inside = a.ba[0] <= ba <= a.ba[1] and a.cb[0] <= cb <= a.cb[1]
        mid_ba, mid_cb = sum(a.ba) / 2, sum(a.cb) / 2
        cand.append((0 if inside else 1, abs(math.log(ba / mid_ba)) + abs(math.log(cb / mid_cb)), o.name, ax))
    cand.sort()
    chosen = cand[:a.count]
    log(f"{len(cand)} big enough, {sum(1 for c in chosen if c[0] == 0)} of the {len(chosen)} chosen inside the shape window")
    with open(a.credit) as f:
        src_credit = json.load(f)

    for i, (_, _, oname, ax) in enumerate(chosen, 1):
        name = f"{a.prefix}-{i:02d}"
        out = os.path.join(a.out_root, name)
        os.makedirs(os.path.join(out, "textures"), exist_ok=True)
        part = bpy.data.objects[oname]
        P = np.array([v.co for v in part.data.vertices])
        R = rest_rotation(P, i)
        c = P.mean(axis=0)
        M = Matrix(R.tolist()).to_4x4() @ Matrix.Translation((-c[0], -c[1], -c[2]))
        part.data.transform(M)
        vs = np.array([v.co for v in part.data.vertices])
        cx, cy = (vs[:, 0].min() + vs[:, 0].max()) / 2, (vs[:, 1].min() + vs[:, 1].max()) / 2
        part.data.transform(Matrix.Translation((-cx, -cy, -vs[:, 2].min())))
        part.data.update()

        # the finished clast: its own mesh, its own UVs, maps baked from the scan
        fin = part.copy()
        fin.data = part.data.copy()
        fin.name = name
        bpy.context.scene.collection.objects.link(fin)
        unwrap(fin, a.res)
        fin.data.materials.clear()
        tmp = bpy.data.materials.new("bake")
        tmp.use_nodes = True
        fin.data.materials.append(tmp)
        files = {
            "colour": bake_to(part, fin, "DIFFUSE", a.res, os.path.join(out, "textures", f"{name}_colour.jpg"), True),
            "roughness": bake_to(part, fin, "ROUGHNESS", a.res, os.path.join(out, "textures", f"{name}_roughness.png"), False),
            "normal": bake_to(part, fin, "NORMAL", a.res, os.path.join(out, "textures", f"{name}_normal.png"), False),
        }
        fin.data.materials.clear()
        fin.data.materials.append(finished_material(name, files))
        for p in fin.data.polygons:
            p.use_smooth = True

        light = fin.copy()
        light.data = fin.data.copy()
        light.name = f"{name}_light"
        bpy.context.scene.collection.objects.link(light)
        tris = sum(len(p.vertices) - 2 for p in fin.data.polygons)
        if tris > a.light_tris:
            dec = light.modifiers.new("dec", "DECIMATE")
            dec.ratio = a.light_tris / tris
            dec.use_collapse_triangulate = True
            bpy.ops.object.select_all(action="DESELECT")
            light.select_set(True)
            bpy.context.view_layer.objects.active = light
            bpy.ops.object.modifier_apply(modifier=dec.name)
        lfiles = {}
        for k, p in files.items():
            img = bpy.data.images.load(p)
            img.scale(a.light_res, a.light_res)
            lp = os.path.join(out, "textures", f"{name}_light_{k}{os.path.splitext(p)[1]}")
            img.filepath_raw = lp
            img.save()
            lfiles[k] = lp
        light.data.materials.clear()
        light.data.materials.append(finished_material(f"{name}_light", lfiles))

        hull = convex_proxy(light, a.hull)
        for obj, fname, prim in ((fin, f"{name}.usd", name), (light, f"{name}_light.usd", f"{name}_light")):
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            export_usd(os.path.join(out, fname), prim, hull)
        write_proxy(os.path.join(out, "proxy.usd"), name, hull)
        bpy.ops.object.select_all(action="DESELECT")
        light.select_set(True)
        bpy.context.view_layer.objects.active = light
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, f"{name}.gltf"), export_format="GLTF_SEPARATE", use_selection=True,
                                  export_texture_dir="textures", export_image_format="NONE", export_yup=True, export_apply=True)

        bnd, axes = bounds(fin)
        ltris = sum(len(p.vertices) - 2 for p in light.data.polygons)
        meta = {"name": name, "family": "clast", "bed": a.bed, "from": src_credit["id"],
                "frame": "metres, y up (the c axis), front +z, origin on the ground under the footprint's middle; laid on its flattest face",
                "bounds": bnd, "axes": axes, "b_over_a": round(axes["b"] / axes["a"], 3), "c_over_b": round(axes["c"] / axes["b"], 3),
                "full": {"file": f"{name}.usd", "triangles": tris, "maps_px": a.res, "texels_per_metre": texels_per_metre(fin, a.res)},
                "light": {"file": f"{name}_light.usd", "gltf": f"{name}.gltf", "triangles": ltris, "maps_px": a.light_res},
                "proxy": {"file": "proxy.usd", "prim": f"/{prim_name(name)}/proxy", "triangles": len(hull[1])},
                "varnish": f"what faces up darker and warmer by {a.varnish}, beneath paler"}
        with open(os.path.join(out, "meta.json"), "w") as f:
            json.dump(meta, f, indent=1)
        credit = {"name": name, "source": src_credit["source"], "author": ", ".join(src_credit.get("authors", [])),
                  "licence": src_credit.get("licence", "CC0 1.0"), "link": src_credit["source"],
                  "changed": f"one stone of the scan, separated, laid at rest, its colour moved to our {a.bed} with varnish on top; its own maps baked; a light version",
                  "size": {"measured": {"bounds_m": bnd, **axes}, "true": {"rule": "the scanned stone's own size; placement scales clasts by b"}, "within": True}}
        with open(os.path.join(out, "credit.json"), "w") as f:
            json.dump(credit, f, indent=1)
        log(f"{name}: {axes['a'] * 100:.1f} x {axes['b'] * 100:.1f} x {axes['c'] * 100:.1f} cm, b/a {meta['b_over_a']}, c/b {meta['c_over_b']}, "
            f"{tris} / {ltris} triangles, hull {len(hull[1])}")
        for o in (fin, light, part):
            bpy.data.objects.remove(o, do_unlink=True)


main()
