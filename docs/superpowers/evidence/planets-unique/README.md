# No two generated planets alike

Lane P1, 2026-12-05 ([the design](../../specs/2026-12-05-planets-unique-design.md)). What changed is in `HANDOFF-universe.md` and [the record](../../landed/universe.md) (“No two generated planets alike”); this page is the pictures and the numbers. Every picture and frame time is headless software GL’s, on a shared machine: the counts are exact, the frame times relative.

## The pictures

| | before (`main` at `1202ca53`) | after |
| --- | --- | --- |
| On the ground: 24 planets, each its globe (the baked orbit map), its map, its sky and 3 km of its ground, painted as a leaf with a vertex every 8 m wears it | [ground-before.jpg](ground-before.jpg) | [ground-after.jpg](ground-after.jpg) |
| From space: the same 24 on the galaxy’s body shader, then four whole systems, each planet beside its moons | [space-before.jpg](space-before.jpg) | [space-after.jpg](space-after.jpg) |

Made by `node scripts/planet-contact-sheet.mjs --count 24` and `node scripts/planet-look-sheet.mjs` (seed 1, the same draw, so the sheets line up), each with `--out lab/planets/<before|after>`.

What to look for: before, ten of the 24 ground squares were one colour edge to edge, the ice worlds were all near-white balls from space, and the rock worlds were featureless balls in brown, mauve or olive that looked like their own moons. After, the ground breaks into patches of several colours within 3 km. Ice worlds are mint, periwinkle, lilac or sky. Rock worlds and moons carry seas of their own colour. Two worlds of a kind differ in shape: an ice world can be canyons or dunes, and a rock world plateaus or canyons, not only craters.

## Draw calls and triangles

Measured with `scripts/flight-sky-shot.mjs` on five planets, view `over` (the ship 260 m over the flight’s start, looking down), at 1280 × 720. The start is over the planet’s first place, which the new land moves, so before and after are not the same hill:

| planet | mid: calls / triangles, before → after | high: before → after |
| --- | --- | --- |
| forest `e:-7,-23:6:1` | 44 / 247k → 50 / 330k | 50 / 424k → 53 / 517k |
| forest `e:-13,-19:0:1` | 45 / 293k → 59 / 268k | 48 / 451k → 59 / 500k |
| desert `e:5,-23:3:0` | 47 / 361k → 45 / 279k | 49 / 532k → 46 / 447k |
| ocean `e:9,3:6:0` | 47 / 232k → 49 / 237k | 51 / 432k → 51 / 426k |
| rock `e:22,-13:7:0` | 45 / 242k → 45 / 256k | 44 / 393k → 44 / 416k |

The forests' mid figures are from the final code. Their high figures were taken after the twisted trees left but while the cover was still a bush, so they hold one or two draws more than the final code would. The other rows are from the first after-run: no cover and no forest trees stand there, so nothing that changed since moves them.

What is this lane's own, the same branch with and without the ground cover, at the same pose (mid, the scene’s visible meshes summed): `e:-13,-19:0:1` 57 → 59 calls, 262k → 268k triangles; `e:-7,-23:6:1` 49 → 50 calls, 325k → 330k. **Ground cover costs 1 or 2 draw calls and 5k to 7k triangles on a vegetated world**, the measured small rise this lane asks for. It is `plant.glb`’s plants only, one material each: the first try used `bush.glb`’s bushes too, which wear three or four materials, and twisted trees, which cost half again a giant pine’s triangles at the middle distance. Both were taken out after the first run (forest `e:-7,-23:6:1` at mid was 379k triangles with a twisted tree). The rest of the difference is the pose and the tree:

- **The pose and the life.** The start moved with the land, and with it the leaves and life in frame. The desert lost 82k triangles this way, and the rock world gained 14k.
- **The tree.** The trees were measured in the scene by their names. `e:-13,-19:0:1` stands at a savannah where its groves are sparse: tree triangles went from 70k to 10k. `e:-7,-23:6:1` stands in woods and drew a common tree in place of a giant pine: 37k to 100k. That is more trees within the full model’s band, not a dearer tree. A common tree is 6,265 triangles whole and 1,853 at the middle distance, a giant pine 6,794 and 1,871. `landmarkTables.test.js` holds every tree in the pool to at most 1.15 times a giant pine’s middle-distance triangles.

**Texture memory.** A vegetated world loads `plant.glb`’s one leaf map (512 × 512, about 1.3 MB with its mips) for its cover. Its tree is one model’s maps, as before: every family in the pool wears a 1,024 bark map and a 512 leaf map, as the giant pine did. From space nothing new is loaded or drawn. A rock world keeps the moon shader’s sphere (6k triangles), and the looks use only the shader families and flags they had.

## The wonders on the new ground

The flying lane's wonders (#1639, `lib/land/flight/wonders.js`, `expanse/flight/wonderScene.js`) stand on the ground's own height under their middle, so they follow this lane's land wherever it goes. Their tests (`wonders.test.js`, `wonderScene.test.js`) and `module.test.js` pass on it. Seen from the air on three planets (a forest, a dune sea and a mesa country, mid tier), nothing stands in the sea and nothing hangs over the ground.

What a middle can't say is the ground under a wide wonder's edge. Measured on twelve generated planets, every standing wonder in the 7 × 7 cells round the flight's start: the ground eight ways round at 0.4 of its size, below its base (its foot sunk 4 % of its size):

| | standing wonders | edge more than 2 % of its size under its base | mean gap, of its size | worst |
| --- | --- | --- | --- | --- |
| `main` | 1,226 | 405 (33 %) | 5.9 % | 155 % (on a cliff's lip) |
| this lane | 1,171 | 430 (37 %) | 7.6 % | 227 % |

The gap is the wonders' placement's, on either land; this lane's narrower shapes (`character.scale` under 1) make it a little more common. The flying lane's to mend: a base at the lowest of the footprint, or no wonder where its footprint falls more than a share of its size.

## The worker’s cost

The ground’s climate reads one more noise a vertex on a generated planet, the patchwork (`sphereField.js`, three octaves). A leaf’s clutter reads the biome under each tree and cover placement only where its row has a `where`.

## How it was checked

- `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`, `node scripts/docs-check.mjs`, `node scripts/flight-island.mjs --check`.
- `planetSpec.test.js`’s `ROSTER_LOCK` holds the fifty byte for byte, and their ground hash is version 2’s. `TERRAIN_VERSION` is 4 for the generated planets’ new ground.
- `biomeSets.test.js` holds every biome 16 bytes clear of its world’s ground on 40 generated planets. `biomeTint.test.js` holds the two biomes a forest shows most apart.

## Not checked

A real graphics chip, a phone's tier, and walking among the trees and cover at length: two forests were flown at mid and high, and the cover was seen from 260 m.
