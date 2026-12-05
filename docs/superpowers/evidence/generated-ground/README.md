# Generated planets, ground worth landing on

Lane W1 of [the six](../../specs/2026-12-05-worlds-space-sky-free-roam-design.md), 2026-12-05. What changed is in `HANDOFF-universe.md` (“Generated planets, ground worth landing on”); this page is the numbers and the pictures behind it. Every picture and frame time is headless software GL’s, on a machine shared with five other lanes: the counts are exact, the frame times are relative and noisy.

## The pictures

Left is `main` at `70aeb7cf`, right is this lane, the same planet, the same pose (the flight’s own start over the planet’s first place, the ship put 900 m or 120 m over the ground drawn, or the crew’s lead set down and walked six seconds). A planet’s places stand on gentle dry land found on its own ground, so with the land made again a place is somewhere else and the two sides are not the same hill.

| kind | picture |
| --- | --- |
| ridges, Queiyuqui, from 120 m | ![](ridges-low.jpg) |
| mesas, Quame, from 900 m | ![](mesas-high.jpg) |
| continents, Xieequu, on foot | ![](continents-foot.jpg) |
| dunes, Woyou, from 120 m | ![](dunes-low.jpg) |
| plateaus, Layooein, from 900 m | ![](plateaus-high.jpg) |
| craters, Neyouweem, from 900 m | ![](craters-high.jpg) |
| archipelago, Dukvok, from 900 m | ![](archipelago-high.jpg) |
| canyons, Ooaxieelnyo, from 900 m | ![](canyons-high.jpg) |
| a forest’s range, Xiunloin, from 900 m | ![](forest-ridges-high.jpg) |
| the same, on foot | ![](forest-ridges-foot.jpg) |

The contact sheet (`node scripts/planet-contact-sheet.mjs`, 24 planets, each from orbit, its map, its sky and 3 km of its ground): [before](sheet-before.jpg), [after](sheet-after.jpg). The ground tile is painted with the ground’s own paint since this lane (the biomes’ tint and the land’s marks, as a leaf with a vertex every 8 m carries them); before, it was the height’s colour alone.

## What was judged, and what was changed for it

- **Before.** At 3 km most kinds were one noise with peaks: craters, plateaus and continents showed nothing at the feet, dunes were lumps with no wind, a range had no valley, and every kind wore 60 m of the same rolling hills over its own shape. From orbit a ridged world was speckled with rock, a texel a time.
- **First try, and what it showed.** Valleys cut at three scales along closed contours read as brain coral at 5 km: the second and third scales became notches in a ridged body and only the through valleys kept the cut. Marks painted at full strength on every sampler speckled the orbit maps worse than before and would have blotched the far leaves: `markFade` came from that. Rock at a slope of 40° (`rockAt` 0.24 to 0.36) blacked out a forest’s range: it is 45° to 55° now (0.3 to 0.42; it was 0.42 to 0.6, which a range’s flank seldom reached). A forest’s `range` biome leaned 0.9 toward the palette’s rock (`BIOME_TINT`, so the two commonest biomes of a forest world read apart): with rock crests marked over it a whole range was scorched earth, on foot and from 900 m (Xiunloin, the coordinator’s catch). It leans 0.3 toward the palette’s high now, the open ground above the trees, and is rock where the marks put it; “shows the biomes apart” holds unchanged, the redwoods leaning to the deep. The ice, desert and rock families’ tints did not move.

## Draw calls and triangles

At the flight’s start, 900 m up, mid tier, 1280 × 720, everything in and settled, counted from the scene (`renderer.info` for the calls and the triangles drawn; the rest summed over the scene’s visible meshes, whether in the frustum or not):

| planet | calls | triangles drawn | the ground’s leaves, triangles | fauna in the scene | kit clutter in the scene |
| --- | --- | --- | --- | --- | --- |
| ridges `e:-16,16:1:1` | 71 → 68 | 364k → 389k | 157 leaves, 362k → 157 leaves, 362k | 69k → 101k | 2k → 4k |
| mesas `e:8,-30:4:4` | 73 → 76 | 253k → 371k | 160 leaves, 369k → 160 leaves, 369k | 0k → 119k | 12k → 13k |
| continents `e:-13,-19:0:1` | 75 → 77 | 375k → 371k | 157 leaves, 362k → 157 leaves, 362k | 9k → 9k | 120k → 95k |
| dunes `e:5,-23:3:0` | 79 → 76 | 397k → 369k | 157 leaves, 362k → 160 leaves, 369k | 127k → 106k | 22k → 24k |
| plateaus `e:13,-6:3:3` | 65 → 64 | 344k → 341k | 160 leaves, 369k → 160 leaves, 369k | 5k → 5k | 74k → 72k |
| craters `e:22,-13:7:0` | 67 → 67 | 277k → 277k | 160 leaves, 369k → 160 leaves, 369k | 31k → 31k | 6k → 6k |
| archipelago `e:9,3:6:0` | 74 → 76 | 268k → 272k | 160 leaves, 369k → 160 leaves, 369k | 3k → 3k | 26k → 26k |
| canyons `e:-29,30:3:1` | 63 → 63 | 291k → 293k | 160 leaves, 369k → 160 leaves, 369k | 4k → 4k | 10k → 15k |

The ground’s own mesh is the same by construction: the same quadtree, the same 33² grid a leaf, 2,304 triangles each. What differs is what stands at the spot the flight starts over, since the planet’s first place is somewhere else on the new land: a herd in frame (the life’s models, `lifeScene.js`, are most of the difference at mesas and ridges) and a few more or fewer boulders. Three poses more, from the shots’ own run (calls / triangles, before → after), with the frame times:

| planet | high: calls / tris (before → after) | low | flying 300 m/s | on foot | fly frame p50 / worst ms | foot frame p50 / worst ms |
| --- | --- | --- | --- | --- | --- | --- |
| ridges `e:-16,16:1:1` | 68 / 356k → 70 / 394k | 83 / 390k → 92 / 444k | 76 / 362k → 69 / 351k | 111 / 404k → 105 / 387k | 17 / 167 → 17 / 167 | 17 / 150 → 133 / 167 |
| mesas `e:8,-30:4:4` | 74 / 255k → 76 / 371k | 95 / 301k → 92 / 430k | 76 / 260k → 82 / 397k | 103 / 312k → 110 / 424k | 17 / 200 → 17 / 250 | 100 / 134 → 100 / 167 |
| continents `e:-13,-19:0:1` | 75 / 375k → 77 / 373k | 86 / 411k → 84 / 390k | 76 / 373k → 76 / 364k | 105 / 426k → 106 / 402k | 33 / 250 → 17 / 200 | 33 / 133 → 117 / 167 |
| dunes `e:5,-23:3:0` | 76 / 369k → 76 / 369k | 92 / 429k → 94 / 431k | 82 / 408k → 81 / 412k | 106 / 450k → 104 / 470k | 17 / 217 → 17 / 233 | 83 / 100 → 17 / 117 |
| plateaus `e:13,-6:3:3` | 67 / 350k → 67 / 351k | 78 / 373k → 88 / 402k | 74 / 382k → 74 / 379k | 108 / 395k → 102 / 374k | 17 / 200 → 17 / 233 | 100 / 150 → 117 / 150 |
| craters `e:22,-13:7:0` | 67 / 277k → 68 / 280k | 88 / 325k → 80 / 306k | 73 / 283k → 73 / 283k | 100 / 302k → 100 / 304k | 17 / 200 → 17 / 183 | 83 / 100 → 83 / 133 |
| archipelago `e:9,3:6:0` | 74 / 268k → 76 / 272k | 94 / 315k → 94 / 315k | 80 / 283k → 81 / 284k | 96 / 307k → 108 / 308k | 17 / 200 → 17 / 200 | 100 / 117 → 100 / 133 |
| canyons `e:-29,30:3:1` | 63 / 291k → 63 / 293k | 88 / 347k → 78 / 329k | 67 / 302k → 67 / 305k | 93 / 324k → 96 / 329k | 17 / 200 → 17 / 233 | 83 / 100 → 83 / 117 |
| forest ridges `e:-7,-23:6:1` | 78 / 317k → 70 / 297k | 97 / 366k → 88 / 342k | 86 / 328k → 83 / 319k | 110 / 355k → 109 / 349k | 17 / 167 → 17 / 167 | 17 / 100 → 67 / 100 |

The frame column is software GL’s: 17 ms is one vsync slot and 133 ms is eight, and a pose lands in either from run to run. The worst frame while flying 300 m/s for 12 s is 167 to 250 ms on both sides, the leaves’ uploads, unchanged in number (two a frame at mid).

## The worker’s cost

Node, the eight planets above, 42 leaves each at every depth (`makeLeaf`, 33²), and an orbit map’s bake at 256 × 128:

| | a leaf | an orbit map |
| --- | --- | --- |
| before | 3.36 ms | 464 ms |
| after | 4.17 ms | 468 ms |

A leaf costs a quarter more in its worker: a range is twelve octaves where it was five, and each vertex’s paint is worked out with its height. Nothing of it is on the frame. The orbit map costs the same: it reads its slope from the same five heights, a texel apart.

## How it was checked

- `npm run lint`, `npm test` (2,266 files, 24,345 tests), `npm run build`, `node scripts/health.mjs --check --skip build` (within budget), `node scripts/flight-island.mjs --check` (207 files, 51 rows, 72 references).
- `planetSpec.test.js`’s `ROSTER_LOCK` holds the fifty byte for byte; `orbitMap.test.js` holds each texel to the flight’s ground there (at the texel’s grain); `leafMesh.test.js` holds each vertex’s four bytes to the field’s paint at the leaf’s step.
- In a browser: nine generated planets flown and walked (`/fly/e:…` at mid), one a character and a second forest, with no page error on any.

## Not checked

A real graphics chip, the low and high tiers in a browser (the code paths are the same: the tier changes the grid and the clutter’s density, not the field), and a phone’s width (nothing of the HUD moved).
