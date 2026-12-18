"""Render 4-panel 2400x1800 Blender 5.2 Cycles (AgX, 64 spp, GPU/OIDN) walkthrough proof sheet
of lars_homestead_complete_underground.usda + bonus Beru Blue-Milk Dining Vault closeup.
"""
from __future__ import annotations

import hashlib
import math
import shutil
from pathlib import Path

import bpy
from mathutils import Vector

DIR = Path(r"C:\Users\tilak\tatooine-master\work\agy-lars-underground-interior-v001")
MASTER_USDA = DIR / "lars_homestead_complete_underground.usda"
PANELS_DIR = DIR / "_walkthrough_panels"
PANELS_DIR.mkdir(parents=True, exist_ok=True)
OUT_SHEET = DIR / "lars_homestead_sunken_courtyard_and_interiors_cycles.png"
COPY_SHEET = Path(r"C:\Users\tilak\.gemini\antigravity\brain\c83c8ab3-e165-4320-aef6-f4233a303113\gal_58_lars_homestead_sunken_courtyard_and_interiors_cycles.png")

# USD (+X east, +Y up, +Z south) -> Blender Z-up imported by wm.usd_import: bx=X, by=-Z, bz=Y!
def u2b(xyz):
    return Vector((xyz[0], -xyz[2], xyz[1]))


SHOTS = [
    # (stem, eye_usd, target_usd, lens_mm, label)
    ("01_rim_overview", (-18.0, 16.5, 22.0), (4.5, -1.5, -5.5), 28.0, "1. Elevated Rim Overview (Cutout Pit + Igloo + Skylight)"),
    ("02_igloo_down_stairs", (18.2, 1.50, 0.0), (5.2, -4.55, 0.0), 20.0, "2. Inside Entry Igloo Looking Down Stairwell Tunnel"),
    ("03_courtyard_floor", (2.2, -3.85, 4.4), (-0.8, -3.1, -6.8), 18.0, "3. Sunken Courtyard Floor -> Garage Arch & Sky Aperture"),
    ("04_garage_skylight", (3.6, -3.55, -8.8), (-1.2, -4.25, -15.6), 20.0, "4. Luke's Underground Garage (Skylight Beam + X-34 + Droids)"),
    ("05_dining_bluemilk", (-6.9, -3.95, 1.15), (-11.6, -4.65, -0.15), 22.0, "5. Beru's Whitewashed Dining Vault (Blue Milk Table)"),
]


def setup_base():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"

    # Prefer RTX 5090 OptiX/CUDA if available, else CPU
    prefs = bpy.context.preferences.addons["cycles"].preferences
    used_dev = "CPU"
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        gpus = [d for d in prefs.devices if d.type in ("OPTIX", "CUDA")]
        if gpus:
            for d in prefs.devices:
                d.use = (d.type == "OPTIX")
            scene.cycles.device = "GPU"
            used_dev = "GPU_OPTIX"
    except Exception:
        scene.cycles.device = "CPU"
    print("CYCLES_DEVICE:", used_dev)

    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 4
    scene.render.resolution_x = 1200
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = -0.35

    # Physical Tatooine desert sky (Nishita!)
    world = bpy.data.worlds.new("TatooineSky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Strength"].default_value = 0.52
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_disc = True
    sky.sun_elevation = math.radians(58.0)   # High sun pours deep into pit AND straight through skylight hatch!
    sky.sun_rotation = math.radians(24.0)
    sky.air_density = 1.2
    if hasattr(sky, "aerosol_density"):
        sky.aerosol_density = 1.65
    elif hasattr(sky, "dust_density"):
        sky.dust_density = 1.65
    sky.ozone_density = 1.2
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    # Import complete composed USD stage!
    bpy.ops.wm.usd_import(
        filepath=str(MASTER_USDA),
        read_mesh_uvs=True,
        import_materials=True,
        import_lights=False,   # Add clean calibrated Cycles lights below!
        import_cameras=False,
    )
    bpy.context.view_layer.update()

    # Warm practical interior point lights (stairwell, garage skylight fill, workbench, oil bath, dining pendant!)
    def add_pt(name, xyz_usd, energy, radius, col):
        ld = bpy.data.lights.new(name, type="POINT")
        ld.energy = energy
        ld.shadow_soft_size = radius
        ld.color = col
        lo = bpy.data.objects.new(name, ld)
        lo.location = u2b(xyz_usd)
        scene.collection.objects.link(lo)

    add_pt("Stair_01", (8.8, -2.55, 0.0), 180.0, 0.25, (1.0, 0.78, 0.48))
    add_pt("Stair_02", (12.2, -0.75, 0.0), 180.0, 0.25, (1.0, 0.78, 0.48))
    add_pt("Garage_SkylightFill", (0.0, -0.9, -15.6), 950.0, 1.4, (1.0, 0.94, 0.84))
    add_pt("Garage_Bench", (4.6, -3.55, -14.6), 340.0, 0.35, (1.0, 0.78, 0.48))
    add_pt("Garage_OilBath", (-3.8, -3.45, -11.4), 260.0, 0.35, (1.0, 0.78, 0.48))
    add_pt("Garage_Rear", (0.0, -3.2, -19.8), 260.0, 0.45, (1.0, 0.80, 0.54))
    add_pt("Dining_Pendant", (-10.8, -2.75, 0.0), 480.0, 0.32, (1.0, 0.82, 0.56))
    add_pt("Dining_Kitchen", (-13.8, -3.50, 0.0), 280.0, 0.35, (1.0, 0.80, 0.52))
    add_pt("Dining_Bounce", (-8.0, -3.4, 0.0), 160.0, 0.45, (1.0, 0.88, 0.72))

    # Add tight crisp directional sunbeam spot inside garage skylight shaft so desert sun clearly hits X-34!
    sp = bpy.data.lights.new("SkylightSunBeam", type="SPOT")
    sp.energy = 8500.0
    sp.color = (1.0, 0.94, 0.82)
    sp.spot_size = math.radians(52.0)
    sp.spot_blend = 0.25
    sp.shadow_soft_size = 0.65
    spo = bpy.data.objects.new("SkylightSunBeam", sp)
    spo.location = u2b((0.9, 1.8, -14.4))
    spo.rotation_euler = (u2b((0.0, -5.4, -15.6)) - spo.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(spo)

    cam_d = bpy.data.cameras.new("Cam")
    cam_d.clip_start = 0.05
    cam_d.clip_end = 500.0
    cam = bpy.data.objects.new("Cam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return scene, cam, cam_d


def main():
    scene, cam, cam_d = setup_base()
    for stem, eye_u, tgt_u, lens, _lbl in SHOTS:
        eye = u2b(eye_u)
        tgt = u2b(tgt_u)
        cam.location = eye
        cam.rotation_euler = (tgt - eye).to_track_quat("-Z", "Y").to_euler()
        cam_d.lens = lens
        # Slightly bump exposure inside darker underground rooms while keeping exterior crisp
        if stem == "01_rim_overview":
            scene.view_settings.exposure = -1.65
        elif stem == "02_igloo_down_stairs":
            scene.view_settings.exposure = -0.35
        elif stem == "03_courtyard_floor":
            scene.view_settings.exposure = -0.95
        elif stem == "04_garage_skylight":
            scene.view_settings.exposure = 0.05
        else:
            scene.view_settings.exposure = 0.15
        out_p = PANELS_DIR / f"{stem}.png"
        scene.render.filepath = str(out_p)
        bpy.ops.render.render(write_still=True)
        print("WALKTHROUGH_PANEL_OK:", stem, out_p.stat().st_size)


if __name__ == "__main__":
    main()
