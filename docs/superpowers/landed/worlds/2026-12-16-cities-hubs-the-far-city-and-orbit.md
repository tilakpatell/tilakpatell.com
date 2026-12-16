# Cities on Astra: hubs, the far city and the view from orbit

2026-12-16, `claude/city-hubs` (#3102). The rules had megatowers and trenches, but the walk did not draw them. Past the nine near districts there was only flat ground.

Megatowers are now six cylinders (`src/astra/city/hubs.js` `castTower`, held to `towerRoof`; `glsl.js` `ctTowers`). `ctHit` is the march’s one call for everything built round a visitor. A hub’s basin is a paved plaza. A trench is cut down, with a motorway floor and lit walls. No lot stands in either, so the tables agree with `cityAt`.

`src/astra/city/far.js` is a GLSL twin of the rules at a district’s scale, held to `districtAt` by `tests/far-gpu.mjs`. Over 524,288 directions on two worlds, 48 differ in kind, each on a border.

Past the near districts, the city stands on the planet’s sphere. Each district is drawn on its own street grid and raised one box a block by a coarse walk (`csFarRelief`). Where districts are under a pixel, it takes its value band’s mean. These are also the two terms Astra’s surface needs from orbit: `cfTone` by day and `cfLights` by night. The air is integrated over the curve, and the sky fades to space with a lit limb.

Frames from 2 km (109 s a 960 x 540 frame in software GL), 60 km and orbit, by day and night, are in `docs/superpowers/evidence/city-shade/2026-12-16-hubs-far-and-orbit.md`.
