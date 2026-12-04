# Every black hole pulls, and a fall into one ends at another; a quasar is drawn as the black hole it is

**Date:** 2026-12-03 · **Status:** accepted · **Where:** `src/components/universe/{maw,pullScene,farSide,blackHole}.js`, `scene.js` (`farWells`, `startCrash`, `bend`, `onSector`), `things/{gargantuans,drawers,shapes}.js`, `places/{cards,park,resolve,around}.js`, `src/components/expanse/gen/{gargantuans,tables}.js`, `expanse/scene/nearThings.js`

## Context

The owner, after [wanted is for crimes](2026-12-03-wanted-is-for-crimes-by-sector.md): make the generated black holes pull, and do what that record left under “Revisit when”. Four things were left:

- **Only the Maw drew the ship in.** A generated black hole looked like it since that record and did nothing.
- **A quasar’s card said black hole** and its drawing was a blinding ball with two cones.
- **A ringworld parked the ship at its middle**: empty space, a ring’s radius from anything.
- **The middle layer’s pulsar and derelict** are drawn at 0.15 and 0.12 of their size (`nearThings.js`) and were parked by the whole of it, so the ship stopped five to seven times too far out to see them.

Measured on the way: about one black-hole sector in five has a lattice thing inside its point of no return.

## Decision

- **A well is the Maw’s rules at any size** (`maw.js`’s `wellOf({ id, at, r, axis })`): reach 10 shadows, no return at 4.65, the same swirl, fall and crew lines. The pull’s speed is **not** scaled with the hole: 8 a second at the point of no return for every one, so the boost (12) outruns any of them. `pullScene.js` tries the Maw, then the hardest of the generated holes drawn near (a gargantuan’s or a quasar’s), then an event’s tide.
- **A fall into a generated hole ends out of the nearest other one** (`farSide.js`: a gargantuan black hole within 12 sectors, fetched while the fall plays), the hull badly worn as when shot down (`wear({ down: true })`, mended at a dock), the note saying whose far side and how many sectors. Where none is near, or it has not come in time, the ship is thrown back out past its own reach. The Maw’s fall is as it was (the page’s crash).
- **No park is inside a point of no return** (`resolve.js`’s `sectorSolids` takes a hole’s as one more solid). A thing inside the pull’s reach keeps its park: a dangerous place, as the Maw’s own is.
- **A quasar is the same drawing by its own numbers** (`gargantuans.js`’s `QUASAR`, `holeOf`): the shadow its solid core always was (0.08 of its size), a disc to 0.6, jets as long as the ones that drain the shields, in a soft glare. It bends the picture and pulls as the others do.
- **A ringworld has a stand** (`gen/gargantuans.js`’s `gargantuanStand`: the middle of its band, six band-widths off): the ship parks there facing the band, and “here” is measured from there. The drawn band no longer turns: its solid parts never did, and a parked ship would be left behind.
- **A middle-layer wonder is parked by what is drawn** (`tables.js`’s `WONDER_DRAWN`, read by the drawing and by `cards.js`): its radius the drawn one, its berth two of them.

## Consequences

- Flying at a generated black hole is now a risk with a way out: boost away inside the reach, or come out sectors off with the hull worn, the new sector charted.
- A quasar is no longer an instanced kind (`shapes.js`); it is built one group each, as the gargantuans are. No shader site is added.
- Three things found on the way and fixed with it: a sector was not charted while a law note was up (`onSector` returned early; a kept note now only withholds the “charted” line); coming near a middle-layer pulsar threw every frame and took the view down (`drawers.js` read a list row’s traits from an entry that has none); and a glow’s quad was turned by the camera’s own rotation though the scene turns the whole map by the ship’s yaw, so every glow was off by that turn, edge-on a quarter of the way round (`drawers.js`, `gargantuans.js`: the camera’s turn as the group has it). The round glow’s texture is filtered, so a wide one is smooth.

## Revisit when

- A park inside a pull’s reach is complained of: `sectorSolids` could take the reach, at the cost of two or three places a black-hole sector parking far from what they are.
- The fall should lead somewhere made for it (a far side that is a place, not the next hole).
- The jets of a quasar should be steered round by the autopilot: they are a drain, not a solid.
