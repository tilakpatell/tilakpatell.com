"""What every finished model writes, shared by finish.py and scan.py (Blender 5.2).

The site's frame: metres, y up, front to +z, origin on the ground under the
middle of the footprint. Blender works z up; these turn its world to the site's.
"""

import math
import os
import time

import bpy


def log(*a):
    print(time.strftime("[%H:%M:%S]"), *a, flush=True)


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


def bounds(obj):
    """The object's measured bounds in the site's frame: [x, y (up), z], and its axes a >= b >= c."""
    xs = [obj.matrix_world @ v.co for v in obj.data.vertices]
    lo = [min(p[i] for p in xs) for i in range(3)]
    hi = [max(p[i] for p in xs) for i in range(3)]
    b = [round(hi[0] - lo[0], 4), round(hi[2] - lo[2], 4), round(hi[1] - lo[1], 4)]
    a = sorted(b, reverse=True)
    return b, {"a": a[0], "b": a[1], "c": a[2]}


def add_proxy(st, prim_path, hull):
    from pxr import UsdGeom, Vt, Gf
    pts, tris = hull
    m = UsdGeom.Mesh.Define(st, prim_path)
    m.CreatePointsAttr(Vt.Vec3fArray([Gf.Vec3f(*p) for p in pts]))
    m.CreateFaceVertexCountsAttr(Vt.IntArray([3] * len(tris)))
    m.CreateFaceVertexIndicesAttr(Vt.IntArray([i for t in tris for i in t]))
    m.CreatePurposeAttr(UsdGeom.Tokens.guide)
    m.GetPrim().SetMetadata("comment", "collision proxy: a convex hull for the settle")


def export_usd(path, name, hull=None):
    """Blender's USD export of the selection, turned to the site's frame, the proxy under the model's own prim."""
    props = bpy.ops.wm.usd_export.get_rna_type().properties.keys()
    kw = dict(filepath=path, selected_objects_only=True, export_materials=True, relative_paths=True)
    want = {"convert_orientation": True, "export_global_up_selection": "Y", "export_global_forward_selection": "NEGATIVE_Z",
            "meters_per_unit": 1.0, "export_textures_mode": "KEEP", "export_textures": False, "root_prim_path": f"/{prim_name(name)}"}
    kw.update({k: v for k, v in want.items() if k in props})
    bpy.ops.wm.usd_export(**kw)
    from pxr import Usd, UsdGeom
    st = Usd.Stage.Open(path)
    UsdGeom.SetStageUpAxis(st, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(st, 1.0)
    root = st.GetPrimAtPath(f"/{prim_name(name)}")
    if not root:
        root = st.GetDefaultPrim() or next(iter(st.GetPseudoRoot().GetChildren()))
    st.SetDefaultPrim(root)
    if hull:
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
