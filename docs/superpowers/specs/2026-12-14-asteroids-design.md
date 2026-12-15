# Asteroids: the model, the material, the effects and how a belt is filled

## What was asked

The owner, 2026-12-14: “Asterioids also have no detail and PBR and effect and model needs improvement. Also how they generate”, and of the whole map: “Celestia and a lot of these open source projects and use the code and learn from it and make it super realistic”. The bar for a model: a hero rock of 100,000 to 200,000 triangles with full PBR at 4K or more, nothing baked into base colour, every level the same rock in a cheaper form.

## What is wrong today

Measured from the code and shot on High and Low (`docs/superpowers/evidence/asteroids-photoreal/`, its README has the table):

- **Model.** Every rock is an icosphere pushed by sines: 80 triangles far and 720 near in the home belt, four shapes in all, craters on one rock in forty and too shallow to read; one shape for every storm, stream, field and ring. The largest rock asset is 2,999 triangles with a 1,024-pixel map.
- **Material.** No map anywhere on a procedural rock. A shader paints pits and cracks on Mid and High; Low draws a bare ball. Colours are orange-brown; lighting is Lambert with a fill of 1.2, so no rock has a black far side. The rim’s ice is stone tinted blue.
- **Effects.** Belt rocks do not turn. A broken rock gives hull plates and a fireball. Field rocks never break.
- **Generation.** Size is `(0.15 + u⁴ × 1.9) × 3`; no types, no families, no spin, no pairs.

## What the real thing and the open projects say

| source | what it gives | licence | taken? |
| --- | --- | --- | --- |
| NASA/NAIF shape kernels: Bennu (to 3.1 M plates), Eros (3.1 M), Vesta, Phobos; PDS: Dimorphos and Didymos (3.1 M, with albedo maps), Arrokoth | measured shapes | CC0 (NASA science data policy, read at source) | yes: the hero library |
| ISAS/JAXA: Itokawa and Ryugu (49 k to 3.1 M) | measured rubble piles | free with credit “ISAS/JAXA” (CC BY 4.0-compatible) | yes, credited |
| ESA Rosetta: 67P, Lutetia, Steins | shapes | 67P likely CC BY-SA; not confirmed | no, until confirmed |
| Gaia Sky (MPL-2.0): `particle.group.elements.quad.vertex.glsl` | a belt as instanced quads, each carrying its orbital elements, Kepler solved in the vertex shader; a lit fake sphere per quad | MPL-2.0, read in its `LICENSE.md` | the method (elements on the GPU); written anew, not copied |
| OpenSpace (MIT): `renderableorbitalkepler.cpp`, `model_fs.glsl` | orbits precomputed on the CPU; near models are untextured Lambert | MIT | nothing: ours already does more |
| Li, Weller, Zachmann (Bremen), A&A 659 A176 | craters as kernels stamped at power-law sizes; boulders as the inverted kernel | papers | the method, for the generated rocks |
| Li et al. 2015 (Asteroids IV), Bowell’s H–G | Lommel–Seeliger and Lunar-Lambert surfaces; Hapke’s surge; the H–G phase for a speck | physics | yes |
| Bus–DeMeo mean spectra, DeMeo and Carry 2013, Mainzer 2011 | colour and albedo by type, and the mix by distance | data | yes |
| Ivezić 2001, Bottke 2005, Pravec 2002 and 2007, Michikami | the size law in pieces, spin by size, axis ratios | data | yes |

The numbers that change the picture: an asteroid is nearly grey (the reddest common type is a third brighter in red than blue; C types 5 %); albedo is 0.06 for the dark kinds and 0.23 for stony; a dark airless surface has no limb darkening and black shadows; at a right angle to the sun a speck is a sixth as bright as a Lambert ball says; fragments run 2 : 1.4 : 1; a third of the belt is in families that share a colour; small bodies under 150 m may spin in minutes, larger ones no faster than 2.2 hours; ejecta leave as a hollow cone and go straight.

## The design

**1. One rock, three ways to make it, one form a level.** A library of hero rocks, each baked ahead of time to a GLB with base colour, normal, roughness and occlusion at 4K and a height map: (a) measured shapes, cut from the 3 M-plate sources to 150,000 triangles with their relief baked into the normal map, fine detail under the survey’s scale added by the generator; (b) generated rocks, a fragment’s 2 : 1.4 : 1 body with craters and boulders stamped at power-law sizes, built at 2 M triangles and baked the same way. Every rock ships as a ladder cut from the same mesh with the same maps: 150,000, 30,000, 6,000, 1,200 and 250 triangles; maps at 4K, 2K, 1K and 512. High and Ultra draw the top near and walk down by size on screen; Mid and Low start lower on the same ladder. Whether (a) beats (b) is settled by the first two rocks, one of each, side by side.

**2. The material.** A standard material’s maps with the diffuse term replaced: Lunar-Lambert, `L = exp(−α / 60°)`, times the surge `1 + B0 / (1 + tan(α/2) / h)`, by type from Li et al.’s table; no specular for regolith; no fill. Types: C, S, V, M (rough, a sparse metal mask), D, and dirty ice, with base colours from the spectra at 1.2 times the albedo. The same shader on every level; Low takes smaller maps, not no maps.

**3. A speck.** `beltFines.js`’s Lambert phase becomes H–G with the type’s G, and its colours the types’.

**4. Filling a belt.** Size by the pieces of the measured law; type by distance from the sun; a third of the rocks in families that share a type and a tint and lie along one stretch of orbit; axis ratios drawn about 0.72 and 0.75; spin by size, poles toward the belt’s pole for the small; one in seven a pair. `rocks`, what the ship meets, keeps its count and its cover, which `Grown.lean` holds.

**5. Effects.** A broken rock breaks into rocks: fragments off the same ladder leaving in a cone and going straight, fine dust that thins as it spreads and is dark in the rock’s shadow; a mined face throws a slow fan; rocks turn. No fireball from stone.

## The order, smallest visible step first

1. Named poses for every view in the evidence folder, and the before set reshot with them.
2. Colour, phase and no fill on the rocks as they are, and H–G on the specks: one shader change, every level, visible at once.
3. The baker (`scripts/`, pip and npm tools, no GPU) and the first two hero rocks, Bennu’s shape and one generated, on their ladders, in the home belt.
4. The library to eight or more, the types, and the rule that fills a belt.
5. Spin, then breaking and mining.
6. The same rocks in storms, streams, fields, rings and the rim (ice as ice).

## Tested, checked, and not in scope

Pure rules (the size law, the phase functions, the type mix, the ladder’s pick) are tested beside their files and proved in `proofs/Proofs/` where they are maths. `scripts/universe-check.mjs` with the new poses gives before and after on High and Low. Not in scope: real orbits for the home belt’s rocks (the map’s scale is not the solar system’s), comets, and the planets’ rings. Nothing is timed on a graphics chip until a real one is at hand.
