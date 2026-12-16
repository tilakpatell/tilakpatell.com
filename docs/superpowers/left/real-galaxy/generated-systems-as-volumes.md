# Generated systems as volumes

Handed to this lane on 2026-12-16 when the home solar system lane closed. Its pull requests #2950 (the main belt) and #2951 (the Solar System as a volume) were closed unmerged, so `mainBelt.js` and `outerSystem.js` are not on `main`. Their laws (Kepler sampling, resonance gaps, shells) are on the branches `claude/main-belt` and `claude/solar-volumes`.

The owner asked that generated systems (Astra’s and the galaxy’s) be laid out by the same physics as the home system: a disc with real scatter, tilted and eccentric orbits, belts where resonances allow, and debris and comet clouds as shells, never everything on one plane. Today:

- `src/components/expanse/gen/astraSystems.js` gives each planet its Astra inclination but caps its height at 40 units (`Math.min(40, orbit · sin i)`). The orbits run out to about 2,940 units, so the cap flattens every tilt over about 0.8°.
- `src/components/expanse/gen/belts.js`’s belts are flat bands 5 to 16 units thick (`BELT.thick`).

Measured 2026-12-16: lifting the cap alone fails 35 tests, all of them guards that a sector is made exactly as before: `gen/fingerprint.test.js` (1), `gen/space.test.js`’s legacy prefix (24) and `shared/links.test.js`’s shared links’ digests (10). Each planet in every system moves, so a shared link opens a different place and two pilots at one address could disagree.

So it is built with the real-scale relayout (B2.3, [its left file](the-real-scale-relayout-waits-on-the-flip.md)), on the same terms: behind a switch of its own, the generator byte-equal while off, old ids resolving, and the digests retaken only when the switch is turned on, with why. The relayout replaces `astraSystems.js`’s law with `lib/space/milkyway.js`’s, and the volumes come with that law: true inclination and eccentricity, belts as tori from the closed branches’ Kepler sampling, and the comet shells.
