# No two generated planets alike, round 12: tufts round the eye

Lane P1’s twelfth round, 2026-12-14, with the planet-flying lane’s yes on `terrain.worker.js`, `tuftField.js` and the line in `ground.js`. Every picture and timing is headless software GL’s (SwiftShader), the page’s clock pinned, so timings are relative only. Every count here is exact.

## What changed

- **Tufts.** A generated world whose ground cover is a plant, a fern or clover now grows it thick round the eye (`lib/land/flight/tufts.js`), a meadow or a fern floor where round eleven’s cover stood one plant every hundred metres or so. Each 3 m cell of the world holds at most one tuft, jittered in it and seeded by the cell and the planet alone, so a tuft is where it is on every load.
- **Kept by the cover’s rules.** No tuft on a slope steeper than `leafMesh.js`’s STEEP, in the sea’s wash (under 0.3 m over the sea), in a biome the cover row leaves out (`where`), or on a place. Each stands on the drawn ground: the finest leaf’s grid triangle at the tier’s grid, as `heightOn` reads it.
- **Thinning without pops.** A tuft shows within its own `appear` distance: every cell under the base within 25 m, thinning to a quarter at the radius, by the cell’s own seeded threshold against the falloff. So a tuft that shows at a distance shows at every nearer one, and it is scaled in over the last 9 m before its own appear.
- **How thick, by tier.**
  - High and Ultra: the whole field to 90 m, the full model within 20 m.
  - Mid and a touch screen: 0.4 as thick to 20 m, the full model within 10 m (a touch screen half that again).
  - By kind: a plant or a fern on every tier but Low; clover on High and Ultra only (`TUFT_WHERE`): at Mid its sprigs were too thin to read as a field, and its hover p95 rose two frames in every pair.
  - Low: none.
- **Asked behind everything.** The terrain worker makes a 30 m chunk on a `tufts` job, priority 30, behind every leaf, cover and map raster, one job in flight: the pool never stops a job it has started, so a ground leaf waits one tuft job at most (about 1 to 1.6 ms, at most 9.4 ms in the cruise below). A chunk is shown only over the finest ground (`depthUnder` MAX_DEPTH at its four corners), never on a stale parent or one of round eleven’s covers. None is asked or drawn faster than 150 m/s (as flown, frame to frame) or with the eye higher over the ground than the radius.
- **Drawn.** `expanse/flight/tuftField.js`, two instanced levels from the cover’s own kit model (`kitClutter.js`’s `kit(pack)`), +2 draws, taking shadows and casting none, no solids.
- **Not for grass.** A grass cover’s tufts wait for a real chip’s or a tablet’s number (below).
- **The checks.**
  - `tufts.test.js`: the tier’s radius and density; one a cell, the same on every load; the thinning monotone and faded in; standing on the drawn ground at n 33 and 65; the cover’s rules; only the alpha-cut covers.
  - `tuftField.test.js`: asked behind everything, one at a time, nearest first, let go when left; a leaf asked while a tuft runs is sent next; shown only over the finest ground and hidden the frame it goes; the guards; drawn at its level and scaled in.
  - `mapWorker.test.js`: the worker’s `tufts` job.
  - `flight-shore-shot.mjs` gains the `eye` view, `POSE`, `TUFTS=off` and a `CRUISE` that flies.

## How it was measured

Each before is the same page with the tufts hidden (`TUFTS=off`), each after with them shown, the same seat (`POSE`), in pairs whose order alternates, the medians given. Every shot waits for every kit model to be in before the ship moves, and fails if a code-built stand-in is drawn for a kind the kit draws; on main with #2366 there were none in any shot, and none left round the landing (the kit in 3 to 3.5 s after the first leaves at Mid, 6 to 8 s on High and touch). The pairs below ran on the branch merged with main to #2383 (the chase boom pulled in); the High pictures and their pairs on the merge before it, with #2366.

**Why not main against the branch.** A first run took main’s dev server against the branch’s, and an A/A run (the branch with the tufts switched off, against main) still showed the branch’s hover view 34k triangles and 7 ms heavier. Every shot from main’s server drew the ship’s stand-in saucer, the branch’s the Falcon, though `src/` and `public/` were the same file for file. Main’s server ran from a worktree whose `node_modules` was a link to the main checkout’s, outside the worktree: Vite refused to serve `three`’s `basis_transcoder.wasm` from there (“outside of Vite serving allow list”), so the Falcon’s compressed textures never decoded and its stand-in stood in. Anyone comparing two checkouts by their dev servers should give each its own `node_modules`, or allow the linked one in `server.fs.allow`, and look at the ship before trusting a number.

**Stand-ins.** A first retake drew the tree’s code-built cone round the seat on one side and the kit’s tree on the other: leaves made before the kit was in kept their stand-ins for their life. The shot now waits for the kit and counts any stand-in drawn (a pool’s free slots are scaled to nothing, so only a slot with a scale counts); where some are left round the landing it flies the ship 6 km off and back first. #2366 put the clutter in again as each model comes in, and on main none were left.

## The frame

Mid at 1280 × 720 and touch at 1024 × 768, 90 frames a run; High 30. p50 moves in whole 16.7 ms frames here; this machine’s own noise ran large, a before’s p95 between 267 and 483 ms in one set of three.

| world, view | tufts (full, LOD1) | triangles | draws | mean frame | p50 | p95 |
| --- | --- | --- | --- | --- | --- | --- |
| Ouzhio (Fern_2), hover, mid | 11, 36 | +3,924 | 97 → 99 | 241.7 → 254.1 ms | 267 → 267 | 383 → 383 |
| Ouzhio, eye, mid | 11, 36 | +3,924 | 92 → 94 | 123.7 → 131.1 | 167 → 183 | 283 → 283 |
| Noufou (Fern_1), hover, touch | 8, 13 | +3,227 | 92 → 94 | 184.1 → 191.3 | 233 → 250 | 317 → 350 |
| Noufou, hover, High | 140, 1,502 | +146,962 | 96 → 98 | 1,802 → 1,812 | 1,800 → 1,850 | 2,017 → 2,033 |
| Noufou, eye, High | 140, 1,502 | +146,962 | 90 → 92 | 1,309 → 1,360 | 1,317 → 1,383 | 1,417 → 1,450 |
| Yeaooei (Clover_1), hover, High, one pair | 118, 1,286 | +159,176 | 94 → 96 | 1,865 → 1,915 | 1,883 → 1,933 | 1,917 → 2,017 |

At 30 m the same Ouzhio pairs were, hover, 185 → 181 ms (p95 283 → 267) and, eye, +5 % (p95 217 → 233); Noufou on touch −3 % (p95 267 → 250).

**Flying low.** `CRUISE=40`: risen off the ground and flown on 4 m over it over Ouzhio at mid, six pairs, the tufts hidden or shown (hidden, they are still asked and made).

| field at mid | mean frame | p50 | p95 | the worker’s job | the frames a chunk came in on |
| --- | --- | --- | --- | --- | --- |
| to 30 m | 204.1 → 232.2 ms (+14 %) | 267 → 267 | 342 → 317 | 1.2 to 1.6 ms, at most 4.7 | 9 to 15 a run, 255 to 309 ms against 155 to 238 for the rest; 6 of 151 over the run’s p95 |
| to 20 m | 236.1 → 223.8 | 267 → 267 | 317 → 317 | 0.9 to 1.6 ms, at most 9.4 | 9 to 18 a run, 268 to 339 ms against 151 to 306; 17 of 186 over the p95 |

Over +8 % at 30 m, so Mid and touch reach 20 m. A frame a chunk came in on is heavier, hidden or shown alike: the chunk’s rows are written the frame it lands, and the ground’s own leaves come in round the same moves. 140 and 320 m/s are left to the unit tests: past 150 m/s nothing is asked or drawn.

## The pictures

- [tufts-mid.jpg](tufts-mid.jpg): Ouzhio at mid, the tufts hidden (left) and shown (right), the same seat: at a walker’s eye and hovering. The eye is the cockpit’s at the ship’s least height, 3 m.
- [tufts-touch.jpg](tufts-touch.jpg): Ouzhio on the tablet’s screen, by touch.
- [tufts-light.jpg](tufts-light.jpg): Ouzhio at mid, half as thick (left) against 0.4 (right), the same seat, both to 20 m: within 20 m the two are hard to tell apart.
- [tufts-high.jpg](tufts-high.jpg): High, hidden and shown: Noufou’s fern floor at the eye, then Yeaooei’s clover at the eye and hovering.

At 0.4 to 20 m Ouzhio reads as ferns round the ship, not a floor to the horizon. On High Noufou’s ferns read as a floor, and Yeaooei’s clover as a field, which at Mid it did not.

## Grass

On Uluafu at mid, the hover view, Grass_Wide_Tall’s tufts cost the frame whatever their count, radius or level: on the branch’s own page, the tufts hidden 172 ms; shown 241 (LOD1 only 248, a 40 m radius 241, 140 tufts 227). Their material is the cost: the kit’s Grass material 241, a plain Lambert with its map alone 218, a plain Lambert without it 175. So it is the grass map sampled over the near blades, not their fill. One lead: the fern’s and the clover’s maps reach the page with their own mip levels (`textures.js`’s coverage mips, 10 of them), the grass’s none, left for the driver to make. The grasses wait for that to be looked at and a real chip’s or a tablet’s number; their worlds keep round eleven’s sparse cover. (The first figures, 151 against 241, were main’s page against the branch’s, with the bias above.)
