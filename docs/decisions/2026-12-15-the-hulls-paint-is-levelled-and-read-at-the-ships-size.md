# The Imperial II’s paint is levelled to a pale grey and read at the ship’s size, by a layer over the owner’s maps

## Context

The owner, 2026-12-15: “it just looks white”, “not washed”, then “fix all nine causes and make it accurate”. The audit measured the flown hull on the universe map (software GL, seven held views, `scripts/destroyer-hull-measure.mjs`): nothing clipped; the sunlit median was 0.04 linear and the 90th centile 0.14, where a photograph of pale grey paint in hard sun puts the lit plate at 0.30 to 0.40. Three of the causes are in the paint itself.

- The file’s albedo is its paint map (0.50 linear) by its factor (0.89, 0.90, 0.95) by its vertex colours (mean 0.58): 0.26. The file was made in the viewer’s studio under a key of 5.15; the map’s key is 2.35, so a plate square to the star gives 0.19.
- The paint map holds no colour (r = g = b), and the factor’s cool lean is three parts in a hundred.
- The 8,192 px map is one sheet of plates laid about thirteen times across the hull (UVs from −4.7 to 8.3). Past a close pass it averages to one grey; only the vertex colours break the hull up.

The [source record](../../public/models/imperial/README.md) says this hull is the owner’s viewer model: there is no Battlefront shader graph, second UV set or colour layer to re-export. The owner’s rule: never repaint or remodel his model; an original, generic layer of procedural detail is allowed.

## Decision

One layer in the hull’s own metres, `src/lib/three/hullSurface.js`, taught to `Painted alloy` and `Drive casings` after the file’s maps and vertex colours have been multiplied in. It changes no map and no vertex.

- **Level.** A gain of 1.54 takes the mean from 0.26 to 0.40, linear up to 0.6 and eased under 0.82 above it, so no texel is brighter than white paint. The file’s own cool factor is kept. The scene’s exposure and key are not touched: they are every ship’s.
- **Size.** Fields of plates 96 × 64 m, and plates 24 × 16 m within them, each ±10 % and ±5 % in tone, ±3 % warm or cool, with their own roughness (±0.07, ±0.03), so the glint moves from field to field as the ship turns. Grime in broad stains and streaks drawn aft takes up to 16 %. A field under a pixel fades out, so it never aliases.
- **Marks.** `scar` chars the paint where the capital lane says a hit landed (the newest sixteen); `turretAt` is null, the file having no turret mesh.

Lifting the map’s key, or the scene’s exposure, was the other way: it would move every ship and world on the map for one ship’s paint.

## Consequences

The paint’s look is no longer the file alone: a re-export of the hull keeps this layer, and a change to its level is a change to `SURFACE`. The layer is GLSL on the classic renderer; a node material ignores it, so a scene that moves to the node renderer needs its twin. Each painted fragment pays six hashes, two noise reads and a loop over the marks (none till a hit); not timed on a chip yet. Every level draws it. The galaxy’s fleets, the tour’s outside and the capital views that do not load through `loadDestroyer` do not have it yet.

## Revisit when

The real-GPU sheet is in: the gain and the depths were set by the numbers above and by software GL, and are the owner’s to judge. Also when the hull is re-exported with a colour layer of its own, or the map’s key changes.
