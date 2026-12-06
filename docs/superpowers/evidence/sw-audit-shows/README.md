# The shows’ worlds, audited (2026-12-06)

Corellia, Tython, Arvala-7, Trask, Corvus, Morak, Plazir-15 and Seatos (`src/components/galaxy/surface/sites/shows.js`): each run, looked at, walked and measured, and what was found put right in the site’s own data. Pull request #1695. Everything here was drawn in software GL (SwiftShader, headless Chromium 1243), so no frame time below means anything; calls, triangles, megabytes and errors mean the same anywhere.

## How it was done

- **Run**: `QUALITY=<low|mid|high> VIEW=640x360 BUDGET=1 BUDGET_REPORT=1 node scripts/galaxy-check.mjs surface <ids>` with `VITE_ASSET_BASE=https://assets.tilakpatell.com` on the dev server and `CHROME` set to the container’s Chromium. No page error on any world at any level. One console error on every world, the page’s and not these sites’: React’s “Cannot update a component while rendering a different component”, once at the landing (sent to the engine’s lane).
- **Look**: `scripts/surface-shot.mjs <world> <x,z,dist,deg,label>` at mid for the landing and every place from two sides and far (99 views before, 60 after), the key ones again at high; three landmarks from above with `scripts/glb-shot.mjs` and their walls read off the files’ own vertices for the solids.
- **Walk**: every quest taken from its giver with E and played a step at a time (teleported to each spot, E at each `use` and `talk`, each `collect` spot walked over, each `shoot` and `race` ended through `missionDo('skip')`), every ride mounted with E beside it, every place stood on, the ship’s prompt read at the end. 17 quests and 4 rides on 8 worlds: all taken, all finished.
- **Measure**: the budget rows of `src/lib/budgets.js`, and a per-mesh count of the scene (instances × triangles) where a world was over.

## What was found, and what was done

| world | found | done |
| --- | --- | --- |
| Trask | No sea: the ground outside the island stood 0.2 to 3 m over the water everywhere within 640 m. The harbour was 150 m inland, its catamarans lying on grass. The dock’s bay and the “inn” read as Tatooine’s (a tan adobe bay on a grey fishing moon). One quest, no second thing to do. “Talk to the The Mandalorian”. | `ground.base: -6` under a taller island; the harbour moved to the east shore on a flat 1.5 m over the water, a basin and a cut to the sea dug through it (`pits`), three catamarans afloat in it (`abs`, at the water’s level), the halls kept off the basin (`city.keep`). The bay replaced by a grey pad with the freighter over it. A second quest (the morning’s catch: gather it off the quay, carry it to the inn). The Mandalorian `named`. Water darker and less foamed. |
| Seatos | No sea either: the ground outside the island stood 4 to 7 m over the water. The “sea cliffs” were a stand of terracotta needles on a slope 130 m from the island’s edge. The temple was six monoliths and nothing else. | `ground.base: -9`, the island’s `core` 0.55 → 0.86 so it ends in a cliff; the cliffs’ place moved to the edge (the sea 15 m and more below, within 120 m); the needles grey; a ruin in the ring, the mechanism’s pieces moved clear of it. |
| Corvus | 2.41M triangles at mid against the 1.5M row. 39 of Calodan’s houses at 17,933 triangles each with no light copy, six of them placed one by one; 700 of the flora’s rocks. Orange logs and mossy green rocks on an ash world; terracotta pillars in the garden, which had nothing green in it. One quest. Calodan has a gate and no wall. | `calodanhouse.lod1.glb` made (`scripts/galaxy-surface-lod.mjs --over=10000`, 17,933 → 9,094 triangles, 0.66 MB) and `lod: true`; the six hand-placed houses left to the city’s instanced row; the `ash` biome at a quarter density; charred logs. The garden: a pool and 22 bushes in place of the pillars. A second quest (the cages at the gate). The wall is an ask (the hand-off). |
| Morak | The terminal could only be used from behind the mess: its spot was inside the bunker’s box, 6.7 m from the door with a 6 m reach. “The convoy road” had no road. One quest. | The spot moved to the door, Valin Hess beside it. The road paved into the ground from the jungle to the refinery’s gate (`paving`, a `road` colour), the juggernaut turned along it. A speeder bike and a second quest (ride ahead of the convoy). |
| Tython | The seeing stone walked through (`solid: false`). Terracotta pillars in grey ruins. The Razor Crest nose down. One quest and six things. | Six stones solid, the middle open (`solid: [...]`). Three mossy boulders for the pillars. The Crest levelled (`pitch`). A second quest from Fennec Shand (what the temple kept). |
| Arvala-7 | The Nikto compound walked through. Its eight guards spawned across an 18 m spread, some inside the houses. No ride (the hand-off’s line). The Razor Crest nose down. | Eleven boxes for its houses and walls, the yard and the gate open; the spawn kept to the yard. Kuiil’s landspeeder by his shed and a run for it across the flats to the Jawas. The Crest levelled. |
| Corellia | “Hulls on the ways” with no hull. Nothing to ride. | A transport’s hull under the gantry. A speeder bike at the landing (free roam’s speeder runs read it). |
| Plazir-15 | The droid docks were Tatooine’s tan bay. One quest. | A pale pad, lamps and cargo. The Captain’s airspeeder on the inner ring street and a race once round the outer one (8 gates on the ring the city paves, clear of every villa). |

In the engine’s files, by exception: `surface/placer.js`’s `solid` takes a list of solids in the thing’s own frame (four lines; `placer.listSolids.test.js`).

## The numbers

Calls / triangles of the landing’s frame, `galaxy-check.mjs` at 640 × 360. Before is `origin/main` at `41c1479b`, measured at mid; after is this branch. The budget rows: low 350 / 0.8M, mid 500 / 1.5M, high 700 / 3M.

| world | before, mid | after, low | after, mid | after, high |
| --- | --- | --- | --- | --- |
| Corellia | 229 / 652,177 | 199 / 575,806 | 229 / 652,177 | 109 / 930,540 |
| Tython | 137 / 558,466 | 93 / 297,236 | 135 / 556,145 | 197 / 1,459,275 |
| Arvala-7 | 81 / 334,151 | 85 / 311,410 * | 81 / 334,181 | 113 / 1,074,692 * |
| Trask | 130 / 499,556 | 107 / 387,833 | 142 / 550,947 | 128 / 995,607 * |
| Corvus | 212 / **2,410,184** | 222 / 693,968 | 244 / 1,140,562 | 325 / 2,523,726 |
| Morak | 179 / 1,007,801 | 106 / 481,407 * | 182 / 1,014,380 | 250 / 2,430,317 |
| Plazir-15 | 168 / 1,047,392 | 147 / 719,537 | 184 / 1,056,113 | 168 / 1,815,917 |
| Seatos | 94 / 535,646 | 68 / 383,152 | 95 / 539,246 | 127 / 1,228,801 |

Every row is under its level’s line. Corvus was the one over (mid, 2.41M of 1.5M); at high it measured 3.45M of 3M with the light copy alone, and 2.52M once the six hand-placed houses were the city’s and the rocks a quarter.

Models fetched (from the bucket, against 45 / 70 / 160 MB): between 14.7 and 31.6 MB at low, 16.4 and 34.8 at mid, 27 and 58.5 at high.

## What the checker could not count

The rows marked * are `surface-shot.mjs`’s count of the landing’s frame (1280 × 720), not `galaxy-check.mjs`’s: for Arvala-7 at low and high, Trask at high and Morak at low the checker’s counted frame came back all but empty (17 to 26 calls, 20 to 24,888 triangles) beside a screenshot of the whole world, three runs in three. It is the checker’s frame, not the world’s; not looked into here.

Not done, and in the hand-off’s “Left”: the asks for models no key here could make, the Crest’s file, the props still built from boxes, Trask’s water (the sea’s shader draws shallow water a bright teal whatever grey the site names), and anything on a GPU or at ultra.
