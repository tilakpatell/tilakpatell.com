# `agy-flight-v001` — Drop-In Unified Orbit-to-Foot-to-Orbit Package

Self-contained, tested Python package implementing `notes/world-flight-contact-v001.md` with zero edits to active manager worktrees and zero Houdini launches.

## Contents
- `planet_spec.py` — `PlanetSpec` (`tatooine`, `moon_class`, `kryos_ice`, or `from_json`), `CraftProfile`, `AvatarProfile`, exact EAC cube-sphere math (`cubeface.js`/`cube.py`), `float64` ECEF + `usd_world_to_ecef` / `chart_to_ecef`, Hamilton `wxyz` parallel transport, and `eval_soil_response` (`physics/materials.json` Bekker).
- `surface_oracle.py` — Unified `SurfaceOracle` (`HeroBvhRegistry` > `HoleBoxXZ` > `RegionalLandWindow` > `CubeSphereTileStore`), real readers for `planet/map/v002` (L0–L4), `planet/map/v003-sample` (SHA256-verified L6/L7 + cross-face `F0/F4` seam), `T6u` dual-split collar/t30, and `T35` Town ring (`W1/W2/tie` + explicit `east` `290.44 m²` `UNCOVERED` hole guard).
- `lambda_craft_profile.json` — Derived from `T10a`, `T11a`, `T11h`, `T11i`; adds physics-only nose skid `(0,-2.150444,+5.5)` (`verified_mesh: false`) and strut strokes absorbing `15.680 mm` pad asymmetry.
- `orbit_to_foot.py` — `OrbitToFootHarness` (`ORBIT -> divert_to -> DESCENT (drag+flare) -> LANDED (strut settle + CoM polygon + Stage07 telescoping ground-stop) -> WALKING (materials.json sinkage/dust/friction) -> REBOARD -> TAKEOFF`), `SurfaceEvent` F32 dedup keys.
- `test_orbit_to_foot.py` — Runs 7 real-data & multi-planet tests and writes SHA256-pinned `receipt.json`.

## Quick Run
```powershell
python -B C:\Users\tilak\tatooine-master\work\agy-flight-v001\test_orbit_to_foot.py
```

## Wiring Instructions
- **`mgr-world`**: Import `build_tatooine_oracle` + `OrbitToFootHarness` to drive desktop Tk preview and future `v003` release (`certify_tiles=True` only once Planet seals zero-spread L0–L7 tiles). Lock `surface_g_mps2` (`8.7` vs `9.81`).
- **`mgr-models`**: Verify `lambda_craft_profile.json` nose skid `(0,-2.150444,+5.5)` against `node0_0` hull, publish mass/CoM, and wire `Stage07` ground-stop retraction (`dL` up to `0.70 m`) / hinge clamp.
- **`mgr-life` / `mgr-fx`**: Bind avatar capsule walk (`0.35 m`) to `SurfaceOracle` and consume deduped `SurfaceEvent` (`dedup_key = (epoch_pin, actor_id, tick, kind)`).
