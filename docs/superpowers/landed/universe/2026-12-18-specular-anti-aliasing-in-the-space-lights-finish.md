# Specular anti-aliasing in the space light's finish

**Specular anti-aliasing in the space light's finish** (2026-12-18, `claude/perf-specular-aa`, PR #3457; the owner: “overall sometimes its like overly shiny but not realisitc”). `src/lib/three/light/finish.js` gains the `aa` swap, taught to every standard or physical material the finish teaches with no added `#define` or shader program, under `FINISH.uSlSpecAA` (default `1`). It widens `material.roughness` after three.js’s own floor and `geometryRoughness`, before lighting reads it, using Tokuyoshi and Kaplanyan’s kernel on the shaded normal (`SPEC_AA`: σ² = 1/2π, κ = 0.18) plus Toksvig’s mip-length term from `normalMap` against its finest level (`textureLod(..., 0.0)`), skipping Toksvig under `USE_PACKED_NORMALMAP` so two-channel RG normal maps never read a reconstructed Z channel as length. `scripts/glint-shimmer.mjs` measures far ships’ glints off and on in one page without recompiling.

Files: `src/lib/three/light/finish.js`, `src/lib/three/light/finish.test.js`, `scripts/glint-shimmer.mjs`, `docs/architecture/light.md`, `docs/superpowers/HANDOFF-space-light.md`.

Measured in headless Chrome WebGL 2 (SwiftShader, 128 × 128 test sphere, roughness 0.12, metalness 0.9, mipmapped tiled bevel normal map, 0.004 rad turn, `scripts/lib/photoreal.mjs`’s `shimmerExcess` and peak glint luminance from a 256 × 256 compile probe):

- Programs compiled with `aa` vs without `aa` across plain, RGBA normal map, packed RG normal map, clearcoat physical and Phong materials: 5 vs 5, zero console errors, zero GL errors.
- RGBA tangent-space normal map (Tokuyoshi and Kaplanyan + Toksvig): shimmer excess `0.5255` → `0.2204` (−58.1 %, `movedRatio` `0.5325` → `0.2326`, visible `0.051` → `0.069`), peak glint luminance `253` → `190.3`.
- Packed RG normal map (derivative kernel only, Toksvig skipped): shimmer excess `0.5232` → `0.5121` (−2.1 %, `movedRatio` `0.5300` → `0.5186`, visible `0.052` → `0.058`), peak glint luminance `254` → `241.6`.

Full-scene ship captures (`node scripts/glint-shimmer.mjs --quality high --ships falcon,xwing,cruiser`) and the light bench (`node scripts/light/bench.mjs --ci --only spheres,shadow,xwing,gloss --paths universe,galaxy`) remain queued for the owner’s desktop GPU (software GL at 1,280 × 720 under shared VM load exceeded the session window). `clearcoatRoughness` and galaxy hulls (`parts: ['traced']`) are untouched follow-ups.
