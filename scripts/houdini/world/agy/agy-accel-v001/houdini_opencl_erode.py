"""Production Houdini 22.0.508 OpenCL HeightField Erosion Driver.

Replaces the 4-cell O(N^2) integer mass-conservation toy proof (`hydraulic_step.vfl`)
with a GPU-accelerated Houdini 22 SOP `heightfield_erode` (OpenCL) + `heightfield_slump`
pipeline on stitched macro-patches (`core + 2 * apron`, e.g. 4096^2 + 2 * 256) with
exact apron discard, bedrock/salt-freeze masking, mass-balance telemetry, finite checks,
and SHA-256 receipts.

Usage (DRY RUN — plain Python, zero Houdini license / GPU use):
    python -I houdini_opencl_erode.py --input-npz block.npz --out-dir out --preset tatooine_desert --dry-run

Usage (PRODUCTION — ONLY via CHAIN.md §7 queue wrapper after express GO):
    python -I C:/houdini-space/tools/take_place.py mgr-erosion "hf-opencl-erode" 30 solve ^
        --host-guard <fresh-guard.jsonl> --memory 16 -- ^
        "C:/Program Files/Side Effects Software/Houdini 22.0.508/bin/hython.exe" ^
        houdini_opencl_erode.py --input-npz block.npz --out-dir out --preset tatooine_desert
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np

HOUDINI_VERSION_EXPECTED = "22.0.508"
QUEUE_TOOL = "C:/houdini-space/tools/take_place.py"
QUEUE_GUARD_PIN = "b6a7117cb788486190a687afa17122694bd14b1a82b14b98c4a53b4f5cc51ccb"

PRESETS: dict[str, dict[str, Any]] = {
    "tatooine_desert": {
        "description": "Arid canyon/mesa hydraulic flash-flood incision + thermal talus slump + wind saltation softening.",
        "erode_node_type": "heightfield_erode::3.0",
        "fallback_node_type": "heightfield_erode",
        "use_opencl": 1,
        "frames": 24,
        "substeps": 1,
        "hydro_enabled": True,
        "hydro_precip_rate": 0.35,
        "hydro_erodability": 0.55,
        "hydro_bank_angle_deg": 42.0,
        "hydro_deposit_rate": 0.45,
        "hydro_sediment_cap": 1.25,
        "hydro_evaporation": 0.08,
        "thermal_enabled": True,
        "thermal_erodability": 0.65,
        "thermal_talus_deg": 34.0,
        "slump_enabled": True,
        "slump_repose_deg": 34.0,
        "slump_iterations": 12,
        "freeze_mask_channel": "salt",
        "hard_mask_channel": "ledge",
        "soft_mask_channel": "sand",
        "max_dh_abs_m": 180.0,
    },
    "tatooine_erg": {
        "description": "Aeolian-dominated dune sea: zero hydraulic incision, light thermal slip-face repose enforcement at 32 deg.",
        "erode_node_type": "heightfield_erode::3.0",
        "fallback_node_type": "heightfield_erode",
        "use_opencl": 1,
        "frames": 8,
        "substeps": 1,
        "hydro_enabled": False,
        "hydro_precip_rate": 0.0,
        "hydro_erodability": 0.0,
        "hydro_bank_angle_deg": 32.0,
        "hydro_deposit_rate": 0.0,
        "hydro_sediment_cap": 0.0,
        "hydro_evaporation": 1.0,
        "thermal_enabled": True,
        "thermal_erodability": 0.85,
        "thermal_talus_deg": 32.0,
        "slump_enabled": True,
        "slump_repose_deg": 32.0,
        "slump_iterations": 16,
        "freeze_mask_channel": "salt",
        "hard_mask_channel": "rock",
        "soft_mask_channel": "sand",
        "max_dh_abs_m": 45.0,
    },
    "kryos_glacial": {
        "description": "Cold glacial/alpine ice world: thermal frost-shatter + ice-sheet valley smoothing + nunatak scarp slump.",
        "erode_node_type": "heightfield_erode::3.0",
        "fallback_node_type": "heightfield_erode",
        "use_opencl": 1,
        "frames": 32,
        "substeps": 1,
        "hydro_enabled": True,
        "hydro_precip_rate": 0.18,
        "hydro_erodability": 0.40,
        "hydro_bank_angle_deg": 52.0,
        "hydro_deposit_rate": 0.60,
        "hydro_sediment_cap": 1.00,
        "hydro_evaporation": 0.01,
        "thermal_enabled": True,
        "thermal_erodability": 0.90,
        "thermal_talus_deg": 38.0,
        "slump_enabled": True,
        "slump_repose_deg": 36.0,
        "slump_iterations": 10,
        "freeze_mask_channel": "ice_cap",
        "hard_mask_channel": "nunatak",
        "soft_mask_channel": "snow",
        "max_dh_abs_m": 220.0,
    },
}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def estimate_resources(total_n: int, channels: int = 8) -> dict[str, Any]:
    """Conservative VRAM + host RAM estimate for Houdini OpenCL HeightField layers."""
    cells = total_n * total_n
    # Houdini heightfield_erode maintains ~14-18 internal float32 layers (height, bedrock,
    # water, sediment, debris, flow, flowdir x/y, temp ping-pong, mask, etc.)
    internal_layers = max(18, channels + 12)
    vram_bytes = cells * 4 * internal_layers
    host_bytes = int(vram_bytes * 2.2) + (512 << 20)  # Houdini baseline + double-buffer
    return {
        "grid_samples": [total_n, total_n],
        "cells": cells,
        "estimated_vram_gib": round(vram_bytes / (1 << 30), 3),
        "estimated_host_gib": round(host_bytes / (1 << 30), 3),
        "recommended_queue_memory_gb": max(8, int(math.ceil(host_bytes / (1 << 30) * 1.4))),
        "fits_rtx5090_32gb": vram_bytes < (24 << 30),
    }


def slope_histogram(h: np.ndarray, cell_m: float) -> dict[str, float]:
    gy, gx = np.gradient(h.astype(np.float64), cell_m)
    deg = np.degrees(np.arctan(np.hypot(gx, gy)))
    edges = [0, 5, 10, 20, 30, 45, 90]
    out: dict[str, float] = {}
    for a, b in zip(edges[:-1], edges[1:]):
        out[f"{a}-{b}"] = round(float(((deg >= a) & (deg < b)).mean()), 4)
    return out


def validate_and_summarize(
    h_pre: np.ndarray,
    h_post: np.ndarray,
    sediment: np.ndarray,
    debris: np.ndarray,
    flow: np.ndarray,
    cell_m: float,
    max_dh_abs_m: float,
) -> dict[str, Any]:
    for name, arr in (("h_pre", h_pre), ("h_post", h_post), ("sediment", sediment), ("debris", debris), ("flow", flow)):
        if not np.all(np.isfinite(arr)):
            raise ValueError(f"Non-finite values detected in output layer '{name}'")
    dh = h_post.astype(np.float64) - h_pre.astype(np.float64)
    max_abs = float(np.max(np.abs(dh)))
    if max_abs > max_dh_abs_m:
        raise ValueError(f"Erosion displacement {max_abs:.2f} m exceeds safety ceiling {max_dh_abs_m:.2f} m")
    net_vol = float(dh.sum()) * (cell_m * cell_m)
    gross_moved_vol = float(np.abs(dh).sum()) * 0.5 * (cell_m * cell_m)
    return {
        "finite": True,
        "dh_min_m": round(float(dh.min()), 4),
        "dh_p50_m": round(float(np.median(dh)), 4),
        "dh_max_m": round(float(dh.max()), 4),
        "dh_max_abs_m": round(max_abs, 4),
        "net_volume_delta_m3": round(net_vol, 2),
        "gross_material_moved_m3": round(gross_moved_vol, 2),
        "sediment_mean_m": round(float(sediment.mean()), 4),
        "debris_mean_m": round(float(debris.mean()), 4),
        "flow_p95": round(float(np.percentile(flow, 95)), 4),
        "slope_pre_deg": slope_histogram(h_pre, cell_m),
        "slope_post_deg": slope_histogram(h_post, cell_m),
    }


def _set_parm_if_exists(node: Any, names: tuple[str, ...], value: Any) -> str | None:
    for name in names:
        p = node.parm(name)
        if p is not None:
            p.set(value)
            return name
    return None


def _build_and_cook_houdini(
    h_full: np.ndarray,
    hard_mask: np.ndarray,
    freeze_mask: np.ndarray,
    cell_m: float,
    apron: int,
    preset: dict[str, Any],
    seed: int,
    use_opencl: bool,
) -> tuple[dict[str, np.ndarray], dict[str, Any]]:
    """Construct and cook the native Houdini 22 HeightField SOP graph (OpenCL GPU)."""
    import hou  # type: ignore[import-not-found]

    ver = hou.applicationVersionString()
    if ver != HOUDINI_VERSION_EXPECTED:
        raise RuntimeError(f"Expected Houdini {HOUDINI_VERSION_EXPECTED}, got {ver}")

    H, W = h_full.shape
    if H != W:
        raise ValueError(f"Heightfield expects square grid; got {H}x{W}")
    if apron < 0 or 2 * apron >= H:
        raise ValueError(f"Invalid apron={apron} for grid {H}")

    size_m = (H - 1) * cell_m
    geo_root = hou.node("/obj").createNode("geo", "agy_opencl_erode", run_init_scripts=False)
    try:
        # 1. Base HeightField sized to full core + 2*apron
        hf = geo_root.createNode("heightfield", "hf_base")
        hf.parm("sizex").set(size_m)
        hf.parm("sizey").set(size_m)
        hf.parm("gridspacing").set(cell_m)
        hf.parm("initheight").set(0.0)
        hf.cook(force=True)

        # 2. Inject exact height, bedrock hardness, and freeze masks via Python SOP
        inject = geo_root.createNode("python", "inject_fields")
        inject.setInput(0, hf)
        # Pass numpy arrays via module-level stash to avoid string serialization
        global _STASH_FIELDS
        _STASH_FIELDS = {
            "height": np.ascontiguousarray(h_full, dtype=np.float32),
            "mask": np.ascontiguousarray(np.clip(1.0 - freeze_mask, 0.0, 1.0), dtype=np.float32),
            "erodability": np.ascontiguousarray(np.clip(1.0 - 0.85 * hard_mask, 0.05, 1.0), dtype=np.float32),
        }
        inject.parm("python").set(
            "import houdini_opencl_erode as _mod\n"
            "node = hou.pwd()\n"
            "geo = node.geometry()\n"
            "for prim in geo.prims():\n"
            "    name = prim.attribValue('name')\n"
            "    if name in _mod._STASH_FIELDS:\n"
            "        prim.setAllVoxels(_mod._STASH_FIELDS[name].ravel().tolist())\n"
        )
        inject.cook(force=True)
        if inject.errors():
            raise RuntimeError(f"inject_fields failed: {inject.errors()}")

        # 3. HeightField Erode (OpenCL GPU enabled)
        erode_type = preset["erode_node_type"]
        try:
            erode = geo_root.createNode(erode_type, "hf_erode_ocl")
        except Exception:
            erode = geo_root.createNode(preset["fallback_node_type"], "hf_erode_ocl")
        erode.setInput(0, inject)
        bound_parms = {
            "opencl": _set_parm_if_exists(erode, ("useopencl", "opencl"), int(use_opencl)),
            "precip": _set_parm_if_exists(erode, ("hydro_preciprate", "precipitation"), float(preset["hydro_precip_rate"])),
            "hydro_erode": _set_parm_if_exists(erode, ("hydro_erodability", "erodability"), float(preset["hydro_erodability"])),
            "hydro_deposit": _set_parm_if_exists(erode, ("hydro_depositrate",), float(preset["hydro_deposit_rate"])),
            "hydro_cap": _set_parm_if_exists(erode, ("hydro_sedimentcap",), float(preset["hydro_sediment_cap"])),
            "hydro_evap": _set_parm_if_exists(erode, ("hydro_evaporation",), float(preset["hydro_evaporation"])),
            "thermal_erode": _set_parm_if_exists(erode, ("thermal_erodability",), float(preset["thermal_erodability"])),
            "thermal_talus": _set_parm_if_exists(erode, ("thermal_talusangle", "cutangle"), float(preset["thermal_talus_deg"])),
            "seed": _set_parm_if_exists(erode, ("seed",), int(seed)),
            "freeze": _set_parm_if_exists(erode, ("freezemask",), 1),
        }
        if not preset["hydro_enabled"]:
            _set_parm_if_exists(erode, ("enable_hydro", "dohydro"), 0)
        if not preset["thermal_enabled"]:
            _set_parm_if_exists(erode, ("enable_thermal", "dothermal"), 0)

        tail_node = erode
        # 4. Optional HeightField Slump (repose relaxation)
        if preset["slump_enabled"]:
            slump = geo_root.createNode("heightfield_slump", "hf_slump")
            slump.setInput(0, erode)
            _set_parm_if_exists(slump, ("reposeangle", "angle"), float(preset["slump_repose_deg"]))
            _set_parm_if_exists(slump, ("iterations",), int(preset["slump_iterations"]))
            _set_parm_if_exists(slump, ("useopencl", "opencl"), int(use_opencl))
            tail_node = slump

        # 5. Step simulation frames deterministically
        t0 = time.perf_counter()
        hou.setFrame(1)
        tail_node.cook(force=True)
        for frame in range(2, int(preset["frames"]) + 1):
            hou.setFrame(frame)
            tail_node.cook(force=True)
        cook_s = time.perf_counter() - t0
        if tail_node.errors():
            raise RuntimeError(f"Erosion cook failed: {tail_node.errors()}")

        # 6. Read back layers & discard apron exactly back to core
        geo = tail_node.geometry()
        raw: dict[str, np.ndarray] = {}
        for prim in geo.prims():
            nm = prim.attribValue("name")
            if nm in ("height", "sediment", "debris", "flow", "water", "bedrock"):
                vals = np.asarray(prim.allVoxels(), dtype=np.float32).reshape(H, W)
                raw[nm] = vals

        c = slice(apron, H - apron) if apron > 0 else slice(None)
        h_post = raw["height"][c, c].copy()
        sed = raw.get("sediment", np.zeros_like(h_full))[c, c].copy()
        deb = raw.get("debris", np.zeros_like(h_full))[c, c].copy()
        flw = raw.get("flow", raw.get("water", np.zeros_like(h_full)))[c, c].copy()
        bdr = raw.get("bedrock", h_full)[c, c].copy()
        dh = (h_post - h_full[c, c]).astype(np.float32)

        meta = {
            "houdini_version": ver,
            "erode_node_type": erode.type().nameWithCategory(),
            "opencl_enabled": bool(use_opencl),
            "frames_cooked": int(preset["frames"]),
            "cook_seconds": round(cook_s, 3),
            "bound_parms": bound_parms,
            "layers_present": sorted(raw.keys()),
        }
        return {"height": h_post, "dh": dh, "sediment": sed, "debris": deb, "flow": flw, "bedrock": bdr}, meta
    finally:
        _STASH_FIELDS.clear()
        geo_root.destroy()


_STASH_FIELDS: dict[str, np.ndarray] = {}


def load_input_npz(path: Path, preset: dict[str, Any]) -> tuple[np.ndarray, np.ndarray, np.ndarray, float]:
    z = np.load(path)
    h = np.asarray(z["height"], dtype=np.float32)
    cell_m = float(z["cell"]) if "cell" in z else 200.0
    hard = np.zeros_like(h)
    freeze = np.zeros_like(h)
    if "ground" in z and "ground_names" in z:
        gn = [str(x) for x in z["ground_names"]]
        g = z["ground"]
        scale = 1.0 / 255.0 if g.dtype == np.uint8 else 1.0
        for target, key in ((hard, preset["hard_mask_channel"]), (freeze, preset["freeze_mask_channel"])):
            if key in gn:
                idx = gn.index(key)
                target[...] = np.clip(g[..., idx].astype(np.float32) * scale, 0.0, 1.0)
    return h, hard, freeze, cell_m


def build_take_place_cmd(args: argparse.Namespace, rec_gb: int) -> list[str]:
    return [
        "python", "-I", QUEUE_TOOL, "mgr-erosion", f"hf-ocl-{args.preset}", "30", "solve",
        "--host-guard", "<fresh-local-guard.jsonl>",
        "--memory", str(rec_gb),
        "--",
        f"C:/Program Files/Side Effects Software/Houdini {HOUDINI_VERSION_EXPECTED}/bin/hython.exe",
        str(Path(__file__).resolve()),
        "--input-npz", str(args.input_npz),
        "--out-dir", str(args.out_dir),
        "--preset", args.preset,
        "--apron", str(args.apron),
        "--seed", str(args.seed),
    ]


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Houdini 22 OpenCL HeightField Erosion Driver")
    ap.add_argument("--input-npz", required=True, type=Path, help="Input NPZ containing height (+ optional ground/cell)")
    ap.add_argument("--out-dir", required=True, type=Path, help="Output directory for eroded layers and receipt")
    ap.add_argument("--preset", default="tatooine_desert", choices=sorted(PRESETS.keys()))
    ap.add_argument("--apron", type=int, default=64, help="Border halo cells discarded after erosion solve")
    ap.add_argument("--seed", type=int, default=1977)
    ap.add_argument("--cpu-fallback", action="store_true", help="Disable OpenCL (CPU HeightField cook)")
    ap.add_argument("--dry-run", action="store_true", help="Validate inputs and emit queue plan without launching Houdini")
    args = ap.parse_args(argv)

    preset = PRESETS[args.preset]
    if args.input_npz.exists():
        h_full, hard, freeze, cell_m = load_input_npz(args.input_npz, preset)
        in_sha = sha256_file(args.input_npz)
    else:
        if not args.dry_run:
            raise FileNotFoundError(args.input_npz)
        # Allow synthetic dry-run sizing check if input path not yet staged
        h_full = np.zeros((4096 + 2 * args.apron, 4096 + 2 * args.apron), dtype=np.float32)
        hard = np.zeros_like(h_full)
        freeze = np.zeros_like(h_full)
        cell_m = 4.0
        in_sha = None

    H, W = h_full.shape
    core_h, core_w = H - 2 * args.apron, W - 2 * args.apron
    if core_h <= 0 or core_w <= 0:
        raise ValueError(f"Apron {args.apron} >= half grid size {min(H, W) // 2}")

    res = estimate_resources(H)
    plan = {
        "schema": "world.houdini-opencl-erode.plan.v1",
        "status": "DRY_RUN" if args.dry_run else "COOK",
        "preset": args.preset,
        "preset_params": preset,
        "input_npz": str(args.input_npz),
        "input_sha256": in_sha,
        "cell_m": cell_m,
        "grid_full": [H, W],
        "apron_cells": args.apron,
        "grid_core": [core_h, core_w],
        "opencl_requested": not args.cpu_fallback,
        "resources": res,
        "queue_guard_pin": QUEUE_GUARD_PIN,
        "chain_md_cmd": build_take_place_cmd(args, res["recommended_queue_memory_gb"]),
        "replaces": "tools/tatooine-erosion/hydraulic_step.vfl (4-cell O(N^2) integer proof retained as unit test only)",
    }

    if args.dry_run:
        args.out_dir.mkdir(parents=True, exist_ok=True)
        plan_path = args.out_dir / "erode-plan.json"
        plan_path.write_text(json.dumps(plan, indent=2), encoding="utf-8")
        print(json.dumps(plan, indent=2))
        return 0

    # Production cook (inside hython invoked by take_place.py)
    outputs, cook_meta = _build_and_cook_houdini(
        h_full, hard, freeze, cell_m, args.apron, preset, args.seed, not args.cpu_fallback
    )
    c = slice(args.apron, H - args.apron) if args.apron > 0 else slice(None)
    stats = validate_and_summarize(
        h_full[c, c], outputs["height"], outputs["sediment"], outputs["debris"], outputs["flow"],
        cell_m, float(preset["max_dh_abs_m"]),
    )

    args.out_dir.mkdir(parents=True, exist_ok=True)
    out_npz = args.out_dir / "eroded_core.npz"
    np.savez_compressed(out_npz, **outputs, cell=np.float64(cell_m), apron_discarded=np.int32(args.apron))
    receipt = {
        "schema": "world.houdini-opencl-erode.receipt.v1",
        "plan": plan,
        "cook": cook_meta,
        "validation": stats,
        "output_npz": str(out_npz),
        "output_sha256": sha256_file(out_npz),
        "array_sha256": {k: sha256_bytes(np.ascontiguousarray(v).tobytes()) for k, v in outputs.items()},
    }
    (args.out_dir / "erode-receipt.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
    print(json.dumps({"status": "PASS", "output": str(out_npz), "dh_max_abs_m": stats["dh_max_abs_m"]}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
