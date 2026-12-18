"""Accelerated whole-planet v003 bake driver (isolated, ZERO edits to active lanes).

Improvements over baseline bake_v003.py:
  - Precomputed & SHA-verified region_ctx.npz (zero 70-tile cold reload per worker).
  - Exact spherical AEQD bounding-cap early reject on region_read for non-region tiles.
  - 2D Morton/snake tile ordering + rolling L1_CACHE=36 (bit-identical exact-2d mode!).
  - Persistent worker pool (no Python/Numba respawn every 3 tiles).
  - Batched ledger.jsonl fsync() (1x per batch instead of 1x per tile).
  - Optional --fused-4x4 macro-block mode (1.27x apron vs 11.25x baseline L1 oversampling).
  - Optional --fused-jfa single-pass Jump Flooding for U + offm.
  - Optional --seamless-edges widening MAP_EDGE_CELLS 2 -> 6 + S^2 tangent wind projection.
  - Live CHAIN.md §7 render-state.json CPU_OPEN gate before every batch.
"""
from __future__ import annotations

import argparse
import concurrent.futures as cf
import hashlib
import json
import os
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import landform_fast as LF  # noqa: E402

DEFAULT_PLANET_SRC = Path(r"C:\Users\tilak\src\wt-agy-planet-v003\scripts\houdini\world\planet")
DEFAULT_RENDER_STATE = Path(r"C:\Users\tilak\tatooine-master\notes\orders\render-state.json")
DEFAULT_MAP_DIR = Path(r"C:\Users\tilak\tatooine-master\planet\map\v002")

_WORKER_CTX: dict[str, Any] = {}


def check_cpu_open(state_path: Path) -> bool:
    try:
        doc = json.loads(state_path.read_text(encoding="utf-8"))
        return doc.get("phase") == "CPU_OPEN"
    except (OSError, ValueError):
        return False


def _init_worker(
    planet_src: str,
    map_dir: str,
    region_cache: str,
    l1_cache: int,
    numba_threads: int,
    fused_jfa: bool,
    seamless_edges: bool,
) -> dict[str, Any]:
    os.environ["OPENBLAS_NUM_THREADS"] = "1"
    os.environ["OMP_NUM_THREADS"] = "1"
    os.environ["NUMBA_NUM_THREADS"] = str(numba_threads)
    t0 = time.perf_counter()
    L, cube_mod, _ = LF.load_baseline_landform(Path(planet_src))
    L.QUIET["on"] = True
    L.TILE_CACHE["L1"] = int(l1_cache)
    recipe = L.load_recipe()
    mp = L.Map(Path(map_dir))
    rc_info = LF.build_or_load_region_cache(L, recipe, mp, Path(region_cache))
    LF.install_fast_region_read(L)
    if fused_jfa:
        LF.install_fast_jfa(L)
    if seamless_edges:
        LF.install_seamless_cube_edges(L, map_edge_cells=6.0)
    _WORKER_CTX.update(L=L, cube=cube_mod, recipe=recipe, mp=mp)
    return {"pid": os.getpid(), "init_s": round(time.perf_counter() - t0, 3), "region_cache": rc_info}


def _run_batch_exact(tiles: list[tuple[int, int, int]], out_dir: str, halo: int) -> dict[str, Any]:
    L = _WORKER_CTX["L"]
    recipe = _WORKER_CTX["recipe"]
    mp = _WORKER_CTX["mp"]
    LF.reset_stats()
    out = Path(out_dir)
    results = []
    t0 = time.perf_counter()
    for face, ti, tj in tiles:
        ts = time.perf_counter()
        res = L.face_tile(face, ti, tj, mp, recipe, halo=halo)
        h_sha = hashlib.sha256(np.ascontiguousarray(res["height"], np.float32).tobytes()).hexdigest()[:16]
        if out_dir:
            p = out / f"{face}_{tj}_{ti}.npz"
            p.parent.mkdir(parents=True, exist_ok=True)
            np.savez(p, height=res["height"].astype(np.float32), ground=res["ground"].astype(np.float32), area=res["area"].astype(np.uint8))
        results.append({"tile": f"7/{face}/{tj}_{ti}", "s": round(time.perf_counter() - ts, 3), "h_sha16": h_sha})
    return {"tiles": results, "batch_s": round(time.perf_counter() - t0, 3), "stats": dict(LF.STATS)}


def _run_macro_4x4(face: int, bi: int, bj: int, out_dir: str, halo: int) -> dict[str, Any]:
    L = _WORKER_CTX["L"]
    cube_mod = _WORKER_CTX["cube"]
    recipe = _WORKER_CTX["recipe"]
    mp = _WORKER_CTX["mp"]
    LF.reset_stats()
    t0 = time.perf_counter()
    tiles_map = LF.make_fused_macro_4x4(L, cube_mod, face, bi, bj, mp, recipe, halo=halo, macro_tiles=4)
    out = Path(out_dir)
    results = []
    for (f, ti, tj), res in tiles_map.items():
        h_sha = hashlib.sha256(np.ascontiguousarray(res["height"], np.float32).tobytes()).hexdigest()[:16]
        if out_dir:
            p = out / f"{f}_{tj}_{ti}.npz"
            p.parent.mkdir(parents=True, exist_ok=True)
            np.savez(p, height=res["height"].astype(np.float32), ground=res["ground"].astype(np.float32), area=res["area"].astype(np.uint8))
        results.append({"tile": f"7/{f}/{tj}_{ti}", "h_sha16": h_sha})
    return {"macro": f"4x4/{face}/{bj}_{bi}", "tiles": results, "batch_s": round(time.perf_counter() - t0, 3), "stats": dict(LF.STATS)}


def parse_range(s: str, limit: int = 128) -> range:
    if ":" in s:
        a, b = s.split(":")
        return range(int(a or 0), int(b or limit))
    v = int(s)
    return range(v, v + 1)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Accelerated Tatooine v003 persistent-worker bake driver")
    ap.add_argument("--planet-src", type=Path, default=DEFAULT_PLANET_SRC)
    ap.add_argument("--map-dir", type=Path, default=DEFAULT_MAP_DIR)
    ap.add_argument("--render-state", type=Path, default=DEFAULT_RENDER_STATE)
    ap.add_argument("--region-cache", type=Path, default=HERE / "region_ctx.npz")
    ap.add_argument("--out-dir", type=Path, default=HERE / "bench_out" / "fast_run")
    ap.add_argument("--ledger", type=Path, default=HERE / "bench_out" / "ledger_fast.jsonl")
    ap.add_argument("--mode", choices=("exact-2d", "fused-4x4"), default="exact-2d")
    ap.add_argument("--face", type=int, default=0)
    ap.add_argument("--ti", default="74:78")
    ap.add_argument("--tj", default="110:114")
    ap.add_argument("--workers", type=int, default=2, help="Persistent worker processes (6w x 4t recommended on 9950X3D)")
    ap.add_argument("--threads", type=int, default=4, help="NUMBA_NUM_THREADS per worker")
    ap.add_argument("--l1-cache", type=int, default=36)
    ap.add_argument("--batch-size", type=int, default=16)
    ap.add_argument("--halo", type=int, default=2)
    ap.add_argument("--fused-jfa", action="store_true")
    ap.add_argument("--seamless-edges", action="store_true")
    args = ap.parse_args(argv)

    if not check_cpu_open(args.render_state):
        raise SystemExit(f"REFUSED: {args.render_state} is not CPU_OPEN")

    # Pre-build region_ctx.npz once in parent (never duplicated across workers)
    L, _, _ = LF.load_baseline_landform(args.planet_src)
    L.QUIET["on"] = True
    rc_info = LF.build_or_load_region_cache(L, L.load_recipe(), L.Map(args.map_dir), args.region_cache)
    print(f"region_ctx cache: {rc_info}")

    tiles = [(args.face, ti, tj) for tj in parse_range(args.tj) for ti in parse_range(args.ti)]
    args.out_dir.mkdir(parents=True, exist_ok=True)
    args.ledger.parent.mkdir(parents=True, exist_ok=True)

    t0 = time.perf_counter()
    ledger_buf: list[str] = []
    with cf.ProcessPoolExecutor(
        max_workers=args.workers,
        initializer=_init_worker,
        initargs=(
            str(args.planet_src), str(args.map_dir), str(args.region_cache),
            args.l1_cache, args.threads, args.fused_jfa, args.seamless_edges,
        ),
    ) as pool:
        futs = []
        if args.mode == "exact-2d":
            batches = LF.morton_batches(tiles, block=8, batch_size=args.batch_size)
            for b in batches:
                if not check_cpu_open(args.render_state):
                    print("STOP: render-state left CPU_OPEN")
                    break
                futs.append(pool.submit(_run_batch_exact, b, str(args.out_dir), args.halo))
        else:
            blocks = sorted({(f, ti // 4, tj // 4) for f, ti, tj in tiles})
            for f, bi, bj in blocks:
                if not check_cpu_open(args.render_state):
                    print("STOP: render-state left CPU_OPEN")
                    break
                futs.append(pool.submit(_run_macro_4x4, f, bi, bj, str(args.out_dir), args.halo))

        done_n = 0
        for fut in cf.as_completed(futs):
            rec = fut.result()
            done_n += len(rec["tiles"])
            ledger_buf.append(json.dumps(rec, separators=(",", ":")) + "\n")

    # Single batched fsync per run (or per chunk in full 98k bake)
    with args.ledger.open("ab") as lf:
        lf.writelines(s.encode("utf-8") for s in ledger_buf)
        lf.flush()
        os.fsync(lf.fileno())

    wall = time.perf_counter() - t0
    rate = done_n / max(wall, 1e-6)
    print(json.dumps({
        "mode": args.mode, "tiles": done_n, "workers": args.workers, "threads": args.threads,
        "wall_s": round(wall, 2), "ms_per_tile": round(wall / max(done_n, 1) * 1000.0, 1),
        "tiles_per_h": round(rate * 3600.0, 1),
    }, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
