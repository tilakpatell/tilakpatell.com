import argparse
import gc
import json
import math
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SCRIPT_DIR = Path(__file__).parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import importlib.util
spec_mod = importlib.util.spec_from_file_location("r04", str(SCRIPT_DIR / "04_render_cycles_galleries.py"))
r04 = importlib.util.module_from_spec(spec_mod)
spec_mod.loader.exec_module(r04)

ROOT = Path(r"C:\Users\tilak\tatooine-master\work\agy-character-pbr-aaa-v001")
QA_PANELS = ROOT / "cycles_qa_panels"
QA_PANELS.mkdir(parents=True, exist_ok=True)


def find_mesh_center(meshes, keywords: tuple[str, ...], fallback_z_frac: float, all_mn: Vector, all_mx: Vector):
    hits = [o for o in meshes if any(k in o.name.lower() for k in keywords) and o.data.vertices]
    if not hits:
        sz = all_mx - all_mn
        return Vector(((all_mn.x + all_mx.x) * 0.5, (all_mn.y + all_mx.y) * 0.5, all_mn.z + sz.z * fallback_z_frac)), sz * 0.25
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for o in hits:
        for c in o.bound_box:
            wc = o.matrix_world @ Vector(c)
            mn.x = min(mn.x, wc.x); mn.y = min(mn.y, wc.y); mn.z = min(mn.z, wc.z)
            mx.x = max(mx.x, wc.x); mx.y = max(mx.y, wc.y); mx.z = max(mx.z, wc.z)
    return (mn + mx) * 0.5, (mx - mn)


def find_single_hand_cluster(meshes, all_mn: Vector, all_mx: Vector, forward_dir: Vector, side: str = "front"):
    """Pick the best-visible hand cluster (left/right hand or closest hand vertex group in world space)."""
    sz = all_mx - all_mn
    hand_meshes = [o for o in meshes if "hand" in o.name.lower() and o.data.vertices]
    # Note: hand meshes often contain BOTH left & right hands! Split by cross axis relative to forward!
    right_ax = Vector((forward_dir.y, -forward_dir.x, 0.0)).normalized()
    pts = []
    target_pool = hand_meshes if hand_meshes else meshes
    for o in target_pool:
        for v in o.data.vertices:
            wc = o.matrix_world @ v.co
            if hand_meshes or (all_mn.z + sz.z * 0.34 <= wc.z <= all_mn.z + sz.z * 0.58 and abs((wc - (all_mn + all_mx) * 0.5).dot(right_ax)) > sz.x * 0.22):
                pts.append(wc)
    if not pts:
        return Vector(((all_mn.x + all_mx.x) * 0.5, (all_mn.y + all_mx.y) * 0.5, all_mn.z + sz.z * 0.45)), Vector((0.35, 0.35, 0.35))
    center = (all_mn + all_mx) * 0.5
    pos_side = [p for p in pts if (p - center).dot(right_ax) >= 0]
    neg_side = [p for p in pts if (p - center).dot(right_ax) < 0]
    chosen = pos_side if side == "right" and pos_side else (neg_side if neg_side else pts)
    if not chosen:
        chosen = pts
    avg = sum(chosen, Vector((0, 0, 0))) / len(chosen)
    mn = Vector((min(p.x for p in chosen), min(p.y for p in chosen), min(p.z for p in chosen)))
    mx = Vector((max(p.x for p in chosen), max(p.y for p in chosen), max(p.z for p in chosen)))
    return avg, (mx - mn)


def render_qa_panel(spec: dict, width: int, height: int, samples: int, device: str):
    out_png = QA_PANELS / f"{spec['id']}.png"
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    r04.configure_cycles(scene, width, height, samples, device)
    scene.cycles.transparent_max_bounces = 64
    r04.build_tatooine_world(scene)

    img_cache = {}
    all_mn = Vector((1e9, 1e9, 1e9))
    all_mx = Vector((-1e9, -1e9, -1e9))
    all_meshes = []
    for item in spec["assets"]:
        mn, mx, ms = r04.import_asset(
            item["name"],
            x_offset=item.get("x", 0.0),
            frame=item.get("frame", 0),
            yaw_deg=item.get("yaw", 0.0),
            img_cache=img_cache,
        )
        all_meshes.extend(ms)
        all_mn.x = min(all_mn.x, mn.x); all_mn.y = min(all_mn.y, mn.y); all_mn.z = min(all_mn.z, mn.z)
        all_mx.x = max(all_mx.x, mx.x); all_mx.y = max(all_mx.y, mx.y); all_mx.z = max(all_mx.z, mx.z)

    size = all_mx - all_mn
    az = math.radians(spec.get("az_deg", 18.0))
    el = math.radians(spec.get("el_deg", 4.0))
    dir_vec = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))).normalized()
    fwd_xy = Vector((dir_vec.x, dir_vec.y, 0.0)).normalized()

    mode = spec.get("mode", "body")
    if mode == "face":
        head_kw = tuple(spec.get("head_kw", ("head", "lando01_m0_p2", "m_face")))
        h_ctr, h_sz = find_mesh_center(all_meshes, head_kw, spec.get("target_z_frac", 0.87), all_mn, all_mx)
        # Focus slightly above head box bottom to center on eyes/nose/mouth (ignore long neck/collar!)
        target = Vector((h_ctr.x, h_ctr.y, h_ctr.z + h_sz.z * spec.get("z_bias", 0.08)))
        if "target_z_abs_frac" in spec:
            target.z = all_mn.z + size.z * spec["target_z_abs_frac"]
        dist = spec.get("dist", max(size.z * spec.get("dist_scale", 0.36), 0.42))
    elif mode == "hand_pair":
        hand_meshes = [o for o in all_meshes if "hand" in o.name.lower() and o.data.vertices]
        if spec.get("use_inst"):
            target, h_sz = find_mesh_center(all_meshes, ("hand", "inst"), 0.65, all_mn, all_mx)
            dist = spec.get("dist", 1.15)
        elif spec.get("side") in ("left", "right"):
            target, h_sz = find_single_hand_cluster(all_meshes, all_mn, all_mx, fwd_xy, side=spec["side"])
            dist = spec.get("dist", max(max(h_sz.x, h_sz.y, h_sz.z) * 2.5, 0.48))
        elif hand_meshes:
            # Frame BOTH hands cleanly
            target, h_sz = find_mesh_center(all_meshes, ("hand",), 0.48, all_mn, all_mx)
            dist = spec.get("dist", max(max(h_sz.x, h_sz.y, h_sz.z) * 1.95, 0.82))
        else:
            # Fallback to mid-torso hands band
            target = Vector(((all_mn.x + all_mx.x) * 0.5, (all_mn.y + all_mx.y) * 0.5, all_mn.z + size.z * spec.get("target_z_frac", 0.48)))
            dist = spec.get("dist", size.z * 0.55)
    else:
        cx = (all_mn.x + all_mx.x) * 0.5
        cy = (all_mn.y + all_mx.y) * 0.5
        target = Vector((cx, cy, all_mn.z + size.z * spec.get("target_z_frac", 0.78)))
        dist = spec.get("dist", max(size.z * spec.get("dist_scale", 0.80), 0.55))

    if "shift_z" in spec:
        target.z += spec["shift_z"]

    cam_d = bpy.data.cameras.new("QACam")
    cam_d.lens = spec.get("lens", 75.0)
    cam_d.sensor_width = 36.0
    cam_d.clip_start = 0.04
    cam_d.clip_end = 100.0
    cam = bpy.data.objects.new("QACam", cam_d)
    scene.collection.objects.link(cam)
    cam.location = target + dir_vec * dist
    cam.rotation_euler = (target - cam.location).normalized().to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    r04.add_sun_rig(fwd_xy, target, max(size.x, size.y, size.z) * 0.55)
    r04.add_sand_ground_and_backdrop(all_mn.z, Vector(((all_mn.x + all_mx.x) * 0.5, (all_mn.y + all_mx.y) * 0.5, all_mn.z)), max(size.x, size.y, size.z))
    if "exposure" in spec:
        scene.view_settings.exposure = float(spec["exposure"])

    scene.render.filepath = str(out_png)
    bpy.ops.render.render(write_still=True)
    print(f"QA_RENDERED {out_png.name} mode={mode} tgt=({target.x:.2f},{target.y:.2f},{target.z:.2f}) dist={dist:.2f}")
    gc.collect()


GAL48_SPECS = [
    {"id": "g48_01_anakin", "title": "Anakin Skywalker", "badge": "Fixed Eyes + Open Pose + Pore SSS",
     "assets": [{"name": "anakin_nedo"}], "mode": "face", "az_deg": 12, "el_deg": 2, "z_bias": 0.14, "dist_scale": 0.36, "lens": 85},
    {"id": "g48_02_lando", "title": "Lando Skiff Guard", "badge": "Real BF2017 Lando Head + Dark SSS",
     "assets": [{"name": "landoskiff"}], "mode": "face", "head_kw": ("lando01_m0_p2", "lambert7"), "az_deg": 80, "el_deg": 0, "z_bias": 0.08, "dist_scale": 0.38, "lens": 82},
    {"id": "g48_03_chewie", "title": "Chewbacca Face & Fur", "badge": "Closed Muzzle + 4K Undercoat + Soft Fur",
     "assets": [{"name": "chewie"}], "mode": "face", "head_kw": ("m_head",), "az_deg": 74, "el_deg": 3, "z_bias": 0.05, "dist_scale": 0.42, "lens": 72},
    {"id": "g48_04_rodian", "title": "Rodian / Greedo", "badge": "Un-Mashed Snout + Tucked Collar + SSS",
     "assets": [{"name": "alien_rodian"}], "mode": "face", "head_kw": ("rodian_m0_p0",), "az_deg": 70, "el_deg": 2, "z_bias": 0.06, "dist_scale": 0.38, "lens": 80},
    {"id": "g48_05_luke", "title": "Luke Farmboy", "badge": "Natural Steel-Blue Eyes + Forehead Hair",
     "assets": [{"name": "luke_farmboy_nedo"}], "mode": "face", "az_deg": 14, "el_deg": 2, "z_bias": 0.14, "dist_scale": 0.36, "lens": 85},
    {"id": "g48_06_han", "title": "Han Solo", "badge": "Symmetric Eyes + Hair Cards + SSS",
     "assets": [{"name": "han"}], "mode": "face", "head_kw": ("m2_p0_mat_head",), "az_deg": 76, "el_deg": 2, "z_bias": 0.10, "dist_scale": 0.36, "lens": 85},
    {"id": "g48_07_obiwan", "title": "Obi-Wan Kenobi", "badge": "Feathered Beard Cutout + Wet Eyes",
     "assets": [{"name": "obiwan_nedo"}], "mode": "face", "az_deg": -14, "el_deg": 2, "z_bias": 0.14, "dist_scale": 0.36, "lens": 85},
    {"id": "g48_08_twilek", "title": "Twi'lek", "badge": "Teal-Blue SSS Lekku + Collar Seating",
     "assets": [{"name": "alien_twilek"}], "mode": "face", "head_kw": ("twilek_m0_p0",), "az_deg": 74, "el_deg": 2, "z_bias": 0.08, "dist_scale": 0.42, "lens": 75},
    {"id": "g48_09_quarren", "title": "Quarren / Squid Head", "badge": "Un-Mashed Tentacles + Collar Seating",
     "assets": [{"name": "alien_quarren"}], "mode": "face", "head_kw": ("quarren_m0_p0",), "az_deg": 72, "el_deg": 2, "z_bias": 0.05, "dist_scale": 0.40, "lens": 78},
    {"id": "g48_10_aqualish", "title": "Aqualish / Ponda Baba", "badge": "Un-Mashed Tusks/Eyes + Collar Seating",
     "assets": [{"name": "alien_aqualish"}], "mode": "face", "head_kw": ("aqualish_m0_p0",), "az_deg": 72, "el_deg": 2, "z_bias": 0.06, "dist_scale": 0.40, "lens": 78},
    {"id": "g48_11_towns_ac", "title": "Townsfolk A & C (NeDO)", "badge": "Fixed Hair Normal (No Face Streaks!)",
     "assets": [{"name": "person_townsfolk_a_nedo", "x": -0.22}, {"name": "person_townsfolk_c_nedo", "x": 0.22}],
     "mode": "face", "head_kw": ("heads_genmale",), "az_deg": 4, "el_deg": 2, "z_bias": 0.14, "dist": 1.62, "lens": 68},
    {"id": "g48_12_sullustan", "title": "Sullustan / Nien Nunb", "badge": "Un-Mashed Jowls + Wet Dark Eyes",
     "assets": [{"name": "alien_sullustan"}], "mode": "face", "head_kw": ("sullustan_m0_p0",), "az_deg": 74, "el_deg": 2, "z_bias": 0.08, "dist_scale": 0.38, "lens": 80},
]

GAL49_SPECS = [
    {"id": "g49_01_bith_hands", "title": "Bith Musician Hands", "badge": "Bith Hands (Note: Fizzz Prop at Z=0.46)",
     "assets": [{"name": "alien_bith_band"}], "mode": "hand_pair", "side": "right", "az_deg": 78, "el_deg": 10, "dist": 0.62, "lens": 68},
    {"id": "g49_02_anakin_hands", "title": "Anakin Hands & Glove", "badge": "Natural Finger Length + Leather Grain",
     "assets": [{"name": "anakin_nedo"}], "mode": "hand_pair", "side": "right", "az_deg": 22, "el_deg": 10, "dist": 0.56, "lens": 70},
    {"id": "g49_03_luke_hands", "title": "Luke Hands & Wrists", "badge": "SSS Skin + Natural Phalanges",
     "assets": [{"name": "luke_farmboy_nedo"}], "mode": "hand_pair", "side": "right", "az_deg": 22, "el_deg": 10, "dist": 0.54, "lens": 70},
    {"id": "g49_04_obiwan_hands", "title": "Obi-Wan Hands & Sleeves", "badge": "SSS Skin + Wool Cuff Transition",
     "assets": [{"name": "obiwan_nedo"}], "mode": "hand_pair", "side": "right", "az_deg": -20, "el_deg": 10, "dist": 0.54, "lens": 70},
    {"id": "g49_05_han_hands", "title": "Han Solo Hands", "badge": "Symmetric Grips + Clean Wrists",
     "assets": [{"name": "han"}], "mode": "hand_pair", "side": "right", "az_deg": 78, "el_deg": 12, "dist": 0.56, "lens": 70},
    {"id": "g49_06_lando_hands", "title": "Lando Skiff Hands", "badge": "Clean Wrists + Guard Gauntlet",
     "assets": [{"name": "landoskiff"}], "mode": "hand_pair", "side": "right", "az_deg": 76, "el_deg": 12, "dist": 0.56, "lens": 70},
    {"id": "g49_07_chewie_hands", "title": "Chewbacca Furry Hands", "badge": "Wookiee Palms + 4K Fur Cuff",
     "assets": [{"name": "chewie"}], "mode": "hand_pair", "side": "right", "az_deg": 118, "el_deg": 10, "dist": 0.68, "shift_z": -0.05, "lens": 66},
    {"id": "g49_08_rodian_hands", "title": "Rodian Hands", "badge": "Clean Articulation + Collar Check",
     "assets": [{"name": "alien_rodian"}], "mode": "hand_pair", "side": "right", "az_deg": 78, "el_deg": 12, "dist": 0.56, "lens": 70},
    {"id": "g49_09_town_a_hands", "title": "Townsfolk A Hands", "badge": "Clean Finger Proportions + SSS",
     "assets": [{"name": "person_townsfolk_a_nedo"}], "mode": "hand_pair", "side": "right", "az_deg": 24, "el_deg": 10, "dist": 0.56, "lens": 70},
    {"id": "g49_10_town_b_hands", "title": "Townsfolk B Hands", "badge": "Clean Wrist Fit + SSS",
     "assets": [{"name": "person_townsfolk_b_nedo"}], "mode": "hand_pair", "side": "right", "az_deg": -22, "el_deg": 10, "dist": 0.56, "lens": 70},
    {"id": "g49_11_town_c_hands", "title": "Townsfolk C Gloves", "badge": "Worn Leather Gloves + Crisp Fingers",
     "assets": [{"name": "person_townsfolk_c_nedo"}], "mode": "hand_pair", "side": "right", "az_deg": 24, "el_deg": 10, "dist": 0.56, "lens": 70},
    {"id": "g49_12_bossk_hands", "title": "Bossk Clawed Hands", "badge": "Trandoshan Scales + Claws",
     "assets": [{"name": "bossk"}], "mode": "hand_pair", "side": "right", "az_deg": 76, "el_deg": 12, "dist": 0.64, "lens": 68},
]


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--sheet", choices=["gal48", "gal49", "both", "patch3"], default="both")
    ap.add_argument("--width", type=int, default=580)
    ap.add_argument("--height", type=int, default=520)
    ap.add_argument("--samples", type=int, default=64)
    ap.add_argument("--device", default="OPTIX")
    args = ap.parse_args(argv)

    if args.sheet == "patch3":
        specs = [GAL48_SPECS[10], GAL49_SPECS[0], GAL49_SPECS[6]]
    else:
        specs = GAL48_SPECS if args.sheet == "gal48" else (GAL49_SPECS if args.sheet == "gal49" else GAL48_SPECS + GAL49_SPECS)
    for s in specs:
        render_qa_panel(s, args.width, args.height, args.samples, args.device)
    print(f"QA DONE: {len(specs)} panels -> {QA_PANELS}")


if __name__ == "__main__":
    main()
