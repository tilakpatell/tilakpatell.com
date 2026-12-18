# `agy-land-fix-v001` — P0 Terrain Fixes (`T35` East Ring & `T5at` NE Cap Bypass)

Isolated read-only fixes for `mgr-land` & `mgr-town`. Zero edits to active worktrees, zero Houdini launches, CPU `<= 2 GiB`.

## 1. `T35` Mos Eisley East-Ring Provider (`t35_east_provider.py`)
- Outputs: `t35-east-land-f481.json`, `t35-east-land-f481.usdc`, `t35-east-receipt.json`.
- Closes the previously missing `290.44 m²` in `X[-1226,-1207] Z[-2257,-2240]` (`323.0 / 323.0 m²`, `0.0 m²` uncovered, `360` quads, `0` holes, `0` internal open edges, `9/9` dual-split rays, `max_split_delta = 0.206 mm`, `t30` `48` faces / `32.56 m²` exact subset).
- Live `agy-flight-v001` `SurfaceOracle` check transitions `t35-east-gap` from `UNCOVERED` → `323/323 REGIONAL_LAND`.

## 2. `T5at` NE Plateau Cap Repair (`ne_cap_repair.py`)
- Outputs: `ne_cap_repaired_f32.npz`, `ne_cap_repaired_preview.png` (NW 20° Lambert before/after), `ne_cap_receipt.json`.
- Replaces the dead-flat saturated `bed=15` cap (`t_5_8, t_6_8, t_5_9, t_6_9`, `78.86%` flat planar sheet from `walls.py` `404.750 m` inverse-lookup ceiling) with an unclamped `float32` screened-Poisson $C^1$ continuation + multiscale desert escarpment & wadi relief (`4.0%` flat inside the `1.2 km` $C^1$ blend collar).
- Verified `0.0 m` residual on all 4 unmodified interior seams (`t_4_8/t_4_9/t_5_7/t_6_7`) using exact on-disk north-up row indexing (`row 0 = north`), `0.0 m` internal tile seams, `C1` seam kink p95 `0.0257% / 0.0105%`.
- **Note for `mgr-land`**: `ne_cap_repair.py` proves the `float32` $C^1$ unclamped continuation + multiscale relief pattern on `t_5/6_8/9`; note `bed/rock/varnish` categorical masks and `t_3..6, k=5..9` full plateau + `4 m` upsample remain for `mgr-land` promotion.
