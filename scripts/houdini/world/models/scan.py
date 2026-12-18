"""A scanned stone made one of ours: its scanned size kept, its colour moved to our bed, a light version baked.

Run inside Blender (5.2):

    blender -b --python scan.py -- --source <scan .gltf> --credit <source.json> --colour <recoloured map>
        --out <models/<name>> --name <name> --bed <bed> [--light-tris 2500] [--light-res 2048]

Writes into `--out`:
- `<name>.usd`: the full scan, for any stone that can lie within 10 m of a camera,
  with its collision proxy at `/<prim>/proxy`;
- `<name>_light.usd` and `<name>.gltf`: the light version for the thousands,
  fewer triangles and smaller maps, its normal baked from the full scan;
- `proxy.usd`, `textures/`, `meta.json`, `credit.json` (with the measured size
  beside the size the scan was taken at).

Nothing is scaled: a scan's size is a measurement. Only its colour moves.
"""

import argparse
import json
import os
import shutil
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from usdout import log, prim_name, convex_proxy, texels_per_metre, export_usd, write_proxy, bounds  # noqa: E402


def parse():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--source", required=True)
    p.add_argument("--credit", required=True)
    p.add_argument("--colour", required=True)
    p.add_argument("--recolour-report", default=None)
    p.add_argument("--out", required=True)
    p.add_argument("--name", required=True)
    p.add_argument("--bed", required=True)
    p.add_argument("--light-tris", type=int, default=2500)
    p.add_argument("--light-res", type=int, default=2048)
    p.add_argument("--skirt", type=float, default=0.04, help="metres above the lowest point where flat faces are the scan's ground")
    p.add_argument("--skirt-up", type=float, default=0.3, help="the ground grows through faces whose normal's z is above this")
    p.add_argument("--skirt-rise", type=float, default=0.25, help="... and whose middle is below this share of the stone's height")
    return p.parse_args(argv)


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
        log("GPU not available, baking on the processor:", e)
    sc.cycles.samples = 1


def principled(obj):
    for slot in obj.material_slots:
        m = slot.material
        if m and m.node_tree:
            for n in m.node_tree.nodes:
                if n.bl_idname == "ShaderNodeBsdfPrincipled":
                    return m, n
    raise RuntimeError("the scan has no Principled material")


def image_into(node_socket):
    """The image node feeding a socket, through a normal map or a separate node if there is one."""
    if not node_socket.is_linked:
        return None
    n = node_socket.links[0].from_node
    for _ in range(4):
        if n.bl_idname == "ShaderNodeTexImage":
            return n
        ins = [i for i in n.inputs if i.is_linked]
        if not ins:
            return None
        n = ins[-1].links[0].from_node if n.bl_idname == "ShaderNodeNormalMap" else ins[0].links[0].from_node
    return None


def main():
    a = parse()
    os.makedirs(os.path.join(a.out, "textures"), exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gpu_cycles()
    bpy.ops.import_scene.gltf(filepath=a.source)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in bpy.data.objects:
        o.select_set(False)
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    full = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in [o for o in bpy.data.objects if o.type != "MESH"]:
        bpy.data.objects.remove(o, do_unlink=True)
    full.name = a.name

    # The scan's own ground: a skirt round the stone's foot, flat where it lies
    # on the ground and tilted where it rides up over sand. Seeds are faces lying
    # flat (normal within about 35 degrees of up) within `skirt` of the lowest
    # point; from them the cut grows through every touching face that still
    # faces up (normal z above `skirt_up`) and lies low (below `skirt_rise` of
    # the stone's height). A stone's own foot bulges out and faces sideways or
    # down, so the growth stops there. Then only the largest connected piece is
    # kept (scraps of ground go), and the hole underneath is closed.
    skirt_faces = 0
    _, axes_as_scanned = bounds(full)
    if a.skirt > 0:
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(full.data)
        # a glTF splits points at its UV seams: join them (the UVs live on the
        # corners and stay), or a stone falls apart into crumbs for the piece test
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bm.faces.ensure_lookup_table()
        zs = [v.co.z for v in bm.verts]
        z0, z1 = min(zs), max(zs)
        rise = a.skirt_rise * (z1 - z0)
        centre_z = {f.index: f.calc_center_median().z - z0 for f in bm.faces}
        seeds = [f for f in bm.faces if f.normal.z > 0.82 and centre_z[f.index] < a.skirt]
        dead = set(f.index for f in seeds)
        todo = list(seeds)
        while todo:
            f = todo.pop()
            for e in f.edges:
                for g in e.link_faces:
                    if g.index in dead:
                        continue
                    if g.normal.z > a.skirt_up and centre_z[g.index] < rise:
                        dead.add(g.index)
                        todo.append(g)
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in dead], context="FACES")
        bm.faces.index_update()
        bm.faces.ensure_lookup_table()
        seen, pieces = set(), []
        for f in bm.faces:
            if f.index in seen:
                continue
            piece, stack = [], [f]
            seen.add(f.index)
            while stack:
                h = stack.pop()
                piece.append(h)
                for e in h.edges:
                    for g in e.link_faces:
                        if g.index not in seen:
                            seen.add(g.index)
                            stack.append(g)
            pieces.append(piece)
        # a scan of a pile is several stones: keep every piece that stands up,
        # drop the ones that stay low (ground) or are tiny (crumbs of it)
        total = sum(len(p) for p in pieces)
        def scrap(p):
            top = max(v.co.z for f in p for v in f.verts) - z0
            return len(p) < 0.01 * total or top < rise
        gone = [p for p in pieces if scrap(p)]
        scraps = [f for p in gone for f in p]
        bmesh.ops.delete(bm, geom=scraps, context="FACES")
        loose = [v for v in bm.verts if not v.link_faces]
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
        # close the underside, so no light leaks in and no edge shows
        open_edges = [e for e in bm.edges if e.is_boundary]
        filled = bmesh.ops.holes_fill(bm, edges=open_edges, sides=0)
        bmesh.ops.triangulate(bm, faces=filled["faces"])
        skirt_faces = len(dead) + len(scraps)
        bm.to_mesh(full.data)
        bm.free()
        log(f"skirt: {len(dead)} faces of the scan's own ground and {len(scraps)} in {len(gone)} scraps taken off, {len(pieces) - len(gone)} pieces kept; "
            f"{len(open_edges)} open edges closed underneath")

    # the site's frame: the footprint's middle at the origin, the lowest point on the ground
    vs = [v.co for v in full.data.vertices]
    cx = (min(v.x for v in vs) + max(v.x for v in vs)) / 2
    cy = (min(v.y for v in vs) + max(v.y for v in vs)) / 2
    z0 = min(v.z for v in vs)
    full.data.transform(__import__("mathutils").Matrix.Translation((-cx, -cy, -z0)))
    full.data.update()
    full_tris = sum(len(p.vertices) - 2 for p in full.data.polygons)

    # maps: the recoloured colour in place of the scan's own; the rest copied as they are
    mat, bsdf = principled(full)
    files = {}
    colour_node = image_into(bsdf.inputs["Base Color"])
    ext = os.path.splitext(a.colour)[1]
    dst = os.path.join(a.out, "textures", f"{a.name}_colour{ext}")
    shutil.copyfile(a.colour, dst)
    colour_node.image = bpy.data.images.load(dst)
    files["colour"] = dst
    for role, sock in (("roughness", "Roughness"), ("normal", "Normal"), ("metal", "Metallic")):
        n = image_into(bsdf.inputs[sock])
        if n and n.image and n.image.filepath:
            srcp = bpy.path.abspath(n.image.filepath)
            if os.path.exists(srcp):
                d = os.path.join(a.out, "textures", f"{a.name}_{role}{os.path.splitext(srcp)[1]}")
                if not os.path.exists(d):
                    shutil.copyfile(srcp, d)
                n.image.filepath = d
                files.setdefault(role, d)
    res_full = colour_node.image.size[0]
    log(f"{a.name}: {full_tris} triangles, maps {res_full} px: {', '.join(files)}")

    # the light version: collapsed, its UVs kept, its normal baked from the full scan
    bpy.ops.object.select_all(action="DESELECT")
    full.select_set(True)
    bpy.context.view_layer.objects.active = full
    bpy.ops.object.duplicate()
    light = bpy.context.view_layer.objects.active
    light.name = f"{a.name}_light"
    if full_tris > a.light_tris:
        dec = light.modifiers.new("dec", "DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = a.light_tris / full_tris
        dec.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=dec.name)
    bpy.ops.object.shade_smooth()
    light_tris = sum(len(p.vertices) - 2 for p in light.data.polygons)
    lmat = mat.copy()
    lmat.name = f"{a.name}_light"
    light.data.materials.clear()
    light.data.materials.append(lmat)
    lb = next(n for n in lmat.node_tree.nodes if n.bl_idname == "ShaderNodeBsdfPrincipled")
    # colour, roughness, metal: the full maps, smaller
    for role, sock in (("colour", "Base Color"), ("roughness", "Roughness"), ("metal", "Metallic")):
        n = image_into(lb.inputs[sock])
        if not n or not n.image:
            continue
        img = n.image.copy()
        img.scale(a.light_res, a.light_res)
        p = os.path.join(a.out, "textures", f"{a.name}_light_{role}{'.jpg' if role == 'colour' else '.png'}")
        img.filepath_raw = p
        img.file_format = "JPEG" if role == "colour" else "PNG"
        img.save()
        n.image = img
        files[f"light_{role}"] = p
    # normal: baked from the full scan onto the light one
    nimg = bpy.data.images.new(f"{a.name}_light_normal", a.light_res, a.light_res, alpha=False, float_buffer=True)
    nimg.colorspace_settings.name = "Non-Color"
    tgt = lmat.node_tree.nodes.new("ShaderNodeTexImage")
    tgt.image = nimg
    lmat.node_tree.nodes.active = tgt
    sc = bpy.context.scene
    sc.render.bake.use_selected_to_active = True
    size = max(full.dimensions)
    sc.render.bake.cage_extrusion = 0.01 * size
    sc.render.bake.max_ray_distance = 0.03 * size
    sc.render.bake.margin = 8
    bpy.ops.object.select_all(action="DESELECT")
    full.select_set(True)
    light.select_set(True)
    bpy.context.view_layer.objects.active = light
    bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT")
    p = os.path.join(a.out, "textures", f"{a.name}_light_normal.png")
    nimg.filepath_raw = p
    nimg.file_format = "PNG"
    sc.render.image_settings.color_depth = "16"
    nimg.save()
    files["light_normal"] = p
    nn = image_into(lb.inputs["Normal"])
    if nn:
        nn.image = bpy.data.images.load(p)
        nn.image.colorspace_settings.name = "Non-Color"
    lmat.node_tree.nodes.remove(tgt)
    log(f"light: {light_tris} triangles, maps {a.light_res} px")

    # out
    hull = convex_proxy(light, 300)
    bpy.ops.object.select_all(action="DESELECT")
    full.select_set(True)
    bpy.context.view_layer.objects.active = full
    export_usd(os.path.join(a.out, f"{a.name}.usd"), a.name, hull)
    bpy.ops.object.select_all(action="DESELECT")
    light.select_set(True)
    bpy.context.view_layer.objects.active = light
    export_usd(os.path.join(a.out, f"{a.name}_light.usd"), f"{a.name}_light", hull)
    write_proxy(os.path.join(a.out, "proxy.usd"), a.name, hull)
    bpy.ops.export_scene.gltf(filepath=os.path.join(a.out, f"{a.name}.gltf"), export_format="GLTF_SEPARATE", use_selection=True,
                              export_texture_dir="textures", export_image_format="NONE", export_yup=True, export_apply=True)

    # measured, against the size it was scanned at
    with open(a.credit) as f:
        src = json.load(f)
    bnd, axes = bounds(full)
    dims = src.get("dimensions_mm")
    true_axes = sorted([d / 1000.0 for d in dims], reverse=True) if dims else None
    within = None
    if true_axes:
        # the scale kept: the stone before its skirt was cut, against the scan's measured size
        mine = [axes_as_scanned["a"], axes_as_scanned["b"], axes_as_scanned["c"]]
        within = all(abs(m / t - 1) <= 0.05 for m, t in zip(mine, true_axes) if t > 0)
    tpm_full = texels_per_metre(full, res_full)
    tpm_light = texels_per_metre(light, a.light_res)
    rec = {}
    if a.recolour_report and os.path.exists(a.recolour_report):
        with open(a.recolour_report) as f:
            rec = json.load(f)
    rel = {k: os.path.relpath(v, a.out).replace("\\", "/") for k, v in files.items()}
    meta = {"name": a.name, "bed": a.bed, "from": src["id"], "frame": "metres, y up, front +z, origin on the ground under the footprint's middle",
            "bounds": bnd, "axes": axes, "b_over_a": round(axes["b"] / axes["a"], 3), "c_over_b": round(axes["c"] / axes["b"], 3),
            "full": {"file": f"{a.name}.usd", "triangles": full_tris, "maps_px": res_full, "texels_per_metre": tpm_full, "use_within_m": 10},
            "light": {"file": f"{a.name}_light.usd", "gltf": f"{a.name}.gltf", "triangles": light_tris, "maps_px": a.light_res, "texels_per_metre": tpm_light},
            "proxy": {"file": "proxy.usd", "prim": f"/{prim_name(a.name)}/proxy", "triangles": len(hull[1])},
            "maps": rel, "sink": round(0.06 * axes["c"], 3)}
    with open(os.path.join(a.out, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    credit = {
        "name": a.name, "source": src["source"], "author": ", ".join(src.get("authors", [])), "licence": src.get("licence", "CC0 1.0"),
        "link": src["source"], "scan": src.get("name"), "resolution": src.get("resolution"),
        "changed": f"colour moved to our {a.bed} (recolour.py: the scan's luminance kept, its hue replaced, green taken out); "
                   f"the scan's own ground skirt taken off ({skirt_faces} faces); placed on the site's frame; a light version of {light_tris} triangles with its normal baked from the full scan; size unchanged",
        "recolour": {k: rec[k] for k in ("scan_median_luminance", "green_share", "mean_albedo_out", "bed") if k in rec},
        "size": {"measured": {"bounds_m": bnd, **axes, "before_skirt_cut": axes_as_scanned},
                 "true": {"rule": "the size it was scanned at (Poly Haven's measured dimensions, its ground skirt included): within 5% before the cut", "axes_m": true_axes},
                 "within": within},
        "texels_per_metre": {"full": tpm_full, "light": tpm_light},
    }
    with open(os.path.join(a.out, "credit.json"), "w") as f:
        json.dump(credit, f, indent=1)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.out, "work.blend"))
    log(f"{a.name}: {axes['a']:.2f} x {axes['b']:.2f} x {axes['c']:.2f} m (scanned {true_axes}), within: {within}, "
        f"texels a metre {tpm_full} full, {tpm_light} light")


main()
