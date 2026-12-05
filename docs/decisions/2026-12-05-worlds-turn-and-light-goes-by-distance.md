# Worlds turn, and light goes by distance

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/lib/space/{spin,starlight,year}.js`, `src/components/universe/{systems,lighting,planets,deepspace,neighbourhoods,poses,scene}.js`, `src/lib/three/keySun.js`, `src/components/expanse/scene/{near,rogues,discs,expanse}.js`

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
- **The hand-made worlds do not go round yet.** `systems.js` says what each belongs to and `worldAt(id, t)` where it would be; nothing reads it.

## Consequences

- Draw calls and triangles are what they were at every checked pose (the differences in a run are the traffic passing). No new program: the key’s share is one more uniform in the hook the planets already had.
- A save made beside Marvel, Transformers, Breaking Bad, the Caribbean or Travel resumes where the ship was, one to two thousand from where the world now is.
- The far discs of a system’s planets dim with their share, so a disc hands over to a body as bright.
- Why they do not orbit, measured: every would-be ring is clear of the generated systems (by 1,900 at the least, Transformers’), but three cross a sector’s face (Music’s, Transformers’ and Games’), and a hand-made world’s place is read as a constant by the lanes’ ramps and the regions’ hubs (shared online by id), the parks and the autopilot, saves, the wars, the far stars, the flat map and the generator’s keep-outs (a point, where a ring is wanted). Moving one needs each to follow, a carry for a parked ship and a resume that finds the world again.

## Revisit when

- The gate wants a sun after all.
- The hand-made worlds are to go round: start from `worldAt` and the list in `HANDOFF-universe.md`, Left.
