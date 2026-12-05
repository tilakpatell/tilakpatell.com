# Worlds turn, and light goes by distance

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/lib/space/{spin,starlight,year}.js`, `src/components/universe/{systems,worldsNow,worldCarry,lighting,planets,deepspace,neighbourhoods,poses,scene}.js`, `src/components/expanse/gen/keepOuts.js`, `src/lib/three/keySun.js`, `src/components/expanse/scene/{near,rogues,discs,expanse}.js`

## Context

The owner’s ask, in his words: “Make it so planets spin and each planet including our custom planets is in a proper solar system etc. and planets that don’t have a star see the light reflection off as they don’t have a sun to illuminate him and different distances give different light amounts and speeds of orbit etc”.

What the map did, read from the code and looked at in a browser on `main` at `70aeb7cf`:

- **Spin.** The hand-made planets turned about the map’s up, upright, each pilot from their own page’s clock. Generated planets, moons and rogues did not turn at all.
- **Light.** The key light was the same strength anywhere within 36,000 of a star, so every world was lit alike. A generated planet took its star’s colour whole wherever it went round. Its day side was worked out in the map’s axes and read in the world’s, so it swung round with the ship’s heading and seldom faced its star.
- **No star.** A rogue was lit as a sun’s world from the strongest star in reach, never under 0.45 of one. The Wanderer, “no sun of its own”, was lit from the home sun at the giants’ strength.
- **Systems.** The fandoms’ worlds sat about 5,700 from their landmark star, all at one distance. Five are lit by a glow with no star drawn. No hand-made world goes round anything; generated ones do, on the shared clock.

## Decision

- **A world’s spin is its id’s** (`lib/space/spin.js`). A day, a lean and which way the axis leans, hashed from the id; whole turns in the shared clock’s 65,536 s cycle, so every pilot sees the same face and the angle keeps its precision. Hand-made planets lean their spinner and turn by it; generated planets, moons and rogues turn their whole body, a ringed one upright in its ring. A station and the gate stand still.
- **Light falls by the square, between two ends** (`lib/space/starlight.js`). `lightShare(dist, full)`: 1 at a star’s full distance, (full / dist)² past it, held between 1.3 and a twenty-fifth. A generated star’s full distance is a few of its own radii by its class, so one system runs from a bright inner world to a dim outer one.
- **The map’s key goes by it too** (`lighting.js`). Each star has a `full`. The home sun’s is 1,000, so the home system is lit as it was and the Core beyond is in its dusk. The floor stays: deep space is never black.
- **Each hand-made world takes its own share** (`systems.js`, `keySun.js`). The key light is one light, as strong as where the camera is makes it. A world’s share is by its own distance from its own star, handed to its material as a ratio, so a near world is bright and a far one dim whatever the camera does.
- **The fandoms’ worlds are laid at their own distances.** Hero Reach at 4,100, 5,700 and 7,500 from Ember; Earthside at 4,100, 5,500, 6,800 and 8,200 from Halcyon. Same ids, same directions from their star, the lane fixtures rewritten with them.
- **No star, no day side.** A rogue and the Wanderer show by the light of space: two faint lights from opposite ways, leaned to the colour of the space they are in. A rogue among a star’s worlds takes that star by the square, with no floor under it.
- **Three suns where three glows were** (the same day, a second pull request). Middle-earth and the Wizarding World go with Vesper, Music with Chorus, Rick and Morty’s world with Schism: stars drawn, places on the map, clear of the nebulae’s gas, each lighting as far out as its worlds so they are lit as they were. A region keeps the id, name and hub it had (`regions.js`, the wonders’ `sun`). The Star Wars gate keeps the Maelstrom’s glare: it is a gate and no world, and a sun beside its vortex would read as a second place to fly to. A world’s card says its system (`systemLine`).
- **Six hand-made worlds go round their stars** (the same day, a third pull request, lane W4). Earthside’s four round Halcyon and Marvel and Invincible round Ember, level with the map, on the ring each was laid on, whole turns of a cycle of 2^22 s by the generated worlds’ own law (`lib/space/year.js`’s `worldRevs`): years of 1.6 to 4.4 days, 0.13 to 0.19 units a second. `systems.js`’s `worldAt(id, t)` is where each is; `WORLDS_ORBIT` is the one switch. The clock is the shared one, so every pilot has a world in the same place at the same moment and nothing is sent.
- **A world’s place is one array, moved in place** (`worldsNow.js`). `layout.js`’s `POSITIONS[id]` is where a world is now and `LAID[id]` where it was put. Whatever held a world’s place by reference follows by itself: the ship’s solids, parks and goals, the nav map’s destinations, the chart’s marks, the far stars. What took a copy rides with its world instead (`ride`): a ramp keeps its id, its name and its offset; a traffic lane round a world goes with it while it is flown; a war’s line turns with its world, the same way out from its star. A region’s beacon stands still: each is clear of every ring.
- **What is at a world goes with it.** A ship parked, coming in, landing or on foot is carried (`worldCarry.js`, the generated planets’ own rule); the foot scene’s ground, the ship where it stands and the camera go as far (`footScene.js`’s `follow`); a save resumes at the same offset from where the world is now (`arrival/where.js`’s `shipNow`), `tp-universe-where` the shape it was. With motion reduced the worlds stand where the visit found them. A held pose puts them where they were laid, so a pose’s picture is the same on any day.
- **The generator keeps a ring clear, not a point** (`expanse/gen/keepOuts.js`): the band a world sweeps, made from its laid place and its star, never from where it is now, so a worker and the page make the same space at any hour.
- **A world whose ring does not fit is held still, and says why** (`systems.js`’s `HELD`). Transformers, Music and Games: the ring crosses a sector’s face. Middle-earth and the Wizarding World: the ring runs through the Veil’s gas. Rick and Morty’s world: its portal stands on its ring. The Curve’s ten: its sun is off to one side of the pocket, so seven rings would leave it and one would sweep the Citadel. Aurelia and Glacia: wonders, and nothing carries a wonder. The stations and the gate by the owner’s ruling.

## Consequences

- Draw calls and triangles are what they were at every checked pose (the differences in a run are the traffic passing). No new program: the key’s share is one more uniform in the hook the planets already had.
- A save made beside Marvel, Transformers, Breaking Bad, the Caribbean or Travel resumes where the ship was, one to two thousand from where the world now is.
- The far discs of a system’s planets dim with their share, so a disc hands over to a body as bright.
- No generated system moved for the rings: of the 136 sectors round the neighbourhoods and the Core, 134 are the same byte for byte, and in the two that hold the rings ten small generated things that lay in a band are gone (slots 1380 and 2201 of `E:2,-1`; 2590, 3011, 3389, 3411, 3789, 3810, 3811 and 4211 of `E:1,2`). The old middle layer’s fingerprints hold.
- A fight that breaks out at a world’s ramp is fought where it began: its ships keep clear of the world as of any solid, and the world goes on. Another pilot’s parked ship is drawn from the poses they send, so it sits up to a ship’s length behind its park between two of them.
- A save made beside one of the six before this resumes beside it still: it is told by lying nearer the world’s laid place than where its time would put the world.
- Draw calls and triangles as they were (`evidence/worlds-in-orbit/`).

## Revisit when

- The gate wants a sun after all.
- A held world is to go round: re-lay its neighbourhood so the ring fits (`HANDOFF-universe.md`, Left, has each one’s measure), take its why out of `HELD`, and `worldRings.test.js` says whether it sweeps anything.
