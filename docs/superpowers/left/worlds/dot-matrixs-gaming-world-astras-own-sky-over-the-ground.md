# Dot Matrix's gaming world: Astra's own sky over the ground

The owner asked for Astra's sky as well as its ground ([the design](../../specs/2026-12-15-dot-matrix-gaming-world-design.md)). `src/components/dotmatrix/gaming/sky.js` is a clear day held to the one picture's values until then. The way in is Astra's CPU climate at the patch's anchor (`climateOf` in `src/lib/space/world.js`: cover, temperature, the hour) driving the dome's colours, the sun's height and the picture's `cover` and `visibility`, without Astra's hosted per-pixel renderer (99–120 s to come up in software GL).
