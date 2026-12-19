# Blender TIE Launch Cradle & TIE Advanced Cockpit GLBs (Wave 4 Kit)

Added two Cycles-verified, `skin-audit` clean Blender 5.2.2 LTS GLBs under `public/models/imperial/interior/` for the Wave 4 ventral bay launch & inside-TIE-cockpit spawn work (`#3001` `7865382743`, `7865496262`). Neither GLB is mounted yet; no existing runtime or ship file changes.

- **`tie-launch-cradle.glb`** (`491,684 B`, `0.469 MB`, `5,632 tris`, `21/21` embedded WebP, `0` PNGs, binary metalness `0.0`/`0.90`, `skin-audit` `[]`):
  - GlTF Y-up local frame: mounting flange flush at `y = 0.0` (`FIXTURES.launchRack.yBot = -46.0 m`, `x = 0, z = -172`), extending down to `y = -5.487 m`.
  - Nodes & pivots: `CradleMast` (`3,936 tris`), `JawPort` (`668 tris`, hinge `[-0.680, -4.150, 0.000]`, Z-rotate outward), `JawStbd` (`668 tris`, hinge `[+0.680, -4.150, 0.000]`, Z-rotate outward), `LockBeacon` (`360 tris`, material `LockBeaconEmissive`).
- **`tie-advanced-cockpit.glb`** (`594,576 B`, `0.567 MB`, `11,638 tris`, `18/18` embedded WebP, `0` PNGs, binary metalness `0.0`/`0.90`, `skin-audit` `[]`):
  - Origin `[0, 0, 0]`, pilot eye `[0, 0.08, 0.25]` looking `-Z` through unobstructed octagonal viewport spokes.
  - Nodes & pivots: `CockpitShell` (`10,416 tris`), `YokeLeft` (`460 tris`, pivot `[-0.220, -0.240, -0.340]`), `YokeRight` (`460 tris`, pivot `[+0.220, -0.240, -0.340]`), `TargetScreen` (`2 tris`, planar `[0,1]` UVs, material `TargetScreenMat`), `TargetScreenBezel` (`300 tris`).
