# Astra's grove, rocks and icebergs take no air: they are drawn after its film

`src/astra/render.js` draws the cloud pass (air, cloud, fog and the film curve) and only then draws, with materials of their own:
- the icebergs (`icebergs.js`);
- the trees (`grove.js`);
- the rocks (`rocks.js`);
- the splashes and the weather.

None of them takes the air. Seen in a software frame (Pelara's forest site, 60 m, a dawn fog of 12 per km in banks, `scripts/astra-clouds-shots.mjs`'s `dawn-60m-fog`): the ground between the trees is veiled grey, and the trees on it stand crisp and dark at every distance. They are two airs in one frame, as with the site's own things.

**The fix** is the same as for the site's things: read the aerial-perspective volume (`src/astra/airvolume.js`'s `airReadGLSL`). Apply it on each one's light before its own tone step, at its own pixel and distance.
- The air's half is done on `claude/astra-air-volume`. The volume is filled whenever the march runs, and `render.js` gives its three uniforms in `u`: `uAstraAirGlow`, `uAstraAirThrough` and `uAstraAirScale` (1).
- What is left is the readers, which are the biomes lane's (`stones.js`'s scanned material and `grove.js`'s sourced ones, for #3159's far stones; `icebergs.js` after).
