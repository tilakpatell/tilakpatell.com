# The real-scale relayout (B2.3): the plan

The real galaxy lane, 2026-12-16. This replaces the order in [the expanse plan](https://github.com/tilakpatell/tilakpatell.com/blob/claude/real-galaxy-expanse-astra/docs/superpowers/plans/2026-12-15-the-expanse-is-astras.md)'s B2.3. The flip landed (#2698), the three-dimensional ceiling landed (#3073, #3098), and the Solar System lies at its real tilt (#3121). The terms it was approved on still hold ([its left file](../left/real-galaxy/the-real-scale-relayout-waits-on-the-flip.md)): behind a switch of its own, byte-equal while off, old ids resolve, multiplayer contents the same by address, density measured from the arrival, and hooks agreed with the deep-space and sky lanes first.

## What it is for

The size audit ([2026-12-16](../evidence/real-galaxy/2026-12-16-size-audit.md)) left three outliers that only this can close. A generated Earth-sized planet is drawn 3.3 times smaller than home's Earth, and a generated Sun-like star 8.7 times smaller than the Sun. A generated system is 50 times smaller than the home system. On today's map a home-sized star puts its first orbit about 5,750 units out, and generated systems are 10,900 apart. So true bodies need systems spread apart.

## The shape

- **A system is an island.** It is laid on `lib/space/milkyway.js`'s law, the home system's: `starRadius`, `orbitOf`, `bodyRadius`, `moonOrbitOf`. It stands where Astra's star stands. Neighbouring systems are about `NEIGHBOUR_LY` (5 light-years) apart, mapped by the law between systems (`universe/sizes.js`'s `betweenSystems`), not by `U`.
- **Each system has its own band.** It runs along its plane, at its seeded inclination to the galactic plane, as the Solar System's does (`ship.js`'s `bandAt`: the band a point is in, with its own `up`). Its star lights a level deck from that angle, and between systems the map's band holds.
- **Volumes.** Orbits keep their true inclination and eccentricity, without the 40-unit height cap. Belts are tori with resonance gaps, and comets form shells ([generated systems as volumes](../left/real-galaxy/generated-systems-as-volumes.md); the Kepler sampling is in `universe/mainBelt.js` and on `claude/solar-volumes`).
- **The jump.** The jump crosses between systems; it is timed, not flown (`nav.js`'s `HYPER`, `milkyway.js`'s `jumpSeconds`).

## The pull requests, in order

1. **The switch and the island law.** `expanse/gen/astraSystems.js` lays a system by `milkyway.js`'s law behind `REAL_SCALE` (off). Tested: off, every digest is byte-equal (`fingerprint.test.js`, `space.test.js`, `links.test.js`); on, bodies are true to home's (`sizes.test.js`'s generated rows come to 1).
2. **A system's band.** `bandAt` reads the nearest system's plane and inclination with `REAL_SCALE` on. Tested: a ship flies from one system's band to the map's band and into the next.
3. **Spacing.** Sectors are laid at the island spacing with the switch on. The readers that assume systems lie within a sector of each other are restated to what each asks: the streaming grid, `expanse/scene/expanse.js`'s `FAR` and `MOST_REACH`, nearest-system searches, the roster's `NEAR`, and the protocol's `SEC_FAR`. Old ids resolve through `oldIds.js`. Density is measured from the arrival, before and after.
4. **Volumes.** True inclination and eccentricity, belts as tori, comet shells.
5. **The switch on.** The digests are retaken with why. Pictures come before and after (a PICTURE REQUEST on #3001), and the size audit's generated rows close.

## The hooks to agree first

- **The sky and the star field.** The sky's stars are in sector units today (`sky/stars.js`, `starField.js`). With systems 5 light-years apart, the sky is drawn from the stars' real places. Which lane owns `sky/` today is to be found on #3001's INDEX.
- **Deep space.** Nebulae are sized by `betweenSystems` (#3040), so their size follows the spacing when it changes. The deep-space places stay where they are.
- **Multiplayer.** Rooms and poses are keyed by address, and an address stays an address. Only where it is drawn moves.
