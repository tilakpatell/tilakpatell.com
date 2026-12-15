# A named world is an authored Astra world

## Context

The owner, 2026-12-15: “draw the custom planets with astra too for rick and morty worlds. and star wars planets”, “Everything needs to be ultrarealisitc with that planet generation but needs its art style if it ahs one (like rick and morty)”. The 37 named worlds are hand-made specs drawn by the site's own ground; only generated ids reach Astra. Three ways were open: find a generated Astra world that happens to look like each planet; draw the hand-made height field with Astra's shading; or give Astra an authored world.

## Decision

A named world becomes a row in Astra's catalogue, written by hand and registered as the archive's exoplanets are (`catalog.js`'s `register`): its kind, radius, climate, sea, air, colour, suns and moons chosen to be that planet, its seed chosen and written down. The site's spec for it is made from that world as a generated world's is, and its authored places, landmarks and models are laid on Astra's ground round the visitor's old origin (`hosted.js`'s `placedRound`). Each world has a switch and a ground version of its own, in a table of its own (`src/lib/land/flight/namedAstra.js`), read through one resolver and one line in `planetSpecOf`. A world with an art style names a style layer (palette, shape language, cover) that changes what is designed and never what is lit. [The design](../superpowers/specs/2026-12-15-named-worlds-on-astras-ground-design.md) has the profile's shape, the special cases and the order.

A found generated world was not chosen: a planet a visitor knows cannot depend on a seed's luck, and its suns, moons and climate could not be set. Astra's shading on the old height field was not chosen: it keeps a flat plane's ground, with no sphere, no orbit view and none of Astra's relief, which is what the owner asked to have.

## Consequences

- A world turns on alone, when its picture meets the bar and the judge finds no high fault on it; off, its spec is today's to the byte.
- The hand-made ground of a world (its biomes, ground paint, clutter, palette) goes when that world turns on; its places, landmarks, life and events stay.
- Builds keep their coordinates and take their height again; one that would stand in the sea is moved to the nearest gentle dry land, never deleted.
- A world that needs what Astra cannot draw yet (lava, a storm sea, a giant forest, a city to the horizon) waits on that lane, with a file under `docs/superpowers/left/orbit-planets/`.
- Authored geography (Middle-earth's map) is not a style and needs a design of its own.

## Revisit when

The first two worlds' sheets are judged: if a hand-chosen seed cannot be found whose ground reads as the planet, the profile takes authored relief (a height map over Astra's ground), which is the same step Middle-earth needs.
