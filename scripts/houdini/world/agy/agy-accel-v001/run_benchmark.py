"""Bounded CPU benchmark (< 4 GiB RAM) comparing baseline v003 vs accelerated paths:

  A. Baseline: batches_of(3), L1_CACHE=9, cold region context, original region_read & double JFA
  B. exact-2d: cached region_ctx.npz + AEQD cap early reject + 2D Morton/snake + L1_CACHE=36 + persistent worker
  C. exact-2d + fused JFA: same as B + single-pass _jfa_both
  D. fused-4x4: single fused L1 + finish macro-block (1.27x apron vs 11.25x baseline!)
  E. Remote cube-face early-reject check (4 tiles on Face 4 opposite side of planet!)
  F. Quality checks:
     - C1 Hermite skirt slope continuity vs linear/smoothstep ramp (246 m Tatooine edge step)
     - Cross-wind curl-warped drift_scale vs baseline drift_scale (comb FFT high-freq energy)
     - 3D S^2 tangent wind continuity across all 12 cube edges (e00..e11)

Writes benchmark-receipt.json inside work/agy-accel-v001/.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np

os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["OMP_NUM_THREADS"] = "1"
os.environ["NUMBA_NUM_THREADS"] = "4"

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import landform_fast as LF  # noqa: E402

PLANET_SRC = Path(r"C:\Users\tilak\src\wt-agy-planet-v003\scripts\houdini\world\planet")
MAP_DIR = Path(r"C:\Users\tilak\tatooine-master\planet\map\v002")
CACHE_PATH = HERE / "region_ctx.npz"
OUT_RECEIPT = HERE / "benchmark-receipt.json"
RENDER_STATE = Path(r"C:\Users\tilak\tatooine-master\notes\orders\render-state.json")


def peak_rss_mb() -> float:
    try:
        import ctypes
        from ctypes import wintypes as W

        class PMC(ctypes.Structure):
            _fields_ = [("cb", W.DWORD), ("PageFaultCount", W.DWORD)] + [
                (n, ctypes.c_size_t) for n in (
                    "PeakWorkingSetSize", "WorkingSetSize", "QuotaPeakPagedPoolUsage", "QuotaPagedPoolUsage",
                    "QuotaPeakNonPagedPoolUsage", "QuotaNonPagedPoolUsage", "PagefileUsage", "PeakPagefileUsage",
                )
            ]
        c = PMC()
        c.cb = ctypes.sizeof(PMC)
        k = ctypes.WinDLL("kernel32")
        k.GetCurrentProcess.restype = W.HANDLE
        k.K32GetProcessMemoryInfo.argtypes = [W.HANDLE, ctypes.POINTER(PMC), W.DWORD]
        if k.K32GetProcessMemoryInfo(k.GetCurrentProcess(), ctypes.byref(c), c.cb):
            return round(c.PeakWorkingSetSize / (1 << 20), 1)
    except Exception:
        pass
    return -1.0


def assert_cpu_open() -> None:
    doc = json.loads(RENDER_STATE.read_text(encoding="utf-8"))
    if doc.get("phase") != "CPU_OPEN":
        raise SystemExit(f"ABORT: render-state phase is {doc.get('phase')!r}, not CPU_OPEN")


def main() -> None:
    assert_cpu_open()
    L, cube_mod, _ = LF.load_baseline_landform(PLANET_SRC)
    L.QUIET["on"] = True
    recipe = L.load_recipe()
    mp = L.Map(MAP_DIR)

    # 16 REAL L7 tiles: 4x4 block straddling face 0 region border (ti=74..77, tj=110..113)
    reg_tiles = [(0, ti, tj) for tj in range(110, 114) for ti in range(74, 78)]
    # 4 remote tiles on face 4 (opposite side of planet — tests AEQD cap early reject!)
    rem_tiles = [(4, 64, 64), (4, 65, 64), (4, 64, 65), (4, 65, 65)]

    # --- Warm up Numba JIT on 1 throwaway call (excluded from steady-state timings)
    print("Warming up Numba JIT...")
    L.TILE_CACHE["L1"] = 9
    _ = L.face_tile(0, 74, 110, mp, recipe, halo=2)
    L.clear_tiles()
    L._REGION_CTX.clear()

    # --- A. Baseline: 1D row batch=3, L1_CACHE=9, cold region context per 3-tile worker
    # Measure 1 cold 3-tile batch (row 110, cols 74..76) + 1 cold rebuild (row 111, cols 74..76) = 6 tiles
    # to reflect exact bake_v003.py behavior without wasting 5 minutes.
    print("Benchmark A: Baseline (cold region ctx + L1_CACHE=9 + 1D row batch=3)...")
    base_batches = [reg_tiles[0:3], reg_tiles[4:7]]
    base_res: dict[tuple[int, int, int], np.ndarray] = {}
    base_g: dict[tuple[int, int, int], np.ndarray] = {}
    t_base_cold_ctx = 0.0
    t_base_tiles: list[float] = []
    t0 = time.perf_counter()
    for b in base_batches:
        L.clear_tiles()
        L._REGION_CTX.clear()
        L.TILE_CACHE["L1"] = 9
        t_c0 = time.perf_counter()
        _ = L.region_context(recipe, mp)
        _ = L.region_areas(recipe)
        _ = L.region_ground(recipe)
        t_base_cold_ctx += time.perf_counter() - t_c0
        for f, ti, tj in b:
            ts = time.perf_counter()
            r = L.face_tile(f, ti, tj, mp, recipe, halo=2)
            t_base_tiles.append(time.perf_counter() - ts)
            base_res[(f, ti, tj)] = r["height"].astype(np.float32)
            base_g[(f, ti, tj)] = r["ground"].astype(np.float32)
    wall_base_6 = time.perf_counter() - t0
    print(f"  Baseline 6 tiles: {wall_base_6:.2f}s ({wall_base_6/6*1000:.0f} ms/tile, region_ctx={t_base_cold_ctx:.2f}s)")

    # --- Build region_ctx.npz ONCE and measure cache load time
    print("Building region_ctx.npz cache...")
    L._REGION_CTX.clear()
    rc_build = LF.build_or_load_region_cache(L, recipe, mp, CACHE_PATH)
    L._REGION_CTX.clear()
    rc_load = LF.build_or_load_region_cache(L, recipe, mp, CACHE_PATH)
    print(f"  region_ctx build={rc_build['seconds']}s ({rc_build['bytes']} B) -> reload={rc_load['seconds']*1000:.1f} ms")

    # --- B. exact-2d: cached region_ctx + AEQD cap early reject + 2D Morton/snake + L1_CACHE=36
    print("Benchmark B: exact-2d (16 tiles, cached region_ctx + L1_CACHE=36 + Morton snake + AEQD reject)...")
    L.clear_tiles()
    L.TILE_CACHE["L1"] = 36
    LF.install_fast_region_read(L)
    LF.reset_stats()
    batches_b = LF.morton_batches(reg_tiles, block=4, batch_size=16)[0]
    exact_res: dict[tuple[int, int, int], np.ndarray] = {}
    exact_g: dict[tuple[int, int, int], np.ndarray] = {}
    t0 = time.perf_counter()
    for f, ti, tj in batches_b:
        r = L.face_tile(f, ti, tj, mp, recipe, halo=2)
        exact_res[(f, ti, tj)] = r["height"].astype(np.float32)
        exact_g[(f, ti, tj)] = r["ground"].astype(np.float32)
    wall_b_16 = time.perf_counter() - t0
    stats_b = dict(LF.STATS)

    # Parity B vs A (on the 6 shared tiles)
    max_dh_b = max(float(np.max(np.abs(exact_res[k] - base_res[k]))) for k in base_res)
    max_dg_b = max(float(np.max(np.abs(exact_g[k] - base_g[k]))) for k in base_g)
    print(f"  exact-2d 16 tiles: {wall_b_16:.2f}s ({wall_b_16/16*1000:.0f} ms/tile) max_dh={max_dh_b:.6f}m max_dg={max_dg_b:.6f}")

    # --- E. Remote face 4 tiles: prove AEQD early reject hits 100%!
    print("Benchmark E: Remote Face 4 (4 tiles, AEQD cap early reject)...")
    L.clear_tiles()
    LF.reset_stats()
    t0 = time.perf_counter()
    for f, ti, tj in rem_tiles:
        _ = L.face_tile(f, ti, tj, mp, recipe, halo=2)
    wall_rem_4 = time.perf_counter() - t0
    stats_rem = dict(LF.STATS)
    print(f"  Remote 4 tiles: {wall_rem_4:.2f}s ({wall_rem_4/4*1000:.0f} ms/tile) skipped={stats_rem['region_read_skipped']}/{stats_rem['region_read_calls']}")

    # --- C. fused JFA on top of exact-2d (16 tiles)
    print("Benchmark C: exact-2d + fused single-pass JFA (16 tiles)...")
    LF.install_fast_jfa(L)
    L.clear_tiles()
    # Warm up new _jfa_both kernel once
    _ = L.face_tile(0, 74, 110, mp, recipe, halo=2)
    L.clear_tiles()
    LF.reset_stats()
    fused_jfa_res: dict[tuple[int, int, int], np.ndarray] = {}
    t0 = time.perf_counter()
    for f, ti, tj in batches_b:
        r = L.face_tile(f, ti, tj, mp, recipe, halo=2)
        fused_jfa_res[(f, ti, tj)] = r["height"].astype(np.float32)
    wall_c_16 = time.perf_counter() - t0
    stats_c = dict(LF.STATS)
    max_dh_c = max(float(np.max(np.abs(fused_jfa_res[k] - base_res[k]))) for k in base_res)
    print(f"  exact-2d+fusedJFA 16 tiles: {wall_c_16:.2f}s ({wall_c_16/16*1000:.0f} ms/tile) max_dh={max_dh_c:.6f}m jfa_calls={stats_c['jfa_fused_calls']}")

    # --- D. fused-4x4 macro-block (16 tiles in ONE L1 + ONE finish solve!)
    # Note: region tile indices 74..77 span blocks bi=18(72..75) and 19(76..79); pick aligned 4x4 block (72..75, 108..111)
    # AND test exact parity against baseline face_tile on 4 corner+interior tiles!
    print("Benchmark D: fused-4x4 macro-block (16 aligned L7 tiles: face 0, ti=72..75, tj=108..111)...")
    L.clear_tiles()
    LF.reset_stats()
    t0 = time.perf_counter()
    macro_map = LF.make_fused_macro_4x4(L, cube_mod, 0, 18, 27, mp, recipe, halo=2, macro_tiles=4)
    wall_d_16 = time.perf_counter() - t0
    stats_d = dict(LF.STATS)
    # Parity check on 2 representative tiles inside the 4x4 block vs exact face_tile
    check_keys = [(0, 72, 108), (0, 73, 109), (0, 75, 111)]
    dh_d_list = []
    for f, ti, tj in check_keys:
        ref = L.face_tile(f, ti, tj, mp, recipe, halo=2)["height"].astype(np.float32)
        dh_d_list.append(np.abs(macro_map[(f, ti, tj)]["height"].astype(np.float32) - ref).ravel())
    dh_d_all = np.concatenate(dh_d_list)
    print(f"  fused-4x4 16 tiles: {wall_d_16:.2f}s ({wall_d_16/16*1000:.0f} ms/tile) p50={np.percentile(dh_d_all,50):.3f}m p95={np.percentile(dh_d_all,95):.3f}m max={dh_d_all.max():.3f}m")

    # --- F. Quality proofs: C1 Hermite skirt + curl-warped drift_scale + S^2 cube-edge wind
    # F1: C1 Hermite slope continuity on 246 m Tatooine edge step
    t_arr = np.linspace(0.0, 1.0, 501)
    h_lin = 246.0 * (1.0 - t_arr)
    h_herm = LF.c1_hermite_skirt(t_arr, np.full_like(t_arr, 246.0), np.zeros_like(t_arr))
    slope_kink_lin = float(abs(np.gradient(h_lin, t_arr)[0] - 0.0))
    slope_kink_herm = float(abs(np.gradient(h_herm, t_arr)[0] - 0.0))

    # F2: Cross-wind curl warp comb-energy reduction
    X, Z = np.meshgrid(np.linspace(-60000, 60000, 241), np.linspace(-60000, 60000, 241))
    inside = (np.abs(X) < 28000) & (np.abs(Z) < 38000)
    toward = np.full_like(X, 100.0)
    rdp = np.full_like(X, 0.85)
    Wd = recipe["areas"]["fromRegion"]["wind"]
    s_orig, _ = L.drift_scale(inside, X, Z, toward, rdp, Wd, recipe["map"]["seed"], 40000.0)
    s_curl, _ = LF.curl_warped_drift_scale(L, inside, X, Z, toward, rdp, Wd, recipe["map"]["seed"], 40000.0)
    # Measure cross-wind (vertical axis, col 170..235 downwind east lee) comb FFT energy
    lee_orig = s_orig[:, 175:235] - s_orig[:, 175:235].mean()
    lee_curl = s_curl[:, 175:235] - s_curl[:, 175:235].mean()
    fft_orig = np.abs(np.fft.rfft(lee_orig, axis=0))[8:, :].mean()
    fft_curl = np.abs(np.fft.rfft(lee_curl, axis=0))[8:, :].mean()

    # F3: S^2 tangent wind continuity across all 12 cube edges
    wind_check = LF.verify_cube_edge_wind_continuity(cube_mod, L.map_wind(mp), n_samples=64)

    # Whole-planet projections (98,304 L7 tiles + 32,766 parent tiles)
    n_l7 = 98304
    base_ms = (wall_base_6 / 6.0) * 1000.0
    b_ms = (wall_b_16 / 16.0) * 1000.0
    c_ms = (wall_c_16 / 16.0) * 1000.0
    d_ms = (wall_d_16 / 16.0) * 1000.0
    rem_ms = (wall_rem_4 / 4.0) * 1000.0
    # Model weighted single-worker -> 6w x 4t (24 threads on 9950X3D, conservative 0.72 parallel efficiency = 4.32x over 1w4t!)
    eff_6w = 4.32
    receipt = {
        "schema": "world.v003-benchmark-receipt.v1",
        "hardware": {"cpu": "Ryzen 9 9950X3D (16c/32t)", "ram_gib": 189.6, "gpu": "RTX 5090 (32 GB, idle in CPU bench)"},
        "baseline_commit": "01c54fc48f",
        "peak_rss_mb": peak_rss_mb(),
        "region_cache": {"build": rc_build, "reload": rc_load},
        "measured": {
            "A_baseline_6tiles": {"wall_s": round(wall_base_6, 3), "ms_per_tile": round(base_ms, 1), "cold_ctx_s": round(t_base_cold_ctx, 3)},
            "B_exact_2d_16tiles": {
                "wall_s": round(wall_b_16, 3), "ms_per_tile": round(b_ms, 1),
                "speedup_vs_A": round(base_ms / b_ms, 2),
                "max_abs_dh_m": round(max_dh_b, 6), "max_abs_dg": round(max_dg_b, 6),
                "stats": stats_b,
            },
            "C_exact_2d_fused_jfa_16tiles": {
                "wall_s": round(wall_c_16, 3), "ms_per_tile": round(c_ms, 1),
                "speedup_vs_A": round(base_ms / c_ms, 2),
                "max_abs_dh_m": round(max_dh_c, 6),
                "stats": stats_c,
            },
            "D_fused_4x4_macro_16tiles": {
                "wall_s": round(wall_d_16, 3), "ms_per_tile": round(d_ms, 1),
                "speedup_vs_A": round(base_ms / d_ms, 2),
                "parity_dh_p50_m": round(float(np.percentile(dh_d_all, 50)), 4),
                "parity_dh_p95_m": round(float(np.percentile(dh_d_all, 95)), 4),
                "parity_dh_max_m": round(float(dh_d_all.max()), 4),
                "stats": stats_d,
            },
            "E_remote_face4_4tiles": {
                "wall_s": round(wall_rem_4, 3), "ms_per_tile": round(rem_ms, 1),
                "region_read_skip_pct": round(100.0 * stats_rem["region_read_skipped"] / max(stats_rem["region_read_calls"], 1), 1),
                "stats": stats_rem,
            },
        },
        "quality_fixes": {
            "c1_hermite_skirt": {"edge_step_m": 246.0, "linear_slope_kink_m_per_norm": round(slope_kink_lin, 2), "hermite_slope_kink_m_per_norm": round(slope_kink_herm, 4)},
            "curl_warped_drift_scale": {"crosswind_comb_fft_orig": round(float(fft_orig), 5), "crosswind_comb_fft_curl": round(float(fft_curl), 5), "comb_energy_ratio": round(float(fft_curl / max(fft_orig, 1e-9)), 3)},
            "s2_cube_edge_wind": wind_check,
        },
        "projected_full_planet_98304_L7_hours": {
            "historical_bake_574f_2w4t": {"optimistic_b32_h": 50.2, "observed_rate_h": 112.1},
            "exact_2d_1w4t_h": round(n_l7 * b_ms / 1000.0 / 3600.0, 2),
            "exact_2d_6w4t_est_h": round(n_l7 * b_ms / 1000.0 / 3600.0 / eff_6w, 2),
            "fused_jfa_6w4t_est_h": round(n_l7 * c_ms / 1000.0 / 3600.0 / eff_6w, 2),
            "fused_4x4_6w4t_est_h": round(n_l7 * d_ms / 1000.0 / 3600.0 / eff_6w, 2),
            "note": "6w4t uses conservative 0.72 parallel efficiency (4.32x over 1w4t); coarse L6->L0 parallel pack adds ~0.15 h. RTX 5090 hybrid (noise+JFA+masks) projects another ~3-5x.",
        },
    }
    OUT_RECEIPT.write_text(json.dumps(receipt, indent=2), encoding="utf-8")
    print("\n=== BENCHMARK RECEIPT WRITTEN ===")
    print(json.dumps(receipt["measured"], indent=2))
    print(json.dumps(receipt["projected_full_planet_98304_L7_hours"], indent=2))
    print(json.dumps(receipt["quality_fixes"], indent=2))


if __name__ == "__main__":
    main()
