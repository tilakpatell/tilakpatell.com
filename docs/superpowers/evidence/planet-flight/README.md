# The planet flight: the way out and the way down

The lane’s numbers, 2026-12-15. The design is in [the decision](../../../decisions/2026-12-15-a-generated-planet-is-left-in-one-flight.md); what is left is in [the hand-off](../../HANDOFF-universe-flight.md).

## The way out in one flight

`node scripts/fly-exit-check.mjs` (dev server on 5173, Low, software GL in a cloud container, `/fly/e:1,0:0:1` opened straight in, landed, taken off again), 2026-12-15:

- 100 samples from take-off to the map’s controls, 46 s (on the branch merged with main at 47168b83’s parent): `flight → universe`, one visible ship at every sample, no loading card, no cover. Verdict: one flight.
- The map took the canvas 18.8 s after take-off (made behind the climb); its ship came up 1.25 planet radii from Selimo and was carried round with it.
- Before the change (on main, the same run by hand): the ship froze under a flat cover, the map was built again under “Charting the universe” (about 20 s), came up at home and jumped 131,000 units back out, the ship a streak and then not drawn in the tunnel.

The four frames, made by the check (`--out`): `way-out-1-climb.jpg` (the climb out, the map being made behind it), `way-out-2-climbing-map-made-behind.jpg`, `way-out-3-handed-over.jpg` (the map’s first frames, the flight’s page still going), `way-out-4-on-the-map.jpg` (the universe’s page, the ship beside Selimo).
