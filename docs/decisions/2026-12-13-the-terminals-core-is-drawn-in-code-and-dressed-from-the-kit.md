# The Terminal’s core is drawn in code and dressed from the station’s kit, and it adds no light

## Context

The Terminal station was to become a mainframe ([the design](../superpowers/specs/2026-12-13-home-stations-lived-in-design.md), part E; lane H6 of [the hand-off](../superpowers/HANDOFF-home-insides.md)): a server hall in cold and hot aisles, a round core chamber with the data core over a well, the operator’s den, the cooling plant. The design’s order for a model is the repository, then Meshy, then CC0 from the web. Three things were known when part one was built:

- The session could not put the owner’s Meshy key in place (the step was refused by the session’s permissions), so nothing could be generated; the lane’s 900 credits are unspent.
- The repository already holds the racks, the old terminal and the station’s kit, Quaternius’s Modular Sci-Fi MegaKit (CC0), of which the walls use a dozen pieces and leave the rest: fans with their propellers, vents, pipe columns, pipe runs, trusses, rails, cables, drums, a standing console, a round platform.
- A light added to the scene makes every material in it again (`places/insideLight.js` adds none for that reason), and the light is the shared system’s to bring (`places/homeLights.js`, lane F3).

The ways open for what stands in the new rooms:

- **Wait for Meshy.** The core, the chillers and the consoles as generated models; nothing until the key is in a session’s hands.
- **Boxes and cylinders in code.** Everything now, and it would look like a stand-in.
- **The kit’s unused pieces, and code only for what must move.** The same trim sheets as the walls, so the props belong to the room; the core itself, whose whole point is that it scrolls, turns and pulses, built in code.

And for the round chamber: `round: true` in the rooms library (24 wall segments, drawn by the shell as they come) or a square room with a drum drawn inside it.

## Decision

The third. `scripts/home-terminal-kit.mjs` cuts twenty-two more pieces from the MegaKit with the kit’s own builder (`scripts/inside-megakit.mjs`, given the list of pieces) into `public/models/universe/home/terminal/kit.glb`, its sheets at 1,024 (512 on low): the station’s kit already holds the same sheets at 2,048 for the walls, and these pieces are small. `home/terminalScene.js` merges every still piece into one mesh a room a material and builds the core, the well, the aisles’ glass, the scopes and the flows in code, all of it unlit where it glows. No light is added: the core’s pulse is a glow that swells (a halo, the deck’s spill, the well’s foot), and becomes a real lamp when `homeLights.js` gives the station its pool.

The chamber is `round: true`: the shell draws its 24 segments with a pillar at each joint, which reads as a drum without another wall drawn inside it. Its well is square (a round room’s own floors are boxes), railed and lipped in light.

## Consequences

- Part one needed no credit and no new art style: the plant’s fans, the trays and the rails are the walls’ own metal.
- A visit to the Terminal downloads 3.0 MiB more on mid and up (1.3 MiB on low), fetched as you dock there, not with the map.
- The consoles and chillers are kit pieces put together, not models made for the place. The Meshy pieces a visitor would stop at (the core’s housing, the operator’s desk, a chiller) are still owed and are written in the hand-off, with the lane’s credits.
- The core throws no light on the rails or on you until the light’s lane lands; the room is lit as every room is, by the three lights indoors.
- `scripts/inside-megakit.mjs`’s `buildKit` takes a list of pieces: any station can cut its own from the same pack.

## Revisit when

A session has the Meshy key in hand (the core’s housing and the desk are the first to make), or `homeLights.js` is on `main` (the pulse becomes a lamp and the glow’s swell is turned down to match).
