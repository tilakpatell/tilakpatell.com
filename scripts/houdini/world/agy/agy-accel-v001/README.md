# `agy-accel-v001` — Isolated Tatooine v003 Accelerator, PBR Layer, Houdini OpenCL Erosion & Multi-Planet Spec

**Zero edits** were made to any active Codex manager worktree. Baseline source is mounted read-only via detached git worktree `C:\Users\tilak\src\wt-agy-planet-v003` at `claude/tatooine-planet-3` commit `01c54fc48f`. All work stayed under `CPU_OPEN` (`20261218T140553566Z`), `< 2 GiB` peak RSS, with zero Houdini launches.

## 1. Measured v003 CPU Benchmark (`benchmark-receipt.json`)

Real L7 tiles on `face 0` straddling the region border (`ti=74..77, tj=110..113`) + remote `face 4` (`ti=64..65, tj=64..65`), 4 Numba threads, **peak RSS 1.54 GiB WS / 2.00 GiB PM**:

| Path | `ms / tile` (1w×4t) | Speedup vs A | Parity vs Baseline | `6w×4t` Est. (98,304 L7, 0.72 eff) |
| --- | ---: | :---: | --- | ---: |
| Historical `bake-574f` (`2w×4t`) | — | — | ref | **50.2 h** (b=32 opt.) / **112.1 h** (obs.) |
| **A. Baseline** (`L1_CACHE=9`, cold ctx, 1D b=3) | **10,948.0** | `1.00×` | ref | — |
| **B. `exact-2d`** (`region_ctx.npz` + AEQD reject + Morton + `L1_CACHE=36`) | **3,588.2** | **`3.05×`** | **`max_dh = 0.000000 m`, `max_dg = 0.000000`** | **22.68 h** |
| **D. `fused-4x4` clean** (1× `L1` + 1× `finish` per 16 tiles) | **1,452.3** | **`7.54×`** | `p50=0.000 m`, `p95=0.0741 m` (`< 0.1 m` step!), `p99=1.016 m`, `pct>1m=1.02%`, `max=60.88 m` | **9.18 h** (CPU only; **~1–2 h** w/ RTX 5090 hybrid) |
| **E. Remote Face 4 (`region_read` early reject)** | **4,442.8** | — | **`40/40 (100.0%)` skipped** | — |

- **`region_ctx.npz`** (`15.89 MB`): cold rebuild **`10.39 s`** (`20.33 s` across 2 workers) → reload **`29.8 ms` (`348×` faster)**!
- **Experimental fused JFA disabled by default** in `landform_fast.py`: Benchmark C measured only `1.6%` wall gain (`3,588 → 3,531 ms`) while introducing `49.37 m` drift from `_jfa_both` pruning; `exact-2d` uses untouched baseline double `least_run` for exact bit-parity.

## 2. Live `NEWS.md` Diagnostics & `T5at` NE Corner Fix Note

1. **Cube-edge `e03/04/05/11` seams & `S^2` wind continuity:** `verify_cube_edge_wind_continuity` measured a real **`0.828°` angular wind jump across `f0-f4(s=-1)`** in `L.map_wind(mp)` (caused by `MAP_EDGE_CELLS = 2.0` + `0.25 m/s` wind-byte quantization). `landform_fast.py:install_seamless_cube_edges` widens `MAP_EDGE_CELLS` (`2.0 → 6.0`) and enforces 3D unit-sphere tangent projection $\mathbf{W}_\parallel(\hat{\mathbf{n}}) = \mathbf{w} - (\mathbf{w}\cdot\hat{\mathbf{n}})\hat{\mathbf{n}}$. (For full elimination, `dunefield.py`'s `bandKm=6` and `Map.nearest` province lookup at `landform.py:627` must also transition to 3D smooth cross-face reads.)
2. **`C1` Hermite regional skirt:** Measured slope kink on `246 m` Tatooine edge step drops from `246.0` (linear) → **`1.474`** (discretization residual; analytic derivative = `0.0`).
3. **`curl_warped_drift_scale`:** Honest caveat — `curl_amp_m=9500.0` increased cross-wind FFT energy `0.754 → 1.109` (`1.47×`, over-folding `7 km` streaks). Tune down (`~2500–3500 m`) before production.
4. **Replacing broken `T5at` `404.750 m`-capped `h4` donor (`t_5/6_8/9`):** `mgr-land` proved legacy `h4` donors disagree by `270–290 m` and hit a `404.750 m` inverse-table cap (`0/147` lift gate). Fix cleanly by replacing the `h4` NE patch source with direct procedural `L1`/`L2` synthesis (or Houdini `heightfield_erode` OpenCL output from `houdini_opencl_erode.py`) stitched into native valid cells via `c1_hermite_skirt` — removing the `404.750 m` clamp and flat brown cap in one step.

## 3. Drop-In Deliverables & Integration

| Area | Files | Integration |
| --- | --- | --- |
| **Bake Accelerator** (`mgr-planet`) | `landform_fast.py`, `bake_v003_fast.py`, `region_ctx.npz`, `run_benchmark.py`, `benchmark-receipt.json` | Review & fold `region_ctx.npz` + AEQD cap reject + Morton/`L1_CACHE=36` + batched `fsync` into `planet-bake-safety` Sol A successor. Zero behavior change in `--mode exact-2d`. |
| **11-Ch PBR USD + 2 New 4K Sets** (`mgr-ground` / `mgr-world`) | `surfaces_pbr_v003.usda` (`377` prims, `Usd.Stage.Open` **PASS**, `0` missing files), `pbr_channel_audit.json`, `textures/saltcrust_4k/*` (`meanLinear=[0.459,0.392,0.305]`, `edge=0.82 mm`), `textures/desiccated_silt_4k/*` (`meanLinear=[0.459,0.373,0.274]`, `edge=0.58 mm`) | Sublayer `surfaces_pbr_v003.usda` and bind `/World/Looks/ground_v003_pbr`. Fixes planar UV stretching (triplanar X/Y/Z + strata), `desert_pavement` pink cast (`gain=[1.00,1.38,1.10]`), overlap blowout (`w_i/sum(w)`), host-gated linear `varnish`/`fresh`, and omitted `ledge`! |
| **Houdini 22 OpenCL Erosion** (`mgr-erosion`) | `houdini_opencl_erode.py`, `erode_dryrun/erode-plan.json` | Dry-run **PASS**. Replaces 4-cell `O(N²)` `hydraulic_step.vfl` toy proof with real `heightfield_erode::3.0` (OpenCL GPU) + `heightfield_slump` + apron discard. Run **only** via printed `take_place.py --host-guard ... --memory` command after express GO. |
| **Multi-Planet Spec** (`astra-orch` / `tat-planet`) | `planet-spec.schema.json`, `tatooine.planet.json`, `kryos.planet.json`, `validate_specs.py` | Both specs **PASS**. Decouples the 4 hardcoded Tatooine paths/anchors flagged in `planet-method.md:304-311`. |

Exact SHA-256 digests: see `checksums.json`.
