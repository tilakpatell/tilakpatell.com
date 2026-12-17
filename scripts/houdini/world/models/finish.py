"""From a high model to a finished one: the low model, its maps and its files.

Run inside Blender (5.2):

    blender -b -t 5 --python finish.py -- --work <model>/work --out <model>
        [--recipe models.json] [--res 4096] [--low 30000] [--samples 32]

In `work/`: `high.usd` (or `high.ply`) with the per-point wear attributes
rocks.py writes (fresh, joint, old, chip, bedh, cavity), `low.usd` when the
shape step made one, and `meta.json`. Out:

    <model>/<name>.usda          the finished model for the Houdini scene
    <model>/<name>.gltf (+ .bin)  the clean source the web's cuts are made from
    <model>/textures/<name>_<map>.png    colour, normal, height, roughness,
                                         metal, occlusion; height also .exr
    <model>/credit.json, <model>/meta.json (updated)

Every map is baked from the high model onto the low one. Colour is the
material's own colour (no light in it): a scan for the grain, tinted to the
family's colours, with wear that has a cause:

- fresh breaks and chip scars are pale (`look.fresh`); old faces carry the
  family's weathered colour and patchy desert varnish (`look.varnish`);
  joints and partings are iron-stained;
- the band within half a metre of the ground is sandblasted: no varnish,
  lighter, smoother;
- tops are bleached, and dust lies in hollows and on what faces up.

Height is the distance from the low surface to the high one along the low
normal, in metres (`.exr`), and as a 16-bit PNG about 0.5 with its scale in
meta.json.
"""

import argparse
import json
import math
import os
import sys
import time

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE = os.path.normpath(os.path.join(HERE, "..", "recipes", "tatooine", "models.json"))


def log(*a):
    print(time.strftime("[%H:%M:%S]"), *a, flush=True)


def parse():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--work", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--recipe", default=RECIPE)
    p.add_argument("--res", type=int, default=0)
    p.add_argument("--low", type=int, default=0)
    p.add_argument("--samples", type=int, default=32)
    p.add_argument("--keep-blend", action="store_true")
    p.add_argument("--no-near", action="store_true", help="write no near version")
    p.add_argument("--near-voxel", type=float, default=0.0045, help="write a near version when the high's voxel is at most this (metres)")
    return p.parse_args(argv)


# ------------------------------------------------------------- reading

def import_mesh(path):
    before = set(bpy.data.objects)
    ext = os.path.splitext(path)[1].lower()
    if ext in (".usd", ".usda", ".usdc"):
        try:
            bpy.ops.wm.usd_import(filepath=path, import_materials=False, import_usd_preview=False, attr_import_mode="ALL")
        except TypeError:
            bpy.ops.wm.usd_import(filepath=path)
    elif ext == ".ply":
        bpy.ops.wm.ply_import(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    else:
        raise SystemExit(f"cannot read {path}")
    objs = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    if len(objs) != 1:
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
    o = objs[0]
    # object space is world space, z up, so the wear that reads height is right
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    log(f"read {os.path.basename(path)}: {len(o.data.polygons)} faces; attributes {[a.name for a in o.data.attributes]}")
    return o


def find(work, stem):
    for ext in (".usd", ".usdc", ".usda", ".ply", ".obj"):
        p = os.path.join(work, stem + ext)
        if os.path.exists(p):
            return p
    return None


# ------------------------------------------------------------- the low model

def make_low(high, target):
    bpy.ops.object.select_all(action="DESELECT")
    high.select_set(True)
    bpy.context.view_layer.objects.active = high
    bpy.ops.object.duplicate()
    low = bpy.context.object
    low.name = "low"
    tris = sum(len(p.vertices) - 2 for p in low.data.polygons)
    if tris > target:
        m = low.modifiers.new("decimate", "DECIMATE")
        m.decimate_type = "COLLAPSE"
        m.ratio = target / tris
        m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=m.name)
    for a in list(low.data.attributes):
        if a.name in ("fresh", "joint", "old", "chip", "bedh", "cavity", "Cd", "wear", "Col"):
            low.data.attributes.remove(a)
    log(f"low: {sum(len(p.vertices) - 2 for p in low.data.polygons)} triangles from {tris}")
    return low


def unwrap(low, res):
    bpy.ops.object.select_all(action="DESELECT")
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    margin = 8.0 / res
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=margin, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    try:
        bpy.ops.uv.pack_islands(rotate=True, margin=margin, shape_method="CONCAVE")
    except TypeError:
        bpy.ops.uv.pack_islands(rotate=True, margin=margin)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth()


# ------------------------------------------------------------- the material on the high

def load_image(path, colour):
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    return img


def mean_colour(img):
    a = np.empty(len(img.pixels), dtype=np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(-1, 4)[::97, :3]
    return a.mean(axis=0)


class Nodes:
    def __init__(self, mat):
        self.nt = mat.node_tree
        self.n = self.nt.nodes
        self.l = self.nt.links

    def new(self, kind, **inputs):
        node = self.n.new(kind)
        for k, v in inputs.items():
            if k.startswith("_"):
                setattr(node, k[1:], v)
            else:
                self.set(node.inputs[k], v)
        return node

    def set(self, socket, v):
        if hasattr(v, "bl_idname") or isinstance(v, bpy.types.NodeSocket):
            self.l.new(v if isinstance(v, bpy.types.NodeSocket) else v.outputs[0], socket)
        else:
            socket.default_value = v

    def math(self, op, a, b=0.0, clamp=False):
        m = self.n.new("ShaderNodeMath")
        m.operation = op
        m.use_clamp = clamp
        self.set(m.inputs[0], a)
        self.set(m.inputs[1], b)
        return m.outputs[0]

    def mix(self, fac, a, b):
        m = self.n.new("ShaderNodeMix")
        m.data_type = "RGBA"
        self.set(m.inputs["Factor"], fac)
        self.set(m.inputs[6], a)
        self.set(m.inputs[7], b)
        return m.outputs[2]

    def attr(self, name):
        a = self.n.new("ShaderNodeAttribute")
        a.attribute_name = name
        return a.outputs["Fac"]


def scan_textures(nd, scan, metres):
    """The scan box-projected in object space at its real size."""
    tc = nd.new("ShaderNodeTexCoord")
    mp = nd.new("ShaderNodeMapping")
    s = 1.0 / metres
    mp.inputs["Scale"].default_value = (s, s, s)
    nd.l.new(tc.outputs["Object"], mp.inputs["Vector"])
    out = {}
    for key, file, colour in (("diff", "diff.jpg", True), ("rough", "rough.jpg", False), ("nor", "nor_gl.jpg", False)):
        p = os.path.join(scan, file)
        if not os.path.exists(p):
            continue
        t = nd.n.new("ShaderNodeTexImage")
        t.image = load_image(p, colour)
        t.projection = "BOX"
        t.projection_blend = 0.25
        nd.l.new(mp.outputs["Vector"], t.inputs["Vector"])
        out[key] = t
    return out


def rock_material(high, look, scans, meta):
    scan = scans[look["scan"]]
    mat = bpy.data.materials.new("bake")
    mat.use_nodes = True
    nd = Nodes(mat)
    bsdf = nd.n["Principled BSDF"]
    tx = scan_textures(nd, scan["path"], scan["metres"])
    mean = mean_colour(tx["diff"].image)
    gain = lambda rgb: tuple(float(c / max(m, 1e-3)) for c, m in zip(rgb, mean)) + (1.0,)
    # the scan's own patches (lichen, a darker stone) belong to another rock:
    # keep its grain, pull its contrast toward its mean
    flat = nd.n.new("ShaderNodeMix")
    flat.data_type = "RGBA"
    flat.inputs["Factor"].default_value = 1.0 - look.get("scan_contrast", 0.5)
    nd.l.new(tx["diff"].outputs["Color"], flat.inputs[6])
    flat.inputs[7].default_value = tuple(float(c) for c in mean) + (1.0,)

    def tinted(rgb):
        m = nd.n.new("ShaderNodeMix")
        m.data_type = "RGBA"
        m.blend_type = "MULTIPLY"
        m.inputs["Factor"].default_value = 1.0
        nd.l.new(flat.outputs[2], m.inputs[6])
        m.inputs[7].default_value = gain(rgb)
        return m.outputs[2]

    old_c = tinted(look["old"])
    fresh_c = tinted(look["fresh"])
    varnish_c = tinted(look["varnish"])
    stain_c = tinted(look.get("stain", [0.58, 0.4, 0.26]))
    dust_c = tinted(look.get("dust", [0.69, 0.56, 0.42]))

    fresh = nd.attr("fresh")
    joint = nd.attr("joint")
    old = nd.attr("old")
    # height above the ground in object space (z after import is up)
    sep = nd.new("ShaderNodeSeparateXYZ")
    geo_pos = nd.new("ShaderNodeTexCoord")
    nd.l.new(geo_pos.outputs["Object"], sep.inputs[0])
    z = sep.outputs["Z"]
    blast = nd.math("SUBTRACT", 1.0, nd.math("DIVIDE", z, 0.5, clamp=True), clamp=True)  # 1 at the ground, 0 at 0.5 m
    blast = nd.math("POWER", blast, 0.7)
    # varnish: patchy, on old faces, not where the sand blasts it off
    vn = nd.new("ShaderNodeTexNoise", Scale=1.4, Detail=6.0, Roughness=0.62)
    rng = nd.new("ShaderNodeMapRange")
    nd.l.new(vn.outputs["Fac"], rng.inputs["Value"])
    rng.inputs["From Min"].default_value = 0.42
    rng.inputs["From Max"].default_value = 0.66
    varnish = nd.math("MULTIPLY", nd.math("MULTIPLY", rng.outputs[0], old), nd.math("SUBTRACT", 1.0, blast, clamp=True))
    varnish = nd.math("MULTIPLY", varnish, look.get("varnish_amount", 0.75))

    col = old_c
    col = nd.mix(varnish, col, varnish_c)
    col = nd.mix(nd.math("MULTIPLY", joint, 0.7), col, stain_c)
    col = nd.mix(fresh, col, fresh_c)
    # laminae: faint banding up the bed
    bedh = nd.attr("bedh")
    per = meta.get("lamina_period", 0.03) * 3
    band = nd.math("SINE", nd.math("MULTIPLY", bedh, 6.2831853 / max(per, 1e-3)))
    band = nd.math("MULTIPLY", band, 0.05)
    hsv = nd.new("ShaderNodeHueSaturation")
    nd.l.new(col, hsv.inputs["Color"])
    nd.l.new(nd.math("ADD", 1.0, band), hsv.inputs["Value"])
    col = hsv.outputs["Color"]
    # sandblasted band: lighter, the grain dulled
    light_band = nd.new("ShaderNodeHueSaturation")
    nd.l.new(col, light_band.inputs["Color"])
    nd.l.new(nd.math("ADD", 1.0, nd.math("MULTIPLY", blast, 0.12)), light_band.inputs["Value"])
    nd.l.new(nd.math("SUBTRACT", 1.0, nd.math("MULTIPLY", blast, 0.2)), light_band.inputs["Saturation"])
    col = light_band.outputs["Color"]
    # dust in hollows and on what faces up; bleaching on top
    ao = nd.new("ShaderNodeAmbientOcclusion", Distance=max(0.02, meta["size"][1] * 0.08))
    ao.samples = 16
    hollow = nd.math("SUBTRACT", 1.0, ao.outputs["AO"], clamp=True)
    hollow = nd.math("POWER", hollow, 1.5)
    nrm = nd.new("ShaderNodeNewGeometry")
    nsep = nd.new("ShaderNodeSeparateXYZ")
    nd.l.new(nrm.outputs["Normal"], nsep.inputs[0])
    up = nd.math("POWER", nd.math("MAXIMUM", nsep.outputs["Z"], 0.0), 6.0)
    dn = nd.new("ShaderNodeTexNoise", Scale=9.0, Detail=8.0, Roughness=0.7)
    dust_patch = nd.new("ShaderNodeMapRange")
    nd.l.new(dn.outputs["Fac"], dust_patch.inputs["Value"])
    dust_patch.inputs["From Min"].default_value = 0.45
    dust_patch.inputs["From Max"].default_value = 0.6
    dust = nd.math("MAXIMUM", nd.math("MULTIPLY", hollow, 0.9), nd.math("MULTIPLY", up, dust_patch.outputs[0]))
    dust = nd.math("MULTIPLY", dust, look.get("dust_amount", 0.55))
    top = nd.new("ShaderNodeHueSaturation")
    nd.l.new(col, top.inputs["Color"])
    nd.l.new(nd.math("ADD", 1.0, nd.math("MULTIPLY", nsep.outputs["Z"], 0.06)), top.inputs["Value"])
    col = nd.mix(dust, top.outputs["Color"], dust_c)
    nd.l.new(col, bsdf.inputs["Base Color"])

    # roughness: the scan's, in the family's range; fresh rougher, sandblast smoother
    rr = nd.new("ShaderNodeMapRange")
    nd.l.new(tx["rough"].outputs["Color"], rr.inputs["Value"])
    rr.inputs["To Min"].default_value, rr.inputs["To Max"].default_value = look["rough"]
    rough = nd.math("ADD", rr.outputs[0], nd.math("MULTIPLY", fresh, 0.05))
    rough = nd.math("SUBTRACT", rough, nd.math("MULTIPLY", blast, 0.12))
    rough = nd.math("ADD", rough, nd.math("MULTIPLY", dust, 0.08), clamp=True)
    nd.l.new(rough, bsdf.inputs["Roughness"])
    nm = nd.new("ShaderNodeNormalMap", Strength=0.7)
    nd.l.new(tx["nor"].outputs["Color"], nm.inputs["Color"])
    nd.l.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    high.data.materials.clear()
    high.data.materials.append(mat)
    return mat


# ------------------------------------------------------------- baking

def bake_target(low, name, res, colour, float_=False):
    img = bpy.data.images.new(name, res, res, alpha=False, float_buffer=float_)
    img.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    mat = low.data.materials[0]
    for n in mat.node_tree.nodes:
        n.select = False
    t = mat.node_tree.nodes.get("bake_target") or mat.node_tree.nodes.new("ShaderNodeTexImage")
    t.name = "bake_target"
    t.image = img
    t.select = True
    mat.node_tree.nodes.active = t
    return img


def bake(kind, high, low, img, extrusion, selected=True, **kw):
    sc = bpy.context.scene
    bpy.ops.object.select_all(action="DESELECT")
    if selected:
        high.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    b = sc.render.bake
    b.use_selected_to_active = selected
    b.cage_extrusion = extrusion
    b.max_ray_distance = extrusion * 2.5
    b.margin = 16
    b.margin_type = "EXTEND"
    t0 = time.time()
    bpy.ops.object.bake(type=kind, **kw)
    log(f"  {img.name}: {time.time() - t0:.0f} s")


def save(img, path, depth="8", fmt="PNG"):
    img.filepath_raw = path
    img.file_format = fmt
    sc = bpy.context.scene
    s = sc.render.image_settings
    s.file_format = fmt
    s.color_depth = depth
    if fmt == "OPEN_EXR":
        s.exr_codec = "ZIP"
    img.save_render(path, scene=sc)


def pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def set_pixels(img, a):
    img.pixels.foreach_set(a.astype(np.float32).ravel())
    img.update()


def emission_material(name, out_socket_builder):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nd = Nodes(m)
    for n in list(nd.n):
        if n.bl_idname != "ShaderNodeOutputMaterial":
            nd.n.remove(n)
    em = nd.new("ShaderNodeEmission", Strength=1.0)
    nd.l.new(out_socket_builder(nd), em.inputs["Color"])
    nd.l.new(em.outputs[0], nd.n["Material Output"].inputs["Surface"])
    return m


def position_socket(nd):
    return nd.new("ShaderNodeTexCoord").outputs["Object"]


def prim_name(name):
    """A USD prim name: letters, digits and underscores, not starting with a digit."""
    s = "".join(c if c.isalnum() or c == "_" else "_" for c in name)
    return s if not s[:1].isdigit() else "_" + s


def to_site(p):
    """Blender's z-up world to the site's frame: y up, front to +z."""
    return (float(p[0]), float(p[2]), float(-p[1]))


def convex_proxy(obj, max_tris):
    """A convex hull under max_tris triangles, for placement's settle: (points, triangles), site frame."""
    import bmesh
    bm = bmesh.new()
    for v in obj.data.vertices:
        bm.verts.new(obj.matrix_world @ v.co)
    bmesh.ops.convex_hull(bm, input=bm.verts[:])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new("proxy")
    bm.to_mesh(me)
    bm.free()
    tmp = bpy.data.objects.new("proxy", me)
    bpy.context.scene.collection.objects.link(tmp)
    if len(me.polygons) > max_tris:
        dec = tmp.modifiers.new("dec", "DECIMATE")
        dec.ratio = (max_tris - 8) / len(me.polygons)
        dec.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get()
        me2 = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    else:
        me2 = me
    # a collapsed hull can dent: hull it once more so it stays convex
    bm = bmesh.new()
    bm.from_mesh(me2)
    bmesh.ops.convex_hull(bm, input=bm.verts[:])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.verts.index_update()
    pts = [to_site(v.co) for v in bm.verts]
    tris = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    bpy.data.objects.remove(tmp, do_unlink=True)
    return pts, tris


def texels_per_metre(obj, res):
    """Texels along a metre of surface: the map's side times the root of UV area over surface area."""
    me = obj.data
    uv = me.uv_layers.active.data
    uv_area = 0.0
    for p in me.polygons:
        li = list(p.loop_indices)
        a = uv[li[0]].uv
        for i in range(1, len(li) - 1):
            b, c = uv[li[i]].uv, uv[li[i + 1]].uv
            uv_area += abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2
    surf = sum(p.area for p in me.polygons) * (obj.matrix_world.to_scale()[0] ** 2)
    return int(round(res * math.sqrt(uv_area / max(surf, 1e-9))))


def add_proxy(st, prim_path, hull):
    from pxr import UsdGeom, Vt, Gf
    pts, tris = hull
    m = UsdGeom.Mesh.Define(st, prim_path)
    m.CreatePointsAttr(Vt.Vec3fArray([Gf.Vec3f(*p) for p in pts]))
    m.CreateFaceVertexCountsAttr(Vt.IntArray([3] * len(tris)))
    m.CreateFaceVertexIndicesAttr(Vt.IntArray([i for t in tris for i in t]))
    m.CreatePurposeAttr(UsdGeom.Tokens.guide)
    m.GetPrim().SetMetadata("comment", "collision proxy: a convex hull for the settle")


def export_usd(path, name, hull):
    """Blender's USD export, turned to the site's frame, then the proxy added under the model's own prim."""
    props = bpy.ops.wm.usd_export.get_rna_type().properties.keys()
    kw = dict(filepath=path, selected_objects_only=True, export_materials=True, relative_paths=True)
    want = {"convert_orientation": True, "export_global_up_selection": "Y", "export_global_forward_selection": "NEGATIVE_Z",
            "meters_per_unit": 1.0, "export_textures_mode": "KEEP", "export_textures": False, "root_prim_path": f"/{prim_name(name)}"}
    kw.update({k: v for k, v in want.items() if k in props})
    log("usd export with", ", ".join(k for k in want if k in props))
    bpy.ops.wm.usd_export(**kw)
    from pxr import Usd, UsdGeom
    st = Usd.Stage.Open(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    root = st.GetPrimAtPath(f"/{prim_name(name)}")
    if not root:
        root = st.GetDefaultPrim() or next(iter(st.GetPseudoRoot().GetChildren()))
    st.SetDefaultPrim(root)
    add_proxy(st, root.GetPath().AppendChild("proxy"), hull)
    st.GetRootLayer().Save()


def write_proxy(path, name, hull):
    from pxr import Usd, UsdGeom
    if os.path.exists(path):
        os.remove(path)
    st = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    root = UsdGeom.Xform.Define(st, f"/{prim_name(name)}")
    st.SetDefaultPrim(root.GetPrim())
    add_proxy(st, f"/{prim_name(name)}/proxy", hull)
    st.GetRootLayer().Save()


def write_near(high, low, fin, out_dir, name):
    """`near.usd`: the high mesh with the low's UVs and the finished material, minus height."""
    import bmesh
    near = high.copy()
    near.data = high.data.copy()
    near.name = "near"
    bpy.context.scene.collection.objects.link(near)
    me = near.data
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name=low.data.uv_layers.active.name)
    dt = near.modifiers.new("uv", "DATA_TRANSFER")
    dt.object = low
    dt.use_loop_data = True
    dt.data_types_loops = {"UV"}
    dt.loop_mapping = "POLYINTERP_NEAREST"
    bpy.ops.object.select_all(action="DESELECT")
    near.select_set(True)
    bpy.context.view_layer.objects.active = near
    bpy.ops.object.modifier_apply(modifier=dt.name)
    for attr in [x.name for x in me.attributes if x.name in ("fresh", "joint", "old", "chip", "bedh", "cavity", "Cd", "wear", "Col")]:
        me.attributes.remove(me.attributes[attr])
    me.materials.clear()
    nfin = fin.copy()
    nfin.name = f"{name}_near"
    me.materials.append(nfin)
    for p in me.polygons:
        p.use_smooth = True
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    area = sum(p.area for p in me.polygons)
    edge = math.sqrt(4 * area / max(tris, 1) / math.sqrt(3))
    path = os.path.join(out_dir, "near.usd")
    props = bpy.ops.wm.usd_export.get_rna_type().properties.keys()
    kw = dict(filepath=path, selected_objects_only=True, export_materials=True, relative_paths=True)
    want = {"convert_orientation": True, "export_global_up_selection": "Y", "export_global_forward_selection": "NEGATIVE_Z",
            "meters_per_unit": 1.0, "export_textures_mode": "KEEP", "root_prim_path": f"/{prim_name(name)}_near"}
    kw.update({k: v for k, v in want.items() if k in props})
    bpy.ops.wm.usd_export(**kw)
    from pxr import Usd, UsdGeom
    st = Usd.Stage.Open(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    root = st.GetPrimAtPath(f"/{prim_name(name)}_near") or next(iter(st.GetPseudoRoot().GetChildren()))
    st.SetDefaultPrim(root)
    st.GetRootLayer().Save()
    bpy.data.objects.remove(near, do_unlink=True)
    log(f"near: {tris} triangles, mean edge {edge * 1000:.1f} mm")
    return {"file": "near.usd", "triangles": tris, "edge_mm": round(edge * 1000, 2), "use_within_m": 10}


def surface_colours(fam, shared):
    """One colour for each bed, the surfaces lane's: when it has published the
    family's bed (`look.surface`), its fresh and weathered albedo and its
    roughness replace the recipe's own."""
    look = fam["look"]
    name = look.get("surface")
    path = os.path.join(shared, "surfaces", name or "", "surface.json")
    if not name or not os.path.exists(path):
        log(f"{fam['name']}: the recipe's own colours (no surface published for it)")
        return
    with open(path, encoding="utf-8") as f:
        doc = json.load(f)

    def find(o):
        if isinstance(o, dict):
            if isinstance(o.get("albedo"), dict) and "fresh" in o["albedo"] and "weathered" in o["albedo"]:
                return o
            for v in o.values():
                r = find(v)
                if r:
                    return r
        return None

    s = find(doc)
    if not s:
        log(f"{fam['name']}: {path} has no fresh and weathered albedo; the recipe's own colours")
        return
    alb = s["albedo"]
    look["fresh"] = alb["fresh"]
    look["old"] = alb["weathered"]
    if "sandInJoints" in alb:
        look["dust"] = alb["sandInJoints"]
    if isinstance(s.get("roughness"), list):
        look["rough"] = s["roughness"]
    log(f"{fam['name']}: colours from surfaces/{name} (fresh {alb['fresh']}, weathered {alb['weathered']})")


def main():
    a = parse()
    with open(a.recipe) as f:
        recipe = json.load(f)
    with open(os.path.join(a.work, "meta.json")) as f:
        meta = json.load(f)
    fam = next(f for f in recipe["rocks"]["families"] if f["name"] == meta["family"])
    surface_colours(fam, recipe["shared"])
    name = meta["name"]
    big = max(meta["size"])
    res = a.res or (recipe["maps"]["walk"] if big >= 0.8 else recipe["maps"]["prop"] if big >= 0.15 else recipe["maps"]["small"])
    res = a.res or fam.get("res") or res
    target = a.low or fam.get("low") or int(min(60000, max(3000, 45000 * big)))
    tex_dir = os.path.join(a.out, "textures")
    os.makedirs(tex_dir, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.render.threads_mode = "FIXED"
    sc.render.threads = 5
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type != "CPU"
        sc.cycles.device = "GPU"
    except Exception as e:  # noqa: BLE001
        log("no GPU:", e)
    sc.cycles.samples = a.samples
    sc.cycles.use_denoising = False
    sc.view_settings.view_transform = "Standard"

    high = import_mesh(find(a.work, "high"))
    high.name = "high"
    low_src = find(a.work, "low")
    low = import_mesh(low_src) if low_src else make_low(high, target)
    low.name = "low"
    unwrap(low, res)
    rock_material(high, fam["look"], recipe["rocks"]["scans"], {**meta, **fam["wear"]})
    lowmat = bpy.data.materials.new(name)
    lowmat.use_nodes = True
    low.data.materials.clear()
    low.data.materials.append(lowmat)
    ext = max(0.01, big * 0.04)

    maps = {}
    img = bake_target(low, f"{name}_colour", res, True)
    sc.render.bake.use_pass_direct = False
    sc.render.bake.use_pass_indirect = False
    sc.render.bake.use_pass_color = True
    bake("DIFFUSE", high, low, img, ext)
    maps["colour"] = img
    img = bake_target(low, f"{name}_roughness", res, False)
    bake("ROUGHNESS", high, low, img, ext)
    maps["roughness"] = img
    img = bake_target(low, f"{name}_normal", res, False)
    sc.render.bake.normal_space = "TANGENT"
    bake("NORMAL", high, low, img, ext)
    maps["normal"] = img
    img = bake_target(low, f"{name}_occlusion", res, False)
    sc.cycles.samples = max(a.samples, 64)
    bake("AO", high, low, img, ext)
    sc.cycles.samples = a.samples
    maps["occlusion"] = img

    # height: high position minus low position, along the low normal
    high.data.materials.clear()
    high.data.materials.append(emission_material("pos_high", position_socket))
    hp = bake_target(low, f"{name}_hpos", res, False, float_=True)
    bake("EMIT", high, low, hp, ext)
    lowpos_mat = emission_material("pos_low", position_socket)
    low.data.materials.append(lowpos_mat)
    low.active_material_index = 1
    for poly in low.data.polygons:
        poly.material_index = 1
    lp_img = bpy.data.images.new(f"{name}_lpos", res, res, alpha=False, float_buffer=True)
    t = lowpos_mat.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = lp_img
    lowpos_mat.node_tree.nodes.active = t
    bake("EMIT", high, low, lp_img, ext, selected=False)
    sc.render.bake.normal_space = "OBJECT"
    ln_img = bpy.data.images.new(f"{name}_lnrm", res, res, alpha=False, float_buffer=True)
    ln_img.colorspace_settings.name = "Non-Color"
    t.image = ln_img
    bake("NORMAL", high, low, ln_img, ext, selected=False)
    for poly in low.data.polygons:
        poly.material_index = 0
    H = pixels(hp)[..., :3]
    L = pixels(lp_img)[..., :3]
    N = pixels(ln_img)[..., :3] * 2.0 - 1.0
    h = np.sum((H - L) * N, axis=-1)
    covered = np.abs(L).sum(axis=-1) > 0
    h[~covered] = 0.0
    lim = float(np.percentile(np.abs(h[covered]), 99.9)) if covered.any() else 0.01
    lim = max(lim, 1e-4)
    himg = bpy.data.images.new(f"{name}_height", res, res, alpha=False, float_buffer=True)
    himg.colorspace_settings.name = "Non-Color"
    out = np.zeros((res, res, 4), np.float32)
    out[..., 0] = out[..., 1] = out[..., 2] = h
    out[..., 3] = 1
    set_pixels(himg, out)
    save(himg, os.path.join(tex_dir, f"{name}_height.exr"), depth="32", fmt="OPEN_EXR")
    out[..., :3] = np.clip(0.5 + 0.5 * h[..., None] / lim, 0, 1)
    set_pixels(himg, out)
    maps["height"] = himg
    meta["height"] = {"file": f"textures/{name}_height.png", "metres_at_0": -lim, "metres_at_1": lim, "mid": 0.5, "exr": f"textures/{name}_height.exr"}

    metal = bpy.data.images.new(f"{name}_metal", 64, 64, alpha=False)
    metal.colorspace_settings.name = "Non-Color"
    set_pixels(metal, np.concatenate([np.zeros((64, 64, 3), np.float32), np.ones((64, 64, 1), np.float32)], axis=-1))
    maps["metal"] = metal

    files = {}
    for k, img in maps.items():
        depth = "16" if k in ("normal", "height") else "8"
        p = os.path.join(tex_dir, f"{name}_{k}.png")
        save(img, p, depth=depth)
        files[k] = os.path.relpath(p, a.out).replace("\\", "/")
    log("maps written:", ", ".join(files))

    # the finished material on the low model
    low.data.materials.clear()
    fin = bpy.data.materials.new(name)
    fin.use_nodes = True
    nd = Nodes(fin)
    b = nd.n["Principled BSDF"]
    def tex(k, colour):
        t = nd.n.new("ShaderNodeTexImage")
        t.image = load_image(os.path.join(a.out, files[k]), colour)
        return t
    nd.l.new(tex("colour", True).outputs["Color"], b.inputs["Base Color"])
    nd.l.new(tex("roughness", False).outputs["Color"], b.inputs["Roughness"])
    nd.l.new(tex("metal", False).outputs["Color"], b.inputs["Metallic"])
    nm = nd.new("ShaderNodeNormalMap")
    nd.l.new(tex("normal", False).outputs["Color"], nm.inputs["Color"])
    nd.l.new(nm.outputs["Normal"], b.inputs["Normal"])
    # The height map is the high's distance from the faceted low: for true
    # displacement only (Houdini, Karma, a tessellating renderer). Used as bump
    # it creases at every low triangle's edge, so in Blender it waits unplugged.
    dsp = nd.new("ShaderNodeDisplacement", Midlevel=0.5, Scale=2 * lim)
    nd.l.new(tex("height", False).outputs["Color"], dsp.inputs["Height"])
    if hasattr(fin, "displacement_method"):
        fin.displacement_method = "DISPLACEMENT"
    low.data.materials.append(fin)

    # The near version: a stone that can lie within 10 m of a camera keeps its
    # shape in the mesh (the high, at its voxel size) and wears the same maps,
    # its UVs taken from the low's nearest face. No render-time displacement:
    # a renderer dices every instance as finely as the nearest one.
    near_info = None
    if not a.no_near and meta.get("voxel", 1.0) <= a.near_voxel:
        near_info = write_near(high, low, fin, a.out, name)
    bpy.ops.object.select_all(action="DESELECT")
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    if high.name in bpy.data.objects:
        bpy.data.objects.remove(high, do_unlink=True)
    gltf = os.path.join(a.out, f"{name}.gltf")
    bpy.ops.export_scene.gltf(filepath=gltf, export_format="GLTF_SEPARATE", use_selection=True, export_texture_dir="textures",
                              export_image_format="NONE", export_yup=True, export_apply=True)
    usd = os.path.join(a.out, f"{name}.usd")
    hull = convex_proxy(low, 300)
    export_usd(usd, name, hull)
    write_proxy(os.path.join(a.out, "proxy.usd"), name, hull)
    if a.keep_blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(a.work, "finish.blend"))

    # the file's own bounds, measured, in the site's frame (x, y up, z)
    xs = [low.matrix_world @ v.co for v in low.data.vertices]
    lo = [min(p[i] for p in xs) for i in range(3)]
    hi = [max(p[i] for p in xs) for i in range(3)]
    bounds = [round(hi[0] - lo[0], 4), round(hi[2] - lo[2], 4), round(hi[1] - lo[1], 4)]
    axes = sorted(bounds, reverse=True)
    meta.update(maps=files, resolution=res, low_triangles=sum(len(p.vertices) - 2 for p in low.data.polygons), usd=os.path.basename(usd), gltf=os.path.basename(gltf),
                bounds=bounds, axes={"a": axes[0], "b": axes[1], "c": axes[2]}, c_over_b=round(axes[2] / axes[1], 3), b_over_a=round(axes[1] / axes[0], 3),
                texels_per_metre=texels_per_metre(low, res), near=near_info, proxy={"file": "proxy.usd", "prim": f"/{prim_name(name)}/proxy", "triangles": len(hull[1])})
    size_range = fam.get("size", [0, 1e9])
    within = size_range[0] <= axes[0] <= size_range[1]
    with open(os.path.join(a.out, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    scan = recipe["rocks"]["scans"][fam["look"]["scan"]]
    with open(os.path.join(scan["path"], "credit.json")) if os.path.exists(os.path.join(scan["path"], "credit.json")) else open(os.devnull) as f:
        try:
            scan_credit = json.load(f)
        except ValueError:
            scan_credit = {"source": f"https://polyhaven.com/a/{os.path.basename(scan['path'])}", "licence": "CC0", "authors": ["Poly Haven"]}
    credit = {
        "name": name,
        "source": "made here: scripts/houdini/world/models/rocks.py (shape, Houdini Boolean Fracture of the bed's block) and finish.py (maps, Blender)",
        "author": "tilakpatell.com",
        "licence": "the site's own",
        "link": "https://github.com/tilakpatell/tilakpatell.com/tree/main/scripts/houdini/world/models",
        "uses": [{"what": "surface grain, box-projected and baked into the colour, roughness and normal", **scan_credit}],
        "changed": "the scan is tinted to the family's colours and worn by cause (fresh breaks, varnish, joints, sandblast band, dust); nothing of it is shipped as it was",
        "size": {"measured": {"bounds_m": bounds, "a": axes[0], "b": axes[1], "c": axes[2]},
                 "true": {"rule": f"{fam['name']} family: longest side {size_range[0]} to {size_range[1]} m (recipe; the bed's joint spacing)", "range_m": size_range},
                 "within": within},
        "texels_per_metre": meta["texels_per_metre"],
    }
    with open(os.path.join(a.out, "credit.json"), "w") as f:
        json.dump(credit, f, indent=1)
    log(f"{name}: done, {res} px maps, {meta['low_triangles']} triangles")


main()
