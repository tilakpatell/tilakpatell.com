# Rick’s portal is the Curve’s loading: the cruiser’s launch goes straight to /curve under its flume

## Context

The owner, 2026-12-18: “dont do a loading screen after the portal the portal shoukdl be the loadin screen and lead to the portal tunnel while it loads in the background etc”.

The cockpit’s launch flies on in its cruise while what it comes out on is made, instead of flashing onto a loading card ([the decision](2026-12-11-the-intro-flies-on-while-the-map-is-made.md)). The cruiser’s comes out in Rick’s dimension, the Curve, which became a page of its own (`/curve`). But the cruiser still waited on the universe map: the map was made, so it skipped its flume, flashed onto the map, met the arrival’s card, and was taken on through the map’s gun portal to `/curve`, whose own card then showed. And the page under the cockpit is covered (`html[data-covered]`), which holds a world’s frames still, so the Curve could not have drawn under the flume had the cockpit waited on it.

## Decision

The portal is the Curve’s loading. The cruiser’s launch always flies its flume, a beat at the least, and on till the Curve has drawn; it takes the page straight to `/curve` as the cruise begins, uncovered under the cockpit, with the ship kept first, and clears onto the Curve drawing. Nothing goes by the map, and no card follows the flash. A page’s loading card stays down while a portal covers it, the cockpit’s or a jump’s, and comes up only if the portal lets go first.

## Consequences

- One screen after the portal: the Curve. The flume is seen on every launch through it, also onto a Curve already drawn.
- The Curve is made while the cockpit draws over it, on the same chip; its prepare already went a slice a frame, and the cockpit draws at the screen’s rate.
- The map’s note of an arrival (`lib/arrival.js`’s `noteArrival`) is kept for a sector with no page of its own, and no launch writes one now.
- Esc, or the cruise’s 20 s, still clears onto the Curve’s own card; where WebGL fails the plain jump to lightspeed goes on to whichever page the launch had gone to.

## Revisit when

- Another vehicle’s launch goes on to a page of its own (`awayPath` gains a row), or the Curve becomes a part of the map again.
- The Curve made under the flume costs the cockpit frames on a weak chip: then hold its prepare off the chip for the launch, as the map’s is (`lib/foreground`).
