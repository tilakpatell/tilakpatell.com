# The ground’s line and its discs: evidence

What the surfaces’ audit’s engine lane for the ground’s look (2026-12-06, `claude/sw-engine-ground`) was held to. The baseline is `main` at `be3cfd19`, served from a worktree of that commit beside the branch, both through `npx vite` under a software GL (SwiftShader, four cores), 640 × 360. The shots are not committed; the commands below take them again.

## The line

What it is was found by turning each candidate off on one Dantooine view (`-120,260,40,0`, mid) and sampling the far ground’s brightness: the ground map’s square (its half-width set to nothing), the scan, the grass and the living ground each left the line where it was; the sun’s shadow off took it away; both cascades’ shadows at nothing left it; the cascades’ far set to 10 m moved it to 10 m. The ground’s compiled program (its fragment shader read back from `shaderSource`) showed the cause: `normalWorld` assigned only inside the cascades’ branch, read after it by the sky light.

At the landing of five worlds, looking out from 12 m in front of the ship, the median sRGB luma of a row of the ground past the line (row 112 to 140 of 360) and of one well short of it (row 210):

| world, quality | main: far | main: near | branch: far | branch: near |
|---|---:|---:|---:|---:|
| Mandalore, mid | 89.1 | 110.6 | 115.6 | 110.8 |
| Dantooine, mid | 67.1 | 78.1 | 83.2 | 83.5 |
| Sorgan, mid | 58.3 | 64.6 | 74.6 | 68.2 |
| Lothal, mid | 87.8 | 90.7 | 95.9 | 98.5 |
| Nevarro, mid | 42.6 | 37.1 | 42.6 | 37.2 |
| Mandalore, high | 114.8 | 105.7 | 114.8 | 105.5 |
| Dantooine, high | 76.7 | 73.3 | 76.7 | 77.9 |
| Sorgan, high | 74.2 | 60.5 | 73.6 | 63.3 |
| Lothal, high | 91.9 | 89.5 | 91.0 | 96.5 |
| Nevarro, high | 42.6 | 33.4 | 42.6 | 33.4 |

At mid the far ground on main sat 21 (Mandalore), 11 (Dantooine) and 6 (Sorgan) levels under the near; on the branch it is level with it or over it, as the haze makes it. At high the landing view showed no line on main either (the four cascades’ far reaches past these rows); Nevarro’s black ground hides it at both. Lothal’s near row moves with its landing’s ring (below).

## The discs

Every world’s flats from the painter itself (each place’s inner 60 % against a ring 10 to 30 m past its edge, the largest step of an sRGB channel; a world with no grass is unchanged): Malastare 48 → 10, Dantooine 70 → 21, Naboo 58 → 5, Seatos 41 → 14, Endor 50 → 23, Tython 50 → 38, Sorgan 28 → 18, Lah’mu 8 → 3. What is left on those is the land’s own colour under the flat (rock, a slope, a town’s paving), not the grass’s. In the browser, `node scripts/surface-shot.mjs malastare -240,-120,120,30 -120,240,60,0`, `dantooine -210,-160,90,30` and `seatos -140,-170,70,0` at mid: the works, the village, the enclave and the landing no longer a dark disc.

## Unchanged

- Draw calls and triangles at mid (`JSON=1 node scripts/galaxy-check.mjs surface malastare,mandalore,dantooine`): 122/119, 142/142, 201/201 calls, main against the branch (Malastare’s three are its people’s frame-to-frame), Dantooine’s triangles 732,908 on both.
- The planet flight (`/fly/hoth`) is the same to the pixel, main against the branch (`scripts/shot-compare.mjs`); it reads neither the cascades nor the ground map’s paint. The Road (`/middle-earth/road`) wears the cascades: two runs of main differ by 28 % of their pixels (its walker moves), and the branch’s run is further off than that only because its walker stood nearer; its ground and grass read the same.

## The scans carried past their fade (the second piece)

At high on a 1280 × 720 window (a screen under 600 px wears no scan at all: every shot above at 640 × 360 had none), the landing looking out, the ground’s grain by band of rows (the mean absolute difference of a pixel’s luma from its 5 × 5 neighbourhood’s, `lab`’s grain probe), main against the branch:

| Mandalore, rows (about how far) | main | branch |
|---|---:|---:|
| 230 to 250 (300 m and past) | 0.93 | 1.00 |
| 250 to 275 | 0.87 | 0.92 |
| 275 to 310 | 0.97 | 1.06 |
| 310 to 360 (about 90 m) | 0.92 | 0.97 |
| 420 to 500 (near, the fine scan’s) | 2.04 | 2.01 |

Dantooine’s meadow moved by no more than the renderer’s own wobble (2.48 against 2.52, 1.85 against 1.82): its colour there is the grass’s. `node scripts/twin-parity.mjs groundLook`: the four cases 53.6, 54.5, 53.6 and (the new `groundLook:carry`, land eight times as wide seen from 30 to 190 m) 56.7 dB, 0 % off.
