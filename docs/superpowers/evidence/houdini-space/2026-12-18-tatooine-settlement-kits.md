# Tatooine settlement kits and native ground, 18 December 2026

Run from the repository with Python and OpenUSD 26.11. Set `$master` to the existing Tatooine master checkout. Each recipe requires a fresh output directory and refuses any existing directory. Keep outputs on the same Windows volume as the master so USD references can use relative paths.

```powershell
python -B scripts/houdini/world/towns/settlement_kits.py --master $master --output "$master/landmarks/work/mgr-landmarks/settlements/v001"
python -B scripts/houdini/world/towns/settlement_seats.py --master $master --output "$master/landmarks/work/mgr-landmarks/settlements/v002"
```

The four v001 layers reference only the supplied `town/<name>/v001/<name>.usd` kit subtree. They preserve metres, local Y=0, native layout and materials. The footprint records preserve the inferred local offsets, with four oriented bottom-envelope corners per instance. Their stage audit opens W001 r001's regional substage and checks active geometry for each of the 35 v4 catalog places. A point-instancer count measures authored rows and can include nested prototype rows. The audit records source-only kits separately from active or stale world prims.

The four v002 layers preserve the v001 source and apply one chart XZ anchor and a height offset for each instance. They use Land's confirmed split A, southwest to northeast across native quad corners 0–2. They pair with Land's chart patch and corresponding parent holes. The layers stay detached from W001. The report verifies all chart XZ anchors, asset identifiers, 3,199 station rows, nine sample stations per instance and the footprint bounds of the Land request.

The v002 replay uses Land's published `land/work/mgr-land-outliers/v001` station table and patch report. The report pins its original geometry-input receipts under `landmarks/work/mgr-landmarks/settlements/verify-v001`.

| Town | Authored instances | Native cell | Largest centre residual | Largest sampled grade spread |
| --- | ---: | ---: | ---: | ---: |
| Anchorhead | 121 | 125 m | 0.004 mm | 1.439 m |
| Bestine | 2,959 | 125 m | 0.016 mm | 8.319 m |
| Wayfar | 95 | 125 m | 0.004 mm | 4.398 m |
| Freetown | 24 | 1,000 m | 0.001 mm | 0.058 m |

Centre residual measures reopened USD bottom against the selected triangle height at each origin. Fine-ground foot and door contact, global yaw, and close visual evidence remain unresolved. The native cells miss individual feet, doorway thresholds and the floor cut of Bestine's dock. Bestine's two diagonals differ by up to 4.956 m at instance origins.
