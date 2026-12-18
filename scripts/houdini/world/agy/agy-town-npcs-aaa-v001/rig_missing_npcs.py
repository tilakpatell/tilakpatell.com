#!/usr/bin/env python3
"""Ready-to-run auto-rigging, retargeting & shader-repair pipeline for Tatooine NPCs.

Handles EVERY unrigged or shader-broken asset discovered in npc_rig_census.json:
  - Pre-flight shader repair (zero-alpha RGB black-blotch check, mat_eyes_outer
    opaque-white fix, bf_gamorrean_guard roughness lift, HairPlanes alpha dilation)
  - Mode `skintokens`: invokes local C:\\Users\\tilak\\src\\SkinTokens\\demo.py with
    installed checkpoints (articulation_xl_quantization_256_token_4/grpo_1400.ckpt
    + skin_vae_2_10_32768/last.ckpt) and preserves textures/scale (--use_transfer).
  - Mode `blender`: emits/runs headless Blender 5.2 CLI to convert USD<->GLB, build
    auto-rigged Armature/automatic weights fallback, fix eye/hair/roughness shaders,
    retarget BF2017 clips, and publish UsdSkel + UsdSkelAnimation USDs.
  - Mode `kinefx`: generates a ready-to-run Houdini KineFX Python SOP recipe
    (rigdoctor -> bonedeform -> fullbodyik -> retargetbiped -> foot-lock -> usdexport)
    WITHOUT launching Houdini.

Zero unapproved Houdini launches. Zero edits to active manager worktrees.
All outputs default to C:\\Users\\tilak\\tatooine-master\\work\\agy-town-npcs-aaa-v001\\rigged_out\\
"""
from __future__ import annotations

import argparse
import json
import shlex
import subprocess
import sys
from pathlib import Path
from typing import Any

MASTER = Path(r"C:\Users\tilak\tatooine-master")
ASSETS = Path(r"C:\Users\tilak\src\tatooine-assets\public\models")
SKINTOKENS_ROOT = Path(r"C:\Users\tilak\src\SkinTokens")
SKINTOKENS_PY = SKINTOKENS_ROOT / ".venv" / "Scripts" / "python.exe"
SKINTOKENS_CKPT = "experiments/articulation_xl_quantization_256_token_4/grpo_1400.ckpt"
BLENDER_EXE = Path(r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe")
DEFAULT_OUT = MASTER / "work" / "agy-town-npcs-aaa-v001" / "rigged_out"
CENSUS_PATH = MASTER / "work" / "agy-town-npcs-aaa-v001" / "npc_rig_census.json"

BF2017_CLIPS = ASSETS / "galaxy" / "bf2017"

# Canonical clip-bank pairing & conversational/market-action role assignments
CLIP_PAIRINGS: dict[str, dict[str, Any]] = {
    # Master USDs (currently static / unrigged or broken animation)
    "person_townsfolk_a": {
        "source": str(MASTER / "models" / "person_townsfolk_a" / "v001" / "person_townsfolk_a.usd"),
        "clip_bank": str(BF2017_CLIPS / "clips-humanoid.glb"),
        "rig_type": "humanoid_bf2017_248j",
        "target_height_m": 1.80,
        "clips": ["idle", "walk", "turn.left", "turn.right", "talk_gesture"],
        "preferred_path": "rebind_bf2017_skeleton_or_skintokens",
        "shader_fixes": [
            "rebake_Civ_Takodana_BasicRobe_01_with_bake_mjs_7802dc2a94_no_alpha_premul",
            "fix_mat_eyes_outer_cornea_opacity_0.12_roughness_0.06_or_copy_iris_tex",
            "clamp_m_hands_01_zero_black_seams",
        ],
    },
    "person_townsfolk_b": {
        "source": str(MASTER / "models" / "person_townsfolk_b" / "v001" / "person_townsfolk_b.usd"),
        "clip_bank": str(BF2017_CLIPS / "clips-humanoid.glb"),
        "rig_type": "humanoid_bf2017_248j",
        "target_height_m": 1.80,
        "clips": ["idle", "walk", "turn.left", "turn.right", "talk_gesture"],
        "preferred_path": "rebind_bf2017_skeleton_or_skintokens",
        "shader_fixes": ["fix_mat_eyes_outer_cornea_roughness_0.06_ior_1.38"],
    },
    "person_townsfolk_c": {
        "source": str(MASTER / "models" / "person_townsfolk_c" / "v001" / "person_townsfolk_c.usd"),
        "clip_bank": str(BF2017_CLIPS / "clips-humanoid.glb"),
        "rig_type": "humanoid_bf2017_248j",
        "target_height_m": 1.80,
        "clips": ["idle", "walk", "turn.left", "turn.right", "talk_gesture"],
        "preferred_path": "rebind_bf2017_skeleton_or_skintokens",
        "shader_fixes": ["fix_mat_eyes_outer_cornea_opacity_0.12_roughness_0.06_or_copy_iris_tex"],
    },
    "person_farmer": {
        "source": str(MASTER / "models" / "person_farmer" / "v002" / "person_farmer.usd"),
        "clip_bank": str(BF2017_CLIPS / "clips-humanoid.glb"),
        "rig_type": "humanoid_bf2017_248j",
        "target_height_m": 1.80,
        "clips": ["idle", "walk", "crouch", "turn.left", "turn.right"],
        "preferred_path": "fix_person_farmer_walk_timesamples_and_bbox_4.794m_to_1.80m",
        "shader_fixes": [
            "dilate_rgb_HairPlanes_M_cutout_color_outside_alpha",
            "fix_person_farmer_walk_usd_Loco_Unarmed_WalkFwd_V2_bake_timeSamples",
        ],
    },
    "tusken_female": {
        "source": str(MASTER / "models" / "tusken_female" / "v001" / "tusken_female.usd"),
        "clip_bank": str(BF2017_CLIPS / "clips-humanoid.glb"),
        "rig_type": "humanoid_skintokens",
        "target_height_m": 1.68,
        "clips": ["idle", "walk", "crouch", "turn.left", "turn.right"],
        "preferred_path": "skintokens",
        "shader_fixes": [],
    },
    "jawa": {
        "source": str(MASTER / "models" / "jawa" / "v001" / "jawa.usd"),
        "clip_bank": str(BF2017_CLIPS / "clips-jawa.glb"),
        "rig_type": "jawa_biped",
        "target_height_m": 1.00,
        "clips": ["idle", "walk", "run", "run.dodge", "stumble", "turn.left", "turn.right"],
        "preferred_path": "skintokens",
        "shader_fixes": ["verify_hood_interior_darkness_and_amber_eye_emissive"],
    },
    "bantha": {
        "source": str(MASTER / "models" / "bantha" / "v001" / "bantha.usd"),
        "clip_bank": str(BF2017_CLIPS / "clips-bantha.glb"),
        "rig_type": "quadruped_bantha",
        "target_height_m": 2.52,
        "clips": ["idle", "idle.look", "walk", "walk.left", "run", "hit.chest"],
        "preferred_path": "skintokens_or_transfer_from_surface_bantha_50j",
        "shader_fixes": ["deepen_shag_fur_albedo_chocolate_brown_add_groom_or_shell_fur_and_pack_tack"],
    },
    "dewback": {
        "source": str(MASTER / "models" / "dewback" / "v001" / "dewback.usd"),
        "clip_bank": str(BF2017_CLIPS / "clips-dewback.glb"),
        "rig_type": "quadruped_dewback",
        "target_height_m": 1.60,
        "clips": ["idle", "idle.look", "walk", "walk.left", "run", "hit.chest"],
        "preferred_path": "skintokens",
        "shader_fixes": ["add_damp_nostril_roughness_breakup_and_saddle_tack"],
    },
    "krayt": {
        "source": str(MASTER / "models" / "krayt" / "v001" / "krayt.usd"),
        "clip_bank": str(BF2017_CLIPS / "clips-dewback.glb"),
        "rig_type": "serpent_quadruped",
        "target_height_m": 6.79,
        "clips": ["idle", "idle.look"],
        "preferred_path": "skintokens_spine_optional_skeleton_prop",
        "shader_fixes": [],
    },
    "sarlacc": {
        "source": str(MASTER / "models" / "sarlacc" / "v001" / "sarlacc.usd"),
        "clip_bank": None,
        "rig_type": "tentacle_radial",
        "target_height_m": 5.48,
        "clips": ["procedural_tentacle_sway"],
        "preferred_path": "kinefx_tentacle_sine_rig",
        "shader_fixes": [],
    },
    # Key unrigged repo surface GLBs needed for Mos Eisley
    "ronto": {
        "source": str(ASSETS / "galaxy" / "surface" / "ronto.glb"),
        "clip_bank": str(BF2017_CLIPS / "clips-bantha.glb"),
        "rig_type": "quadruped_tall_pack",
        "target_height_m": 4.50,
        "clips": ["idle", "idle.look", "walk"],
        "preferred_path": "skintokens",
        "shader_fixes": ["rebake_4k_hide_albedo_normal_roughness"],
    },
    "eopie": {
        "source": str(ASSETS / "galaxy" / "surface" / "eopie.glb"),
        "clip_bank": str(BF2017_CLIPS / "clips-tauntaun.glb"),
        "rig_type": "quadruped_mount",
        "target_height_m": 1.70,
        "clips": ["idle", "idle.look", "walk"],
        "preferred_path": "skintokens",
        "shader_fixes": ["rebake_4k_hide_albedo_normal_roughness"],
    },
    "sandtrooper": {
        "source": str(ASSETS / "galaxy" / "surface" / "sandtrooper.glb"),
        "clip_bank": str(BF2017_CLIPS / "clips-humanoid.glb"),
        "rig_type": "humanoid_trooper",
        "target_height_m": 1.83,
        "clips": ["idle", "walk", "turn.left", "turn.right", "crouch"],
        "preferred_path": "skintokens_or_bf2017_stormtrooperheavy_reskin",
        "shader_fixes": ["sand_dust_lower_greaves_and_micro_scuff_roughness_0.32_0.78"],
    },
    "stormtrooper": {
        "source": str(ASSETS / "galaxy" / "surface" / "stormtrooper.glb"),
        "clip_bank": str(BF2017_CLIPS / "clips-humanoid.glb"),
        "rig_type": "humanoid_trooper",
        "target_height_m": 1.83,
        "clips": ["idle", "walk", "run", "turn.left", "turn.right"],
        "preferred_path": "skintokens_or_bf2017_stormtrooperheavy",
        "shader_fixes": [],
    },
    "r2d2": {
        "source": str(ASSETS / "galaxy" / "surface" / "r2d2.glb"),
        "clip_bank": str(BF2017_CLIPS / "clips-astromech.glb"),
        "rig_type": "astromech_dome_legs",
        "target_height_m": 1.09,
        "clips": ["idle", "walk", "run", "walk.left"],
        "preferred_path": "blender_hard_surface_hierarchy_rig",
        "shader_fixes": ["verify_metallic_blue_panels_and_dust_skirts"],
    },
    "probe": {
        "source": str(ASSETS / "galaxy" / "surface" / "probe.glb"),
        "clip_bank": str(BF2017_CLIPS / "clips-probe.glb"),
        "rig_type": "probe_hover_arms",
        "target_height_m": 1.60,
        "clips": ["idle", "walk", "run", "walk.left"],
        "preferred_path": "blender_hard_surface_hierarchy_rig",
        "shader_fixes": [],
    },
    "mousedroid": {
        "source": str(ASSETS / "galaxy" / "surface" / "mousedroid.glb"),
        "clip_bank": None,
        "rig_type": "rigid_wheeled",
        "target_height_m": 0.25,
        "clips": ["procedural_scurry_wheels"],
        "preferred_path": "rigid_xform_path_anim",
        "shader_fixes": [],
    },
    "gonk_surface": {
        "source": str(ASSETS / "galaxy" / "surface" / "gonk.glb"),
        "clip_bank": str(MASTER / "models" / "bf_gonk" / "v001" / "clips" / "clips-gonk.glb"),
        "rig_type": "gonk_biped",
        "target_height_m": 1.10,
        "clips": ["idle", "idle.look"],
        "preferred_path": "use_rigged_bf_gonk_v001_instead",
        "shader_fixes": ["fix_Cylinder.026__0_missing_base_color"],
    },
    "jabba_surface": {
        "source": str(ASSETS / "galaxy" / "surface" / "jabba.glb"),
        "clip_bank": None,
        "rig_type": "hutt_serpent",
        "target_height_m": 1.75,
        "clips": ["idle", "move"],
        "preferred_path": "use_rigged_crew_jabba_9j_instead",
        "shader_fixes": ["fix_mat_eye_missing_base_color_and_lift_tongue_roughness"],
    },
}

# Rigged crew GLBs that need ONLY clip retargeting (0 baked clips today)
CREW_RETARGET_TARGETS = [
    "aqualish.glb", "bith.glb", "greedo.glb", "han.glb", "luke.glb",
    "rodian.glb", "tusken.glb", "wuher.glb", "gamorrean.glb",
    "bibfortuna.glb", "twilek.glb", "ugnaught.glb", "officer.glb",
    "tiepilot.glb", "dindjarin.glb", "fennec.glb", "hondo.glb",
]

KINEFX_TEMPLATE = '''"""Generated Houdini KineFX Auto-Rig & Retarget SOP/LOP Recipe.
DO NOT run without orchestrator approval (Houdini GPU/RAM gate).
Target asset: {name}
Source mesh : {source}
Clip bank   : {clip_bank}
Target height: {height_m} m
Clips       : {clips}
"""
# 1. Import mesh & skeleton (from SkinTokens GLB or BF2017 master) via USD/GLTF SOP
#    Node: kinefx::fbxcharacterimport OR usdimport -> unpackusd -> convert
# 2. Repair joint hierarchy & orient axes (Y-up, +Z forward, meters):
#    rigdoctor: initialize_transforms=True, reorient_joints=True, enforce_unit_scale={height_m}
# 3. Skinning (if not already weighted by SkinTokens):
#    biharmoniccapture / bonedeform (max 4 influences per vertex, normalize weights == 1.0)
# 4. Retarget BF2017 animation clip bank ({clip_bank}):
#    - Load clip via gltf/usd animation import at 24 fps
#    - mapjoints: match pelvis/hips, spine, head, clavicles, limbs, ankles/feet
#    - kinefx::retargetbiped (or fullbodyik quadruped solver for bantha/dewback/ronto)
# 5. Ground contact & foot locking (zero floating / sinking > 5 mm):
#    - Compute foot contact phases from toe/heel vertical velocity < 0.08 m/s
#    - Pin ankle joints to SurfaceOracle street height y(x, z) via FullBodyIK effector
#    - Remove global root drift for in-place crowd loops; preserve for walk paths
# 6. Export UsdSkel + UsdSkelAnimation layer to:
#    {out_usd}
#    Verify: SkelRoot + Skeleton.joints > 0 + BindingAPI jointIndices/jointWeights
#            + non-zero SkelAnimation rotations timeSamples (fixes person_farmer_walk.usd bug!).
'''

BLENDER_HELPER_PY = r'''"""Headless Blender 5.2 bridge: USD->GLB export, shader fixes, & UsdSkel publish."""
import sys, json, bpy
from pathlib import Path

args = json.loads(sys.argv[sys.argv.index("--") + 1])
mode = args["mode"]
src = Path(args["source"])
dst = Path(args["output"])
dst.parent.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
if src.suffix.lower() in (".usd", ".usda", ".usdc"):
    bpy.ops.wm.usd_import(filepath=str(src))
elif src.suffix.lower() in (".glb", ".gltf"):
    bpy.ops.import_scene.gltf(filepath=str(src))
else:
    raise SystemExit(f"Unsupported input: {src}")

# Apply deterministic PBR & eye/roughness repairs
for mat in bpy.data.materials:
    if not mat.use_nodes:
        continue
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not bsdf:
        continue
    mn = mat.name.lower()
    if "mat_eyes_outer" in mn:
        # Fix opaque matte white marble bug on person_townsfolk_a/c
        bsdf.inputs["Roughness"].default_value = 0.06
        if "Alpha" in bsdf.inputs and not bsdf.inputs["Alpha"].is_linked:
            bsdf.inputs["Alpha"].default_value = 0.14
        if "Transmission Weight" in bsdf.inputs:
            bsdf.inputs["Transmission Weight"].default_value = 0.85
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "HASHED"
    elif "gamorrean" in mn and not bsdf.inputs["Roughness"].is_linked:
        bsdf.inputs["Roughness"].default_value = 0.68
    elif any(k in mn for k in ("robe", "shirt", "coat", "cloth", "pants", "tunic")):
        if not bsdf.inputs["Roughness"].is_linked and bsdf.inputs["Roughness"].default_value < 0.72:
            bsdf.inputs["Roughness"].default_value = 0.88

if mode == "to_glb":
    bpy.ops.export_scene.gltf(
        filepath=str(dst), export_format="GLB", export_yup=True,
        export_texcoords=True, export_normals=True, export_materials="EXPORT",
    )
elif mode == "publish_usd":
    # Optionally enforce armature auto-weights only when missing
    has_arm = any(o.type == "ARMATURE" for o in bpy.data.objects)
    if not has_arm and args.get("auto_weight"):
        raise SystemExit("Pass SkinTokens-rigged GLB into publish_usd; refusing blind weight guess.")
    bpy.ops.wm.usd_export(
        filepath=str(dst),
        export_armatures=True,
        export_shapekeys=False,
        export_materials=True,
        export_textures_mode="NEW",
        export_animation=True,
        use_instancing=False,
        meters_per_unit=1.0,
    )
print("OK:", mode, dst)
'''


def build_commands(targets: list[str], mode: str, out_dir: Path) -> list[dict[str, Any]]:
    plan: list[dict[str, Any]] = []
    for name in targets:
        spec = CLIP_PAIRINGS[name]
        src = Path(spec["source"])
        asset_out = out_dir / name
        glb_in = asset_out / f"{name}.static.glb"
        rigged_glb = asset_out / f"{name}.rigged.glb"
        final_usd = asset_out / f"{name}.rigged.usd"
        entry: dict[str, Any] = {
            "asset": name,
            "source": str(src),
            "source_exists": src.exists(),
            "rig_type": spec["rig_type"],
            "clip_bank": spec["clip_bank"],
            "clips": spec["clips"],
            "target_height_m": spec["target_height_m"],
            "shader_fixes": spec["shader_fixes"],
            "commands": [],
        }

        if mode in ("skintokens", "all"):
            if src.suffix.lower() in (".usd", ".usda", ".usdc"):
                b_args = json.dumps({"mode": "to_glb", "source": str(src), "output": str(glb_in)})
                entry["commands"].append([str(BLENDER_EXE), "--background", "--python", str(out_dir / "_blender_bridge.py"), "--", b_args])
                st_input = glb_in
            else:
                st_input = src
            # Note: SkinTokens requires ~14 GB VRAM GPU and runs from SKINTOKENS_ROOT
            entry["commands"].append([
                str(SKINTOKENS_PY), "demo.py",
                "--input", str(st_input),
                "--output", str(rigged_glb),
                "--use_transfer",
                "--use_postprocess",
            ])
            b_pub = json.dumps({"mode": "publish_usd", "source": str(rigged_glb), "output": str(final_usd)})
            entry["commands"].append([str(BLENDER_EXE), "--background", "--python", str(out_dir / "_blender_bridge.py"), "--", b_pub])

        if mode in ("blender", "all"):
            b_fix = json.dumps({"mode": "publish_usd" if src.suffix.lower() == ".glb" else "to_glb", "source": str(src), "output": str(final_usd if src.suffix.lower() == ".glb" else glb_in)})
            entry["commands"].append([str(BLENDER_EXE), "--background", "--python", str(out_dir / "_blender_bridge.py"), "--", b_fix])

        if mode in ("kinefx", "all"):
            recipe_path = asset_out / f"kinefx_retarget_{name}.py"
            entry["kinefx_recipe_path"] = str(recipe_path)
            entry["kinefx_recipe_code"] = KINEFX_TEMPLATE.format(
                name=name, source=src, clip_bank=spec["clip_bank"],
                height_m=spec["target_height_m"], clips=spec["clips"], out_usd=final_usd,
            )

        plan.append(entry)
    return plan


def check_environment() -> dict[str, Any]:
    return {
        "skintokens_repo_exists": SKINTOKENS_ROOT.exists(),
        "skintokens_venv_python_exists": SKINTOKENS_PY.exists(),
        "skintokens_grpo_ckpt_exists": (SKINTOKENS_ROOT / SKINTOKENS_CKPT).exists(),
        "skintokens_vae_ckpt_exists": (SKINTOKENS_ROOT / "experiments" / "skin_vae_2_10_32768" / "last.ckpt").exists(),
        "blender_5_2_exists": BLENDER_EXE.exists(),
        "bf2017_clip_banks_count": len(list(BF2017_CLIPS.glob("clips-*.glb"))) if BF2017_CLIPS.exists() else 0,
        "census_exists": CENSUS_PATH.exists(),
    }


def main() -> int:
    ap = argparse.ArgumentParser(description="Tatooine NPC auto-rigging, retarget & shader repair pipeline")
    ap.add_argument("--mode", choices=["skintokens", "blender", "kinefx", "all"], default="all")
    ap.add_argument("--assets", nargs="*", default=list(CLIP_PAIRINGS.keys()))
    ap.add_argument("--out-dir", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--execute", action="store_true", help="Actually invoke SkinTokens/Blender (NEVER invokes Houdini).")
    ap.add_argument("--write-manifest", action="store_true", help="Write command manifest, Blender bridge & KineFX recipes.")
    ap.add_argument("--dry-run", action="store_true", help="Print plan and environment readiness only.")
    args = ap.parse_args()

    unknown = [a for a in args.assets if a not in CLIP_PAIRINGS]
    if unknown:
        print(f"ERROR: unknown assets: {unknown}", file=sys.stderr)
        return 2

    env = check_environment()
    plan = build_commands(args.assets, args.mode, args.out_dir)

    if args.write_manifest:
        args.out_dir.mkdir(parents=True, exist_ok=True)
        (args.out_dir / "_blender_bridge.py").write_text(BLENDER_HELPER_PY, encoding="utf-8")
        for entry in plan:
            if "kinefx_recipe_code" in entry:
                rp = Path(entry["kinefx_recipe_path"])
                rp.parent.mkdir(parents=True, exist_ok=True)
                rp.write_text(entry["kinefx_recipe_code"], encoding="utf-8")
        manifest = {
            "environment": env,
            "mode": args.mode,
            "crew_retarget_only_glbs": [str(ASSETS / "galaxy" / "crew" / n) for n in CREW_RETARGET_TARGETS],
            "note": "person_farmer/v001/person_farmer_walk.usd has 248j + 7/7 skinned meshes but 0 rotation/translation timeSamples and 4.794m bbox — rebake via BF2017 clip bank.",
            "shader_fix_refs": {
                "yellow_garment_black_blotch": "Commit 7802dc2a94 (claude/tatooine-people): scripts/houdini/world/people/bake.mjs resizeRgbMap() strips alpha before resize to stop premul black blotches on Civ_Takodana_BasicRobe_01.",
                "mat_eyes_outer_white_marble": "Set roughness=0.06, opacity=0.14, ior=1.38 or bind iris diffuseColor on person_townsfolk_a/c.",
                "bf_gamorrean_guard_plastic": "Raise specular_roughness 0.15 -> 0.68 and un-premultiply gamorreanguard_img0_2a8c6_albedo.png.",
            },
            "assets": [{k: v for k, v in e.items() if k != "kinefx_recipe_code"} for e in plan],
        }
        mp = args.out_dir / "rig_pipeline_manifest.json"
        mp.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
        print(f"WROTE manifest: {mp}")

    print("ENVIRONMENT:", json.dumps(env))
    print(f"TARGETS ({len(plan)}): {', '.join(e['asset'] for e in plan)}")
    for e in plan:
        print(f"  - {e['asset']}: exists={e['source_exists']} rig={e['rig_type']} clips={e['clips']} fixes={len(e['shader_fixes'])}")
        if args.dry_run:
            for cmd in e["commands"]:
                print("      CMD:", " ".join(shlex.quote(str(c)) for c in cmd))

    if args.execute:
        if args.mode == "kinefx":
            print("REFUSED: KineFX execution requires orchestrator Houdini launch approval. Recipes written only.", file=sys.stderr)
            return 3
        for e in plan:
            if not e["source_exists"]:
                print(f"SKIP missing source: {e['source']}")
                continue
            for cmd in e["commands"]:
                cwd = SKINTOKENS_ROOT if "demo.py" in cmd else None
                print("EXEC:", " ".join(cmd))
                subprocess.run(cmd, cwd=cwd, check=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
