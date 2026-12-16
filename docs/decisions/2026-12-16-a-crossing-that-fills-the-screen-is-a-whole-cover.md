# A great portal's crossing that fills the screen is a whole cover, and the galaxy and the Curve leave their picture out under one

## Context

The owner, 2026-12-16: “the animation tunnels are laggy”. [The slower beat](2026-12-13-a-covered-world-draws-at-a-slower-beat.md) left out the crossings, whose cover is the portal's own picture. [The map's picture left out under a jump's dark](2026-12-16-the-map-leaves-its-picture-out-under-a-jumps-dark.md) gave a world with no `step` the runtime's `unseen`, and the map uses it, but "the galaxy and the Curve take no notice yet". Those two are the worlds a crossing hands over to. Counted in software GL with `scripts/tunnel-cost.mjs` (the map's jump, Low, an X-wing): the map rendered under every frame of the dark, 95 to 158 draw calls, against 2 to 8 for the tunnel itself. The gate's crossing: the overlay draws 85 a frame, and the galaxy is being built under it.

## Decision

A crossing says the page is hidden whole (`setScreenOpaque`) while its picture fills the screen (`crossing.js`'s `crossCovered`), and says so off `OPAQUE_LEAD` (100 ms) before the picture starts to lift, as the jump does. The galaxy and the Curve read `unseen` as the map does (`render(ms, now, unseen)`): stepped every beat, their picture left out of the beats nobody sees, their first frame always drawn.

## Consequences

Under a crossing's cover, and under a jump over the galaxy or the Curve, three beats in four go without the world's picture. The picture the cover lifts off is still fresh, since the beat after the cover is never unseen. What a page does only in its render (a shadow's fit, a probe's face) happens a quarter as often there.

## Revisit when

A capture on a real chip shows a stale frame as a crossing lifts, or a crossing's picture is found not to be opaque where `crossCovered` says it covers.
