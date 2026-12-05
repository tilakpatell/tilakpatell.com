# The endless ground’s evidence

What lane R1 of `docs/superpowers/specs/2026-12-05-worlds-space-sky-free-roam-design.md` was held to: the land past a Star Wars world’s ring, and the ground moving under you. The baseline is `main` at `70aeb7cf`, served from a worktree of that commit beside the branch, both through `npx vite` under a software GL (SwiftShader, four cores). Frame times there are relative, not a GPU’s: a frame is half a second or more whatever the ground does.

The shots are not committed; the commands below take them again.

## The move, measured

`node scripts/roam-check.mjs lothal 8` (high tier, a 480 × 270 window): out from the landing in eight hops of 260 m to 2,080 m, each move left to make itself as in play. One run a side, nothing else running on the machine.

| | main | the branch |
|---|---:|---:|
| Frames a move takes (median) | 39 | 2 |
| The frame’s own time a move takes | about 120 ms, 3 ms a frame over those frames (`SPEND`) | 0 ms (`stats.work`) |
| The frame it goes in on (`stats.swap`, median, worst) | 0.3 ms, 0.6 ms | 0.6 ms, 2.1 ms |
| Wall time a move takes (median) | 24.4 s | 2.2 s |
| Idle frame (median over the hops) | 600 ms | 617 ms |
| Worst frame during a move, hops 3 to 8 | 650 to 1,367 ms | 567 to 667 ms |

The branch’s `swap` counts the map’s texels going in as well as the mesh, since both go in on that frame; main put the map in on the last of its painting frames, outside its `swap`. The first two hops on both sides have frames of 2 s: the world is still streaming in behind the landing.

Hop by hop, the worst frame while the move was being made, beside the idle frame before it (ms):

| At | main: idle | main: worst | branch: idle | branch: worst |
|---:|---:|---:|---:|---:|
| 260 m | 950 | 2,350 | 983 | 2,183 |
| 520 m | 1,900 | 1,767 | 1,933 | 1,967 |
| 780 m | 600 | 733 | 617 | 667 |
| 1,040 m | 583 | 650 | 517 | 633 |
| 1,300 m | 583 | 833 | 617 | 600 |
| 1,560 m | 600 | 1,183 | 567 | 617 |
| 1,820 m | 600 | 1,367 | 583 | 567 |
| 2,080 m | 517 | 667 | 467 | 617 |

Not measured: a walk or a ride of the 2 km at a GPU’s frame rate. Under a software GL a frame is over half a second, so holding a key for 2 km is hours; the hops make the same moves the walk would.

### A light put in as you walk

The first run of the branch had one frame of 8 to 11 s at 1,040 m and at 2,080 m, on a quiet machine too. A camp came into sight at each, and a camp’s fire carried a point light: a light put into the scene has every lit material’s shader made again. `main` has it wherever a camp is first met away from the landing; its route on Lothal met none. The far land’s fires are their flame alone now (`props/generic.js`’s `fire({ light: false })`, `wayside.js`’s `UNLIT`), and the table above is the run after that.

### The worker, alone

In a page with no scene, `groundFar.js` asked for three grounds a world at high (a 383 × 383 grid, a 512 × 512 map): 0.4 to 2.2 s each off the frame beside three other browsers, the heights the same to the bit as `heightGrid`’s on the frame for Lothal, Dagobah, Mustafar and Mandalore, 0.0 to 0.2 ms to put the map in. `groundJob.test.js` holds the heights, the mesh’s arrays and the map’s bytes to the frame’s own path.

## The landing

`OUT=… node scripts/surface-shot.mjs <world> 0,0,40,0,landing 2000,0,60,270,east2k 0,-2000,60,0,north2k 1500,1500,80,225,se2k,0.05` at high, a 1,280 × 720 window. The frame’s draw calls and triangles at the landing view:

| World | main: calls | main: triangles | branch: calls | branch: triangles |
|---|---:|---:|---:|---:|
| Dagobah | 154 | 1,364,169 | 154 | 1,364,169 |
| Mustafar | 720 | 1,770,448 | 720 | 1,770,448 |
| Lothal | 1,076 | 1,856,925 | 774 | 1,795,251 |
| Mandalore | 726 | 1,002,510 | 732 | 1,044,957 |

Dagobah and Mustafar are the same to the triangle. Lothal’s and Mandalore’s differ by what stands within sight of the landing: the places out past the core are of other kinds now (on Lothal a town where a camp stood, and the other way about), and a shot takes the frame as the world is still coming in. Mandalore’s six calls and 42,000 triangles more are two small towns and three moisture farms within 1.6 km of the landing, where main’s seed stood four downed ships, two outposts and a camp: the places’ odds are the far land’s now, and which world gains or loses by it at the landing is the seed’s.

## Two kilometres out

The same shots’ other three views, the frame’s calls and triangles:

| World | View | main | the branch |
|---|---|---:|---:|
| Lothal | east | 172, 1,752,997 | 157, 1,739,739 |
| Lothal | north | 149, 1,646,108 | 149, 1,644,547 |
| Lothal | south-east | 152, 1,764,132 | 159, 1,725,547 |
| Mustafar | east | 139, 545,078 | 124, 548,630 |
| Mustafar | north | 147, 511,590 | 136, 599,880 |
| Mustafar | south-east | 137, 495,320 | 126, 567,144 |
| Mandalore | east | 90, 440,780 | 95, 915,560 |
| Mandalore | north | 96, 438,672 | 141, 944,095 |
| Mandalore | south-east | 128, 456,476 | 135, 914,437 |
| Dagobah | east | 85, 478,110 | 102, 1,065,718 |
| Dagobah | north | 104, 486,652 | 101, 1,620,515 |
| Dagobah | south-east | 92, 488,420 | 109, 1,694,929 |

Dagobah’s and Mandalore’s triangles are the far land’s own cover, which they had none of: on main Dagobah 2 km out is bare mud to the fog and Mandalore bare sand. Dagobah’s wood was first laid five times the swamp biome’s and drew 2.96 M triangles at one view, over the surface’s 2.5 M gate; it is twice the biome’s now (`flora.js`’s `WILD`).

## What the pictures showed

- **Lothal**: the stone spires stand in the far land (one in the east view, one in the south-east), the prairie and its cover as before.
- **Dagobah**: ferns and plants in one murky green and dead and twisted trees on the knolls, where there was nothing. The kit’s own plants are red and blue; the first shots had them so, and the far land’s cover is recoloured since (`wildFlora`’s `leaves`).
- **Mustafar**: black stones over the ridges, the fortress on the skyline through a pass.
- **Mandalore**: scrub and slabs of its own dark rock over the white sand. The first shots had the dry biome’s tan stones; they take the world’s rock colour since.
- **Left as seen**: the edge of the ground map’s square (1,280 m across) shows as a straight line in the ground’s colour on Mandalore’s slopes, on main and on the branch alike. The map’s paint and the ground look’s own rule do not agree to the eye there; the look is `lib/three/groundLook.js`’s.

The land from above, 12 km across, before and after, was read off a hillshade of the height function (a scratch script, not committed): the ring still round the landing with two or three passes, Lothal’s valleys winding through, Dagobah’s pools and hummocks, Mustafar’s calderas with lava in them and its ridges along the wind.

## The budget check

`BUDGET=1 BUDGET_REPORT=1 node scripts/galaxy-check.mjs surface dagobah,lothal` at high, against `lab/baseline/surface-high.json`:

| World | The baseline’s line | main | the branch |
|---|---:|---:|---:|
| Dagobah | 85 calls, 1,419,019 triangles | 91, 1,218,326 | 90, 1,214,025 |
| Lothal | 102 calls, 1,363,221 triangles | 175, 1,568,235 | 154, 1,552,633 |

Both worlds fail the check on `main` as it stands (Dagobah by its calls, Lothal by both): the baseline is older than what main draws. The branch is no higher than main on either, and the baseline is not touched here.

## The checks

`npm run lint`, `npm test`, `npm run build` and `node scripts/health.mjs --check --skip build`: as the pull request says.
