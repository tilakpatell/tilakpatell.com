# Worlds new to the site: what is left

From the lane "Atlas worlds, originals" (2026-12-16; [the decision](../../../decisions/2026-12-16-a-world-new-to-the-site-carries-its-own-half-in-its-row.md)). A named row with its own `site` is a world Astra alone draws. Still to do for every such world:

- **A door.** Nothing lists a world that has no row in `WORLDS`: not `planetsOf`, the universe's map, the galaxy, the market nor the command palette. It is flown by its address alone (`#/fly/<id>`, with `?named=1` until its switch is on). Each wants a place on the map (the real-galaxy lane) the day it turns on.
- **Seen on a real GPU.** Each was pictured in the container, in software drawing at Low (`node scripts/own-world-shots.mjs WORLD=<id>`); its sheet at 3,840 px on the owner's desktop (`scripts/desktop/proof.mjs script --script own-world-shots`) decides its switch.
- **The site's things in Astra's frame** are drawn near black at Low in software GL (the ship, and so a world's models): the Astra lanes' fault, already [written down for Tatooine](../orbit-planets/tatooines-ground-as-a-photograph-of-a-real-desert.md). A world's own models are judged once that is lit.
- **A place's ground.** A model stands on Astra's ground as it is: no pad is cut, no snow or sand banks against it, and a scan's own base plate shows where the ground falls away under it.
- **Its life and its happenings.** `lifeTables.js`, `occurrences.js` and `eventTables.js` are keyed by a world's id and know none of these; a new world has Astra's cover and nothing that walks.
- **Its own mass, moons and second sun** are the base's, as for every named world ([what is left](named-worlds-on-astra-what-is-left.md)).
