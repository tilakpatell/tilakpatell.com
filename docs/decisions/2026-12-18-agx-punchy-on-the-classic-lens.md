# The classic renderer's lens draws through AgX Punchy, with a selective bloom, a film's halation and grain, and three's lighting gets the surface terms it leaves out

## Context

The owner, 2026-12-19 02:39Z–02:40Z: “With the research we have improve the lighting engine fully” and “I don't care if it's GLSL or WebGPU or what library it is, as long as it is visually photorealistic and performant (60–120 FPS).” The lane's spec (lighting engine v2, from the public SIGGRAPH and arXiv papers only) asked for the classic renderer's last pass, `src/components/universe/post.js`, to leave the neutral shoulder for the same AgX Punchy curve the node renderer already has (`src/lib/three/filmTone.js`'s `agxToneMap` / `agxToneMapNode`), so `/galaxy`, `/curve` and Cybertron gain filmic contrast without waiting for their port to WebGPU.

What three r186 already does was read first, so nothing is done twice: Lagarde's specular occlusion is three's `computeSpecularOcclusion` (classic) and `PhysicalLightingModel.ambientOcclusion` (nodes), and both renderers compensate GGX's multiple scattering. What it leaves out: a normal map's spread never widens the lobe (only the geometry's does), the sun's light ignores the occlusion map, occlusion is grey whatever the albedo, and a normal-mapped reflection may point under the surface.

## Decision

- **Tone.** `createPost`'s `tone` is `'agx-punchy'` unless a scene asks for `'neutral'`: AgX (Rec.2020 sandwich, inset, log2 over [−12.47, 4.03], sigmoid, outset) with Blender's Punchy look (power 1.35, saturation 1.4), its exposure `AGX_GREY` (1.74) chosen so an 18 % card lands where the shoulder put it. The universe map and the Curve keep their film (`film: true`, [the map is shot on film](2026-12-14-the-map-is-shot-on-film.md)).
- **Bloom.** Under AgX the house bloom glows only what is over 2.8, at 0.14, the knee a third of the line (`LENS_V2.bloom`); a scene's own falloff, peak and cap stay.
- **Halation.** What passed 5 in exposed light spreads a tight sideways streak, warmed toward a film's red-orange, read off the bloom's own first level (no new pass), its line following the exposure and the bloom's threshold (`haloLine`).
- **Dither and grain.** The dither is triangular (TPDF) and fades in over the first 8-bit step, so space's black stays 0; the grain is a fine stock's, 1.2 % by default under AgX and 1.25 % on the map at rest (`grainFor`), triangular, times the light.
- **Surface terms** (`src/lib/three/light/surface.js`, its node twin `surfaceNodes.js`), on every standard material the house adopts: Kaplanyan & Hill's specular anti-aliasing on the shading normal (the wider of it and three's), Chan's micro-shadowing of direct light by the occlusion map, Jimenez's multi-bounce occlusion by the albedo (not where the space light's finish does its own), and Lagarde's horizon fade on the environment's reflection. SSGI's occlusion in the node chain takes the same multi-bounce as GTAO's already did.

## Consequences

- Lit paint keeps its middle; the darks under a grey card sink (a 2 % patch lands at 0.6 %), and highlights roll off over four more stops instead of clipping at the shoulder's white. Space's floor stays at 0.
- The bloom is a halo round emissive cores, not a glow over lit hulls; scenes tuned with lower thresholds (the galaxy's 1.4) glow less.
- No new GLSL site: the AgX, the halation and the dither are in the last pass's own shader, the surface terms in the house's own patch; the node side is TSL.
- A scene that wants the picture as it was asks `tone: 'neutral'`.

## Revisit when

The galaxy or the Curve is ported to the node renderer (their tone then is the node chain's `tonemap: 'agx-punchy'`), the owner finds the darks too deep on a route, or three ships a filtered-normal roughness of its own.
