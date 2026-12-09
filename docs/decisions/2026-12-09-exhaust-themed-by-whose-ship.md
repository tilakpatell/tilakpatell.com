# A ship’s exhaust is themed by whose it is, true to its film or show, and a boosting flame stops short of its ship

## Context

The owner, 2026-12-09: “Improve the exhaust flames so it looks like sparks are coming out or like for star war vehicles its like star wars stuff and for rick and morty its that themed from the vehicle. Show me first”. A first take was shown as clips, every hero ship shedding particles: Star Wars ion streaks, glints and arcs, Rick’s portal-fluid sparks, bubbles and rings, the RV’s embers.

The owner, seeing it: “Can you research the shows and clips from youtube and stuff? I dont think star wars would have like sparks but the rv would and idk if bubbles fit rick and morty”. What was found ([the evidence](../superpowers/evidence/exhaust-sparks/README.md)):

- **Star Wars.** On film a sublight engine is a steady glow in its own colour, never a spray. ILM’s account of Rogue One’s engines ([ILM](https://www.ilm.com/creating-the-blockade-runner-engine-look-for-rogue-one/)): the original film’s hue, an organic flicker inside each engine chamber with every engine out of step, and a few crisp lens flares.
- **Rick and Morty.** The cruiser’s thrusters are two trash cans on ducts. In the official clips looked at it flies with no plume to speak of, and never bubbles. The effect the show puts on its travel is the green portal swirl. No shot of the cans firing was found, so this is a reading of the show.
- **The RV** is a camper with a rocket strapped on: a rough fire suits it.

Then, of the flame itself: “dont make the exhuast so long when its super long it looks werid … the flame is what i mean by exhuast”. The boost’s Engine burn ([its decision](2026-12-09-the-boost-look.md)) had the flame reach 1.8 times past its cap, 1.2 to 1.7 of its ship.

## Decision

What comes out besides the flame follows whose ship it is (`exhaustSparkRules.js`, drawn by `exhaustSparks.js`):

- **Star Wars ships shed nothing.** Each engine holds a flare: a white core, a halo in the engine’s colour flickering out of step with the next, and a thin anamorphic streak, seen only looking into the engine and brighter boosting.
- **Rick’s and the Council’s ships** shed green portal-fluid sparks that wind round the flame and, boosting, portal swirls. No bubbles.
- **The RV and a strapped-on rocket** shed embers: white-hot sparks cooling to red, and slow embers.

A boosting flame grows to its cap and stops (`engines.js`’s `BURN.reach` 0, `FLAME_CAP` 0.75): two thirds to four fifths of its ship at the full of the boost, where it was 1.2 to 1.7. The burn keeps its heat, width, glow and diamonds. This answers the boost’s decision on the burn’s length alone.

## Consequences

- One instanced draw more while a hero ship burns, over its flames; a ship’s particles fit one pool (`SPARK_POOL` 1,408, `proofs/Proofs/Exhaust.lean`’s `pool_room`).
- Every ship’s flame is shorter boosting, the traffic’s and the galaxy’s too: they share `engines.js`. At cruise the X-wing’s and the cruiser’s are a tenth shorter; the Falcon’s and the RV’s are as they were.
- The heat haze runs along the capped flame (`shipExhaust.js`’s `plume`, `burnReach` now 1).
- The maths is proved (`proofs/Proofs/Exhaust.lean`; `Boost.lean`’s `burn_full_length` restated).
- Seen in software GL only: the flare’s streak and the swirls under a real chip’s bloom.

## Revisit when

- The owner wants the flame longer or shorter again, or a flash as the boost lights.
- A clip of the cruiser’s thrusters firing shows a look of its own.
- The traffic’s ships (TIEs, Council saucers) are given their crews’ themes.
