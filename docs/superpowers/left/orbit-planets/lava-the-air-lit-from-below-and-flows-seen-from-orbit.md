# Lava: the air lit from below, and flows seen from orbit

With the `lava` switch on, flows light the rock beside them (`lfGlow` in `src/astra/lavashade.js`, a view factor of about w/2(w+x)), and the molten lowlands glow on the night side from orbit through `terrain.js`'s emission at Planck temperatures. Not done:

- **The air above.** A channel or a lake lights the air and any plume or cloud over it from below (Kilauea's lake lights its plume orange at night). That belongs in the air march (`src/astra/air.js`, `airatlas.js`) as a source near the ground: talk to the clouds lane first.
- **Flows from orbit.** The traced raster is bound only under 300 km (`lavaUniforms` in `src/astra/lavaflow.js`). From higher, a coarse global layer of every vent's active flow (a few hundred metres a texel) would show the channels as threads on the night side.
- **A real chip.** Every frame so far is software GL's.
