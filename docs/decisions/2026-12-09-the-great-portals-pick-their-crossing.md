# The great portals pick their own crossing, the ship rides it, and the crawl is gone

## Context

The owner, 2026-12-09: “regardless of ship if we use the major portals (rick and morty universe and star wars universe) it does the animation of that universe and we see this time the ship going through the universe portal and in the hyperspace itself”, “we can see the whole portal”, and “get rid of the a long time ago in a galaxy far far away in favor of the portal directly taking us into the universe”. Shown mocks of the four beats (the whole portal in frame, the ship into the mouth, the ship in hyperspace, straight into the galaxy), they approved them, asking only that the Star Wars tunnel look more like the films’.

Measured that day ([the design](../superpowers/specs/2026-12-09-portal-crossings-design.md)): the gate’s mouth overflowed the 34° chase view for the last second or more of the beam’s haul, its `through` came 228 units out, the page’s jump was the crew’s (the cruiser crossed the Star Wars gate in a green portal), and on the galaxy the crawl froze the page, which let the tunnel go onto the crawl and then “Plotting a course” for about 9 s. At the Rift the chase camera spun with the ship and lost the portal, and the crossing was the flat 2D portal.

## Decision

- **The portal, not the crew, picks the crossing.** Every way through the Star Wars gate plays the films’ hyperspace; the Curve Rift plays the 3D jump in the show’s green (its 2D portal where 3D can’t play). Every other jump keeps its crew’s style.
- **The ship rides it.** The page’s overlay draws a copy of the flown ship in the tunnel (`jumps/styles.js`’s `ride`, `src/lib/jumpShip.js`), held at least `RIDE` seconds.
- **The camera frames the portal.** From the beam’s lock and the Rift’s grab, the camera stands back to keep the whole mouth in view and the ship flies on into its middle (`universe/portalShot.js`, proved in `proofs/Proofs/PortalShot.lean`). Before the lock, a boost still breaks free.
- **The crawl is gone.** `GalaxyIntro.jsx` and its session key `tp-galaxy-intro` are removed. The gate’s tunnel holds up to 20 s for the galaxy to draw, with the galaxy’s loading line in it past 4 s.

## Consequences

- The Star Wars gate looks the same whichever ship is flown, and a long galaxy load reads as hyperspace, not as a loading page.
- The overlay draws a few hundred more triangles for the ride; it draws only while the page under it is covered, so the frame’s total does not rise. The map’s shot adds one sprite.
- The beam’s haul inside the lock is slower than before (about 3.2 s from the lock to the eye, not 0.9 s), and the Rift’s grab goes round about half a turn, not one or more.
- Check scripts that set `tp-galaxy-intro` now set a key nothing reads; they are left as they are.

## Revisit when

- The owner asks for the crawl back, or for a crew’s own crossing at the great portals.
- A third great portal is added: it picks its own crossing the same way.
