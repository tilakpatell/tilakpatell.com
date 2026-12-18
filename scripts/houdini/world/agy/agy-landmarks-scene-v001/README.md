# `work/agy-landmarks-scene-v001/`

Read-only diagnostic & drop-in override package produced by `agy-orch` (`Neon Orbit-to-Surface Flight & Contact Architect`) with zero edits to active manager worktrees, zero Houdini launches, and zero GPU usage (`< 1 GiB` CPU).

## Deliverables

| File | Purpose | Owner Handoff |
| --- | --- | --- |
| `audit_and_ground_landmarks.py` | Samples 1 m `land/region/v002/places/*/height.npy` (north-up verified on Lars pit `2.437 m`) + 125.41 m `planet/map/v002/near` vs legacy `stage/full/v004/context.usda` & v4 seats. | `mgr-scene`, `mgr-landmarks`, `mgr-land` |
| `landmark_grounding_patch.json` | Exact measured ground Y vs asset Y vs camera eye/aim Y for Lars Homestead, Jabba's Palace (legacy + v4 + low tower), Mos Espa / Anakin's home, Anchorhead, and Tosche Station. | `mgr-scene`, `mgr-landmarks`, `mgr-land` |
| `grounding_overrides.usda` | Drop-in OpenUSD override layer lifting legacy `/World/Cameras/homestead` (`2.656 -> 9.575 m`, ground `7.824 m`), seating `/World/Scale/homestead`, suppressing stale legacy duplicates, applying Jabba low-tower `+4.556 m` lift once, and adding above-ground v4 cameras. | `mgr-scene`, `mgr-world` |
| `audit_kenobi_jundland.py` | Searches `±8 km` (and `±16/±24 km` context) around `131 km` at `306°` from Lars in `planet/map/v002/near/{height,masks}.npy` (125.41 m native, mmap read-only). | `mgr-landmarks`, `mgr-land` |
| `kenobi_jundland_audit.json` | Full metrics for `131 km` nominal (`rock=0, sand=1`), `136 km` v4 (`rock=0, sand=1`), `±8 km` disk (`rock>=0.5 = 0.551%`), and pinpointed 100%-rock mesa bench `7.77 km` east (`33.9238996° N, 6.4771271° E`, `125.148 km` from Lars, `h=+65.92 m`, `relief=107.83 m`, `slope=4.14%`, `125.4 m` to sand edge). | `mgr-landmarks`, `mgr-land` |
| `f481_fixes.usda` | Drop-in OpenUSD override fixing F481 (`#13`) white sky (`/World/Sky` rigid `rotateY=165°` cross-light → `RGB8 [124,149,190]`) and `prop_01_person_townsfolk_a` corrupted black/metallic robe material. | `mgr-scene`, `mgr-assets`, `mgr-world` |
| `f481_shader_sky_fixes.md` | Full root-cause proof for F481 sky irradiance (`0.5%` match to `dome.exr`, camera `19.46°` from Tatoo I Mie aureole) & `BasicRobe_01` texture/ORM/colorspace/winding defects, plus permanent `v002` source-asset repair checklist. | `mgr-scene`, `mgr-assets` |
| `receipt.json` | SHA-256 pins, byte counts, and OpenUSD composition verification results. | All |

## Replay (CPU-only, single-threaded)

```powershell
$env:OPENBLAS_NUM_THREADS='1'; $env:OMP_NUM_THREADS='1'; $env:MKL_NUM_THREADS='1'; $env:PXR_WORK_THREAD_LIMIT='1'
python -I C:\Users\tilak\tatooine-master\work\agy-landmarks-scene-v001\audit_and_ground_landmarks.py
python -I C:\Users\tilak\tatooine-master\work\agy-landmarks-scene-v001\audit_kenobi_jundland.py
```

> Do NOT apply sphere bend twice: `grounding_overrides.usda` uses flat chart metres (`+X east, +Y radial up, +Z south`). Compose `f481_fixes.usda` ABOVE `renders/2026-12-18-world-W001/diagnostic-terrain-v002/f481.usda`.
