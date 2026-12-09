# The worlds grow half again, and a sun out-sizes the worlds it lights

**Date:** 2026-12-08 · **Status:** accepted · **Where:** `src/components/universe/{scale,universes,deep,planets,infinityStones}.js`, `src/components/universe/{scale,ship}.test.js`

## Context

The owner, after the rocks grew past the ship: “increase the size proportionally … we want it big but look at the other stuff and make them bigger if needed”. The fandoms’ worlds were drawn at `WORLD_SCALE` 3, 360 to 450 ship lengths across, and the scale’s rules held the order of things: a station far smaller than any world, every deep-space star bigger than every world, and every giant, nebula, binary, black hole and the gate, and the home sun, a fifth past the biggest world (`scale.test.js`).

The home sun can’t grow. The stations’ ring is 140 from it, and its corona needs the ring 1.8 of its radius out (77.8 at most); the ship’s ceiling is 100, and the sun stays 20 under it so a ship can fly over it (80 at most). It is 75. So any growth of the worlds breaks the rule that the home sun out-size them all.

Where the worlds stand, no world is ever beside the home sun. Every world goes round a star of its own out in deep space ([every world goes round a sun](2026-12-06-every-world-goes-round-a-sun.md)), the nearest of them 238,000 from the home sun. The home sun lights the six stations, which it out-sizes many times over.

A world’s way in to land grows with it, from where a ship parks (1.9 radii and 4) to the top of its air (1.2 radii): the biggest’s is 66 long, 7.9 s at the approach speed (9), past the six seconds a landing was held to. A ship let in faster, braking down to the approach by the air (up to the boost, braking at 6), took 6.4 s. But E’s run in ([E flies the ship in](2026-12-08-e-flies-the-ship-in.md), merged the same day) chooses its glide or its plunge by the speed as E is pressed, against `ENTRY.fast` (10): at full throttle a ship let up to 12 would plunge where it had glided. Capped under that line, at 9.5, the braking saved 0.35 s.

## Decision

- **`WORLD_SCALE` 4.5:** half again, 540 to 680 ship lengths across, about six stations. That is as far as the deep-space wonders but two already stood a fifth past the biggest world; past it most of the stars would have to grow too. Glacia grows from 80 to 110. The Twins’ second sun grows from 42 to 56 and its first from 60 to 66, so the point they go round is still inside the first, as it was: a ship flown at their middle meets a sun, not the gap. They stand 270 apart, not 230.
- **A sun out-sizes every world it lights**, by a fifth: each world’s star, by `lighting.js`’s `litBy`, and never a neighbourhood’s glow. This replaces the home sun out-sizing every world; the home sun stays held to its ring and the ceiling, and to 3.5 times the biggest station.
- **The approach stays as it was**, full throttle by a world at most 9, under a landing’s line, so E pressed at full throttle still glides. A bigger world takes longer to fly into, by its longer way in.
- **A landing is held to the way in at the approach, and a second**, and under 8.5 s, in place of six seconds flat (`ship.test.js`).

## Consequences

- Each world is reached from where it parks in up to 7.9 s at full throttle (Transformers’ Cybertron, the biggest), arriving at 9. The small worlds of the Rick and Morty sector take 1.5 s, as before.
- The Infinity Stones grow with Marvel’s world, a fifth of its radius across (0.13 before), and are solid: six balls on their ring (`infinityStones.js`, `planets.js`’s `orbitSolids`, joined into the scene’s step).
- Lanes laid about a world are laid by its reach, so those of the grown worlds and Glacia moved. The level-ship fixture (`fixtures/lanes-level.json`) was taken again for those lanes alone, and every lane laid about the ship came out as it was.
- A region’s beacon is its members’ middle, weighted by their reach, so six beacons moved: the Twins’, Ember’s, the Maw’s, Halcyon’s, the Cradle’s and the Veil’s (the Veil’s by 920). Every world’s ramp moved out with its reach, ids and all (`__fixtures__/nodes.json`, noted in `waypoints.test.js`).
- Civilians round a grown world pass further from a ship parked there. The shock test now puts its fight where a calm civilian came nearest, 56 off, not beside the ship.

## Revisit when

- The stations’ ring moves out past 190, or the ceiling rises past 126, so the home sun could out-size every world again.
- A world comes to go round the home sun.
- A world grows past what its own star out-sizes by a fifth, or the worlds are to grow again: the stars come next.
- E’s run in judges by the speed at the air rather than as E is pressed: then a ship can brake in from the boost, and a landing is back under seven seconds.
