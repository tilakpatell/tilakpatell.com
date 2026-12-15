# A generated planet is left in one flight

## Context

The owner, 2026-12-14: “exiting and flying out of a generated planet is messed up and the ship doesn't render and there are problems with it”. Reproduced on main in software GL at Low: once the ship left the air (`landing.js`’s `'leave'`) it froze, a flat cover came up, the route changed, the map was built again from nothing under the “Charting the universe” card (about 20 s), the ship came up at the home system, not the planet, and was then sent by a hyperspace jump 131,000 units back out to park beside it, drawn as a streak and then not at all through the tunnel. The way down had already become one shot ([the decision](2026-12-14-a-generated-planet-is-come-down-onto-in-one-shot.md)): the runtime builds the next world behind the one drawing (`rt.handover`).

## Decision

The way out mirrors the way down. The ship climbs on out of the air (`climbOn`) while the map is made behind it on the runtime’s handover (`expanse/flight/ascent.js`, the map’s props from `universe/shared/mapWorld.js`), and the map starts the ship over the planet it left, on the day side, climbing (`universe/arrival/rise.js`), placed at the clock of the map’s first drawn frame. No cover, no card, no jump.

## Consequences

- Measured at Low in software GL from take-off on `/fly/e:1,0:0:1`: the map is made in about 25 s behind the climb, and its ship comes up 1.25 radii from the planet and is carried round with it.
- Two worlds are in memory while the map builds, as on the way down; touch screens keep the cover and the route until a tablet is measured holding both, as the way down does.
- With no ship picked (the universe asks for one first) the route goes as before, now starting the ship over the planet rather than at home.
- `scripts/fly-exit-check.mjs` holds it: one visible ship at every 100 ms sample from take-off to the map’s controls, no card, no cover, the map’s ship within three radii.

## Revisit when

A tablet is measured holding both worlds; or the map’s build is fast enough everywhere that the climb’s least is all that is seen.
