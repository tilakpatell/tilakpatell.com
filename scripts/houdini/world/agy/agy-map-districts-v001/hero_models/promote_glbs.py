"""Promote existing Star Wars GLBs to clean PBR USD models via headless Blender 5.2.

Run:
  "C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe" --background --factory-startup --threads 1 --python promote_glbs.py
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector

OUT_DIR = Path(r"C:\Users\tilak\tatooine-master\work\agy-map-districts-v001\hero_models")
OUT_DIR.mkdir(parents=True, exist_ok=True)

ASSETS = r"C:\Users\tilak\src\tatooine-assets\public\models"
BF2 = r"C:\Users\tilak\Downloads\BF2_Extract\fix_stage\models\gameplay\vehicles\ground\x34"

# (out_name, glb_path, fit_axis ('height' or 'length'), target_m)
GLB_JOBS = [
    ("r2d2", f"{ASSETS}\\galaxy\\surface\\r2d2.glb", "height", 1.09),
    ("c3po", f"{ASSETS}\\galaxy\\surface\\c3po.glb", "height", 1.75),
    ("r5d4", f"{ASSETS}\\galaxy\\surface\\r5.glb", "height", 0.97),
    ("eopie", f"{ASSETS}\\galaxy\\surface\\eopie.glb", "height", 2.15),
    ("ronto", f"{ASSETS}\\galaxy\\surface\\ronto.glb", "height", 4.20),
    ("podracer_anakin", f"{ASSETS}\\galaxy\\surface\\podracer.glb", "length", 7.20),
    ("swoop", f"{ASSETS}\\galaxy\\surface\\swoop.glb", "length", 3.20),
    ("mouse_droid", f"{ASSETS}\\galaxy\\surface\\mousedroid.glb", "length", 0.45),
    ("jabba", f"{ASSETS}\\galaxy\\surface\\jabba.glb", "length", 3.90),
    ("anakin_tpm", f"{ASSETS}\\galaxy\\surface\\anakin.glb", "height", 1.32),
    ("obiwan", f"{ASSETS}\\deathstar\\obiwan.glb", "height", 1.82),
    ("landspeeder_x34", f"{BF2}\\vehicle_ground_x34_mesh.glb", "length", 3.40),
]


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def world_bbox(objs: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for obj in objs:
        if obj.type != "MESH":
            continue
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            mins.x = min(mins.x, wc.x)
            mins.y = min(mins.y, wc.y)
            mins.z = min(mins.z, wc.z)
            maxs.x = max(maxs.x, wc.x)
            maxs.y = max(maxs.y, wc.y)
            maxs.z = max(maxs.z, wc.z)
    return mins, maxs


def normalize_materials() -> None:
    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.node_tree:
            continue
        nt = mat.node_tree
        for node in nt.nodes:
            if node.type == "TEX_IMAGE" and node.image:
                # Ensure proper colorspace based on sockets / name
                nm = (node.image.name or "").lower()
                is_color = False
                for out in node.outputs:
                    for lk in out.links:
                        to_sock = lk.to_socket.name.lower()
                        if "base color" in to_sock or "emission" in to_sock:
                            is_color = True
                if any(k in nm for k in ("normal", "norm", "_nm", "rough", "metal", "orm", "arm", "ao")):
                    is_color = False
                node.image.colorspace_settings.name = "sRGB" if is_color else "Non-Color"
            elif node.type == "BSDF_PRINCIPLED":
                # Keep sane dielectric defaults for dusty desert surfaces if unlinked
                r_sock = node.inputs.get("Roughness")
                m_sock = node.inputs.get("Metallic")
                if r_sock and not r_sock.is_linked and r_sock.default_value < 0.08:
                    r_sock.default_value = 0.52
                if m_sock and not m_sock.is_linked and m_sock.default_value > 0.99:
                    m_sock.default_value = 0.92


def convert_one(name: str, glb_path: str, fit_axis: str, target_m: float) -> dict:
    clear_scene()
    if not os.path.exists(glb_path):
        return {"name": name, "status": "MISSING", "source": glb_path}

    try:
        bpy.ops.import_scene.gltf(filepath=glb_path)
    except Exception as exc:
        return {"name": name, "status": "IMPORT_FAILED", "source": glb_path, "error": str(exc)[:200]}
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        return {"name": name, "status": "NO_MESHES", "source": glb_path}

    bpy.context.view_layer.update()
    mn, mx = world_bbox(meshes)
    size = mx - mn
    if fit_axis == "height":
        cur = max(size.z, 1e-4)  # Blender is Z-up
    else:
        cur = max(size.x, size.y, 1e-4)
    sc = target_m / cur

    # Wrap all top-level imported objects under a clean root Empty named `name`
    tops = [o for o in bpy.context.scene.objects if o.parent is None]
    root = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(root)
    for o in tops:
        o.parent = root
    root.scale = (sc, sc, sc)
    bpy.context.view_layer.update()

    mn2, mx2 = world_bbox(meshes)
    cx = 0.5 * (mn2.x + mx2.x)
    cy = 0.5 * (mn2.y + mx2.y)
    root.location = (-cx, -cy, -mn2.z)  # center XY, seat base exactly at Z=0 (USD Y=0!)
    bpy.context.view_layer.update()

    normalize_materials()

    # Export textures cleanly into textures/glb_<name>/
    tex_dir = OUT_DIR / "textures" / f"glb_{name}"
    tex_dir.mkdir(parents=True, exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    out_usd = OUT_DIR / f"{name}.usd"
    bpy.ops.wm.usd_export(
        filepath=str(out_usd),
        selected_objects_only=False,
        export_materials=True,
        export_uvmaps=True,
        export_normals=True,
        export_textures_mode="NEW",
        overwrite_textures=True,
        export_animation=False,
        export_armatures=False,
        convert_orientation=True,
        export_global_up_selection="Y",
        export_global_forward_selection="NEGATIVE_Z",
        root_prim_path=f"/{name}",
    )

    mn3, mx3 = world_bbox(meshes)
    verts = sum(len(o.data.vertices) for o in meshes)
    faces = sum(len(o.data.polygons) for o in meshes)
    return {
        "name": name,
        "status": "OK",
        "source": glb_path,
        "usd": str(out_usd),
        "bytes": out_usd.stat().st_size,
        "verts": verts,
        "faces": faces,
        "size_xyz_usd_m": [round(mx3.x - mn3.x, 3), round(mx3.z - mn3.z, 3), round(mx3.y - mn3.y, 3)],
        "minY_usd_m": round(mn3.z, 4),
    }


def main() -> None:
    report = []
    for name, path, axis, target in GLB_JOBS:
        res = convert_one(name, path, axis, target)
        print("GLB_PROMOTE:", json.dumps(res))
        report.append(res)
    (OUT_DIR / "glb_promotions.json").write_text(json.dumps(report, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
