# Every world goes round a sun

**Date:** 2026-12-06 · **Status:** accepted · **Where:** `src/components/universe/{systems,worldsNow,worldCarry,deep,neighbourhoods,regions,deepspace,scene,nav,pull,sectorPortals,portalSpill}.js`, `src/components/universe/arrival/where.js`

## Context

Six of the hand-made worlds went round a star, and the stations went round the home sun ([the stations](2026-12-05-the-stations-go-round-the-home-sun.md)). Every other world with a star was held still, each for a measured reason (`systems.js`’s `HELD`, `worldRings.test.js`): its ring crossed its sector’s face, ran through a nebula’s gas, swept a wonder or a beacon, or would have left the Curve’s pocket. The Star Wars gate had no sun, by choice, and the Wanderer was a rogue of no star’s.

The owner’s word, 2026-12-06: “Make sure all worlds have a sun (including custom ones) and they orbit and properly have physics and stuff dealing with it. its a real universe (inclduing the home system which should orbit the sun etc).”

## Decision

- **Every hand-made world has a star and goes round it**, on the shared clock and the law the six went round by: 32 worlds, `HELD` empty. The fandoms, the Curve’s ten, the gate, the stations, and the home sun’s three giants and rogue (Aurelia, Glacia, the Wanderer).
- **Where a ring did not fit, the thing in its way moved, not the world**, so a world’s laid place, its links and its lanes hold:
  - Hero Reach’s middle is 2,500 further from its sector’s face, Ember and its worlds with it, so Cybertron’s ring (7,445) stays a keep inside the face.
  - The Veil drifted 15,000 from Vesper, the way it lay, so its gas clears Middle-earth’s and the Wizarding World’s rings.
  - Chorus moved in beside Music, 4,000 off it, away from the Cradle and the sector’s face (Music keeps its 3,900 from every place), its light’s `full` 4,100 so Music is lit as it was.
  - The Curve’s Sun is over the Citadel, so the Curve’s ten each go round it on a ring of their own inside the pocket.
  - The Rift’s beacon stands by Schism, its sun (`neighbourhoods.js`’s `beacon`), where the middle of its members fell on the world’s ring.
- **One world moved.** Glacia is 26,500 from the home sun, past Aurelia (it was 21,800, 400 from Aurelia’s ring). Games keeps its place and goes round the Twins across its sector’s face, into the Twins’ own sector, both the Arcade’s.
- **The gate has a sun: Lodestar**, a new white star where the Maelstrom’s glare came from (the neighbourhood’s light, which it replaces), brought under the ceiling. The gate goes round it 7,300 out, a year of 3.7 days.
- **The Wanderer is caught by the home sun** (`deep.js`’s `star: 'sun'`), its farthest world, 40,000 out, a year of 49 days. A rogue named a star is a planet of it; one with none stays a rogue, as the Expanse’s do.
- **What rides with a world goes with it.** The portal into the Curve rides with Rick and Morty’s world (`worldsNow.js`’s `RIDES_WITH`), and so do its spill, its drawn face and the Curve Rift’s spiral; the Maelstrom’s spiral goes with the gate. A wonder world’s own `at` is moved in place, as a body’s `POSITIONS` is, and its drawing, its name, its solid and its carry follow it (`deepspace.js`’s `followWonders`, `worldCarry.js`’s `wonderBody`).
- **Its physics are the six’s**: a ship parked or flying beside one is carried with it, it is met as a solid where it is, the heat and the light are by its distance from its star, and a save beside it resumes where it is now (`arrival/where.js`’s `ROUND_LAID`).
- **The generator keeps every band clear, and turns away no more than it must.** A new system keeps out of a band by its whole reach, where a place’s sphere is kept by its claim (`expanse/gen/space.js`): Middle-earth’s ring was the first to meet a system whose claim cleared the band and whose planets did not. A comet keeps out of a band by its path itself, its size and tail on, as it does of the arrival’s clearing (`extras/systems.js`): kept off by the sphere its whole path fits in, Aurelia’s band turned away a comet that never comes near it and renumbered the fifteen after it. Where neither met a band before, the same systems and comets are made: the sectors of the six worlds that went round on `main` are as they were.
- **A neighbourhood keeps its place; its world goes round inside it.** Its middle, its region’s beacon and the chart’s name for it stand still, and the follow guards name them (`worldsFollow.test.js`, `worldsFollow.scenario.test.js`).

## Consequences

- A save made beside a Hero Reach world, or beside Glacia, before this resumes about 2,500 off where it was, by the world’s new place. No key is reshaped.
- The generated sectors where the neighbourhoods moved or gained a star are made again round their new places (Hero Reach’s, the Maelstrom’s, the Arcade’s): the keep-outs follow the moved stars and gas, and each world keeps its ring band clear. The Core’s systems, planets, moons, stations, lists and wonders are `main`’s; 59 of its things, which lay in the bands the home sun’s giants and the Wanderer sweep (37 rocks, 6 ice, 7 derelicts, 6 rogues, 2 relays and an outpost), are made no more, and every other thing keeps its id and its place (`links.test.js`’s `things` digest for `E:0,0` taken again). A shared link to one of the 59 no longer finds it.
- The asteroid belt still does not go round, and there is no pull of gravity: a world goes round on its ring, and a ship is carried, not pulled.
- The deep stars’ own planets keep their own orbits, as before.
- Nothing more is drawn. At their laid places a pose draws what it did on `main`, apart from the traffic and the pace’s bloom. Held at one time, a world that was held is seen from where it now is, against another part of the sky: at the Wanderer that brings the home sun into view, three meshes and 10,000 triangles more (`evidence/every-world-in-orbit/`).

## Revisit when

- A world is to stand still again: put it in `HELD` with its reason; `worldRings.test.js` and `systems.test.js` read it.
- A new world is laid: `worldRings.test.js` says whether its ring fits, and what it sweeps.
- The owner wants gravity: a pull by mass, not a ring.
