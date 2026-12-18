# W001 townsfolk eye overlay

This recipe adds original iris and sclera shading to the two direct townsfolk A/C props. Each supplied head has two closed eyeballs and degenerate eye UVs. A dedicated indexed `w001EyeUV` leaves the existing mesh and `st` intact. Both shader contexts read the dedicated primvar and their own actor’s 1024 × 1024 sRGB map. The albedo has a 3.2 mm daylight pupil, 11.4 mm iris and limbal color. The shader supplies the reflection.

## Inputs and replay

The Windows replay used CPython 3.12.10, `usd-core` 26.11, NumPy 2.5.5 and Pillow 13.0.0. The build and check use the pinned `models/person_townsfolk_{a,c}/v001/person_townsfolk_{a,c}.usd` files in the master. `source_geometry.py` includes B for the optional topology comparison. The checker uses anonymous layers with standalone source references.

The replay used these exact guard files. Paths are relative to the roots named in the table. Verify copies against the same hashes for detached replay.

| File | Root | SHA-256 |
| --- | --- | --- |
| `.a5-local/supervise.py` | Assets lane worktree | `bcdd9f30c2d6c26bcdd70bf4eb99ba83ec6d8a2dd23408e78743d124f68001ee` |
| `renders/2026-12-18-life-W001/review-v001/jobcap.py` | Tatooine master | `ddf2aad15d51aac7fa0d3681374acbd21eb12a55523c093c19474b9818350b41` |

The recorded run charged a 99 GiB aggregate reservation, enforced a 512 MiB hard tree cap including descendants, capped the supervisor at 128 MiB and used one worker thread. The guard checks 30 GiB physical and 12 GiB commit floors after reservations and the cap before launch and during the run. Obtain current World and lane clearance before replay and use the current aggregate reservation.

```powershell
$master = 'C:/Users/tilak/tatooine-master'
$guard = '.a5-local/supervise.py'
$helper = Join-Path $master 'renders/2026-12-18-life-W001/review-v001/jobcap.py'
$limits = @('--win32-helper', $helper, '--cap-gib', '0.5', '--supervisor-mib', '128', '--reserve-gib', '99', '--timeout', '25')
python -I -B $guard @limits scripts/desktop/w001-eyes/check.py --master $master --version eyes-v002
```

Use `build.py` with the same arguments and a fresh `eyes-vNNN` version to build a separate bundle. The scope check compares the entire overlay to the canonical layer regenerated from the source pins in memory before composition. It checks both UV connections and PNG consistency against the bundled proof, compares the original UV assignment against the source and verifies that center-gaze rays reach the four eyewalls. It also exercises rejection of an anonymous sublayer, a host reference and an extra shader input.

## External `eyes-v002` acceptance pins

Run `Get-FileHash -Algorithm SHA256` on each file under the master's `renders/2026-12-18-assets-W001/eyes-v002` and compare to this table before running the checker. These hashes identify the exact candidate independently of the bundled proof.

| File | SHA-256 |
| --- | --- |
| `eye-materials.usda` | `54a31137a16560da2ab7618285f5b80855f115743b0461b224024ee5633d56ff` |
| `eye-a-srgb.png` | `5641f40a0927bbb14e880db642ed55d04471a836cbfccc51b046c10ac291b7bd` |
| `eye-c-srgb.png` | `37d2a054ebdc4090d6f0678a96a837f3d3c36b43f4b93e63eff73b13660d64b2` |
| `proof.json` | `d327e81208ea6fc422c86b46a70e553fa9d0c9b7f1791dfd97f9aad339ede26b` |

Keep all four files together. The builder writes `proof.json` last with dependency hashes, geometry and pixel samples. World verifies the two pinned direct actors on its admitted F481 wrapper and compares the actual crop.
