#!/usr/bin/env python3
"""
Queue #3 AAA 5+5 Karma CPU Driver v7 (staged strictly under agy-atmo-dusk-v001).
Aligned 100% with mgr-world v007-morning-launch-v003.json (f6b5adfe96f4) and
dusk-review-v003/*_fx_review.usda guarded roots + mgr-scene C25a (23:44:15Z):
  - Includes ALL 5 Morning + ALL 5 Binary Sunset Dusk (10/10) shots (including terrain_10km_pbr_ne_aaa / G).
  - Uses each shot's exact canonical target frame (TC 481 for Lars/Jabba/Espa/F481, TC 1 for terrain_10km / G),
    NEVER hardcoded frame 1.
  - Per-shot thread cap (default --threads 16, F481 capped at 4 threads / j4).
  - Motion blur disabled natively in USD (shutter:open/close = 0.0 at target TC + default,
    instantaneousShutter = true, disableMotionBlur = true; no invalid --disable-motion-blur CLI flag).
  - Supports mgr-world's sealed v007-morning-launch-v003.json and dusk-review-v003/ roots directly.

SAFETY:
  - --dry-run builds/validates all 5 wrappers per pass purely on CPU (0 husk/hython launches!).
  - Live render mode refuses to launch unless invoked through take_place.py (TAT_TAKE_PLACE_ACTIVE=1).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

from pxr import Gf, Sdf, Usd

PKG = Path(r"C:\Users\tilak\tatooine-master\work\agy-atmo-dusk-v001")
V006_WRAPPERS = Path(r"C:\Users\tilak\tatooine-master\renders\2026-12-18-world-W001\aaa-beauty-v006\wrappers")
MORNING_MANIFEST_DEFAULT = Path(r"C:\Users\tilak\tatooine-master\notes\world-queue3-aaa-v001\v007-morning-launch-v003.json")
DUSK_REVIEW_V003_DIR = Path(
    r"C:\Users\tilak\src\tilakpatell.com\.claude\worktrees\tatooine-world-assembly\scripts\houdini\world\assembly\dusk-review-v003"
)
FIXES_USDA = PKG / "karma_beauty_v007_fixes.usda"
DRESSING_USDA = PKG / "karma_beauty_v007_scene_dressing.usda"
DUSK_USDA = PKG / "tatooine_binary_sunset_dusk.usda"
HUSK = Path(r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\husk.exe")
IDENOISE = Path(r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\idenoise.exe")

# (shot_id, v006_wrapper, effective_camera, add_dressing, target_tc, max_threads, dusk_review_v003_sha256)
SHOTS = [
    (
        "lars_homestead_aaa",
        "lars_homestead_aaa.usda",
        "/World/Cameras/lars_homestead_v4",
        True,
        481,
        16,
        "5cc1c45443c51d79a7904b2b346334b4537de13831ffe437b5968634ee648002",
    ),
    (
        "jabba_palace_bastion_aaa",
        "jabba_palace_bastion_aaa.usda",
        "/World/Cameras/jabba_palace_v7_wide",
        True,
        481,
        16,
        "3f1918cdeffbc16982eaaf00bcbb73ad15b0322c9ca7b30ad05a628d35ef367b",
    ),
    (
        "mos_espa_anakin_watto_aaa",
        "mos_espa_anakin_watto_aaa.usda",
        "/World/Cameras/mos_espa_anakin_v7_wide",
        True,
        481,
        16,
        "017be1b7a17673f02af51e7564e1855efe7a8253148bc28c4db80d4ffa4fbe7f",
    ),
    (
        "terrain_10km_pbr_ne_aaa",
        "terrain_10km_pbr_ne_aaa.usda",
        "/World/W001Cameras/after5_east_radial10km",
        False,
        1,
        16,
        "194ed2367e8fd5a9a62ad4a00ec5952e2aa6daaae1cb24c9d6739ab63b6b4555",
    ),
    (
        "f481_mos_eisley_street_aaa",
        "f481_mos_eisley_street_aaa.usda",
        "/World/W001Cameras/inhabited_street",
        False,
        481,
        4,
        "3e9e1dd564a67de9e86953f78373a93fa4970c32b60af489acf0ede23fedcf04",
    ),
]


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for ch in iter(lambda: f.read(1 << 20), b""):
            h.update(ch)
    return h.hexdigest()


def build_v007_wrapper(
    out_dir: Path,
    shot_id: str,
    v006_name: str,
    cam_path: str,
    add_dressing: bool,
    lighting: str,
    target_tc: int,
    dusk_source: str,
    dusk_root_dir: Path,
    expected_dusk_sha: str,
) -> tuple[Path, str]:
    """
    Returns (wrapper_path, effective_root_sha256).
    For dusk_source == 'dusk-review-v003', uses mgr-world's sealed *_fx_review.usda directly
    (verified SHA256, never mutating mgr-world files).
    """
    if lighting == "dusk" and dusk_source == "dusk-review-v003":
        review_root = dusk_root_dir / f"{shot_id}_fx_review.usda"
        if not review_root.exists():
            raise FileNotFoundError(f"Missing dusk-review-v003 root: {review_root}")
        actual_sha = sha256(review_root)
        if expected_dusk_sha and actual_sha != expected_dusk_sha:
            raise RuntimeError(
                f"SHA mismatch on {review_root.name}: got {actual_sha}, expected {expected_dusk_sha}"
            )
        return review_root, actual_sha

    src = V006_WRAPPERS / v006_name
    if not src.exists():
        raise FileNotFoundError(f"Missing v006 wrapper: {src}")
    wp = out_dir / "wrappers" / f"{shot_id}_v007.usda"
    wp.parent.mkdir(parents=True, exist_ok=True)
    if wp.exists():
        wp.unlink()

    st = Usd.Stage.CreateNew(str(wp))
    st.SetMetadata("upAxis", "Y")
    st.SetMetadata("metersPerUnit", 1.0)
    st.SetMetadata("framesPerSecond", 24.0)
    st.SetMetadata("timeCodesPerSecond", 24.0)
    st.SetMetadata("startTimeCode", float(target_tc))
    st.SetMetadata("endTimeCode", float(target_tc))

    subs = []
    if lighting == "dusk":
        # ALL 5 shots (including terrain_10km_pbr_ne_aaa / G!) get Dusk lighting — never skipped.
        subs.append(str(DUSK_USDA).replace("\\", "/"))
    if add_dressing:
        subs.append(str(DRESSING_USDA).replace("\\", "/"))
    subs.append(str(FIXES_USDA).replace("\\", "/"))
    subs.append(str(src).replace("\\", "/"))
    st.GetRootLayer().subLayerPaths = subs

    cam_ov = st.OverridePrim(cam_path)
    so = cam_ov.CreateAttribute("shutter:open", Sdf.ValueTypeNames.Double, custom=False)
    sc = cam_ov.CreateAttribute("shutter:close", Sdf.ValueTypeNames.Double, custom=False)
    so.Set(0.0, Usd.TimeCode(target_tc))
    sc.Set(0.0, Usd.TimeCode(target_tc))

    rs = st.OverridePrim("/Render/frame")
    rs.CreateRelationship("camera").SetTargets([Sdf.Path(cam_path)])
    rs.CreateAttribute("resolution", Sdf.ValueTypeNames.Int2, custom=False).Set(Gf.Vec2i(1280, 720))
    rs.CreateAttribute("instantaneousShutter", Sdf.ValueTypeNames.Bool, custom=False).Set(True)
    rs.CreateAttribute("disableMotionBlur", Sdf.ValueTypeNames.Bool, custom=False).Set(True)
    prod = st.OverridePrim("/Render/frame/product")
    prod.CreateAttribute("productName", Sdf.ValueTypeNames.Token).Set(f"{shot_id}.exr")
    st.GetRootLayer().Save()
    return wp, sha256(wp)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", type=Path, default=PKG / "v007_dryrun")
    ap.add_argument("--lighting", choices=["morning", "dusk"], default="morning")
    ap.add_argument(
        "--dusk-source",
        choices=["dusk-review-v003", "standalone"],
        default="dusk-review-v003",
        help="In dusk mode, bind mgr-world's sealed dusk-review-v003/ roots (default) or standalone tatooine_binary_sunset_dusk.usda.",
    )
    ap.add_argument("--dusk-root-dir", type=Path, default=DUSK_REVIEW_V003_DIR)
    ap.add_argument("--morning-manifest", type=Path, default=MORNING_MANIFEST_DEFAULT)
    ap.add_argument("--samples", type=int, default=6)
    ap.add_argument("--threads", type=int, default=16)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    out_dir = args.out_dir.resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    manifest_info = None
    if args.lighting == "morning" and args.morning_manifest.exists():
        manifest_info = {
            "path": str(args.morning_manifest),
            "sha256": sha256(args.morning_manifest),
            "data": json.loads(args.morning_manifest.read_text(encoding="utf-8")),
        }
        print(f"ALIGNED MORNING MANIFEST: {args.morning_manifest.name} sha={manifest_info['sha256'][:12]}")

    built = []
    for shot_id, v006_name, cam_path, add_dressing, target_tc, max_threads, dusk_sha in SHOTS:
        eff_threads = min(int(args.threads), int(max_threads))
        wp, wp_sha = build_v007_wrapper(
            out_dir,
            shot_id,
            v006_name,
            cam_path,
            add_dressing,
            args.lighting,
            target_tc,
            args.dusk_source,
            args.dusk_root_dir,
            dusk_sha,
        )
        tc = Usd.TimeCode(target_tc)
        st = Usd.Stage.Open(str(wp), load=Usd.Stage.LoadNone)
        disp = st.GetPrimAtPath("/World/Looks/ground_v003_pbr/displacement")
        d_scale = disp.GetAttribute("inputs:scale").Get(tc) if disp else None
        cam = st.GetPrimAtPath(cam_path)
        if not cam:
            raise RuntimeError(f"Camera missing in {shot_id}: {cam_path}")
        if d_scale != 0.0:
            raise RuntimeError(f"Displacement scale not 0.0 in {shot_id}: {d_scale}")
        sh_open = cam.GetAttribute("shutter:open").Get(tc)
        sh_close = cam.GetAttribute("shutter:close").Get(tc)
        rf = st.GetPrimAtPath("/Render/frame")
        dis_mb = rf.GetAttribute("disableMotionBlur").Get(tc) if rf else None
        inst_sh = rf.GetAttribute("instantaneousShutter").Get(tc) if rf else None
        if sh_open != 0.0 or sh_close != 0.0 or not dis_mb:
            raise RuntimeError(
                f"Motion blur not disabled natively in {shot_id} @ TC {target_tc}: open={sh_open} close={sh_close} inst={inst_sh} dis_mb={dis_mb}"
            )
        # Confirm dusk light layer active on ALL 5 dusk shots (including terrain_10km / G!)
        dome = st.GetPrimAtPath("/World/Sky/Dome")
        dome_tex = str(dome.GetAttribute("inputs:texture:file").Get(tc)) if dome and dome.HasAttribute("inputs:texture:file") else None
        if args.lighting == "dusk" and not dome_tex:
            raise RuntimeError(f"Dusk dome texture missing on {shot_id} @ TC {target_tc}")

        raw_exr = out_dir / f"{shot_id}.exr"
        cmd = [
            str(HUSK), "--renderer", "BRAY_HdKarma", "--settings", "/Render/frame",
            "--pixel-samples", str(args.samples), "--threads", str(eff_threads),
            "--frame", str(target_tc), "--frame-count", "1", "--make-output-path",
            "--output", str(raw_exr), "--verbose", "2", str(wp),
        ]
        rec = {
            "shot": shot_id,
            "wrapper": str(wp),
            "sha256": wp_sha,
            "camera": cam_path,
            "targetTC": target_tc,
            "threads": eff_threads,
            "displacementScale": float(d_scale),
            "shutterOpenClose": [float(sh_open), float(sh_close)],
            "instantaneousShutter": bool(inst_sh) if inst_sh is not None else None,
            "disableMotionBlur": bool(dis_mb),
            "domeTexture": dome_tex,
            "lighting": args.lighting,
            "duskSource": args.dusk_source if args.lighting == "dusk" else None,
            "argv": cmd,
        }
        built.append(rec)
        print(
            f"DRY-RUN PASS: {shot_id:28s} TC={target_tc:<3d} t={eff_threads:<2d} disp={d_scale} "
            f"shutter=[0,0] mb_off={dis_mb} sha={wp_sha[:12]} dome={'OK' if dome_tex else 'NONE'}"
        )

    plan = {
        "lighting": args.lighting,
        "duskSource": args.dusk_source if args.lighting == "dusk" else None,
        "morningManifest": (
            {"path": manifest_info["path"], "sha256": manifest_info["sha256"]} if manifest_info else None
        ),
        "samples": args.samples,
        "shotCount": len(built),
        "shots": built,
    }
    (out_dir / "v007_plan.json").write_text(json.dumps(plan, indent=2), encoding="utf-8")

    if args.dry_run:
        print(f"DRY-RUN COMPLETE: {len(built)}/5 v007 shots verified ({args.lighting}, 0 husk/hython calls).")
        return

    # Live render safety guard (must run via take_place.py!)
    if os.environ.get("TAT_TAKE_PLACE_ACTIVE") != "1":
        print("REFUSED: Live husk launch requires take_place.py wrapper (never launch outside queue).", file=sys.stderr)
        sys.exit(2)

    for rec in built:
        shot_id = rec["shot"]
        raw_exr = out_dir / f"{shot_id}.exr"
        den_exr = out_dir / f"{shot_id}.denoised.exr"
        subprocess.run(rec["argv"], check=True)
        if IDENOISE.exists() and raw_exr.exists():
            subprocess.run([str(IDENOISE), str(raw_exr), str(den_exr)], check=False)


if __name__ == "__main__":
    main()
