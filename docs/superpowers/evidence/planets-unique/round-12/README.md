# No two generated planets alike, round 12: tufts round the eye

Lane P1’s twelfth round, 2026-12-14, with the planet-flying lane’s yes on `terrain.worker.js`, `tuftField.js` and the line in `ground.js`. Every picture and timing is headless software GL’s (SwiftShader), the page’s clock pinned, so timings are relative only. Every count here is exact.

## What changed

- **Tufts.** A generated world whose ground cover is a plant, a fern or clover now grows it thick round the eye (`lib/land/flight/tufts.js`), a meadow or a fern floor where round eleven’s cover stood one plant every hundred metres or so. Each 3 m cell of the world holds at most one tuft, jittered in it and seeded by the cell and the planet alone, so a tuft is where it is on every load.
- **Kept by the cover’s rules.** No tuft on a slope steeper than `leafMesh.js`’s STEEP, in the sea’s wash (under 0.3 m over the sea), in a biome the cover row leaves out (`where`), or on a place. Each stands on the drawn ground: the finest leaf’s grid triangle at the tier’s grid, as `heightOn` reads it.
- **Thinning without pops.** A tuft shows within its own `appear` distance: every cell under the base within 25 m, thinning to a quarter at the radius, by the cell’s own seeded threshold against the falloff. So a tuft that shows at a distance shows at every nearer one, and it is scaled in over the last 9 m before its own appear.
- **How thick, by tier.**
  - High and Ultra: the whole field to 90 m, the full model within 20 m.
  - Mid and a touch screen: 0.4 as thick to 30 m, the full model within 10 m (a touch screen half that again).
  - Low: none.
- **Asked behind everything.** The terrain worker makes a 30 m chunk on a `tufts` job, priority 30, behind every leaf, cover and map raster, one job in flight: the pool never stops a job it has started, so a ground leaf waits one tuft job at most (about 1.3 ms, at most 4.7 ms in the cruise below). A chunk is shown only over the finest ground (`depthUnder` MAX_DEPTH at its four corners), never on a stale parent or one of round eleven’s covers. None is asked or drawn faster than 150 m/s (as flown, frame to frame) or with the eye higher over the ground than the radius.
- **Drawn.** `expanse/flight/tuftField.js`, two instanced levels from the cover’s own kit model (`kitClutter.js`’s `kit(pack)`), +2 draws, taking shadows and casting none, no solids.
- **Not for grass.** A grass cover’s tufts wait for a real chip’s or a tablet’s number (below).
- **The checks.**
  - `tufts.test.js`: the tier’s radius and density; one a cell, the same on every load; the thinning monotone and faded in; standing on the drawn ground at n 33 and 65; the cover’s rules; only the alpha-cut covers.
  - `tuftField.test.js`: asked behind everything, one at a time, nearest first, let go when left; a leaf asked while a tuft runs is sent next; shown only over the finest ground and hidden the frame it goes; the guards; drawn at its level and scaled in.
  - `mapWorker.test.js`: the worker’s `tufts` job.
  - `flight-shore-shot.mjs` gains the `eye` view, `POSE`, `TUFTS=off` and a `CRUISE` that flies.

## How it was measured

Each before is the same page with the tufts hidden (`TUFTS=off`), each after with them shown, the same pose (`POSE`), in pairs whose order alternates (before first, then after first), three pairs a view; the medians are given.

**Why not main against the branch.** A first run took main’s dev server against the branch’s, and an A/A run (the branch with the tufts switched off, against main) still showed the branch’s hover view 34k triangles and 7 ms heavier. Every shot from main’s server drew the ship’s stand-in saucer, the branch’s the Falcon, though `src/` and `public/` were the same file for file. Main’s server ran from a worktree whose `node_modules` was a link to the main checkout’s, outside the worktree: Vite refused to serve `three`’s `basis_transcoder.wasm` from there (“outside of Vite serving allow list”), so the Falcon’s compressed textures never decoded and its stand-in stood in. Anyone comparing two checkouts by their dev servers should give each its own `node_modules`, or allow the linked one in `server.fs.allow`, and look at the ship before trusting a number.

## The frame

Mid at 1280 × 720 and touch at 1024 × 768, 90 frames a run; High 30. The medians of three pairs each; p50 here moves in whole 16.7 ms frames. The tufts and their triangles are as drawn in the shot.

| world, view | tufts (full, LOD1) | triangles | draws | mean frame | p50 | p95 |
| --- | --- | --- | --- | --- | --- | --- |
| Ouzhio (Fern_2), hover, mid | 11, 79 | +6,246 | 98 → 101 | 200.9 → 182.2 ms | 250 → 250 | 283 → 283 |
| Ouzhio, eye, mid | 11, 79 | +6,246 | 93 → 96 | 113.0 → 115.0 | 167 → 167 | 233 → 233 |
| Yeaooei (Clover_1), hover, mid | 9, 62 | +8,929 | 96 → 98 | 168.7 → 181.3 | 233 → 250 | 267 → 300 |
| Yeaooei, eye, mid | 9, 62 | +8,929 | 89 → 91 | 111.8 → 116.5 | 167 → 167 | 233 → 233 |
| Noufou (Fern_1), hover, touch | 8, 32 | +4,576 | 95 → 94 | 161.5 → 166.8 | 233 → 233 | 250 → 267 |
| Noufou, hover, High | 140, 1,502 | +146,962 | 96 → 98 | 1,724 → 1,798 | 1,750 → 1,833 | 1,850 → 1,967 |
| Noufou, eye, High | 140, 1,502 | +146,962 | 90 → 92 | 1,277 → 1,319 | 1,300 → 1,350 | 1,350 → 1,433 |

Ouzhio’s hover means scattered from 180 to 282 ms between pairs, the tufts hidden: the noise here is that large. Yeaooei’s hover p95 rose two frames in every pair at 0.4 where it held at half as thick (267 → 267, the pairs 283, 267, 267 against 267, 267, 267): at the noise’s edge, not cleared. At half as thick, Ouzhio’s hover mean was +8.4 % (163.7 → 177.4), so Mid and touch went to 0.4.

**Flying low.** `CRUISE=40`: risen off the ground and flown on 4 m over it over Ouzhio, three pairs, the tufts hidden or shown (hidden, they are still asked and made).

| | mean frame | p50 | p95 | the worker’s job | the frames a chunk came in on |
| --- | --- | --- | --- | --- | --- |
| mid | 195.5 → 213.5 ms | 250 → 267 | 300 → 300 | 1.0 to 1.2 ms, at most 8.5 | 12 to 15 a run, mean 253 to 275 ms against 185 to 234 for the rest, 1 over the run’s p95 in 6 runs |
| touch | 145.2 → 146.8 | 200 → 200 | 233 → 250 | 0.7 to 1.1 ms, at most 7.2 | 11 a run, mean 206 to 223 ms against 134 to 141, none over the p95 |

A frame a chunk came in on is heavier, hidden or shown, but not a tail: the chunk’s rows are written into the instances the frame it lands, and the ground’s own leaves come in round the same moves. The cruise flew 116 to 162 m in its timed frames. 140 and 320 m/s are left to the unit tests: past 150 m/s nothing is asked or drawn.

## The pictures

- [tufts-mid.jpg](tufts-mid.jpg): the tufts hidden (left) and shown (right), the same seat: Ouzhio’s fern floor at a walker’s eye and hovering, then Yeaooei’s clover, at mid. The eye is the cockpit’s at the ship’s least height, 3 m; on foot it would be lower.
- [tufts-touch.jpg](tufts-touch.jpg): Ouzhio on the tablet’s screen, by touch.
- [tufts-light.jpg](tufts-light.jpg): Ouzhio at mid, half as thick (left) against 0.4 (right), the same seat.

At 0.4 Ouzhio still reads as a fern floor round the ship. Yeaooei’s clover does not read as a field at mid: its sprigs are small, and at 0.4 they are scattered. High’s whole field reads as one. (A tree in some shots is the code-built cone, the kit’s not yet in: nothing to do with the tufts.)

## Grass

On Uluafu at mid, the hover view, Grass_Wide_Tall’s tufts cost the frame whatever their count, radius or level: on the branch’s own page, the tufts hidden 172 ms; shown 241 (LOD1 only 248, a 40 m radius 241, 140 tufts 227). Their material is the cost: the kit’s Grass material 241, a plain Lambert with its map alone 218, a plain Lambert without it 175. So it is the grass map sampled over the near blades, not their fill. One lead: the fern’s and the clover’s maps reach the page with their own mip levels (`textures.js`’s coverage mips, 10 of them), the grass’s none, left for the driver to make. The grasses wait for that to be looked at and a real chip’s or a tablet’s number; their worlds keep round eleven’s sparse cover. (The first figures, 151 against 241, were main’s page against the branch’s, with the bias above.)
