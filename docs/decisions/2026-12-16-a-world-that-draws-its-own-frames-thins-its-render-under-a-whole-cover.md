# A world that draws its own frames thins its render under a whole cover, and a crossing that fills the screen is a whole cover

## Context

The owner, 2026-12-16: “the animation tunnels are laggy”. [The slower beat](2026-12-13-a-covered-world-draws-at-a-slower-beat.md) draws a world under a whole cover at every fourth beat, but it left out two things. It skipped any world with no `step` of its own: the universe map, the galaxy and the Curve, which are exactly the worlds under hyperspace and the great portals. It also skipped the crossings, whose cover is the portal's own picture. So through every tunnel the page under it rendered its whole scene every frame for nobody. Counted in software GL with `scripts/tunnel-cost.mjs` (the map's jump to the Star Wars sector, Low, an X-wing): every frame under the overlay drew the map, 95 to 158 draw calls in the dark, against 2 to 8 for the overlay itself.

## Decision

A world whose step is in its draw keeps stepping every beat and thins only its render under a whole cover, by the same count: the first beat under it, then every fourth, and the first after it (`lib/screenCover.js`'s `createCoverSkip`, in the map's, the galaxy's and the Curve's `scene.js`). A great portal's crossing says the page is hidden whole while its picture fills the screen (`crossing.js`'s `crossCovered`), and says so off `OPAQUE_LEAD` (100 ms) before the picture starts to lift, as the jump does.

## Consequences

Through the jump's dark the map rendered on 18 of 23 frames instead of 33 of 33, and 1,318 draw calls instead of 2,660. Those are software frames of about a second each. At 60 frames a second the dark is around 40 frames, plus any hold, and three in four of them go by. A crossing's mouth, its flume and the gate's hyperspace now carry the same saving. The picture a cover lifts off is still a fresh one. What a page does only in its render (its shadow's fit, its probe's face) happens a quarter as often under the cover.

## Revisit when

A capture on a real chip shows a stale frame as a tunnel or a crossing lifts, or a crossing's picture is found not to be opaque where `crossCovered` says it covers.
