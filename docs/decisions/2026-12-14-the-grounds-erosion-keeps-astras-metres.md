# The ground’s erosion keeps Astra’s metres, not the orbit view’s scale

## Context

Astra’s erosion tile (`public/astra/relief.webp`: a height, bare rock, drainage) is drawn in two places. From orbit, `galaxy/astraShell.js` lays it 3.2 to 15 times a planet’s radius, a grain for a disc a few hundred pixels across. Astra itself lays it by the metre: 12.288 km a tile, 3 m a texel, up to 287 m from its lowest to its highest.

Bringing it into the flight’s ground ([the design](../superpowers/specs/2026-12-14-the-flights-ground-against-astras-design.md), part 2), the first build laid it as the orbit view does, so that a valley seen from orbit would be the valley flown over. On the ground spheres the flight flies (15 to 60 km in radius) that is a tile of 1.3 to 2.8 km and 3 to 18 m of relief: seen from 600 and 3,500 m it was a streaky texture, not land. At Astra’s size the same tile has an rms slope of 0.42 and valleys 100 m and more across.

## Decision

The flight’s ground lays the tile at Astra’s own size, on the planet’s sphere, with Astra’s turn, seeded offset and bends (`expanse/flight/astraErosion.js`). It does not try to match the orbit view’s streaks.

## Consequences

- The ground has ridges, spurs and drainage at the size a ship and a walker read as land, on every level.
- Orbit and ground do not share one valley network. From orbit a valley of the orbit’s scale is under a pixel, so nothing seen there is contradicted on the way down; the orbit map’s own relief (the shared sphere field) still matches the ground exactly.
- The field is a bump: its ridges lean the light and colour the rock, and the mesh under them is the worker’s. A ridge has no outline against the sky.

## Revisit when

The erosion field becomes real geometry in the terrain worker (the design’s proposal (e)): then orbit, map and ground must all read one field at one scale, and the orbit view’s would change to it.
