"""Upgrade jabba_cliff_bastion_plinth.usd to high-density stratified rock + 2K PBR scans.

Uses real 2K sandstone/bedded/outcrop height + color + normal + roughness maps.
Grounded Y=0 base pivot, flat upper seating deck at Y=28.0 m.
"""
from __future__ import annotations

import json
import math
import random
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

OUT_DIR = Path(r"C:\Users\tilak\tatooine-master\work\agy-map-districts-v001\hero_models")
TEX_DIR = OUT_DIR / "textures"


def make_2k_mat(name: str, stem: str, tint=(1.0, 1.0, 1.0), normal_str=1.0) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.92
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    cp = TEX_DIR / f"{stem}_color_2k.png"
    ic = bpy.data.images.load(str(cp), check_existing=True)
    ic.colorspace_settings.name = "sRGB"
    tc = nt.nodes.new("ShaderNodeTexImage")
    tc.image = ic
    if tint != (1.0, 1.0, 1.0):
        mx = nt.nodes.new("ShaderNodeMix")
        mx.data_type = "RGBA"
        mx.blend_type = "MULTIPLY"
        mx.inputs["Factor"].default_value = 1.0
        mx.inputs["B"].default_value = (*tint, 1.0)
        nt.links.new(tc.outputs["Color"], mx.inputs["A"])
        nt.links.new(mx.outputs["Result"], bsdf.inputs["Base Color"])
    else:
        nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])

    rp = TEX_DIR / f"{stem}_rough_2k.png"
    if rp.exists():
        ir = bpy.data.images.load(str(rp), check_existing=True)
        ir.colorspace_settings.name = "Non-Color"
        tr = nt.nodes.new("ShaderNodeTexImage")
        tr.image = ir
        nt.links.new(tr.outputs["Color"], bsdf.inputs["Roughness"])

    np_ = TEX_DIR / f"{stem}_normal_2k.png"
    if np_.exists():
        in_ = bpy.data.images.load(str(np_), check_existing=True)
        in_.colorspace_settings.name = "Non-Color"
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = in_
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = normal_str
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def box_uv(obj: bpy.types.Object, tile_m: float = 10.0) -> None:
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uvs = me.uv_layers.active.data
    for p in me.polygons:
        n = p.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            if az >= ax and az >= ay:
                uvs[li].uv = (v.x / tile_m, v.y / tile_m)
            elif ax >= ay:
                uvs[li].uv = (v.y / tile_m, v.z / tile_m)
            else:
                uvs[li].uv = (v.x / tile_m, v.z / tile_m)


def sample_height(arr: np.ndarray, u: float, v: float) -> float:
    h, w = arr.shape
    x = int((u % 1.0) * (w - 1))
    y = int((v % 1.0) * (h - 1))
    return float(arr[y, x]) / 255.0 - 0.5


def main() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    root = bpy.data.objects.new("jabba_cliff_bastion_plinth", None)
    bpy.context.scene.collection.objects.link(root)

    def load_h_arr(path: Path) -> np.ndarray:
        im = bpy.data.images.load(str(path), check_existing=False)
        w, h = im.size
        px = np.array(im.pixels[:], dtype=np.float32).reshape((h, w, 4))[:, :, 0]
        bpy.data.images.remove(im)
        return (px[::4, ::4] * 255.0).astype(np.float32)

    h_arr = load_h_arr(TEX_DIR / "sandstone_height_2k.png")
    b_arr = load_h_arr(TEX_DIR / "bedded_height_2k.png")

    m_rock = make_2k_mat("CliffSandstone2K", "sandstone", tint=(0.90, 0.75, 0.58), normal_str=1.0)
    m_bed = make_2k_mat("CliffBedded2K", "bedded", tint=(0.82, 0.67, 0.50), normal_str=1.0)
    m_cap = make_2k_mat("CliffOutcrop2K", "outcrop", tint=(0.78, 0.66, 0.52), normal_str=0.95)

    # High-density stratified rock spur (160 angular x 48 vertical = ~15,000+ quads)
    bm = bmesh.new()
    n_ang, n_z = 160, 48
    rings = []
    for zi in range(n_z + 1):
        t = zi / n_z
        z = t * 28.0
        # Dramatic horizontal desert bedding steps (sharp sandstone caprock + recessed softer shale!)
        strata = (
            1.8 * math.tanh(2.5 * math.sin(t * math.pi * 7.5))
            + 0.9 * math.sin(t * math.pi * 17.0 + 0.4)
            + 0.4 * math.cos(t * math.pi * 31.0)
        ) * (1.0 - 0.35 * (t ** 2))
        r_base = 56.0 * (1.0 - 0.36 * (t ** 1.12)) + strata
        ring = []
        for ai in range(n_ang):
            u = ai / n_ang
            ang = u * 2.0 * math.pi
            deg = math.degrees(ang)
            fiss = (
                2.6 * math.sin(ang * 5.0 + 0.3)
                + 1.5 * math.cos(ang * 11.0 - t * 1.6)
                + 0.85 * math.sin(ang * 19.0 + t * 2.8)
            ) * (1.0 - 0.55 * t)
            h_disp = 3.2 * sample_height(h_arr, u * 4.0, t * 2.0) + 2.2 * sample_height(b_arr, u * 3.0, t * 3.5)
            r = r_base + fiss + h_disp * (1.0 - 0.4 * t)
            # Carved canyon road ramp notch on south (-Y Blender = +Z USD, around 270 deg)
            d_gate = abs(((deg - 270.0 + 180.0) % 360.0) - 180.0)
            z_mod = z
            if d_gate < 15.0 and t > 0.08:
                bl = 1.0 - d_gate / 15.0
                r += 4.5 * bl * t
                z_mod = max(0.0, z - 1.6 * bl * (1.0 - 0.7 * t))
            ring.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z_mod)))
        rings.append(ring)
    for zi in range(n_z):
        for ai in range(n_ang):
            an = (ai + 1) % n_ang
            bm.faces.new((rings[zi][ai], rings[zi][an], rings[zi + 1][an], rings[zi + 1][ai]))
    # Top seating deck & bottom cap
    bm.faces.new(rings[-1])
    bm.faces.new(list(reversed(rings[0])))

    me = bpy.data.meshes.new("StratifiedCliffSpur")
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("StratifiedCliffSpur", me)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(m_rock)
    obj.parent = root
    box_uv(obj, tile_m=14.0)
    for p in obj.data.polygons:
        p.use_smooth = True

    # Sculpted displaced boulder buttresses wrapping cliff toe (real displaced sub-divided rock masses)
    bm_bt = bmesh.new()
    rng = random.Random(91)
    for i in range(18):
        ang = (2.0 * math.pi * i) / 18.0 + rng.uniform(-0.08, 0.08)
        deg = math.degrees(ang)
        if 250.0 <= deg <= 290.0:
            continue
        r = rng.uniform(44.0, 52.0)
        sx, sy, sz = rng.uniform(7.5, 13.0), rng.uniform(6.0, 10.5), rng.uniform(7.0, 14.0)
        res = bmesh.ops.create_icosphere(bm_bt, subdivisions=3, radius=1.0)
        rot_m = Euler((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), ang), "XYZ").to_matrix()
        pos = Vector((math.cos(ang) * r, math.sin(ang) * r, sz * 0.42))
        for v in res["verts"]:
            p = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
            # Strata flatten & rock fracture displacement
            disp = 1.6 * sample_height(b_arr, (v.co.x + 1.0) * 0.5, (v.co.z + 1.0) * 0.5)
            p.x += disp * v.co.x
            p.y += disp * v.co.y
            p.z = max(-sz * 0.45, p.z + 0.5 * math.sin(p.z * 1.4))
            v.co = rot_m @ p + pos
    me_bt = bpy.data.meshes.new("StratifiedButtresses")
    bm_bt.normal_update()
    bm_bt.to_mesh(me_bt)
    bm_bt.free()
    o_bt = bpy.data.objects.new("StratifiedButtresses", me_bt)
    bpy.context.scene.collection.objects.link(o_bt)
    o_bt.data.materials.append(m_bed)
    o_bt.parent = root
    box_uv(o_bt, tile_m=10.0)
    for p in o_bt.data.polygons:
        p.use_smooth = True

    # Sloped carved canyon-road approach ramp on +Z USD (-Y Blender), strictly z in [0, 28.0]
    bm_rm = bmesh.new()
    steps = 12
    prev = None
    for si in range(steps + 1):
        u = si / steps  # 0=base outer y=-62, z=0 -> 1=palace gate y=-31, z=28
        y = -62.0 + u * 31.0
        z = u * 27.6
        hw = 7.4 - u * 1.4
        row = [
            bm_rm.verts.new((-hw - 1.5, y, 0.0)),
            bm_rm.verts.new((-hw, y, z + 0.9)),
            bm_rm.verts.new((-hw + 0.9, y, z + 0.9)),
            bm_rm.verts.new((-hw + 0.9, y, z)),
            bm_rm.verts.new((hw - 0.9, y, z)),
            bm_rm.verts.new((hw - 0.9, y, z + 0.9)),
            bm_rm.verts.new((hw, y, z + 0.9)),
            bm_rm.verts.new((hw + 1.5, y, 0.0)),
        ]
        if prev is not None:
            for k in range(len(row) - 1):
                bm_rm.faces.new((prev[k], prev[k + 1], row[k + 1], row[k]))
        prev = row
    me_rm = bpy.data.meshes.new("ApproachRampMasonry")
    bm_rm.normal_update()
    bm_rm.to_mesh(me_rm)
    bm_rm.free()
    o_rm = bpy.data.objects.new("ApproachRampMasonry", me_rm)
    bpy.context.scene.collection.objects.link(o_rm)
    o_rm.data.materials.append(m_cap)
    o_rm.parent = root
    box_uv(o_rm, tile_m=8.0)

    out_usd = OUT_DIR / "jabba_cliff_bastion_plinth.usd"
    bpy.ops.wm.usd_export(
        filepath=str(out_usd),
        export_materials=True,
        export_uvmaps=True,
        export_normals=True,
        export_textures_mode="KEEP",
        relative_paths=True,
        convert_orientation=True,
        export_global_up_selection="Y",
        export_global_forward_selection="NEGATIVE_Z",
        root_prim_path="/jabba_cliff_bastion_plinth",
    )
    verts = sum(len(o.data.vertices) for o in (obj, o_bt, o_rm))
    faces = sum(len(o.data.polygons) for o in (obj, o_bt, o_rm))
    print("JABBA_CLIFF_AAA_OK", json.dumps({"verts": verts, "faces": faces, "bytes": out_usd.stat().st_size}))


if __name__ == "__main__":
    main()
