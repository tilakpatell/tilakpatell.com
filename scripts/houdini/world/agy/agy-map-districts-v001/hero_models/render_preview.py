"""Render clean 4x3 Cycles CPU contact sheet preview of the 12 new hero USD models.

Outputs:
  C:\\Users\\tilak\\tatooine-master\\work\\agy-map-districts-v001\\hero_models\\hero_districts_preview.png
"""
from __future__ import annotations

import math
from pathlib import Path

import bpy
from mathutils import Vector

HERO_DIR = Path(r"C:\Users\tilak\tatooine-master\work\agy-map-districts-v001\hero_models")
TMP_DIR = HERO_DIR / "_preview_panels"
TMP_DIR.mkdir(parents=True, exist_ok=True)

# (usd_stem, title, cam_az_deg, cam_el_deg, dist_mult)
PANELS = [
    ("ben_kenobi_home", "Ben Kenobi's Home (Amghar Twin-Vault)", 34, 18, 1.85),
    ("jabba_cliff_bastion_plinth", "Jabba Cliff-Bastion Plinth (115x32m)", 38, 22, 1.75),
    ("carkoon_rib_beak", "Pit of Carkoon Maw & Beak (22m)", 25, 42, 1.70),
    ("escape_pod", "Class-6 Escape Pod (3.2m)", 35, 18, 2.05),
    ("tosche_power_pylon", "Tosche Power Pylon (14m)", 32, 14, 1.95),
    ("arena_banner_gantry", "Grand Arena Banner Gantry (27m)", 28, 16, 1.75),
    ("lars_shmi_graves", "Lars / Shmi's Three Graves", 26, 16, 1.90),
    ("t16_skyhopper", "Incom T-16 Skyhopper (10.2m)", 42, 20, 1.85),
    ("landspeeder_x34", "X-34 Landspeeder (3.3m)", 40, 22, 1.95),
    ("r2d2", "R2-D2 (1.09m GLB->USD)", 32, 18, 2.20),
    ("c3po", "C-3PO (1.75m GLB->USD)", 25, 14, 2.15),
    ("r5d4", "R5-D4 (0.97m GLB->USD)", 35, 18, 2.20),
]


def setup_scene(stem: str, az_deg: float, el_deg: float, dist_mult: float) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.render.resolution_x = 480
    scene.render.resolution_y = 270
    scene.render.resolution_percentage = 100
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 2
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = -0.35

    # Warm desert sky background
    world = bpy.data.worlds.new("TatooinePreviewWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 1.15
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.76, 0.64, 0.48, 1.0)
    ramp.color_ramp.elements[1].position = 0.55
    ramp.color_ramp.elements[1].color = (0.28, 0.45, 0.72, 1.0)
    nt.links.new(tex_coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Import USD
    usd_path = HERO_DIR / f"{stem}.usd"
    bpy.ops.wm.usd_import(filepath=str(usd_path), read_mesh_uvs=True, import_materials=True)
    bpy.context.view_layer.update()

    meshes = [o for o in scene.objects if o.type == "MESH"]
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for o in meshes:
        for c in o.bound_box:
            wc = o.matrix_world @ Vector(c)
            mn.x, mn.y, mn.z = min(mn.x, wc.x), min(mn.y, wc.y), min(mn.z, wc.z)
            mx.x, mx.y, mx.z = max(mx.x, wc.x), max(mx.y, wc.y), max(mx.z, wc.z)
    center = 0.5 * (mn + mx)
    sz = mx - mn
    radius = max(sz.length * 0.5, 0.5)

    # Desert sand ground disc right at mn.z (skip covering deep funnel throat for carkoon)
    if stem != "carkoon_rib_beak":
        bpy.ops.mesh.primitive_circle_add(vertices=48, radius=max(radius * 6.0, 12.0), fill_type="NGON",
                                          location=(center.x, center.y, mn.z - 0.01))
        gnd = bpy.context.active_object
        gm = bpy.data.materials.new("PreviewSand")
        gm.use_nodes = True
        bs = gm.node_tree.nodes.get("Principled BSDF")
        bs.inputs["Base Color"].default_value = (0.72, 0.57, 0.40, 1.0)
        bs.inputs["Roughness"].default_value = 0.94
        gnd.data.materials.append(gm)

    # Warm primary Tatoo I sun + subtle cool fill
    sun_data = bpy.data.lights.new("TatooI", type="SUN")
    sun_data.energy = 4.2
    sun_data.color = (1.0, 0.93, 0.80)
    sun_data.angle = math.radians(1.2)
    sun = bpy.data.objects.new("TatooI", sun_data)
    scene.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(52), math.radians(12), math.radians(48))

    # Camera framed cleanly around bounding sphere
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 42.0
    cam_data.clip_end = max(2000.0, radius * 20.0)
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    az = math.radians(az_deg)
    el = math.radians(el_deg)
    dist = radius * dist_mult * 1.9
    cam.location = center + Vector((
        math.sin(az) * math.cos(el) * dist,
        -math.cos(az) * math.cos(el) * dist,
        math.sin(el) * dist,
    ))
    direction = center - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    # Fix any imported non-sRGB or un-tinted alpha issues subtly? No, keep faithful USD look!
    scene.render.filepath = str(TMP_DIR / f"{stem}.png")
    bpy.ops.render.render(write_still=True)


def main() -> None:
    for stem, _title, az, el, dm in PANELS:
        setup_scene(stem, az, el, dm)
        print("RENDERED_PANEL:", stem)


if __name__ == "__main__":
    main()
