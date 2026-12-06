# The Star Wars worlds’ audit: the edge worlds and Bespin

2026-12-06, branch `claude/sw-audit-edge-bespin`, pull request #1697. Mustafar, Scarif and Bespin (`src/components/galaxy/surface/sites/edge.js`, `bespin.js`, and the props only they use), each run, looked at from every place, walked and measured, then repaired. Before is `main` at `41c1479b`; after is this branch. Everything was drawn in a software GL (SwiftShader, headless Chromium, `VITE_ASSET_BASE=https://assets.tilakpatell.com`, so the level packs came from the bucket): frame times mean nothing here; draw calls, triangles, megabytes and errors mean the same anywhere. No picture is kept: each row names the command that makes it again.

## How it was measured

- **The run**: `QUALITY=<level> VIEW=640x360 JSON=1 BUDGET=1 BUDGET_REPORT=1 node scripts/galaxy-check.mjs surface <world>`.
- **The pictures**: `QUALITY=mid node scripts/surface-shot.mjs <world> <x,z,dist,deg[,label]> …`, `ZONE=<id>` for a room.
- **Off the renderer** (the level worlds take ten minutes and more to come up in a software GL, and Scarif with its maps never did): the packs’ own records, read in Node.
  - *Bespin’s floors*: every cell’s 32-byte instances (`src/lib/level/instances.js`) with each mesh’s bounds from `public/models/galaxy/bf2017/levels/bespin/level.json`, turned as placed: what stands where, each piece’s top, and so which spots are a floor open to the sky.
  - *Scarif’s ground*: the pack’s 16-bit height map (`terrain/near.png`, 1 m a texel; `src/lib/level/png16.js`, `src/lib/land/layers.js`’s `imageLayerFrom`) under the site’s own flats and pits (`terrain.js`’s `makeHeight`), sampled at every place, thing, person, door and quest spot.
  - *Mustafar’s ground* is the site’s own layers: `sites/validity.js`’s `heightFor`.

## What the audit found, and what was done

### Mustafar

| what was wrong | where | what was done |
| --- | --- | --- |
| The three lava falls were sheer curtains 31 m tall standing on a butte whose side is a 60° slope: all but the top quarter of each fell inside the rock (`surface-shot.mjs mustafar -252,74,40,90`). One (`[-346, 44]`) had a lip 8 m off the rim at one end, and landed on shore at the lava’s own level, not in it. | `sites/edge.js` (the `falls` place), `props/edge.js`’s `lavafall` | Each fall stands on a stretch of the rim that is level across its width (within 2.5 m), turned down the slope there, and leans out its run to the foot: the builder’s new `lean` (`fallAt`, exported and tested). The south fall has a pool of its own (a pit, 4 m). Down its middle each curtain now clears the rock by 0.5 m and more from a fifth of the way down, and ends under the lava’s level. |
| The Mustafarian camp was two crates and a fire on a 28 m flat. | the `camp` place | Three hide tents turned to the fire, a smelting bucket and a slag container (the facility’s own two game kinds, already loaded) and two barrels. |
| The council room is round (R 11) and its camera was kept to the square round it, so in a corner it stood outside the wall. | the `council` zone | `rooms: [[0, 0, 11, 11, 0, 7.4, true]]`. |

The facility’s and the camp’s game objects (Sullust’s `containersullustan_xl_01` and `bucketsmelting_xl_bucket_01`) read as hanging over the ground in a small blurred shot; close up at 1280 wide they stand on it, and their rows take no offset. Nothing else was found wrong: every place’s thing stands on its flat (the lowest point of each against the ground under it, 0.00 m for all but the things hung by design: the collector and the panning droids adrift on the lava, the smoke), the quest’s door, the Viceroy and the console are where its text says, and no person stands in the lava but Anakin, on purpose.

### Scarif

The site was laid out for the islands it drew before the level (`ground.flight`); on the level its ground is the game’s height map, 0 at the landing: one base island west of the landing (x −420…+20, z −130…+200), islets, and a lagoon whose bed is flat at −1.1 m (the sea is at −0.92) and 2 to 3 m deep off the south-east.

| what was wrong | where (ground against the sea, before) | what was done |
| --- | --- | --- |
| The Citadel stood in the sea: its flat had no height of its own, so it levelled the tower’s foot, the vault’s door, the pad before it and its garrison at −3.2 m, 2.3 m under water. | `citadel` `[90, 450]`: −2.3 m | An island of its own: `flat: { r: 84, h: 0.6, edge: 34 }`, 1.5 m over the sea, wide enough for the pad at 66 m. |
| The master switch, its crates, Chirrut and its three shoretroopers stood in the lagoon. | `switch` `[140, 150]`: −0.2 m | A sandbar, `h: -0.3` (0.6 m over the sea). |
| The beach’s bunker, crates, Sefla and the Pathfinders stood in the lagoon; the place had no flat at all. | `beach` `[-290, -180]`: −0.2 m | A spit of sand, `flat: { r: 46, h: -0.35, edge: 30 }`. |
| The rebel landing’s fire burned under the sea, its crates and six Pathfinders in the water. | `uwing` `[-320, 200]`: −0.2 m | A bar, `h: -0.3`. |
| The U-wing parked on the rebel landing hung in the air: a parked ship’s height is its middle’s, and at 8.5 a ship 3.3 m tall was 7 m over the ground. (The shuttle on Pad Nine, wings up and 8 m to its middle, stands on its feet at 7.5 and was left.) | `skyships` | 1.7, its belly on the bar (`surface-shot.mjs scarif -320,200,24,200`, before and after). |

After, the only spots under the sea are the corners of the two walkers’ path, which wade the lagoon as they should. Pad Nine (0.4 m over the sea) and the last beach (1.3 m) were right as they stood.

### Bespin

The level is platforms and gangways with nothing between them, and (`src/lib/level/collision.js`) every flat piece of it is a floor: roofs, ceilings and the never-drawn shadow planes too. Whoever is put down under one stands on top of it. The site was laid out for the built deck (a disc 170 m across, `game: true`, not drawn on the level).

| what was wrong | where (before) | what was done |
| --- | --- | --- |
| **Both races ran over open sky**, so the quests `han` (Lando’s, the first one offered) and `lobot` could not be finished: the level has nothing east of x 110 or south of z −165. | `han`: gates `[150, -55]`, `[200, 0]`, `[245, 0]`; `lobot`: `[14, -185]`, `[8, -215]`, `[0, -240]` | `han` runs across the pedestrian plaza and down its south gangway to the bridge into the hall the east platform is off; `lobot` comes out of the corridor at the head of the walkway and runs to Platform 327. |
| The plaza was inside the central tower: its two Wing Guards, six citizens and three Ugnaughts stood on a shadow plane 11.8 m up, its two cloud cars inside the building. | `plaza` `[0, -10]` | The plaza is the game’s own pedestrian plaza (`[50, -48.5]`, floor 2.05 m): its people on the gangway and the two squares, the cloud cars along the landing platform’s far edge. |
| Vader, Luke and the reactor’s guard stood on the roof of Leia’s tower; the reactor’s door was inside it. | `[68, 8]`, floor read 11.77 m | The door, the guard and the two of them are on the gangway to the tower’s south door (`[68, -34]`). |
| Chewbacca and four Ugnaughts stood on the roof of the Tibanna works (9.9 m); the chamber’s door and the quest’s spot were inside the building; the built chamber’s wall came up through its roof. | `[68, -99]` | The door, Chewbacca and the Ugnaughts are on the gangway to the works (`[68, -66]`); the built chamber is let down 1.7 m, under the roof. |
| The corridor’s door was inside the game’s waiting hall, and leaving the corridor set you on a roof 19 m up. | door `[-20, -100]`, back `[-20, -106]` | Both are on the east platform’s walkway and the platform. |
| Leaving the reactor set you inside the game’s parked X-wing. | back `[-130, 59]` | The pad’s walkway, `[-115, 61.5]`. |
| Boba Fett, two stormtroopers and the cargo sled stood inside Slave I, which the game parks on the east platform’s west half. | `[-11, -138]`, `[-23, -146]`, `[-24, -136]` | North and east of the ship. |
| On the landing platform: a Wing Guard patrol and a stormtrooper patrol walked through the game’s cargo containers and the hotel tower’s wall; the barrels, the cooler, the crate and the cloud car stood 0.7 m inside the platform’s floor (the built deck’s 0); the ship came down between two stacks 6.7 m apart. | `platform327` | The patrols walk the walkway’s clear east edge and its head; the things stand at the floor’s 0.7 m; the landing is the band the game leaves clear (z 152…161). |
| The Ugnaughts who walk between the places they want walked straight lines across open sky (a plaza, a door and the landing platform 260 m off). | `wants` | Two spots on one line of the plaza’s floor; the landing platform’s went. |
| In the rooms: the carbon chamber’s camera could stand outside its wall, over its ceiling and behind the door’s bright plane (a round room of 17 by 12 m against a wall at 16 and a ceiling at 11); the corridor’s behind its end wall (30 against 29); the dining room, the chamber, the control room and the corridor each set you down 1 to 2 m from the wall behind you, the camera in your back. | the four zones’ `rooms` and `spawn` | The rooms are the builds’ own sizes; each spawn has 3 m and more behind it. |

## The numbers

Draw calls and triangles of the landing view, `scripts/galaxy-check.mjs`, 640 × 360, against the budget row (`src/lib/budgets.js`: 350 calls and 0.8 M triangles at low, 500 and 1.5 M at mid, 700 and 3 M at high).

| world, level | before | after | the row |
| --- | --- | --- | --- |
| Mustafar, low | 149 calls, 461,621 triangles | 149, 461,621 | 350, 0.8 M |
| Mustafar, mid | 138, 498,823 | 140, 501,563 | 500, 1.5 M |
| Mustafar, high | 154, 654,633 | 149, 646,581 | 700, 3 M |
| Bespin, mid (the landing, the check’s view) | 320, 1,010,181 | not run again | 500, 1.5 M |
| Bespin, mid (`surface-shot.mjs bespin -81,134,8,200`, Lando’s spot) | 204, 426,281 | 210, 430,083 (at `-78,141,9,180`) | |
| Scarif, mid (the landing, its maps failing to decode) | 315, 403,713 | not run again | 500, 1.5 M |

- **Mustafar** is under every row. Its counts move by a few calls from run to run on one commit (138 to 143 at mid on `main`; a first run at low read 77 before the world was all in), so the change is inside the noise: the camp’s tents and two barrels are 250 m from the landing. The baseline’s 110 calls at mid (`lab/baseline/surface-mid.json`) is older than the far land’s cover and reads as a breach on `main` too (138 against 110 + 10 %); it is not this lane’s to remake.
- **Mustafar’s models**: 42 MB fetched at mid (38 at low, 113 to 125 at high), under the bucket’s row.
- **Bespin** with its pack is under the mid row; the baseline’s 112 calls was made without the pack and cannot be compared. Three of its maps are not on the bucket (`tex/t_plaza_stair_large_s1024_01_n__normal.*`), as the hand-off already says: the level says so once and draws without them.
- **Scarif** came up once in four runs with its maps asked for (and then because the transcoder could not load in that copy of the site); once a frame failed (below); twice the level was still streaming after twenty-five minutes. With the level’s `tex/` answered 404 it comes up in minutes and its geometry and ground are as they are: the pictures of Scarif here were taken so, and its draw calls so taken (275 to 1,371 by view) say nothing of the real count.
- **Page errors**: none on Mustafar; on Bespin the three missing maps’ one line; on Scarif the failed frame, once.

What could not be looked at: on Bespin, anywhere but the landing platform. A teleport to a spot whose colliders have not streamed in falls to the fall line and is set back on the platform, so every picture taken away from it was of the platform again. The spots there rest on the pack’s own records and the test that holds them.

## What holds it

`src/components/galaxy/surface/sites/edge.test.js` (27 tests): Mustafar’s falls outside the rock, level at the lip and ending in lava; Scarif’s four places on sand of their own with everything they put down on it; on Cloud City the landing, every person and path, every crowd’s whole spread and roam, every door, way out, thing, want and quest gate on one of the level’s twelve open floors and outside what the game stands on them, the things at the floor’s top, each gate a run from the last, and the walk between the wants on the floor all the way; and in all six rooms the camera with 2.5 m behind you as you come in, inside the build’s own walls.

## What was sent on, and what is left

Sent to the session holding the shared engine, none of it changed here. Three landed on `main` the same day (its entry in `landed/galaxy.md`, “The surfaces’ audit, the shared engine’s share”):

- The camera inside picked its room by where you stand, so at any doorway between two rooms it was clamped to the new room’s edge, on your back: the hand-off’s “the dining room’s and corridor’s cameras clip at Bespin’s doors”, the half no `rooms` row could fix (`surface/camRoom.js` now).
- A frame that failed once in four runs on Scarif while its level streamed in, `Cannot read properties of null (reading 'depthTexture')` in three’s `ShadowNode.updateShadow`, after which the world drew nothing (`lib/three/shadowGuard.js` now).
- On a world with no ground an actor did not stop at a floor’s edge (`walker.js`’s `drops` now).

Still open there:

- Every flat piece of a level pack is a floor, and a way out, a quest’s `to`, the teleport and every actor without a `level` take the highest (`lib/level/collision.js`, `walker.js`’s `groundAt`, `scene.js`’s `putAt`).
- A wayside out on Mustafar’s far land stands 4.6 m over the slope under it.

Left, in the hand-off’s “Left” (`HANDOFF-galaxy.md`, “The edge worlds and Bespin, what’s left”): a look at Scarif’s four sand flats and Bespin’s plaza, reactor and carbon spots on a GPU; whether the game’s corridors can be walked from the landing platform to the plaza and on to the east platform; the built carbon chamber inside the game’s works; the palace district; and two asks for Mustafar were there a key (a volcano, a smoke card), which are built in code today.
