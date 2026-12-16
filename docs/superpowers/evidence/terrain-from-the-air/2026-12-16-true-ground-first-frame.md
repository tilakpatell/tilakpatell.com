# Terrain from the air: `true-ground`'s first frame

Astra's `true-ground` switch (pull request #3077) drawn old against new, in software GL (SwiftShader) in this container on 16 December 2026, so that the shader is known to compile, link and draw. Remade by `SIZE=480x270 ONLY=from-30m FRAMES=8 node scripts/astra-cover-proof.mjs true-ground` (Kora, `u1:mw:0:6`, an ice world; 30 m over its ground, looking 0.08 rad down; Ultra). Old: the flight's set with `relief`, `dunes` and `cover` (the ground's version 9). New: the same with `true-ground`. The measure the switch answers is this folder's README (pull request #3055).

| side | settled | frame median / worst (software GL) | draw calls | triangles |
| --- | --- | --- | --- | --- |
| old | yes | 1.3 / 1.5 | 24 | 47,670 |
| new | yes | 1.8 / 3.1 | 24 | 47,670 |

- The new program compiles and draws on the first try; no extra draw call or triangle (the switch is in the march, not in geometry).
- The near ground moves to the world's own height: the marks on the ice, which the old frame painted on the plane through the eye's foot, stand where the world puts them.
- The ice world still reads as a white sheet with painted dark veins in both frames: that paint is the base shading's (`trLand`'s ice block), which `landforms` (#3032) takes out. This switch fixes where the ground is, not what it is painted with.
- Software GL's frame times say only that the new march costs more; the real cost is owed on a graphics chip: the pass at 30 to 300 m over hills, Ultra and Low, old against new, which the lane's #2900 comment asks for as a PICTURE REQUEST.

## Against the world generation checklist's bars (#3075)

**The near ground is the world's ground: at most 0.25 m RMS at 240 m.** The measure of the README, after: the CPU twin's drawn ground (`terrainPatch`'s `height`) against the collision ground (`terrainHeight`), 60 eyes a world at 300 m, 8 bearings, RMS in metres:

| world | switch | 30 m | 60 m | 120 m | 240 m | 500 m | 1 km |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Kora (ice) | off (the plane) | 0.400 | 0.771 | 1.689 | 4.656 | 14.0 | 33.4 |
| Ossa (dry) | off | 0.288 | 0.561 | 1.070 | 2.122 | 5.9 | 16.0 |
| Pelara (temperate) | off | 2.446 | 5.249 | 10.19 | 16.60 | 38.2 | 78.9 |
| Neris (rock) | off | 0.869 | 1.712 | 3.465 | 8.297 | 26.4 | 67.7 |
| all four | `true-ground` | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 | 0.000 |

Under a millimetre everywhere with the switch on: **pass on the CPU twin.** The shader reads the same `trHeight` at the ray point; a GPU-against-CPU check of the drawn hit's height (as `tests/relief-gpu.mjs` does for the relief) is owed before the bar is called passed for the picture.

**The dive does not grow the world.** With the switch on, `intersectTerrain` no longer scales the height by distance (1.18 to 1.48 radii before): the relief is whole wherever its height spans half a pixel at the planet's edge (`uPx · sqrt(r² − 1)`) and fades only from half a pixel to a quarter, where it cannot be seen. At 1,080 rows over 43°, the whole relief is drawn below 5.5 radii on Kora (4.4 on Pelara, 5.2 on Ossa, 10.8 on the rock world Neris) and none above 10.9 (8.7, 10.2, 21.5). From 1.6 radii the frames old and new are alike to the eye (the relief is a pixel there); software GL frame median 1.0 old, 1.3 new (one frame of 13), at 2 km 1.1 and 1.1, same 8 calls and 12 triangles. The march now runs for limb rays from much further out: its cost from orbit on a graphics chip is owed with the PICTURE REQUEST.

**Nothing appearing between 80 and 150 m.** Not met by this switch: the near patch's stones are drawn only by the close march, inside a ring round the eye, and fade with the eye's height. Proposed to the Astra coordinator as world-anchored stones in the far march, filtered by their size in pixels (the cover lane's or this lane's, its ruling).

## Again, on main's ground (trains 14 and 15 merged in)

The same subject after #3042, #3052 and #3032 reached `main`, `SIZE=480x270 ONLY=from-30m,from-orbit FRAMES=8`, software GL:

| shot | side | frame median / worst | draw calls | triangles |
| --- | --- | --- | --- | --- |
| from orbit (1.6 radii) | old | 1.3 / 2.1 | 8 | 12 |
| from orbit | new | 1.1 / 1.4 | 8 | 12 |
| from 30 m | old | 1.8 / 2.4 | 24 | 47,670 |
| from 30 m | new | 1.5 / 2.9 | 24 | 47,670 |

All four settle. Software GL's times are noise at this size (the new side is faster in two of four); the graphics chip's numbers, above all from orbit, are still owed before the switch goes on. In the site itself, `/?elevate=true-ground#/fly/e:1,0:0:1` reaches "Drawn" at 49 s with `true-ground` among Astra's switches and no console error.
