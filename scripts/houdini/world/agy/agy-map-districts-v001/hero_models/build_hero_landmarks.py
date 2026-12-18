"""Build 9 detailed AAA PBR hero USD models in headless Blender 5.2.

Models created in C:\\Users\\tilak\\tatooine-master\\work\\agy-map-districts-v001\\hero_models\\:
  1. ben_kenobi_home.usd
  2. jabba_cliff_bastion_plinth.usd
  3. carkoon_rib_beak.usd
  4. escape_pod.usd
  5. tosche_power_pylon.usd
  6. arena_banner_gantry.usd
  7. lars_shmi_graves.usd
  8. t16_skyhopper.usd
  9. landspeeder_x34.usd

All models exported Y-up, metersPerUnit=1.0, base pivot grounded at Y=0.0,
with real 1K Tatooine PBR scan textures from ./textures/.
"""
from __future__ import annotations

import json
import math
import random
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

OUT_DIR = Path(r"C:\Users\tilak\tatooine-master\work\agy-map-districts-v001\hero_models")
TEX_DIR = OUT_DIR / "textures"


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def auto_box_uv(obj: bpy.types.Object, tile_m: float = 2.0) -> None:
    """Assign clean world-scale cubic/box UVs so PBR scans never stretch."""
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uv_layer = me.uv_layers.active.data
    for poly in me.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uv_layer[li].uv = (v.x / tile_m, v.y / tile_m)
            elif ax >= ay:
                uv_layer[li].uv = (v.y / tile_m, v.z / tile_m)
            else:
                uv_layer[li].uv = (v.x / tile_m, v.z / tile_m)


def set_smooth(obj: bpy.types.Object, smooth: bool = True) -> None:
    for p in obj.data.polygons:
        p.use_smooth = smooth


def make_pbr_mat(
    name: str,
    tex_set: str | None = None,
    tint: tuple[float, float, float] = (1.0, 1.0, 1.0),
    rough_val: float = 0.72,
    metal_val: float = 0.0,
    normal_str: float = 0.85,
    coat_val: float = 0.0,
    alpha_val: float = 1.0,
    emit_color: tuple[float, float, float] | None = None,
    emit_str: float = 0.0,
) -> bpy.types.Material:
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    out.location = (600, 0)
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (250, 0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bsdf.inputs["Roughness"].default_value = rough_val
    bsdf.inputs["Metallic"].default_value = metal_val
    bsdf.inputs["Alpha"].default_value = alpha_val
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat_val
    if emit_color and emit_str > 0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emit_color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str

    if tex_set and (TEX_DIR / f"{tex_set}_color.png").exists():
        img_c = bpy.data.images.load(str(TEX_DIR / f"{tex_set}_color.png"), check_existing=True)
        img_c.colorspace_settings.name = "sRGB"
        tc = nt.nodes.new("ShaderNodeTexImage")
        tc.image = img_c
        tc.location = (-450, 260)
        if tint != (1.0, 1.0, 1.0):
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0
            mix.inputs["B"].default_value = (*tint, 1.0)
            mix.location = (-100, 260)
            nt.links.new(tc.outputs["Color"], mix.inputs["A"])
            nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])

        rp = TEX_DIR / f"{tex_set}_rough.png"
        if rp.exists():
            img_r = bpy.data.images.load(str(rp), check_existing=True)
            img_r.colorspace_settings.name = "Non-Color"
            tr = nt.nodes.new("ShaderNodeTexImage")
            tr.image = img_r
            tr.location = (-450, -20)
            nt.links.new(tr.outputs["Color"], bsdf.inputs["Roughness"])

        mp = TEX_DIR / f"{tex_set}_metal.png"
        if mp.exists() and metal_val > 0.05:
            img_m = bpy.data.images.load(str(mp), check_existing=True)
            img_m.colorspace_settings.name = "Non-Color"
            tm = nt.nodes.new("ShaderNodeTexImage")
            tm.image = img_m
            tm.location = (-450, -280)
            nt.links.new(tm.outputs["Color"], bsdf.inputs["Metallic"])

        np_ = TEX_DIR / f"{tex_set}_normal.png"
        if np_.exists():
            img_n = bpy.data.images.load(str(np_), check_existing=True)
            img_n.colorspace_settings.name = "Non-Color"
            tn = nt.nodes.new("ShaderNodeTexImage")
            tn.image = img_n
            tn.location = (-450, -540)
            nm = nt.nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = normal_str
            nm.location = (-100, -480)
            nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
            nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    else:
        bsdf.inputs["Base Color"].default_value = (*tint, 1.0)
    return mat


def link_obj(name: str, bm: bmesh.types.BMesh, mat: bpy.types.Material, parent: bpy.types.Object,
             tile_m: float = 2.0, smooth: bool = False) -> bpy.types.Object:
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.parent = parent
    auto_box_uv(obj, tile_m=tile_m)
    set_smooth(obj, smooth)
    return obj


def add_box(bm: bmesh.types.BMesh, size: tuple[float, float, float], center: tuple[float, float, float] = (0, 0, 0),
            rot: tuple[float, float, float] = (0, 0, 0), bevel: float = 0.0, taper_top: float = 1.0) -> None:
    mat = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4() @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Identity(4))
    verts = res["verts"]
    if taper_top != 1.0:
        for v in verts:
            if v.co.z > 0:
                v.co.x *= taper_top
                v.co.y *= taper_top
    for v in verts:
        v.co = mat @ v.co
    if bevel > 0.0:
        edges = list({e for v in verts for e in v.link_edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=2, affect="EDGES", clamp_overlap=True)


def add_cyl(bm: bmesh.types.BMesh, r1: float, r2: float, depth: float, segs: int = 24,
            center: tuple[float, float, float] = (0, 0, 0), rot: tuple[float, float, float] = (0, 0, 0)) -> None:
    mat = Matrix.Translation(center) @ Euler(rot, "XYZ").to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=mat)


def add_strut(bm: bmesh.types.BMesh, p0: Vector, p1: Vector, radius: float, segs: int = 8) -> None:
    d = p1 - p0
    ln = d.length
    if ln < 1e-4:
        return
    mid = 0.5 * (p0 + p1)
    q = Vector((0, 0, 1)).rotation_difference(d.normalized())
    mat = Matrix.Translation(mid) @ q.to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=radius, depth=ln, matrix=mat)


def world_bbox(root: bpy.types.Object) -> tuple[Vector, Vector]:
    bpy.context.view_layer.update()
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for o in bpy.context.scene.objects:
        if o.type != "MESH":
            continue
        for c in o.bound_box:
            wc = o.matrix_world @ Vector(c)
            mn.x, mn.y, mn.z = min(mn.x, wc.x), min(mn.y, wc.y), min(mn.z, wc.z)
            mx.x, mx.y, mx.z = max(mx.x, wc.x), max(mx.y, wc.y), max(mx.z, wc.z)
    return mn, mx


def ground_and_export(name: str, root: bpy.types.Object) -> dict:
    mn, mx = world_bbox(root)
    cx = 0.5 * (mn.x + mx.x)
    cy = 0.5 * (mn.y + mx.y)
    root.location = (-cx, -cy, -mn.z)
    bpy.context.view_layer.update()
    mn2, mx2 = world_bbox(root)

    out_usd = OUT_DIR / f"{name}.usd"
    bpy.ops.wm.usd_export(
        filepath=str(out_usd),
        selected_objects_only=False,
        export_materials=True,
        export_uvmaps=True,
        export_normals=True,
        export_textures_mode="KEEP",
        relative_paths=True,
        export_animation=False,
        convert_orientation=True,
        export_global_up_selection="Y",
        export_global_forward_selection="NEGATIVE_Z",
        root_prim_path=f"/{name}",
    )
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    verts = sum(len(o.data.vertices) for o in meshes)
    faces = sum(len(o.data.polygons) for o in meshes)
    return {
        "name": name,
        "usd": str(out_usd),
        "bytes": out_usd.stat().st_size,
        "verts": verts,
        "faces": faces,
        "size_xyz_usd_m": [round(mx2.x - mn2.x, 2), round(mx2.z - mn2.z, 2), round(mx2.y - mn2.y, 2)],
        "minY_usd_m": round(mn2.z, 4),
    }


def make_root(name: str) -> bpy.types.Object:
    clear_scene()
    r = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(r)
    return r


# ---------------------------------------------------------------------------
# 1. Ben Kenobi's Home (Amghar mosque twin-vault whitewashed stone dome hut)
# ---------------------------------------------------------------------------
def build_ben_kenobi_home() -> dict:
    root = make_root("ben_kenobi_home")
    m_stucco = make_pbr_mat("KenobiStucco", "stucco", tint=(0.94, 0.89, 0.80), rough_val=0.86, normal_str=0.9)
    m_adobe = make_pbr_mat("KenobiAdobe", "adobe", tint=(0.86, 0.75, 0.62), rough_val=0.92, normal_str=1.0)
    m_stone = make_pbr_mat("KenobiStone", "sandstone", tint=(0.80, 0.69, 0.56), rough_val=0.88, normal_str=1.0)
    m_wood = make_pbr_mat("KenobiDoorWood", "adobe", tint=(0.30, 0.21, 0.14), rough_val=0.82, normal_str=0.8)
    m_metal = make_pbr_mat("KenobiMetal", "baremetal", tint=(0.55, 0.52, 0.48), rough_val=0.45, metal_val=0.88)

    bm_wall = bmesh.new()
    # Main battered block 7.7 x 8.0 x 2.8 m
    add_box(bm_wall, (7.7, 8.0, 2.8), (0.0, 0.0, 1.4), bevel=0.22, taper_top=0.91)
    # Lower west wing 5.0 x 6.0 x 2.3 m
    add_box(bm_wall, (5.0, 6.0, 2.3), (-5.2, 0.6, 1.15), bevel=0.20, taper_top=0.90)
    # Rounded east buttress (iconic photo silhouette)
    add_cyl(bm_wall, 1.15, 0.82, 1.95, segs=20, center=(4.05, -0.8, 0.975))
    add_cyl(bm_wall, 0.95, 0.65, 1.7, segs=18, center=(3.9, 2.2, 0.85))
    # Rear corner buttress
    add_cyl(bm_wall, 1.0, 0.72, 2.2, segs=18, center=(-3.5, 3.8, 1.1))
    # Parapet rim coping
    for sx, sy, cx, cy in [
        (7.2, 0.48, 0.0, -3.52), (7.2, 0.48, 0.0, 3.52),
        (0.48, 7.2, -3.38, 0.0), (0.48, 7.2, 3.38, 0.0),
    ]:
        add_box(bm_wall, (sx, sy, 0.42), (cx, cy, 2.94), bevel=0.10, taper_top=0.88)
    # Twin parallel barrel vaults rising to 3.7 m (Amghar signature!)
    for vx in (-1.65, 1.65):
        vbm = bmesh.new()
        add_cyl(vbm, 1.48, 1.48, 6.6, segs=28, center=(vx, 0.0, 2.55), rot=(math.pi * 0.5, 0.0, 0.0))
        for v in vbm.verts:
            if v.co.z > 2.55:
                v.co.z = 2.55 + (v.co.z - 2.55) * 0.78
            elif v.co.z < 2.2:
                v.co.z = 2.2
        me_tmp = bpy.data.meshes.new("tmp")
        vbm.to_mesh(me_tmp)
        vbm.free()
        bm_wall.from_mesh(me_tmp)
        bpy.data.meshes.remove(me_tmp)
    # Wing low dome cap
    bmesh.ops.create_uvsphere(bm_wall, u_segments=24, v_segments=12, radius=1.9,
                              matrix=Matrix.Translation((-5.2, 0.6, 2.1)) @ Matrix.Diagonal((1.0, 1.1, 0.48, 1.0)))
    # Entry arch porch framing (facing -Y Blender = +Z USD)
    add_box(bm_wall, (2.25, 0.78, 2.45), (0.0, -4.05, 1.225), bevel=0.14, taper_top=0.92)
    # Roof skylight / vent chimneys
    add_cyl(bm_wall, 0.34, 0.28, 0.95, segs=16, center=(-2.2, 2.1, 3.35))
    add_cyl(bm_wall, 0.28, 0.22, 0.75, segs=14, center=(2.4, -1.8, 3.25))
    link_obj("HermitageShell", bm_wall, m_stucco, root, tile_m=2.6, smooth=True)

    # Low weathered courtyard enclosure wall
    bm_cw = bmesh.new()
    add_box(bm_cw, (11.5, 0.46, 1.15), (-1.2, -7.4, 0.575), bevel=0.10, taper_top=0.86)
    add_box(bm_cw, (0.46, 4.2, 1.05), (-6.8, -5.4, 0.525), bevel=0.10, taper_top=0.86)
    add_box(bm_cw, (0.46, 3.6, 1.05), (4.4, -5.6, 0.525), bevel=0.10, taper_top=0.86)
    add_box(bm_cw, (2.4, 0.85, 0.18), (0.0, -4.65, 0.09), bevel=0.04)  # threshold step
    link_obj("CourtyardWall", bm_cw, m_adobe, root, tile_m=2.4, smooth=False)

    # Stone foundation skirt & portal arch trim
    bm_st = bmesh.new()
    add_box(bm_st, (8.05, 8.35, 0.32), (0.0, 0.0, 0.16), bevel=0.06)
    add_box(bm_st, (5.3, 6.3, 0.28), (-5.2, 0.6, 0.14), bevel=0.06)
    for ang_i in range(9):
        a = math.radians(ang_i * 22.5)
        add_box(bm_st, (0.28, 0.28, 0.32), (math.cos(a) * 0.72, -4.42, 1.48 + math.sin(a) * 0.62),
                rot=(0, -a, 0), bevel=0.03)
    link_obj("StoneTrimAndPlinth", bm_st, m_stone, root, tile_m=2.0, smooth=False)

    # Recessed wooden door + shutters
    bm_dr = bmesh.new()
    add_box(bm_dr, (1.02, 0.12, 1.92), (0.0, -4.34, 0.96), bevel=0.02)
    add_box(bm_dr, (0.58, 0.10, 0.72), (-2.3, -3.96, 1.55), bevel=0.02)
    add_box(bm_dr, (0.58, 0.10, 0.72), (2.3, -3.96, 1.55), bevel=0.02)
    link_obj("DoorAndShutters", bm_dr, m_wood, root, tile_m=1.0, smooth=False)

    # Exterior condenser pipe, latch & roof antenna
    bm_mt = bmesh.new()
    add_cyl(bm_mt, 0.045, 0.045, 2.3, segs=12, center=(3.55, -2.5, 1.15))
    add_cyl(bm_mt, 0.03, 0.015, 1.9, segs=10, center=(2.4, -1.8, 4.45))
    add_box(bm_mt, (0.35, 0.22, 0.48), (1.15, -4.38, 1.18), bevel=0.02)
    add_cyl(bm_mt, 0.16, 0.16, 0.06, segs=16, center=(-2.2, 2.1, 3.85))  # skylight rim
    link_obj("MetalFittings", bm_mt, m_metal, root, tile_m=1.0, smooth=True)

    return ground_and_export("ben_kenobi_home", root)


# ---------------------------------------------------------------------------
# 2. Jabba's Palace Cliff Bastion Plinth (110 x 28 x 110 m stratified rock spur)
# ---------------------------------------------------------------------------
def build_jabba_plinth() -> dict:
    root = make_root("jabba_cliff_bastion_plinth")
    m_rock = make_pbr_mat("BastionSandstone", "sandstone", tint=(0.82, 0.65, 0.48), rough_val=0.92, normal_str=1.0)
    m_bed = make_pbr_mat("BastionBedded", "bedded", tint=(0.76, 0.59, 0.43), rough_val=0.94, normal_str=1.0)
    m_masonry = make_pbr_mat("BastionMasonry", "adobe", tint=(0.78, 0.66, 0.52), rough_val=0.88, normal_str=0.95)

    # Stratified radial rock mesa (deck at z=28.0, base flared to r=55 m at z=0.0)
    bm = bmesh.new()
    n_ang = 56
    n_rings = 14
    rings = []
    for ri in range(n_rings + 1):
        t = ri / n_rings  # 0=bottom base (z=0), 1=top deck (z=28)
        z = t * 28.0
        # Stepped horizontal sedimentary strata ledges
        strata = 0.0
        if 0.08 < t < 0.96:
            strata = 1.65 * math.sin(t * math.pi * 10.0) + 0.75 * math.sin(t * math.pi * 22.0)
        base_r = 55.0 * (1.0 - 0.34 * (t ** 1.15)) + strata * (1.0 - 0.5 * t)
        ring = []
        for ai in range(n_ang):
            ang = (2.0 * math.pi * ai) / n_ang
            deg = math.degrees(ang)
            fissure = (
                2.8 * math.sin(ang * 7.0 + t * 2.2)
                + 1.6 * math.cos(ang * 13.0 - t * 3.1)
                + 0.9 * math.sin(ang * 23.0 + 1.4)
            ) * (1.0 - 0.65 * t)
            r = base_r + fissure
            # Carve terraced approach ramp recess on south side (-Y Blender = +Z USD, around 270 deg)
            d_gate = abs(((deg - 270.0 + 180.0) % 360.0) - 180.0)
            z_mod = z
            if d_gate < 16.0 and t > 0.12:
                blend = 1.0 - (d_gate / 16.0)
                r += 6.0 * blend * t
                z_mod = max(z - 2.2 * blend * (1.0 - t * 0.5), 0.0)
            ring.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z_mod)))
        rings.append(ring)
    for ri in range(n_rings):
        for ai in range(n_ang):
            an = (ai + 1) % n_ang
            bm.faces.new((rings[ri][ai], rings[ri][an], rings[ri + 1][an], rings[ri + 1][ai]))
    # Cap top deck cleanly and bottom base
    bm.faces.new(rings[-1])
    bm.faces.new(list(reversed(rings[0])))
    link_obj("StratifiedCliffSpur", bm, m_rock, root, tile_m=12.0, smooth=False)

    # Battered retaining masonry collar hugging upper palace rim (z=22..28.3 m)
    bm_m = bmesh.new()
    for i in range(28):
        ang = (2.0 * math.pi * i) / 28.0
        deg = math.degrees(ang)
        if 252.0 <= deg <= 288.0:
            continue
        r = 35.8
        add_box(bm_m, (8.6, 3.2, 6.4), (math.cos(ang) * r, math.sin(ang) * r, 25.1),
                rot=(0.0, 0.0, ang + math.pi * 0.5), bevel=0.18, taper_top=0.80)
    # Gate canyon approach ramp & twin flanking parapet bastions (-Y Blender = +Z USD), clipped z in [0, 28.2]
    bm_r = bmesh.new()
    add_box(bm_r, (13.5, 34.0, 28.0), (0.0, -42.0, 14.0), rot=(math.radians(-38.0), 0.0, 0.0), bevel=0.25)
    for v in bm_r.verts:
        v.co.z = max(0.0, min(28.2, v.co.z))
    me_rt = bpy.data.meshes.new("rtmp")
    bm_r.to_mesh(me_rt)
    bm_r.free()
    bm_m.from_mesh(me_rt)
    bpy.data.meshes.remove(me_rt)
    for sx in (-8.2, 8.2):
        add_box(bm_m, (3.8, 12.0, 7.2), (sx, -39.5, 24.4), bevel=0.22, taper_top=0.78)
    link_obj("RetainingMasonryCollar", bm_m, m_masonry, root, tile_m=6.0, smooth=False)

    # Outlying stratified rock buttresses around cliff toe
    bm_b = bmesh.new()
    rng = random.Random(77)
    for i in range(12):
        ang = (2.0 * math.pi * i) / 12.0 + 0.12
        deg = math.degrees(ang)
        if 248.0 <= deg <= 292.0:
            continue
        r = rng.uniform(46.0, 52.0)
        add_box(bm_b, (rng.uniform(12, 18), rng.uniform(9, 14), rng.uniform(10, 17)),
                (math.cos(ang) * r, math.sin(ang) * r, rng.uniform(4.5, 7.5)),
                rot=(rng.uniform(-0.1, 0.1), rng.uniform(-0.1, 0.1), ang), bevel=0.8, taper_top=0.62)
    link_obj("CliffButtresses", bm_b, m_bed, root, tile_m=8.0, smooth=False)

    return ground_and_export("jabba_cliff_bastion_plinth", root)


# ---------------------------------------------------------------------------
# 3. Great Pit of Carkoon Ribbed Sand Funnel, Teeth & Central Beak (22 m dia)
# ---------------------------------------------------------------------------
def build_carkoon_rib_beak() -> dict:
    root = make_root("carkoon_rib_beak")
    bm_f_sand = make_pbr_mat("CarkoonSandFunnel", "sand", tint=(1.08, 0.92, 0.68), rough_val=0.92, normal_str=0.95)
    m_sand = bm_f_sand
    m_maw = make_pbr_mat("CarkoonMawFlesh", None, tint=(0.34, 0.11, 0.08), rough_val=0.34, coat_val=0.55)
    m_tooth = make_pbr_mat("CarkoonChitinTooth", None, tint=(0.88, 0.78, 0.60), rough_val=0.38, coat_val=0.30)
    m_beak = make_pbr_mat("CarkoonBeak", None, tint=(0.18, 0.08, 0.06), rough_val=0.28, coat_val=0.60)

    # Outer 22 m ribbed sand funnel sloping from z=7.2 m (rim r=11.2) down to z=0.0 m (throat r=2.2)
    bm_f = bmesh.new()
    n_ang, n_r = 64, 18
    rings = []
    for ri in range(n_r + 1):
        t = ri / n_r  # 0=throat r=2.0, 1=outer rim r=11.2
        r_base = 2.0 + 9.2 * (t ** 0.92)
        z_base = 7.2 * (t ** 0.65)
        ring = []
        for ai in range(n_ang):
            a = (2.0 * math.pi * ai) / n_ang
            rib = 0.28 * math.sin(a * 16.0) * math.sin(t * math.pi)
            ripple = 0.16 * math.sin(t * math.pi * 8.0 + a * 2.0) * (t ** 0.6)
            asym = 0.35 * math.cos(a * 3.0 + 0.5) * t
            r = r_base + asym
            z = z_base + rib + ripple
            ring.append(bm_f.verts.new((math.cos(a) * r, math.sin(a) * r, max(0.0, z))))
        rings.append(ring)
    for ri in range(n_r):
        for ai in range(n_ang):
            an = (ai + 1) % n_ang
            bm_f.faces.new((rings[ri][ai], rings[ri][an], rings[ri + 1][an], rings[ri + 1][ai]))
    link_obj("SandFunnel", bm_f, m_sand, root, tile_m=4.5, smooth=True)

    # Dark fleshy collar petals & throat floor
    bm_m = bmesh.new()
    add_cyl(bm_m, 2.3, 2.3, 0.35, segs=32, center=(0, 0, 0.175))
    for i in range(12):
        a = (2.0 * math.pi * i) / 12.0
        px, py = math.cos(a) * 3.3, math.sin(a) * 3.3
        bmesh.ops.create_uvsphere(bm_m, u_segments=12, v_segments=8, radius=1.0,
                                  matrix=Matrix.Translation((px, py, 1.4))
                                  @ Euler((0.0, 0.0, a), "XYZ").to_matrix().to_4x4()
                                  @ Matrix.Diagonal((1.4, 0.72, 0.55, 1.0)))
    link_obj("MawCollar", bm_m, m_maw, root, tile_m=2.0, smooth=True)

    # 3 concentric rings of inward-curving chitinous teeth (24 + 18 + 14 = 56 fangs!)
    bm_t = bmesh.new()
    for ring_r, ring_z, count, fang_len, fang_r, tilt in [
        (6.4, 3.8, 24, 1.85, 0.24, 1.05),
        (4.6, 2.3, 18, 1.55, 0.21, 0.92),
        (3.0, 1.05, 14, 1.25, 0.17, 0.78),
    ]:
        for i in range(count):
            a = (2.0 * math.pi * i) / count + ring_r * 0.2
            bx, by = math.cos(a) * ring_r, math.sin(a) * ring_r
            inward = Vector((-math.cos(a), -math.sin(a), -0.35)).normalized()
            base = Vector((bx, by, ring_z))
            mid = base + inward * (fang_len * 0.52) + Vector((0, 0, 0.22 * tilt))
            tip = mid + (inward + Vector((0, 0, -0.55))).normalized() * (fang_len * 0.55)
            # 2-segment curved tusk
            q1 = Vector((0, 0, 1)).rotation_difference((mid - base).normalized())
            bmesh.ops.create_cone(bm_t, cap_ends=True, segments=8, radius1=fang_r, radius2=fang_r * 0.58,
                                  depth=(mid - base).length,
                                  matrix=Matrix.Translation(0.5 * (base + mid)) @ q1.to_matrix().to_4x4())
            q2 = Vector((0, 0, 1)).rotation_difference((tip - mid).normalized())
            bmesh.ops.create_cone(bm_t, cap_ends=True, segments=8, radius1=fang_r * 0.58, radius2=0.025,
                                  depth=(tip - mid).length,
                                  matrix=Matrix.Translation(0.5 * (mid + tip)) @ q2.to_matrix().to_4x4())
    link_obj("ChitinousTeeth", bm_t, m_tooth, root, tile_m=1.2, smooth=True)

    # Iconic 4-bladed central snapping beak
    bm_bk = bmesh.new()
    for i in range(4):
        a = math.radians(45.0 + i * 90.0)
        base = Vector((math.cos(a) * 0.95, math.sin(a) * 0.95, 0.25))
        tip = Vector((math.cos(a) * 0.28, math.sin(a) * 0.28, 2.35))
        d = tip - base
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        bmesh.ops.create_cone(bm_bk, cap_ends=True, segments=10, radius1=0.62, radius2=0.08,
                              depth=d.length,
                              matrix=Matrix.Translation(0.5 * (base + tip)) @ q.to_matrix().to_4x4())
    link_obj("CentralBeak", bm_bk, m_beak, root, tile_m=1.0, smooth=True)

    return ground_and_export("carkoon_rib_beak", root)


# ---------------------------------------------------------------------------
# 4. Class-6 Escape Pod (3.2 m truncated cone with viewport, nozzles & scorch)
# ---------------------------------------------------------------------------
def build_escape_pod() -> dict:
    root = make_root("escape_pod")
    m_hull = make_pbr_mat("PodHullMetal", None, tint=(0.76, 0.73, 0.67), rough_val=0.42, metal_val=0.68)
    m_scorch = make_pbr_mat("PodScorchBase", None, tint=(0.15, 0.13, 0.12), rough_val=0.78, metal_val=0.48)
    m_trim = make_pbr_mat("PodTrimStripe", None, tint=(0.78, 0.34, 0.14), rough_val=0.50, metal_val=0.22)
    m_glass = make_pbr_mat("PodViewportGlass", None, tint=(0.05, 0.09, 0.14), rough_val=0.06, metal_val=0.15, coat_val=0.95)

    bm_h = bmesh.new()
    # Main truncated-cone pressure hull (base 3.2 m dia, top 1.5 m dia, height 3.4 m)
    add_cyl(bm_h, 1.56, 0.78, 2.75, segs=24, center=(0, 0, 1.88))
    # 8 structural vertical rib fins
    for i in range(8):
        a = (2.0 * math.pi * i) / 8.0
        add_box(bm_h, (0.14, 0.24, 2.65), (math.cos(a) * 1.18, math.sin(a) * 1.18, 1.82),
                rot=(0, math.radians(-16.0), a), bevel=0.025)
    # Top hatch dome & grab bars
    add_cyl(bm_h, 0.80, 0.56, 0.24, segs=24, center=(0, 0, 3.36))
    add_cyl(bm_h, 0.34, 0.34, 0.12, segs=16, center=(0, 0, 3.50))
    # Blown side hatch collar (-Y front)
    add_cyl(bm_h, 0.52, 0.48, 0.26, segs=16, center=(0.0, -1.16, 1.65), rot=(math.radians(74.0), 0, 0))
    # Viewport frame ring
    add_cyl(bm_h, 0.32, 0.32, 0.16, segs=20, center=(0.0, -0.96, 2.52), rot=(math.radians(74.0), 0, 0))
    link_obj("PodPressureHull", bm_h, m_hull, root, tile_m=1.6, smooth=True)

    # Reentry scorched heat-shield skirt & 4 retro nozzles
    bm_s = bmesh.new()
    add_cyl(bm_s, 1.62, 1.58, 0.58, segs=24, center=(0, 0, 0.38))
    add_cyl(bm_s, 1.25, 1.60, 0.22, segs=24, center=(0, 0, 0.11))
    for i in range(4):
        a = math.radians(45.0 + i * 90.0)
        add_cyl(bm_s, 0.26, 0.14, 0.46, segs=16,
                center=(math.cos(a) * 1.48, math.sin(a) * 1.48, 0.55),
                rot=(math.sin(a) * 0.45, -math.cos(a) * 0.45, 0))
    link_obj("PodScorchedHeatshield", bm_s, m_scorch, root, tile_m=1.2, smooth=True)

    # Painted collar stripe
    bm_tr = bmesh.new()
    add_cyl(bm_tr, 1.15, 1.07, 0.26, segs=24, center=(0, 0, 2.38))
    link_obj("PodTrimBand", bm_tr, m_trim, root, tile_m=1.4, smooth=True)

    bm_g = bmesh.new()
    add_cyl(bm_g, 0.26, 0.26, 0.08, segs=20, center=(0.0, -1.00, 2.53), rot=(math.radians(74.0), 0, 0))
    link_obj("PodViewport", bm_g, m_glass, root, tile_m=0.5, smooth=True)

    return ground_and_export("escape_pod", root)


# ---------------------------------------------------------------------------
# 5. Tosche Station 14 m Lattice/Tubular Moisture-Power Pylon
# ---------------------------------------------------------------------------
def build_tosche_power_pylon() -> dict:
    root = make_root("tosche_power_pylon")
    m_steel = make_pbr_mat("PylonSteel", "paintedmetal", tint=(0.66, 0.60, 0.52), rough_val=0.58, metal_val=0.72)
    m_metal = make_pbr_mat("PylonBareMetal", "baremetal", tint=(0.56, 0.53, 0.50), rough_val=0.42, metal_val=0.90)
    m_pad = make_pbr_mat("PylonFooting", "adobe", tint=(0.76, 0.68, 0.58), rough_val=0.92)
    m_ins = make_pbr_mat("CeramicInsulator", None, tint=(0.78, 0.80, 0.78), rough_val=0.16, coat_val=0.8)
    m_beacon = make_pbr_mat("BeaconAmber", None, tint=(1.0, 0.55, 0.14), rough_val=0.22, emit_color=(1.0, 0.55, 0.14), emit_str=3.5)

    bm_pad = bmesh.new()
    add_cyl(bm_pad, 1.85, 1.55, 0.65, segs=8, center=(0, 0, 0.325))
    add_box(bm_pad, (0.95, 0.95, 0.32), (0.0, -1.65, 0.16), bevel=0.05)  # conduit hatch
    link_obj("ConcreteFooting", bm_pad, m_pad, root, tile_m=1.8, smooth=False)

    bm_st = bmesh.new()
    tiers_z = [0.6, 3.0, 5.6, 8.2, 10.6, 12.6]
    half_w = [1.02, 0.84, 0.67, 0.52, 0.40, 0.30]
    corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    for ti in range(len(tiers_z) - 1):
        z0, z1 = tiers_z[ti], tiers_z[ti + 1]
        w0, w1 = half_w[ti], half_w[ti + 1]
        for ci, (cx, cy) in enumerate(corners):
            p0 = Vector((cx * w0, cy * w0, z0))
            p1 = Vector((cx * w1, cy * w1, z1))
            add_strut(bm_st, p0, p1, 0.068, segs=10)
            ncx, ncy = corners[(ci + 1) % 4]
            q0 = Vector((ncx * w0, ncy * w0, z0))
            q1 = Vector((ncx * w1, ncy * w1, z1))
            # Horizontal brace & X cross-brace
            add_strut(bm_st, p1, q1, 0.042, segs=8)
            add_strut(bm_st, p0, q1, 0.030, segs=8)
            add_strut(bm_st, q0, p1, 0.030, segs=8)
    # Cross-arms
    add_box(bm_st, (4.8, 0.24, 0.22), (0, 0, 10.7), bevel=0.025)
    add_box(bm_st, (3.6, 0.22, 0.20), (0, 0, 12.45), bevel=0.025)
    link_obj("LatticeTower", bm_st, m_steel, root, tile_m=2.0, smooth=True)

    # Transformer drum, cooling fins, conduit pipes & finial mast
    bm_m = bmesh.new()
    add_cyl(bm_m, 0.56, 0.56, 1.55, segs=20, center=(0, 0, 4.3))
    for i in range(10):
        a = (2.0 * math.pi * i) / 10.0
        add_box(bm_m, (0.06, 0.24, 1.32), (math.cos(a) * 0.62, math.sin(a) * 0.62, 4.3), rot=(0, 0, a + math.pi * 0.5))
    add_strut(bm_m, Vector((0, -0.35, 3.55)), Vector((0, -1.5, 0.3)), 0.055, segs=10)
    add_strut(bm_m, Vector((0.25, -0.32, 3.55)), Vector((0.25, -1.45, 0.3)), 0.045, segs=10)
    add_cyl(bm_m, 0.075, 0.03, 1.45, segs=12, center=(0, 0, 13.25))  # lightning/sensor finial
    link_obj("TransformerAndConduits", bm_m, m_metal, root, tile_m=1.2, smooth=True)

    # Glazed ceramic bell insulators
    bm_i = bmesh.new()
    for arm_z, xs in [(10.7, (-2.15, -1.35, 1.35, 2.15)), (12.45, (-1.55, 1.55))]:
        for ix in xs:
            for k in range(3):
                add_cyl(bm_i, 0.14 - k * 0.015, 0.09, 0.16, segs=14, center=(ix, 0, arm_z + 0.18 + k * 0.16))
    link_obj("CeramicInsulators", bm_i, m_ins, root, tile_m=0.8, smooth=True)

    bm_b = bmesh.new()
    bmesh.ops.create_uvsphere(bm_b, u_segments=12, v_segments=8, radius=0.11, matrix=Matrix.Translation((0, 0, 13.95)))
    link_obj("BeaconCap", bm_b, m_beacon, root, tile_m=0.5, smooth=True)

    return ground_and_export("tosche_power_pylon", root)


# ---------------------------------------------------------------------------
# 6. Mos Espa Grand Arena 23 m Banner Gantry
# ---------------------------------------------------------------------------
def build_arena_banner_gantry() -> dict:
    root = make_root("arena_banner_gantry")
    m_adobe = make_pbr_mat("GantryAdobe", "adobe", tint=(0.88, 0.72, 0.56), rough_val=0.90, normal_str=0.95)
    m_stone = make_pbr_mat("GantrySandstone", "sandstone", tint=(0.76, 0.62, 0.46), rough_val=0.90, normal_str=1.0)
    m_metal = make_pbr_mat("GantryTrussMetal", "baremetal", tint=(0.48, 0.44, 0.40), rough_val=0.48, metal_val=0.84)
    m_flags = [
        make_pbr_mat("BannerSaffron", None, tint=(0.82, 0.48, 0.16), rough_val=0.92),
        make_pbr_mat("BannerTerracotta", None, tint=(0.68, 0.24, 0.18), rough_val=0.92),
        make_pbr_mat("BannerTeal", None, tint=(0.20, 0.42, 0.46), rough_val=0.92),
        make_pbr_mat("BannerCream", None, tint=(0.84, 0.77, 0.62), rough_val=0.92),
    ]

    bm_p = bmesh.new()
    for sx in (-10.8, 10.8):
        add_box(bm_p, (4.2, 4.2, 1.4), (sx, 0.0, 0.7), bevel=0.16)  # plinth
        add_box(bm_p, (3.6, 3.6, 10.2), (sx, 0.0, 6.4), bevel=0.22, taper_top=0.72)  # battered pylon
        add_box(bm_p, (3.3, 3.3, 0.85), (sx, 0.0, 11.75), bevel=0.12)  # cornice
        bmesh.ops.create_uvsphere(bm_p, u_segments=20, v_segments=10, radius=1.25,
                                  matrix=Matrix.Translation((sx, 0, 12.15)) @ Matrix.Diagonal((1.0, 1.0, 0.62, 1.0)))
    link_obj("GantryPylons", bm_p, m_adobe, root, tile_m=3.0, smooth=False)

    # Segmented overhead stone lintel arch
    bm_a = bmesh.new()
    add_box(bm_a, (19.2, 2.1, 1.65), (0, 0, 10.45), bevel=0.16)
    for i in range(13):
        t = (i / 12.0) * 2.0 - 1.0
        x = t * 9.0
        z = 9.75 - 1.95 * (t ** 2)
        rot_y = math.atan2(-3.9 * t, 9.0)
        add_box(bm_a, (1.65, 2.35, 1.15), (x, 0, z), rot=(0, -rot_y, 0), bevel=0.08)
    link_obj("GantryStoneArch", bm_a, m_stone, root, tile_m=2.5, smooth=False)

    # Overhead steel truss catwalk & banner outrigger spars
    bm_m = bmesh.new()
    for iy in (-1.1, 1.1):
        add_strut(bm_m, Vector((-9.4, iy, 11.85)), Vector((9.4, iy, 11.85)), 0.07)
        add_strut(bm_m, Vector((-9.4, iy, 12.65)), Vector((9.4, iy, 12.65)), 0.06)
    for k in range(13):
        xk = -9.0 + k * 1.5
        add_strut(bm_m, Vector((xk, -1.1, 11.85)), Vector((xk, -1.1, 12.65)), 0.04)
        add_strut(bm_m, Vector((xk, 1.1, 11.85)), Vector((xk, 1.1, 12.65)), 0.04)
        add_strut(bm_m, Vector((xk, -1.1, 11.85)), Vector((xk, 1.1, 11.85)), 0.045)
    for bx in (-7.2, -2.8, 2.8, 7.2):
        add_strut(bm_m, Vector((bx, -1.25, 9.4)), Vector((bx, -2.2, 9.4)), 0.05)
        add_strut(bm_m, Vector((bx - 0.85, -2.15, 9.4)), Vector((bx + 0.85, -2.15, 9.4)), 0.04)
    for sx in (-12.9, 12.9):
        add_strut(bm_m, Vector((sx * 0.88, 0.0, 9.2)), Vector((sx + (0.9 if sx > 0 else -0.9), 0.0, 9.2)), 0.05)
    link_obj("GantryTrussAndSpars", bm_m, m_metal, root, tile_m=2.0, smooth=True)

    # 6 billowing cloth banners
    banner_defs = [
        ("Banner_01", -7.2, -2.15, 9.4, 1.5, 4.8, 0),
        ("Banner_02", -2.8, -2.15, 9.4, 1.5, 5.2, 1),
        ("Banner_03", 2.8, -2.15, 9.4, 1.5, 5.2, 2),
        ("Banner_04", 7.2, -2.15, 9.4, 1.5, 4.8, 3),
        ("Banner_SideL", -13.1, 0.0, 9.2, 1.4, 5.4, 1),
        ("Banner_SideR", 13.1, 0.0, 9.2, 1.4, 5.4, 0),
    ]
    for nm, bx, by, bz, bw, bl, mi in banner_defs:
        bm_f = bmesh.new()
        nx, nz = 5, 14
        grid = []
        for iz in range(nz + 1):
            v = iz / nz
            row = []
            for ix in range(nx + 1):
                u = ix / nx - 0.5
                taper = 1.0 - (0.35 if v > 0.78 else 0.0) * ((v - 0.78) / 0.22)
                sway = 0.42 * (v ** 1.35) * math.sin(v * math.pi * 1.9 + bx * 0.5)
                row.append(bm_f.verts.new((bx + u * bw * taper, by + sway, bz - v * bl)))
            grid.append(row)
        for iz in range(nz):
            for ix in range(nx):
                bm_f.faces.new((grid[iz][ix], grid[iz][ix + 1], grid[iz + 1][ix + 1], grid[iz + 1][ix]))
        link_obj(nm, bm_f, m_flags[mi], root, tile_m=2.0, smooth=True)

    return ground_and_export("arena_banner_gantry", root)


# ---------------------------------------------------------------------------
# 7. Lars Homestead — Shmi's Three Graves
# ---------------------------------------------------------------------------
def build_lars_shmi_graves() -> dict:
    root = make_root("lars_shmi_graves")
    m_stone = make_pbr_mat("GraveSandstone", "sandstone", tint=(0.82, 0.72, 0.58), rough_val=0.92, normal_str=1.0)
    m_sand = make_pbr_mat("GraveSandDrift", "sand", tint=(0.90, 0.79, 0.62), rough_val=0.94, normal_str=0.8)

    bm_g = bmesh.new()
    for gx, gy, gh, gw, tilt in [
        (-1.85, 0.12, 1.24, 0.68, 0.04),
        (0.0, 0.0, 1.56, 0.78, -0.02),
        (1.88, 0.18, 1.18, 0.64, -0.05),
    ]:
        add_box(bm_g, (gw * 1.65, 0.92, 0.24), (gx, gy, 0.12), rot=(0, 0, tilt), bevel=0.05)
        add_box(bm_g, (gw * 1.28, 0.66, 0.20), (gx, gy, 0.34), rot=(0, 0, tilt), bevel=0.04)
        add_box(bm_g, (gw, 0.42, gh - 0.36), (gx, gy, 0.36 + 0.5 * (gh - 0.36)),
                rot=(tilt * 0.6, tilt, 0), bevel=0.14, taper_top=0.74)
        # Rounded cap dome
        bmesh.ops.create_uvsphere(bm_g, u_segments=14, v_segments=8, radius=gw * 0.36,
                                  matrix=Matrix.Translation((gx, gy, gh)) @ Matrix.Diagonal((1.0, 0.55, 0.82, 1.0)))
    link_obj("GraveHeadstones", bm_g, m_stone, root, tile_m=1.2, smooth=False)

    bm_s = bmesh.new()
    for gx, gy, r in [(-1.85, 0.12, 1.1), (0.0, 0.0, 1.35), (1.88, 0.18, 1.05)]:
        bmesh.ops.create_uvsphere(bm_s, u_segments=16, v_segments=8, radius=r,
                                  matrix=Matrix.Translation((gx, gy + 0.22, 0.02)) @ Matrix.Diagonal((1.2, 0.95, 0.18, 1.0)))
    link_obj("GraveSandSkirts", bm_s, m_sand, root, tile_m=2.0, smooth=True)

    return ground_and_export("lars_shmi_graves", root)


# ---------------------------------------------------------------------------
# 8. Incom T-16 Skyhopper (10.4 m long tri-wing desert hopper)
# ---------------------------------------------------------------------------
def build_t16_skyhopper() -> dict:
    root = make_root("t16_skyhopper")
    m_body = make_pbr_mat("SkyhopperHull", None, tint=(0.86, 0.82, 0.74), rough_val=0.42, metal_val=0.25)
    m_stripe = make_pbr_mat("SkyhopperRed", None, tint=(0.68, 0.19, 0.14), rough_val=0.46, metal_val=0.18)
    m_metal = make_pbr_mat("SkyhopperMetal", None, tint=(0.46, 0.45, 0.44), rough_val=0.36, metal_val=0.86)
    m_glass = make_pbr_mat("SkyhopperGlass", None, tint=(0.05, 0.09, 0.14), rough_val=0.06, metal_val=0.2, coat_val=0.95)

    bm_b = bmesh.new()
    # Sleek tapered fuselage running along +Y (nose) to -Y (thruster)
    add_cyl(bm_b, 0.24, 0.88, 6.4, segs=6, center=(0, 1.2, 1.85), rot=(math.pi * 0.5, 0, 0))
    add_cyl(bm_b, 0.88, 0.62, 3.6, segs=8, center=(0, -3.4, 1.85), rot=(math.pi * 0.5, 0, 0))
    # Dorsal cockpit hump
    add_box(bm_b, (1.25, 3.0, 0.82), (0, -0.4, 2.35), bevel=0.14, taper_top=0.72)
    # 3 iconic swept triangular wings (dorsal + 2 dihedral side wings)
    for wing_ang in (0.0, 118.0, -118.0):
        rot_m = Euler((0, math.radians(wing_ang), 0), "XYZ").to_matrix().to_4x4()
        w_len = 5.4 if wing_ang == 0.0 else 4.8
        vs = [
            bm_b.verts.new(rot_m @ Vector((-0.11, -3.8, 0.45)) + Vector((0, 0, 1.85))),
            bm_b.verts.new(rot_m @ Vector((0.11, -3.8, 0.45)) + Vector((0, 0, 1.85))),
            bm_b.verts.new(rot_m @ Vector((-0.09, 0.6, 0.45)) + Vector((0, 0, 1.85))),
            bm_b.verts.new(rot_m @ Vector((0.09, 0.6, 0.45)) + Vector((0, 0, 1.85))),
            bm_b.verts.new(rot_m @ Vector((-0.04, -4.1, w_len)) + Vector((0, 0, 1.85))),
            bm_b.verts.new(rot_m @ Vector((0.04, -4.1, w_len)) + Vector((0, 0, 1.85))),
            bm_b.verts.new(rot_m @ Vector((-0.04, -2.5, w_len)) + Vector((0, 0, 1.85))),
            bm_b.verts.new(rot_m @ Vector((0.04, -2.5, w_len)) + Vector((0, 0, 1.85))),
        ]
        for f in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]:
            bm_b.faces.new([vs[i] for i in f])
    link_obj("SkyhopperAirframe", bm_b, m_body, root, tile_m=2.2, smooth=False)

    bm_r = bmesh.new()
    for sx in (-0.52, 0.52):
        add_box(bm_r, (0.28, 3.8, 0.18), (sx, 0.8, 1.98), bevel=0.03)
    add_box(bm_r, (0.26, 1.9, 0.55), (0, -3.2, 5.2), bevel=0.03)
    link_obj("SkyhopperTrim", bm_r, m_stripe, root, tile_m=1.4, smooth=False)

    bm_m = bmesh.new()
    add_cyl(bm_m, 0.58, 0.40, 0.95, segs=18, center=(0, -5.3, 1.85), rot=(math.pi * 0.5, 0, 0))  # rear thruster
    add_box(bm_m, (0.78, 1.6, 0.42), (0, 0.0, 1.15), bevel=0.04)  # ventral intake
    for sx in (-1.15, 1.15):
        add_cyl(bm_m, 0.055, 0.03, 2.8, segs=10, center=(sx, 0.6, 1.55), rot=(math.pi * 0.5, 0, 0))  # chin cannons
    # Tripod landing gear skids seated at z=0
    add_strut(bm_m, Vector((0, 2.8, 1.45)), Vector((0, 2.8, 0.08)), 0.06)
    add_box(bm_m, (0.34, 0.95, 0.08), (0, 2.8, 0.04), bevel=0.02)
    for sx in (-1.6, 1.6):
        add_strut(bm_m, Vector((sx * 0.55, -1.8, 1.45)), Vector((sx, -1.8, 0.08)), 0.07)
        add_box(bm_m, (0.38, 1.15, 0.08), (sx, -1.8, 0.04), bevel=0.02)
    link_obj("SkyhopperHardware", bm_m, m_metal, root, tile_m=1.4, smooth=True)

    bm_g = bmesh.new()
    add_box(bm_g, (0.98, 2.15, 0.58), (0, 0.15, 2.52), bevel=0.10, taper_top=0.68)
    link_obj("SkyhopperCanopy", bm_g, m_glass, root, tile_m=0.8, smooth=True)

    return ground_and_export("t16_skyhopper", root)


# ---------------------------------------------------------------------------
# 9. Luke's X-34 Landspeeder (3.40 m sleek desert repulsor speeder)
# ---------------------------------------------------------------------------
def build_landspeeder_x34() -> dict:
    root = make_root("landspeeder_x34")
    m_hull = make_pbr_mat("X34CoralHull", None, tint=(0.76, 0.40, 0.25), rough_val=0.48, metal_val=0.22)
    m_bare = make_pbr_mat("X34BareMetal", None, tint=(0.66, 0.64, 0.62), rough_val=0.34, metal_val=0.86)
    m_seat = make_pbr_mat("X34Seats", None, tint=(0.44, 0.30, 0.19), rough_val=0.82)
    m_glass = make_pbr_mat("X34Windscreen", None, tint=(0.14, 0.22, 0.28), rough_val=0.04, metal_val=0.05, coat_val=0.95, alpha_val=0.32)

    bm_h = bmesh.new()
    # Rounded front nose + sleek chassis (3.40 m long along Y, 1.82 m wide)
    add_box(bm_h, (1.76, 2.55, 0.44), (0, 0.0, 0.26), bevel=0.16, taper_top=0.94)
    bmesh.ops.create_uvsphere(bm_h, u_segments=20, v_segments=10, radius=0.88,
                              matrix=Matrix.Translation((0, 1.15, 0.25)) @ Matrix.Diagonal((1.0, 0.68, 0.27, 1.0)))
    # Side cockpit coamings
    for sx in (-0.72, 0.72):
        add_box(bm_h, (0.28, 1.28, 0.28), (sx, -0.35, 0.52), bevel=0.08)
    add_box(bm_h, (1.70, 0.42, 0.30), (0, -1.05, 0.52), bevel=0.09)
    # 3 turbine housings (2 side + 1 rear dorsal)
    for tx, ty, tz in [(-1.02, -0.82, 0.36), (1.02, -0.82, 0.36), (0.0, -1.08, 0.78)]:
        add_cyl(bm_h, 0.22, 0.19, 0.92, segs=20, center=(tx, ty, tz), rot=(math.pi * 0.5, 0, 0))
    link_obj("X34Hull", bm_h, m_hull, root, tile_m=1.4, smooth=True)

    # Exposed bare metal left service panel, turbine intakes/spinners & struts
    bm_m = bmesh.new()
    add_box(bm_m, (0.62, 0.92, 0.08), (-0.42, 0.78, 0.46), bevel=0.02)
    add_box(bm_m, (0.95, 0.12, 0.16), (0, 1.66, 0.22), bevel=0.03)  # nose grille
    for tx, ty, tz in [(-1.02, -0.82, 0.36), (1.02, -0.82, 0.36), (0.0, -1.08, 0.78)]:
        add_cyl(bm_m, 0.24, 0.22, 0.14, segs=20, center=(tx, ty + 0.42, tz), rot=(math.pi * 0.5, 0, 0))
        add_cyl(bm_m, 0.12, 0.04, 0.26, segs=16, center=(tx, ty + 0.48, tz), rot=(math.pi * 0.5, 0, 0))
    add_strut(bm_m, Vector((-0.82, -0.82, 0.32)), Vector((-0.92, -0.82, 0.36)), 0.07)
    add_strut(bm_m, Vector((0.82, -0.82, 0.32)), Vector((0.92, -0.82, 0.36)), 0.07)
    add_strut(bm_m, Vector((0.0, -1.08, 0.56)), Vector((0.0, -1.08, 0.68)), 0.09)
    link_obj("X34TurbinesAndPanels", bm_m, m_bare, root, tile_m=0.9, smooth=True)

    # Twin tan bench seats
    bm_s = bmesh.new()
    add_box(bm_s, (1.16, 0.52, 0.18), (0, -0.58, 0.34), bevel=0.05)
    add_box(bm_s, (1.16, 0.18, 0.42), (0, -0.82, 0.56), rot=(math.radians(-14.0), 0, 0), bevel=0.05)
    link_obj("X34Seats", bm_s, m_seat, root, tile_m=0.8, smooth=True)

    # Wrap-around curved windscreen (sleeker low profile)
    bm_g = bmesh.new()
    add_cyl(bm_g, 0.72, 0.66, 0.22, segs=24, center=(0, 0.12, 0.56))
    to_del = [v for v in bm_g.verts if v.co.y < 0.08]
    bmesh.ops.delete(bm_g, geom=to_del, context="VERTS")
    link_obj("X34Windscreen", bm_g, m_glass, root, tile_m=0.6, smooth=True)

    return ground_and_export("landspeeder_x34", root)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    builders = [
        build_ben_kenobi_home,
        build_jabba_plinth,
        build_carkoon_rib_beak,
        build_escape_pod,
        build_tosche_power_pylon,
        build_arena_banner_gantry,
        build_lars_shmi_graves,
        build_t16_skyhopper,
        build_landspeeder_x34,
    ]
    report = []
    for fn in builders:
        res = fn()
        print("HERO_BUILD:", json.dumps(res))
        report.append(res)
    (OUT_DIR / "blender_hero_builds.json").write_text(json.dumps(report, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
