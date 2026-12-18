# Tatooine farm and palace local geometry

18 Dec 2026. T2 local USD readback for the W001 land and landmarks lanes.

Run from the desktop worktree with Python 3.12, NumPy and OpenUSD 26.11. Choose a fresh output folder on the same volume as the master. The builder rewrites its named products in the supplied folder. The measured assets live under `landmarks/work/mgr-landmarks/farm-palace/v001` in the master.

```powershell
$master = 'C:/Users/tilak/tatooine-master'
$out = "$master/landmarks/work/mgr-landmarks/farm-palace/replay-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
python -B scripts/houdini/world/landmarks/farm_palace_build.py --master $master --out $out
python -B scripts/houdini/world/landmarks/farm_palace_verify.py --out $out
```

- `lars.usda` and `lars-geometry.usdc` compose at `/World/Landmarks/LarsHomestead`. Retain both layers with their relative paths. The courtyard and dome reference the existing scans. Cut portals preserve the source UVs and normals. The new geometry supplies the stair, landings, vaults, porch opening and dining room.
- `terrain-contract.json` gives the shared chart pivot XYZ (−17341.6, 123.453461, 47334.1) m, zero root yaw, and the inferred courtyard and dome offsets. The local rim datum is Y0, dining and stair landing Y−5.70, porch deck Y+0.045 and dome yaw +100°. Connecting the porch deck to the measured provisional grade takes a rise of 0.582415 m. Mgr-land owns this grade tie.
- Cut a continuous stair clearance volume over radius 6.35–19.64 m, with transverse bounds −0.52 to +1.22 m. Keep the authored treads and interior clear through the terrain. The contract gives the full stair and dining polygons and the floor and ceiling values.
- `verification.json` measures the composed meshes. A 0.80 m sweep found 1.965 m stair headroom and 2.165 m dining headroom, with zero unsupported or blocked samples. The stair drops 5.745 m over 35 risers of 0.16414 m, with 0.28 m treads. The two 0.80 m courtyard strips join at the courtyard centre. Their largest adjacent floor changes over a 0.06 m sample interval were 0.021 m and 0.083 m. World terrain, bent seating and the exterior porch grade require assembled verification.
- `palace.usda` is a separate exterior candidate at `/World/Landmarks/JabbaPalace`. It retains eight source instancers and adds local footings and a gate apron. Keep, high tower and lookout foot reads all embed 35 mm. The original cap supports the low tower. The approach sweep reaches the closed gate and joins the land lane's grade at local XYZ (3.906, 2.490, 14.550) m. W001 r001 uses `/World/Placed/PalaceExteriorV4`. Use its single staged exterior in the world stack.
- `palace-interior.usda` is a separate source fixture for an interior shot. Palace traversal beyond the gate needs its own opening, grade and passage survey. The Lars dressing and furnished room details are separate work.
