# Stone in space is lit in its shade by what is round it, and Meshy’s rock is brought up to the belt’s

## Context

The owner, 2026-12-12: “the textures of the rocks and stuff are sometimes just dark black. Use PBR and look at bf2-web and bfengine repos to help you make lighting better and textures better and use meshy if needed.”

Measured on the map at mid (`scripts/rock-light-shots.mjs`, [the evidence](../superpowers/evidence/rock-light/README.md)): a rock’s unlit side is not lit by three’s light at all, but by the house look’s shade (`lib/three/house.js`), the albedo times one colour, which on the map is (0.056, 0.055, 0.153) linear. The belt’s stone (albedo 0.18) came out at about sRGB (25, 25, 42) there, one flat colour with no shape; Meshy’s asteroid, which stands in for the rocks of the fields, the meteors and the Invincible world’s ring from mid up, has a map whose mean is 0.05 linear and came out near (8, 8, 14): black. Taking away the sky’s environment or the light probe moved neither, since the shade replaces them. Ships escape it by the space light’s finish (`lib/three/light/finish.js`: their baked occlusion and its lift); rocks had nothing.

Three ways: raise the map’s ambient or the house’s shadow colour for everything (every ship’s and station’s far side with it, which the space light had just tuned); new Meshy art for the rock; or a fill in a material’s shade, asked for by the materials that need it.

## Decision

A material may ask for a fill in its shade (`userData.fill`): the light probe’s irradiance at its normal (the sky’s glow and the near worlds’ lit sides; the ambient on the low tier, where there is no probe), half its colour, added to the house look’s shade before the albedo takes it. It is the image-based fill Battlefront’s surfaces have from their irradiance probes (bf2-engine-src’s `ObjectLighting.hlsl`, a half-Lambert over a directional light map; bf2-web’s `render-shaders.js`), on the probe the map already has. Every rock is stone, on every tier: metalness 0 and `ROCK_FILL` (1.2) (`lib/three/rock.js`). Meshy’s asteroid keeps its model and maps, its albedo raised three times by its material’s colour (`meshyProps.js`’s `look.albedo`), with stone’s metalness and fill: the map is right but for its level, so no new generation was asked for.

## Consequences

A rock’s far side reads as dark stone with its shape (lit from the sky’s side more than the other): the home belt’s, seen against the sun, went from sRGB luma 35 to 65 at low and mid and 30 to 57 at high, about half its lit side’s light (85 to 95) in linear terms, and still the darkest thing round it. The fill is a uniform, so no rock compiles a program of its own; a material that asks for none is drawn as before (its fill 0 skips the sum). Ships, stations and the worlds are untouched. The node renderer’s twins (`rockNodes.js`, `beltNodes.js`) are not on the map and were left.

## Revisit when

The map’s light probe or the house look’s shade is reworked; or the rocks’ far sides are seen too bright on a real chip, where `ROCK_FILL` is the one number to turn.
