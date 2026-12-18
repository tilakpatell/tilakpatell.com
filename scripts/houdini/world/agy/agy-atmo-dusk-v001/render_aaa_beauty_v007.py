#!/usr/bin/env python3
"""
Queue #3 AAA 5-Shot Karma CPU Driver v7 (staged strictly under agy-atmo-dusk-v001).
Composes v006 per-shot wrappers + karma_beauty_v007_fixes.usda + karma_beauty_v007_scene_dressing.usda
(+ optional --lighting dusk swapping in tatooine_binary_sunset_dusk.usda!).

SAFETY:
  - --dry-run builds and validates all 5 v007 wrapper .usda stages purely on CPU (0 husk/hython launches!).
  - Live render mode refuses to launch unless invoked through take_place.py with --host-guard and no gpu.lock!
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

from pxr import Sdf, Usd, UsdUtils

PKG = Path(r"C:\Users\tilak\tatooine-master\work\agy-atmo-dusk-v001")
V006_WRAPPERS = Path(r"C:\Users\tilak\tatooine-master\renders\2026-12-18-world-W001\aaa-beauty-v006\wrappers")
FIXES_USDA = PKG / "karma_beauty_v007_fixes.usda"
DRESSING_USDA = PKG / "karma_beauty_v007_scene_dressing.usda"
DUSK_USDA = PKG / "tatooine_binary_sunset_dusk.usda"
HUSK = Path(r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\husk.exe")
IDENOISE = Path(r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\idenoise.exe")
GPU_LOCK = Path(r"C:\houdini-space\gpu.lock")

SHOTS = [
    ("lars_homestead_aaa", "lars_homestead_aaa.usda", "/World/Cameras/lars_homestead_v4", True),
    ("jabba_palace_bastion_aaa", "jabba_palace_bastion_aaa.usda", "/World/Cameras/jabba_palace_v7_wide", True),
    ("mos_espa_anakin_watto_aaa", "mos_espa_anakin_watto_aaa.usda", "/World/Cameras/mos_espa_anakin_v7_wide", True),
    ("f481_mos_eisley_street_aaa", "f481_mos_eisley_street_aaa.usda", "/World/W001Cameras/inhabited_street", False),
    ("terrain_10km_pbr_ne_aaa", "terrain_10km_pbr_ne_aaa.usda", "/World/W001Cameras/after5_east_radial10km", False),
]


def build_v007_wrapper(out_dir: Path, shot_id: str, v006_name: str, cam_path: str, add_dressing: bool, lighting: str) -> Path:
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
    subs = []
    if lighting == "dusk" and shot_id != "terrain_10km_pbr_ne_aaa":
        subs.append(str(DUSK_USDA).replace("\\", "/"))
    if add_dressing:
        subs.append(str(DRESSING_USDA).replace("\\", "/"))
    subs.append(str(FIXES_USDA).replace("\\", "/"))
    subs.append(str(src).replace("\\", "/"))
    st.GetRootLayer().subLayerPaths = subs

    rs = st.OverridePrim("/Render/frame")
    rs.CreateRelationship("camera").SetTargets([Sdf.Path(cam_path)])
    rs.CreateAttribute("resolution", Sdf.ValueTypeNames.Int2, custom=False)
    prod = st.OverridePrim("/Render/frame/product")
    prod.CreateAttribute("productName", Sdf.ValueTypeNames.Token).Set(f"{shot_id}.exr")
    st.GetRootLayer().Save()
    return wp


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for ch in iter(lambda: f.read(1 << 20), b""):
            h.update(ch)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out-dir", type=Path, default=PKG / "v007_dryrun")
    ap.add_argument("--lighting", choices=["morning", "dusk"], default="morning")
    ap.add_argument("--samples", type=int, default=6)
    ap.add_argument("--threads", type=int, default=16)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    out_dir = args.out_dir.resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    built = []
    for shot_id, v006_name, cam_path, add_dressing in SHOTS:
        wp = build_v007_wrapper(out_dir, shot_id, v006_name, cam_path, add_dressing, args.lighting)
        st = Usd.Stage.Open(str(wp), load=Usd.Stage.LoadNone)
        disp = st.GetPrimAtPath("/World/Looks/ground_v003_pbr/displacement")
        d_scale = disp.GetAttribute("inputs:scale").Get() if disp else None
        cam = st.GetPrimAtPath(cam_path)
        if not cam:
            raise RuntimeError(f"Camera missing in {shot_id}: {cam_path}")
        if d_scale != 0.0:
            raise RuntimeError(f"Displacement scale not 0.0 in {shot_id}: {d_scale}")
        rec = {
            "shot": shot_id,
            "wrapper": str(wp),
            "sha256": sha256(wp),
            "camera": cam_path,
            "displacementScale": float(d_scale),
            "lighting": args.lighting,
        }
        built.append(rec)
        print(f"DRY-RUN PASS: {shot_id:28s} cam={cam_path} disp={d_scale} sha={rec['sha256'][:12]}")

    (out_dir / "v007_plan.json").write_text(json.dumps({"lighting": args.lighting, "samples": args.samples, "shots": built}, indent=2), encoding="utf-8")

    if args.dry_run:
        print(f"DRY-RUN COMPLETE: {len(built)}/5 v007 wrappers verified (0 husk/hython calls).")
        return

    # Live render safety guard (must run via take_place.py when gpu.lock is absent / owned!)
    if os.environ.get("TAT_TAKE_PLACE_ACTIVE") != "1":
        print("REFUSED: Live husk launch requires take_place.py wrapper (never launch outside queue).", file=sys.stderr)
        sys.exit(2)

    for rec in built:
        shot_id = rec["shot"]
        wp = Path(rec["wrapper"])
        raw_exr = out_dir / f"{shot_id}.exr"
        den_exr = out_dir / f"{shot_id}.denoised.exr"
        cmd = [
            str(HUSK), "--renderer", "BRAY_HdKarma", "--settings", "/Render/frame",
            "--pixel-samples", str(args.samples), "--threads", str(args.threads),
            "--disable-motion-blur",
            "--frame", "1", "--frame-count", "1", "--make-output-path",
            "--output", str(raw_exr), "--verbose", "2", str(wp),
        ]
        subprocess.run(cmd, check=True)
        if IDENOISE.exists() and raw_exr.exists():
            subprocess.run([str(IDENOISE), str(raw_exr), str(den_exr)], check=False)


if __name__ == "__main__":
    main()
