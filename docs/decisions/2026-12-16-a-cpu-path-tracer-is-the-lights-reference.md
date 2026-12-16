# A CPU path tracer is the light’s reference

## Context

The owner, 2026-12-16: “Use physics and lighting libraries and test heavily to see how metal and stuff should react to the universe and analyze it in depth to make the best shadows and reflections”; of the ships, “why is the xwing and the ships not have proper lighting and reflection? They look white without details” and “sometimes the outside of the ships look metallic and overly shiny and other times really white”. Three lanes build the real-time light (direct light and materials, shadows and occlusion, environment and reflections). Each needed to know what right looks like, in numbers, and a test that says when a path has it. Every path the site draws a ship in had its own lights, fills, environments and material tweaks, and nothing said which was right.

Three candidates for the reference: `three-gpu-pathtracer`, Astra’s path tracer, and a tracer of our own on the CPU over a ray library.

- Astra’s (`src/astra/tests/air-reference.mjs`, `mudslide.mjs`) traces light through a planet’s air and over its ground, a single-scattering atmosphere; it has no triangle meshes and no surface model to take a ship.
- `three-gpu-pathtracer` traces three’s scenes on the GPU in a fragment shader. Its surface is built to match three’s `MeshPhysicalMaterial`, the thing under test, so a fault the two share would pass. It needs a GPU: in CI it runs in software GL, many minutes a frame. Its sun is an environment texel or an area light, not a disc of a stated angular size.
- A CPU tracer in Node over `three-mesh-bvh` (MIT, the BVH `three-gpu-pathtracer` itself is built on) runs the same in CI, on a laptop and on the owner’s desktop, deterministic for a seed, with every term of the light in the site’s own tested code.

## Decision

The reference is a path tracer of our own on the CPU (`scripts/light/trace.mjs`), over `three-mesh-bvh` for the rays ([its page](../stack/three-mesh-bvh.md)). Its surface is `src/lib/light/bsdf.js`: GGX with height-correlated Smith shadowing, Schlick’s Fresnel, the energy that scatters between facets added back and the diffuse coupled to its coat (Kulla and Conty 2017), so a white metal and a white paint under a white sky send back all of it (the white furnace, tested). The light is the universe’s: the star as a disc of its true angular size, colour and irradiance (sampled in its cone and met by the surface’s own draws, the two weighed by Veach’s power heuristic), the sky black or a measured radiance map, a planet as a Lambert sphere lit by the same star. A ship is read from its own file (`scripts/light/glbScene.mjs`: every node, instance and map as glTF says, nothing tuned). It never ships to a visitor.

The bench (`scripts/light/bench.mjs`) draws spheres, a shadow plate and the four ships by the reference and by every real-time path at the same eye and light (`src/lib/light/benchScene.js`), and compares them in scene-linear light (`src/lib/light/compare.js`).

## Consequences

- The units are the site’s: a white Lambert plate square to the star reads `SUN` / π in both (checked), so a ratio is a ratio of light.
- The reference measures what each path does wrong, not what a ship’s file says wrongly; `scripts/light/audit.mjs` reads the files’ own numbers against physics apart from it.
- The gate holds what each path measured on the day it landed (`scripts/light/baseline.json`) and fails a path that drifts further from the reference; the lanes lower the baseline as their paths come right. A gate that failed on the paths as they stand would have blocked everything.
- The CPU is slow beside a GPU: 320 × 180 at 96 samples is 10 to 20 s a ship on four cores. The desktop’s set draws 1,920 × 1,080 at 1,024 samples.
- Measured in software GL: the real-time side of the bench has not been seen on a graphics chip until the desktop’s run lands.

## Revisit when

A path’s look depends on something the CPU tracer does not draw (volumes, a refracting canopy, subsurface light), or the desktop’s set outgrows its 40 minutes.
