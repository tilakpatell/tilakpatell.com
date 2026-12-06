# The site has one house style: finished things, lit as they are

## Context

The owner, 2026-12-06, after the universe’s props went to Meshy models: “go and do the same with anything that’s polygony in the site … make sure that they all have the same art style and set a style for the site.” Each world already says what it is drawn as in its `look.js` (`painted`, `scanned` or `own`: [one art a world](../superpowers/specs/2026-10-08-one-feel-site-wide-design.md)), and every world but the tributes is on the house shade and the Neutral tone mapper. What still read as a game of 2000 was the finish of what is built in code: 96 materials set to flat shading and 88 polyhedra at their coarsest (a rock, a bush’s crown, a head, a pebble of twenty faces in one flat colour), counted by the new `faceted` measure on the day (184 sites).

## Decision

Whatever a world’s `look.js` says it is drawn as, everything in it is finished the same way:

1. **Models first.** A thing a visitor stops at is a model (Meshy, a CC0 kit, the desktop’s gen3d), committed and credited; code draws what is made by rule (ground, streets by the hundred, effects) and the small parts of a model’s scene.
2. **Round as the thing is.** No flat shading. A curve has the segments its size on screen needs (a cylinder twelve round at least, sixteen where it fills the view; a sphere sixteen by twelve). A lump is a lump (`lib/three/grain.js`’s `lumpy`), never a polyhedron of no detail.
3. **Edges that catch the light.** Hard where the thing turns hard, soft where it rounds: `creased()` in place of flat shading.
4. **A grain in every surface.** A code-built material with no maps of its own takes `grain(material, kind)` (stone, bark, leaf, plaster, metal, cloth, ground, ice): a tiling relief and a roughness that varies, so a flat colour reads as a material. A model keeps its own maps.
5. **Light as it falls.** Lit surfaces are standard or physical materials on the house shade and tone mapper; glow is for lights, by the bloom’s threshold of 1.
6. **Faceted only where the thing is.** A cut gem, a crystal’s planes, a folded sheet, a spark, the low tier’s cheaper rock: each says so where it is made with a `faceted: <why>` comment. The tributes to period hardware (Dot Matrix’s Game Boy, the 64, the block game) draw as their hardware did and are left out.

## Consequences

`scripts/health/faceted.mjs` counts what is left (flat shading and polyhedra of no detail, the noted and the tributes aside) and the ratchet holds it down from the day the sweep landed; the rule is in `docs/health/RULES.md`, “One art a world”. The grain’s maps are made in the page as a world builds (128 square, two a kind, about a tenth of a megabyte of texture memory and 20 to 60 ms each kind used, once) and cost one more texture fetch a fragment; the low tier is left as it was. Smooth shading needs geometry whose corners are shared: a polyhedron is replaced, not just unflagged. `painted` worlds keep their palette: the style is the finish, not the colours.

## Revisit when

The owner names a world that should look like its period, or the grain’s fetch shows in a frame on the low-end devices the site supports.
