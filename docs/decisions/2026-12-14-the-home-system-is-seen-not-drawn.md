# The home system is seen, not drawn: no rays, no ghosts, a belt of small bodies

## Context

The owner, 2026-12-14, of the map’s overview against Astra: “why are we not fixing all of these issues as i want tilakpatell.com to replicate astra”. Shot on High before any change (`node scripts/universe-check.mjs --quality high --poses overview,falcon-sun,belt`), the overview had four things a photograph does not:

- **Rays round the sun.** `sun.js`’s corona billboard is Astra’s height law with Astra’s moving field over all four of its falls. Over the far fall (0.77 to the radius) the field stood as twenty rays out to four radii, and the fall itself as a flat orange disc that wide. Astra’s own picture has the same terms but is mapped by one film curve and nothing blooms them.
- **A flat disc.** The photosphere was lit at 1.5 times Astra’s, so its granules and its limb were both past white before the bloom.
- **A grey ring.** `stationOrbits.js` drew one circle a station; the six home stations share one ring, so six lines at 5 % lay over each other, 26 % opaque.
- **A belt of pebbles.** The belt is 2,140 rocks sized against the ship that meets them, the biggest 14.8 units across where the sun’s radius is 110. From 1,800 units off that is a ring of 6-pixel stones with nothing between them.

And on a landing the sun was the painted lens: a halo, a six-point burst, a streak and four hexagonal ghosts (`lib/three/flare.js`’s `PARTS`).

## Decision

- **The sun’s own light is even.** The three falls that hug the limb stay Astra’s; the far one is held to 0.3 of itself; no field unless a scene asks (`streamers`, for an eclipse, nought). The disc is lit at Astra’s own strength, 1. The wide glare stays the lens’s, Astra’s formula (`flare.js`’s `stellarGlare`).
- **The painted lens is off.** A star with no size given takes the glare at `POINT`; the sprites are drawn only where a scene passes `lens: true`, and none does.
- **An orbit is drawn once**, a pixel wide, fading as `1 / (1 + x²)` of the eye’s distance in five of its radii.
- **A belt is mostly small bodies** (`beltFines.js`): 96,000 on High and Ultra, 36,000 on Mid, 12,000 on Low, their sizes by the law a belt grinds itself down to (a count over a size going as its −2.5), each a point lit by the share of its disc the sun lights, and a trace of forward-scattering dust in the home belt’s plane. None is met by the ship; the largest is under its length.
- **The home belt’s rocks are drawn smaller far off**: their own size out to half the band’s radius, down to 0.3 of it by 2.6. What the ship hits is `rocks`, never the picture, and is unchanged.

Other ways were weighed. Shrinking the rocks themselves would change what the ship meets, which `Grown.lean` and `belt.test.js` hold. Leaving the far fall whole and asking the map lane for less bloom would still leave the rays, which are in the corona, not the lens.

## Consequences

- Three more draws on the map (the home belt’s fines and dust, the rim’s fines), all points or one flat ring; one fewer set of lines’ worth of overdraw. The numbers are in the universe’s record.
- A far speck is given a least size (`FINES.floor`), so a belt reads at all from across its system. It is the one place here that is bigger than life, and it shrinks with distance past `FINES.ref`.
- A fine drawn large is a lit, lumpy point, not a mesh: right to about 56 pixels, where it fades as it passes the eye.
- How white the disc reads is the map’s film’s (pull request #2458): at Astra’s strength under that curve it is a gold disc with its granules and a darker limb; under the old shoulder it stays orange.
- The node renderer’s belt (`beltNodes.js`, not drawn by the map today) has no fines.
- The maths is proved in `proofs/Proofs/BeltFines.lean`.
- Not measured on a graphics chip: these containers draw in software.

## Revisit when

The owner wants an eclipse (the corona’s streamers then), a real chip shows the points cost a frame, or the home system’s scale changes so its rocks are no longer a seventh of its sun.
