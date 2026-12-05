# Generated orbits keep Kepler’s law, and a system goes round one way

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/components/expanse/gen/{orbits,companions}.js`, `src/components/expanse/scene/belt.js`, `src/lib/space/year.js`

## Context

The owner’s ask, in his words: “Make sure the planets and having orbits and physics is also correct. Like nuber of planets and the existing generated ones are correct with orbits and how they go around their star.”

Measured over the 3,559 systems of sectors −7 to 7 (`addBodies(makeSector(…))`) on `main` at `340cc3ee`:

- **Which way.** All 13,668 planets went anticlockwise seen from above (`orbitAt`: right-handed about +Y), and so did the stations and the belts. All 25,148 moons (`moonAt`) and all 1,021 companion stars (`companionAt`) went the other way. Every moon was retrograde to its own planet.
- **How fast.** `revsFor` gave whole turns in the 65,536 s cycle, at least one. That rounded every year past about 1,900 out to the same one turn (1,797 planets), and gave 1,566 of 10,109 neighbouring pairs the same year. Against Kepler’s (a₂/a₁)^1.5, a neighbour’s period was off by 9% at the median, 34% at the ninetieth percentile and 83% at the worst.
- **How many.** One to seven planets are drawn and the edge at 2,600 out trims a few, for a mean of 3.8 whatever the star’s class. A card’s count is `planets.length`, which is what is flown. This was right and is unchanged.
- **Elsewhere.** The hand-made worlds already took the law over 2^22 s (`year.js`’s `WORLD_CYCLE`, `worldRevs`). The deep stars’ planets keep it exactly (`deep.js`’s `orbitPeriod`), and the Twins swing round their balance point at `apart` all the way round. Each of those systems goes round one way.

## Decision

- **One way round.** `moonAt` and `companionAt` run back from their phase, so a moon goes round its planet and a companion round its star the way the planets go. Every place at t = 0 is where it was; only the direction changes.
- **The law in sixty-fourths.** `revsFor(orbit)` is turns a cycle in whole sixty-fourths: `round(4 · 64 · (1000 / orbit)^1.5) / 64`, one sixty-fourth at the least. `turnAt(revs, t)` takes the phase over 64 cycles (2^22 s, the hand-made worlds’ `WORLD_CYCLE`), so the end meets the start with no jump. `revsFor · 64` is `worldRevs`, so the generated and hand-made worlds keep one law, and `year.js`’s `revsAt` moves with it (`near.test.js` holds the three together).
- **Nothing laid moves.** Ids, orbits, extents and the fingerprinted sectors are untouched; a body whose turns a cycle come out the same (an orbit of 1,000 or 250) is exactly where it was. `companionAt` and `belt.js` turn by `turnAt`.

## Consequences

- No two neighbours share a year. A period is within 1.3% of Kepler’s at the worst, 0.13% at the median. The same 3,559 systems measured again: every moon and companion anticlockwise.
- Almost every generated planet, moon and companion is somewhere else on its orbit after the change, once: the old whole turns were the law to within one 128th only by chance. Nothing remembers where one was: a save resumes at an offset from where the body is now.
- A year no longer meets the start of the spin’s 65,536 s cycle every cycle, only every sixty-four. Nothing reads them together.
- **Still wrong, and left:** neighbouring planets are laid closer than their moons reach (the belts’ note in the hand-off says the same: three systems in four). 6,836 pairs’ reaches overlap. Over four cycles, 102 of 150 sampled pairs had a moon pass through the next planet or one of its moons. The only physical fix is to space the planets by their reach, which moves the fingerprinted layer and drops outer planets past the edge. That is the generator’s owner’s to choose.
- **Still on the page’s clock:** the deep stars’ planets and the Twins (`scene.js`’s `movePlanets(t)`, `moveBinaries(t)`), so they restart where they were laid on each load and differ between pilots.

## Revisit when

- The generator is re-laid (a new fingerprint). Space planets by their reach then.
- A body needs a year longer than 2^22 s (an orbit past about 40,000), where one sixty-fourth a cycle stops being the law.
