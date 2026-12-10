# A crossing through a great portal is one cutscene, the page’s own ship through it, and the gate flies over the galaxy

## Context

The owner, 2026-12-10, after [the great portals played their own crossings](2026-12-10-the-great-portals-play-their-own-crossings.md): “The ship in the animations looks different than the actual art style/ship in the universe. Also make it like flow more”; hyperspace before the galaxy, then “the ship have a animation flying to a part of it sort of like blast off and then we transition to reaching the planet like normal”; and “look at direction we are facing when we exit and enter the portals … the ships need to look the same like a cut scene … and loading happens in the background of the cutscene”. Asked which blast-off, the flyover: a dive at the galaxy, chased low over its arms, banking out to the system.

The overlay’s ship was a copy with plain classic materials: the map’s livery, house look and ink (each a patch in `onBeforeCompile`) were gone, its metal capped, no sky in it, tone-mapped where the pages are not, and flown low left of a 60° camera where the page has it in the middle of 34°. Each page began as soon as it could and put its ship down facing its planet or portal, so it came out sideways or backwards, often under the cover. The design is [`superpowers/specs/2026-12-10-a-crossing-is-one-cutscene-design.md`](../superpowers/specs/2026-12-10-a-crossing-is-one-cutscene-design.md).

## Decision

- **The page’s ship, in the page’s light, where the page has it.** The overlay copies the ship’s materials with their patches (`hyperspace3d/shipCopy.js`: the page’s `onBeforeCompile` runs, the uniforms it adds kept as the overlay’s own), copies the page’s lights and makes its sky again (`rideLook.js`, through `universe/shared/ride.js`), draws with no tone mapping, and puts the ship at the chase camera’s place (`crossing.js`’s `chasePlace`, held to `flight.js`’s `CHASE` by a test), in a scene of its own.
- **The Star Wars gates ride the films’ tunnel** from the jump on, so their inside loops while the next page loads as every jump’s does.
- **The gate flies over the galaxy** (`crossingFlyover.js`): out of the tunnel, the ship chased down a log spiral over the galaxy’s own disc to the system it will open on, banking one way, slow over the arms and blasting at the end, into a white that fades onto the galaxy’s usual arrival.
- **The page waits for its cue, then plays the way out** (`lib/emerge.js`, `lib/emergeShot.js`): its ship held till the overlay says its way out has begun (30 s at most), then out of its portal nose first, the camera swinging from in front round behind it, control given back once it is.

## Consequences

- The ship through a crossing is the one flown, painted, lit and framed as the page draws it; a page that patches its ship differently is copied as it is, with no list to keep.
- The overlay makes a second space environment while the crossing starts (a few milliseconds, in the time the pull already takes), and links the patched materials’ programs ahead with the rest.
- A gate crossing is about four seconds longer than before (the flyover); its loading still happens under the tunnel, and the galaxy’s first ship waits for the flyover’s end.
- The galaxy’s, the map’s and the Curve’s first frames after a crossing no longer move the ship till the cue: their arrivals are scenes of the crossing, not their own.

## Revisit when

- The owner asks for a crossing changed, or the flyover shortened.
- A page’s ship stops being drawn with classic materials (WebGPU), or the chase camera’s numbers change (`CHASE_VIEW` follows them by its test).
- The galaxy’s disc changes its size or its systems’ places (`crossingFlyover.js` reads them from `galaxy/shared/gateway.js`).
