# Generated space: the numbers and the pictures

Lane W2 of [the lanes’ design](../../specs/2026-12-05-worlds-space-sky-free-roam-design.md), 2026-12-05. The hand-off’s entry is “Generated space” in `HANDOFF-universe.md`.

## How it was judged

`node scripts/generated-space-shots.mjs --out <dir>` flies to six systems in three regions and shoots each from four poses: off its giant, over the giant’s moons and ring, over the giant’s mined-out moon, and off its star. A reef (`E:1,0:164`, `E:1,0:112`), the Rime (`E:-4,6:119`, `E:-4,6:52`) and the Quiet (`E:3,1:14`, `E:3,1:54`). The before set is `main` at `70aeb7cf` from a clean checkout of its own; the after is this branch. Both in headless Chromium, software GL, `mid`, 1280 × 720. The four sheets here are before on the left and after on the right:

- `stars.jpg`: a star off `reef-a`, `rime-a` and `quiet-b`.
- `giants.jpg`: the giant of `reef-b`, `rime-a` and `quiet-a`, from the side its star lights.
- `rings.jpg`: over the ring of `reef-a`, `rime-a` and `quiet-b`.
- `mined.jpg`: the mined-out moon of `reef-b`, `rime-b` and `quiet-a`.

`rows.json` holds every row of both runs.

## What moved

**A system’s own draws and triangles** (its meshes shown, which no passing ship moves; the whole frame’s count moves by 2 to 16 calls between two runs of one pose with the traffic and the hunters):

| system, pose | draws, main | draws, branch | triangles, main | triangles, branch |
| --- | --: | --: | --: | --: |
| `E:-4,6:119`, off its giant | 22 | 22 | 238,848 | 237,472 |
| the same, close to its mined moon | 22 | 23 | 238,848 | 239,368 |
| `E:3,1:54`, off its giant | 31 | 31 | 268,608 | 267,232 |
| the same, close to its mined moon | 31 | 32 | 268,608 | 268,684 |
| `E:1,0:164`, off its giant | 28 | 28 | 279,744 | 279,056 |
| `E:-4,6:52`, by its two mined moons | 30 | 32 | 256,768 | 258,944 |

A star and each companion are the one draw they were, on a shell of 528 triangles where the ball had 1,216. A ring is the one draw it was. A mined-out moon’s workings are one draw and 700 to 3,000 triangles (30 tailings on `low`, 70 on `mid`, all of them above), drawn only within 24 of the moon’s radii, where a rig is a few pixels and more: a system flown through costs nothing for them. (The table’s rows with a mined moon were taken with the first workings, shown within 45 radii and 1,200 to 3,200 triangles.)

**The whole frame** over the 24 poses, the median: 30 calls on `main` and 30.5 on the branch (29 in a second run); 113,918 triangles and 114,646 (106,385 in the second).

**Frame times**, software GL on a shared machine, so relative, and they scatter: the same pose reads 27 ms in one run and 120 in the next on either tree. The median frame over the 24 poses is 30 ms on `main` and 35.5 on the branch; the worst frame of ten, its median over the poses, 140 ms and 162 (140 in a second run); the worst of all 772 ms and 650. The six poses a star fills are the ones that are steadily slower, 31 ms to 39 at the median: the corona’s shell covers four and a half times the ball’s pixels. On `low` the corona is an even glow with no noise in it (`streamers: false`). A real chip’s numbers are owed.

**The checked poses** with a generated system built (`node scripts/universe-check.mjs --quality mid --frames 3 --poses expanse-system,expanse-station`, each tree run alone): `expanse-system` 34 calls and 209,894 triangles on `main`, 34 and 209,192 on the branch. `expanse-station` 28 and 83,814 on `main`, 29 and 84,356 on the branch: `--draws` names the one call, the system’s star, whose ball was just off the frame’s edge and whose shell, out to its corona’s reach, is not. The picture there is the same to the eye. It is the one place a count is higher, and it is the corona’s bounds, not a new mesh.

**The generator’s time.** `inStep` runs over a planet’s moons as they are made: five full sectors with their moons take 81 ms each in Node (not timed on `main`); `sector.test.js` and `space.test.js` hold their speed tests as they did.

**Moons in lanes**, five sectors (`E:1,0`, `E:0,1`, `E:-4,6`, `E:3,1`, `E:5,-9,2`): 9,484 moons round 3,774 planets; 829 planets have a lane; 1,040 lanes hold 2,921 moons; the longest holds 7. `moonLanes.test.js` walks every pair in a lane all the way round and finds none nearer than a park’s room.

## The endless check

`node scripts/universe-endless-check.mjs --only system,travel,link` on the branch: `system` and `travel` pass (no pop, the planet’s park held for 30 s). `link` fails twice on “no card (the flight menu’s Map tab never came)”, and fails the same two ways on `main` at `70aeb7cf` run beside it: the hand-off lists it among the checks red in software GL.

The check does not start in plain Node on `main`: `universe/director.js` imports `./eventFlavour` with no extension, which `scripts/lib/endless-arrival.mjs` loads. It was run here through a resolve hook that adds the `.js`; the import is not this lane’s file, so it is under “Left” for whoever owns it.

## After the coordinator’s read

Two things read as stand-ins in the first sheets and were made again, 2026-12-05.

**The ring’s face** showed a block a segment, hatched. The ring’s distance from its planet was worked out at the mesh’s corners and drawn across each flat face, so it was short in a face’s middle and kinked at every edge, and its slope, which fades the fine bands, differed triangle to triangle. It is taken at each pixel now. Rendered alone at the Rime’s coordinates, old beside new, the blocks are gone. In the real scene dashes and speckle were still there at three times the size: the shader’s terms swapped out one at a time found the lit face. The ring lit the face its star was on brighter than the other, and a ring lies in its planet’s orbit, so its star is edge-on to it and which side it is on is the sign of a number that is nought but for rounding. Both faces are lit alike now, and at three times the size the grain is along the circles only (`rings.jpg` is the new ones).

**The workings** were slabs a fifth of the moon’s radius across. They are a camp’s worth of small things now (`mined.jpg` is the new ones): a pit, tanks, stepped towers and open derricks a twentieth to a tenth of the radius tall, pipes, lamps as hot points.

**The day side, once.** The systems-and-light lane’s #1521 turned the way to the star with the map as this lane had, and went further (spin, light by distance, rogues with no day side). Merged, its lines stand in `near.js` and `rogues.js` and the way is turned once in each. `node scripts/universe-check.mjs --quality mid --frames 2 --poses inner-world,outer-world,rogue-rim` on the merged tree: the inner world bright on its sun’s side with one terminator, the outer world dimmer and lit the same way, the rogue with no day side; and `rime-a`’s giant from its sunward side is lit from its star. A mined moon’s workings ride in its group, so they turn with it.

## The second round

After #1513 merged, what its “Left” held, 2026-12-05. `belts.jpg` is five views taken with `node scripts/generated-space-shots.mjs --set belts` after the planets were spaced out: a belt in the Rime, a nursery and the Quiet, each from above and outside with its star at its middle; the Rime’s from among its rocks; and a whole system from above, its ringed giant a whole reach clear of the planets inside it.

**Belts by region** (a full sector each, its systems with a belt and what the belts are of): the Rime `E:-4,6` 263 of 311, ice 206 and rock 57; a nursery `E:4,9,-2` 214 of 255, dust 174 and rock 40; the Quiet `E:3,1` 35 of 236, all rock; a reef `E:1,0` 137 of 276, all rock. Before the planets were spaced out a belt lay between two of them in about one system in four of those that had one (74, 69, 9 and 34), their moons leaving no room; after, in most (192, 163, 28 and 107).

**A planet inside its neighbour’s moons** (three sectors): 1,047 of 2,364 neighbouring pairs, in 546 of 823 systems; in 174 pairs more the two moons’ spans crossed. Mended with the owner’s yes (`docs/decisions/2026-12-05-planets-a-whole-reach-apart.md`): over eight sectors after, 7 of 6,228 pairs, all in the roster’s kept systems or the 2 of 2,213 systems drawn in to `WIDE_MAX`. What moved, by the links’ digests in ten sectors and a row-by-row comparison in four: planets past a system’s first, their moons and rings with them, and fields with their rigs; no system, station, lattice thing, wonder, comet or other list row, and no count. A system’s reach at the median 1,750 to 2,430; the widest 3,400 to 6,500; a sector with its moons is made in 45 ms in Node. The endless check’s `system` and `travel` pass on it.

**The ring at `low` and at two device pixels**, the Rime’s giant over its ring, enlarged: bands along its circles only, no blocks, no hatch.

**The checked poses** (`universe-check.mjs --quality mid --frames 3 --poses expanse-system,expanse-station --draws`): neither system has a belt, so neither gains a draw. `expanse-system` 209,201 triangles (209,192 before this round), its system’s own ten draws as they were; `expanse-station` 29 calls and 84,354 triangles (29 and 84,356). The frame’s calls at `expanse-system` read 45 this run against 34: the eleven more are the traffic’s and the others’ unnamed meshes, with not a triangle between the two runs. A system that has a belt costs one draw while it is built and 256 triangles (its dust), and one more and 80 triangles a rock (90 rocks on `low`, 220 on `mid`, 360 on `high`) within 900 of the belt: `belt-rime`’s system is 12 draws seen whole and 13 from among its rocks.

**The endless check** in plain Node, `--only system,travel`: `start`, `system` and `travel` ok, no pop, the planet’s park held for 30 s.

**Merged with the hand-made worlds’ orbits** (#1549, which rings each hand-made world’s keep-out and takes ten small generated things out of two worlds’ bands). No digest moved because of the merge: `fingerprint.json` and `links.test.js` are as the spacing left them, and that lane’s `keepOuts.test.js`, `worldRings.test.js` and `worldsFollow` tests pass unchanged, `keepOuts.test.js` among them holding every generated system’s reach, the wider one, clear of every hand-made world’s ring. `spaced.jpg` is the nursery’s belt and the spaced system from above, taken on the merged tree.

