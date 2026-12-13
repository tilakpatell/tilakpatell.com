# The budgets lane: the pack worlds inside their low and mid rows

Lane “bytes and draws on low and mid” of the Star Wars surfaces’ audit, 2026-12-06. Text and numbers only; every number here was measured in the cloud container in software GL (SwiftShader), so the frame times mean nothing and the counts (draw calls, triangles, megabytes) mean what they would anywhere. `VIEW=640x360` throughout. Below high the surface always draws its `small` amounts (`surface/scene.js`: any tier but high, or a page under 600 px on its short side), so the low and mid counts are the same at any page size; at high a 640×360 page is `small` too, a phone’s counts, as CI’s Worlds jobs’ are.

## How it was measured

```
VITE_ASSET_BASE=https://assets.tilakpatell.com npx vite --port 5188 --host 127.0.0.1
BUDGET=1 BUDGET_REPORT=1 QUALITY=<low|mid> VIEW=640x360 JSON=1 PHASE_WAIT=1500000 node scripts/galaxy-check.mjs surface <world>
```

With that asset base the ten 2017 level packs load from the public bucket. Two ways of counting are kept apart:

- **the script’s own** (as above): the frame counted once the level’s first round of cells is in. This is what a baseline is.
- **settled**: the same, with the count held back until the level’s draws, maps and bytes have stopped changing for a minute (a local patch of the script, not committed). Its megabytes include the level’s whole visit, so they read higher than the script’s own; compare settled with settled only.

`DIAG=1` gives one frame’s draws by the scene’s top groups: `life` (the world’s people and creatures, `surface/actors.js`), `ground` (the ground war’s soldiers, `surface/ground/groundFigures.js`), `level` (the pack), `things` (the site’s placed models).

## Defect 1: the low tier downloads the game’s full bodies

Not reproduced on main. Utapau at `QUALITY=low` passes, 25.5 MB of 45, fetching `obiwan.lod1.glb` 4.30 MB and `luke.lod1.glb` 3.59 MB and neither full body; low and mid give a hero its `.lod1` alone (`lib/three/walrus.js`’s `cutsToLoad`). High fetches both, the light cut first and the full one swapped on as it lands (Obi-Wan 4.3 + 15.4 MB, Luke 3.6 + 13.2).

The reported 54.2 MB was reproduced another way: a `git worktree` whose `node_modules` is a symbolic link to another checkout’s. Its dev server answers 403 for the decoder files under the link’s real path, every light cut then fails to parse, `universe/footFigures.js`’s `gameFigure` falls back to the plain cut (downloaded, and failing the same way), and the figure is skipped (`[surface] obiwan skipped: … no model`). Utapau at low there: 54 MB, the heroes missing from the picture and the counts. A second worktree wants real files: `cp -al <checkout>/node_modules <worktree>/node_modules` (hard links, seconds), never `ln -s`.

## Defect 2: the pack worlds at low and mid

### What it cost, by scene group

Main at low, settled, `DIAG=1` (calls, and the frame’s triangles in thousands):

| world | all | `life` | `ground` | `level` | `things` |
| --- | ---: | ---: | ---: | ---: | ---: |
| Geonosis | 303 | 123 (700k) | 50 (85k) | 35 (239k) | 58 (108k) |
| Naboo | 469 | 277 (110k) | 21 (8k) | 18 (77k) | 110 (697k) |
| Hoth | 542 | 187 (158k) | 121 (19k) | 90 (308k) | 86 (351k) |
| Kamino | 238 | 105 (92k) | 34 (7k) | 56 (198k) | 6 (8k) |

Main at mid, Geonosis settled: 874 calls, 3.69M triangles; `ground` 408 (658k), `life` 224 (1,756k), `level` 113 (976k), `things` 65 (127k).

Three causes, each in the engine every world draws through:

1. **No skinned figure was ever culled.** A skinned mesh’s own bounds are its bind pose’s, so every loader sets `frustumCulled = false`; a world’s every figure was drawn every frame, behind the camera as much as before it, and into every cascade of the sun. Geonosis at low drew 700k triangles of people. Now each crew figure’s skinned meshes take one sphere round the whole figure, fixed to its root (`lib/three/figureBounds.js`, called by `surface/crew.js`, and again when a cut is swapped on).
2. **A soldier’s gun was nineteen meshes.** The ground war’s guns are built in code a shape a mesh (`universe/guns/kit.js`), each a shadow caster: about forty draws a soldier, eighteen soldiers at mid. Now its still shapes are joined a material as it is put in the hand (`lib/three/mergeStill.js`, from `surface/ground/groundFigures.js`), and below high it casts no shadow. The level’s horizon batches cast no shadow either (`level/levelBatch.js`): they stand past any cascade.
3. **The level was fitted to 90% of the row.** Every pack’s reach (`cull[tier].K`, made by `scripts/bf2017-level.mjs` through `lib/level/fit.js`’s `fitCull`) lets the level take 90% of the row, leaving the people, the things, the ground and the ground war a tenth; they measure 0.4 to 0.8M triangles at mid. On low and mid the scene now asks the fit’s own measure (`fit.js`’s `reachAt`) for the farthest reach, in radii, whose cost where you stand is within the level’s share (`levelScene.js`’s `LEVEL_SHARE`: low 0.5, mid 0.4, mid’s the smaller because its two cascades draw the near half again). High and ultra draw the pack’s own reach.

Geonosis at mid, settled, step by step: 874 calls and 3.69M triangles on main; 476 and 1.81M with the figures culled and the guns joined; 408 and 1.83M with the horizon’s and the guns’ shadows off (the run settled 4 minutes later, with more of the level in); 359 and 1.58M with the level at half the row; mid’s share is 0.4 from there (the table below, the script’s own count).

### Before and after, the script’s own count

Low: the row is 350 calls, 0.8M triangles, 45 MB from the bucket.

| world | calls, main | calls, this branch | triangles, main | triangles, this branch | MB, main | MB, this branch | inside the row |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Geonosis | 195 | 152 | 1.24M | 0.75M | 49.3 | 48.5 | no |
| Tatooine | 180 | 140 | 0.59M | 0.46M | 42.8 | 42.4 | yes |
| Kamino | 174 | 155 | 0.37M | 0.30M | 23.1 | 22.7 | yes |
| Hoth | 277 | 199 | 0.53M | 0.36M | 35.6 | 35.5 | yes |
| Naboo | 512 | 442 | 0.95M | 0.90M | 40.3 | 40.3 | no |
| Kashyyyk | 392 | 304 | 0.66M | 0.49M | 27.8 | 27.5 | yes |
| Scarif | 132 | 126 | 0.31M | 0.31M | 27.4 | 26.7 | yes |
| Bespin | not counted | not counted | | | 34.3 | 34.1 | not counted (below) |
| Kessel | 20 | 40 | 0.03M | 0.50M | 24.0 | 21.6 | yes |
| Endor | 173 | 124 | 0.83M | 0.71M | 28.2 | 28.2 | yes |

Mid: the row is 500 calls, 1.5M triangles, 70 MB from the bucket.

| world | calls, main | calls, this branch | triangles, main | triangles, this branch | MB, main | MB, this branch | inside the row |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Geonosis | 797 | 334 | 3.45M | 1.40M | 60.4 | 62.8 | yes |
| Tatooine | 733 | 350 | 1.71M | 0.82M | 66.2 | 65.5 | yes |
| Kamino | 220 | 145 | 0.32M | 0.27M | 25.8 | 31.5 | yes |
| Hoth | 384 | 275 | 1.01M | 0.66M | 45.1 | 45.2 | yes |
| Naboo | 843 | 604 | 1.04M | 1.04M | 48.4 | 55.8 | no |
| Kashyyyk | 716 | 271 | 1.17M | 0.68M | 35.0 | 40.6 | yes |
| Scarif | 1302 | 441 | 0.71M | 0.63M | 34.5 | 32.4 | yes |
| Bespin | 183 | 103 | 0.41M | 0.16M | 48.1 | 46.4 | yes |
| Kessel | 233 | 154 | 0.82M | 0.83M | 22.5 | 47.0 | yes |
| Endor | 1120 | 357 | 1.39M | 1.09M | 37.4 | 38.3 | yes |

The megabytes are what had arrived when the frame was counted, the level’s stream with them, so they move with its timing as much as with any change: Kessel’s 22.5 to 47.0 at mid is its own pack’s maps, in by then; nothing here changes what a figure or the level fetches.

What is still over is not in the engine’s files:

- **Geonosis at low, 48.5 MB of 45**: the site’s placed models, 22.5 MB of it, `arena.glb` (2.87 MB) and `arena.lod1.glb` (2.01) both fetched, the X-wing 3.23, the AT-TE’s light cut 2.90.
- **Naboo at low, 442 calls and 0.90M triangles**: its placed things are 697k triangles at low (`things`), over the row with the ground alone, and its seventeen Gungans are `surface/gungan.glb`, ten skinned meshes in ten materials each: 170 draws for 50k triangles. They are catalogue models walked as people (`actors.js`’s `modelFigure`), which are not culled yet either (below).
- **Bespin at low** counts no draws in its measured frames (51 frames in 4 s) though its settled `DIAG` frame drew; Kessel’s counts swing the same way (20 then 40 calls). A fault in the check’s counting, not the world; neither is in the low baseline. Bespin at low and Naboo also miss three maps the bucket has no low size of (`levels/bespin/tex/t_plaza_stair_large_s1024_01_n__normal.256.ktx2`, `levels/naboo/tex/t_bd_tradefederationlandingship_01_exterior_cs__orm_aca0d1cc.256.ktx2` and its `.512`).

### The baselines

`lab/baseline/surface-mid.json`’s pack worlds were made with no pack in (Geonosis’s row said 164 calls and 0.66M triangles), so any run with its pack failed against them. They are re-made from the after-runs above, the script’s own JSON, and `lab/baseline/surface-low.json` is new, with the worlds measured here but Bespin and Kessel.

## High, unchanged

Kessel at high, 960×600 (a short side of 600, so not `small`), the same seeded view on main and on this branch, both pages started together on their own servers, `QUALITY=high VIEW=960x600 DRAW_WAIT=1200000 node scripts/galaxy-check.mjs surface kessel`. The two pictures are the same scene: the same towers, hoses and figures, the same shadows on the ground. Outside R2’s line (up on main’s shot only) and the far top-right corner, 1.6% of the pixels differ by more than 24 levels, nearly all of them on Luke, his clip a moment further on; the mean difference is 1.6 levels. In the corner the branch’s shot has one more far building in, its level’s stream further along (main’s run also lost a map, `t_hosefolding_connection_01_n__normal.128.ktx2`, mid-load). The counts were 260 calls and 1.50M triangles on main, 304 and 1.73M here, for that difference in what had streamed in; neither level had finished coming in within the check’s wait.

Kamino at high was tried first and does not come up in a usable time in this container (over an hour, its level never in on either branch); its first pair, at different moments of loading, is not a comparison. At high the three Worlds jobs of CI read Coruscant 247 calls here against 319 and 338 on two other branches’ runs the same day: the culling, not a change to what is seen.

## Defect 3: the figures, a mesh a body part

Done here: the culling and the guns (above). What is left is a figure’s own meshes. A 2017 body is three to thirteen skinned meshes (Anakin’s light cut eleven), a Meshy one up to ten (the Gungan), and each is a draw, twice with a shadow; an Imperial’s light cut is three. The design for the rest:

1. **Cull the catalogue’s walked figures too.** `actors.js` makes them (`modelFigure`, `walkerFigure`); one call of `boundFigure(fig.model, { centre: [0, tall / 2, 0], radius: tall * 1.2 + 2.5 })` where a life figure is made covers them, in the model’s own units. `actors.js` is another lane’s.
2. **One mesh a body at a distance.** Past `LIVELY` (45 m) nobody’s head turns; a figure there can be its `.far` cut, or the body’s meshes joined into one skinned mesh on one atlas at import (`scripts/bf2017-import.mjs`), a draw a figure.
3. **A crowd of one kind as one draw.** `src/lib/three/crowd.js` (on main since 2026-12-06) draws a crowd of people at a draw a body however many, every clip baked into a texture of bone matrices; the ground war’s soldiers (eighteen of three or four kinds at mid) and a world’s placed figures standing still are that shape. Measure first: Coruscant’s landing at mid has 150 shadow-casting meshes in `ground` alone.
