# The capital restore

The capital restore rebuilt 30 of the site’s capital ships and fighters in the game’s own colours: each file’s mesh as the site drew it (or the game’s own where it had one), its colour maps rebuilt from Star Wars Battlefront II (2017)’s source textures, its materials split by role (hull, trim, glass, drive). It was done by a desktop lane outside the repository (Stage 2, 2026-12-17 to 18): 63 files, 0 glTF validation errors. This page says which of them the site carries, which wait and why, and the code that keeps their paint. The credits are in `src/data/modelCredits.json` and `public/games/credits.json`; what landed when is in `docs/superpowers/landed/galaxy/`.

## The marker, and the passes that respect it

Every material of a restored file carries `extras.capitalRestore`, `{ ship, role, version: 'stage2-v1' }`, which three’s GLTFLoader puts in `material.userData.capitalRestore`. Four passes repaint a ship as it loads, and each leaves such a material as it came:

- `src/lib/three/capitalPaint.js` (`paintCapital`) returns before its repaint. A drive (`DRIVE`, or the MC80’s `M_MC80_Engine_Skirt_` materials) still gets `userData.hull`, so the drive bank mounts on it.
- `src/components/galaxy/hullPlates.js` (`wantsPlates`) answers false, whatever names the row lists: no [fleet plates](fleet-panels.md) over the game’s paint.
- `src/components/galaxy/models.js` (`finishShip`) skips its glow (3.2 on a glow, light or engine name; 2.2 on any emissive map) and its roughness clamp (0.35 to 0.75). The drives keep their own 8.5 to 10.5, the hull its own roughness.
- `src/components/universe/glbFleet.js` (`createFleet`), the universe map’s fleet, skips its own glow (3.2, 2.4) and roughness cap (0.7), which it runs on a kind with no `finish` hook: the universe’s Venator and CR90.

Checked by `src/lib/three/capitalPaint.test.js`, `src/components/galaxy/hullPlates.test.js`, `src/components/galaxy/models.test.js` (“a ship the capital restore baked”) and `src/components/universe/glbFleet.test.js`. A material without the marker is painted as before.

## What the site carries

From the game: the CR90 (the universe’s `cr90.glb`), the Nebulon-B (both galaxy cuts), the Arquitens’ four `gen3d/ship-lightcruiser*` cuts and the Lambda’s `galaxy/shuttle.glb` (the file its row names, drawn when `REMADE_ON` is off; on every level the galaxy draws its `gen3d` cuts, which wait, below). From the file the site served, repainted: the Executor, the Arquitens (`galaxy/lightcruiser.glb`), the Acclamator (its fleet cut, and its finest cut baked again from it by `scripts/ship-maps-bake.mjs`, which adds nothing to a cut with all its maps), the first Death Star (its five universe cuts), the second (both; since 2026-12-19 the site’s own, made in code: [the decision](../decisions/2026-12-19-the-second-death-star-is-made-in-code.md)), the hammerhead, the core ship, the Gozanti and the Naboo skiff (their four `gen3d` cuts each, the Meshy remakes repainted, so their credits stay Meshy’s), the B-wing and the hero A-wing. From the bucket’s best, cut down for the repository: the universe’s Venator.

| what | files | bytes before → after |
| --- | --- | --- |
| galaxy cuts (the fleet’s, the HQ Nebulon-B, the hero A-wing) | 13 | 32.9 MB → 41.8 MB |
| `gen3d` cuts of the remade kinds (every level: Arquitens, Gozanti, Naboo skiff) | 12 | 29.7 MB → 20.3 MB |
| universe cuts (Venator, CR90, Death Star) | 7 | 8.9 MB → 15.8 MB |

The bytes are the files as committed (`git cat-file -s` against the files, 2026-12-19); the arrival budgets in `src/components/galaxy/models.test.js` hold. The universe’s `cr90.glb` and `venator.glb` carry baked occlusion (`scripts/bake-ao.mjs`). The HQ Nebulon-B’s hull bin was baked again from its new cut (`scripts/bf2017-hulls.mjs`). The Lambda’s was baked again from the cut the galaxy draws, `gen3d/ship-shuttle.hq.glb` (main’s, unchanged): its row named `galaxy/shuttle.glb`, whose new shape it missed by 8.5 %. The committed hulls of the others fit their new cuts within 1 %.

## The Nebulon-B flies bow first

The Nebulon-B’s file comes bow to −z, its engine block to +z (sliced along its length on 2026-12-19: the tall forward section with its hanging keel at −z, the boxy engine block at +z). Both rows had `nose: 0`, so it flew engine first. Both rows (`MODELS.nebulon`, `HQ.nebulon`) now turn it half round, `nose: Math.PI`, and everything measured in the drawn frame turned with it:

- its parts, `src/lib/combat/shipPartsCorvettes.js` (sections, bridge, shield, engine, sensors, batteries; fore and aft named again) and their masses, `src/lib/combat/shipPartsMass.js` (`scripts/part-mass.mjs` on the restored file);
- its gun mounts, `src/components/galaxy/capitalKitMounts.js` and `scripts/capital-kit-mounts.mjs`’s plan, and the places of its kit, `scripts/capital/places.json`;
- its hulls: the HQ cut’s bin baked again turned; the fleet cut’s bin is published in the bucket, so its row in `src/data/galaxyHulls.json` has a `turn` that `hullOf(bin, { turn })` (`src/lib/combat/hulls.js`, tested) applies as it loads, until it is baked again and published.

The universe’s war (`src/components/universe/wars.js`) names points on the Nebulon-B that were not turned: another pull request is writing that file.

## What waits, and why

- **The GR-75’s and the Lambda’s `gen3d` cuts** (`gen3d/ship-transport*`, `gen3d/ship-shuttle*`): `scripts/ai-e2e/assets/gen3d.test.mjs` holds every `gen3d` cut to the triangle budget of the ask it implies, and the restored low cuts are over it (the GR-75’s 22,792 triangles against 21,000, the Lambda’s 18,332 against 18,331.95). They land cut again to those budgets; the slots keep main’s Meshy remakes until then.
- **The bucket’s five ultra cuts** (Venator, CR90, Lucrehulk, MC80, Providence): High and Ultra draw them from the bucket, and publishing to it is the owner’s.
- **Seven new files** (the Resurgent and its fleet cut, the MC85 and its fleet cut, the Jedi cruiser, the C-9979, a Lambda in flight): no kind draws them. A credit must be used by the code (`src/data/modelCredits.test.js`) and every model shipped credited (`scripts/ai-e2e/assets/credits.test.mjs`), so they land with the kinds that fly them.
- **The four TIEs** (fighter, interceptor, bomber, Advanced): restored at 2,048, and `src/lib/three/imperial.test.js` holds their colour maps at 4,096.
- **The Lucrehulk’s fleet cut**: the restore is the one-mesh remake, which would lose the 18 turning `CannonA` turrets `capitalFoes.js` splits from the old file.
- **The CR90’s fleet cut** (`galaxy/corvette.glb`): Mid’s first arrival is at 8.99 of its 9 MB, and the restored cut is 3.07 MB.
- **The Venator’s, MC80’s and Providence’s fleet cuts**: `scripts/bf2017-fleet.test.mjs` holds a space kit’s fleet cut under 2.5 MB and under its ultra cut in the bucket. The restored Venator is 2.63 MB and the MC80 2.78 MB; the restored Providence, 2.12 MB, outweighs the published ultra cut’s 1.03 MB, so it lands with its own restored ultra cut.
- **The Interdictor’s and the Munificent’s**: `models.test.js` holds the remade capitals to 900 KB; restored they are 2.88 and 2.90 MB.
- **The restore’s own finest Acclamator**: `scripts/ship-maps-bake.test.mjs` holds `acclamator.pbr.glb` to its fleet cut’s mesh, and the restore cut the two apart (61,954 vertices against 58,198 in the hull).
- **The far copies** under `public/models/galaxy/lod/` were not baked again, so a ship past `LOD_NEAR` keeps its old colours (`node scripts/galaxy-lod.mjs <kind>`).

## Beside it

- **Slave I.** The galaxy loads the bucket’s `galaxy/surface/slave1.glb`, the game’s static mesh at its 23.6 m. The universe’s `slave1.glb` is loaded by nothing; it is the same mesh at 30 m.
- **WebP declared.** Six files used WebP pictures without declaring `EXT_texture_webp` (the galaxy’s ARC-170 and N-1, the universe’s Slave I, the surface’s battle droid, Vader and Yoda). Each now names it, required, as the extension’s source. `scripts/fixed-aaa-models/optimize-glb.mjs` keeps the omission it is given, so a file is checked after it.
- **The sabers’ plasma.** Vader’s and Ahsoka’s `PlasmaAura` materials (the surface’s `vader.glb` and `ahsokafig.glb`) lost `KHR_materials_transmission`: a transmissive material makes three draw the opaque scene a second time each frame. The blade glows by its emissive, as before.

## Checks

```
npx vitest run src/lib/three/capitalPaint.test.js src/components/galaxy/hullPlates.test.js src/components/galaxy/models.test.js src/components/universe/glbFleet.test.js scripts/ship-maps-bake.test.mjs scripts/bf2017-fleet.test.mjs src/lib/combat/hulls.test.js scripts/lib/bf2017-hulls.test.mjs scripts/skin-audit.test.mjs src/lib/three/imperial.test.js src/data/modelCredits.test.js
npx vitest run --config vitest.ai.config.js scripts/ai-e2e/assets/credits.test.mjs scripts/ai-e2e/assets/gen3d.test.mjs
```
