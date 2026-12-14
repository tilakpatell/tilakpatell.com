# Ultra keeps native texture detail up to the device limit

## Context

The owner asked on 2026-12-14, “No 2k limit ignore the limit remove the limit”. The former desktop rule discouraged shipping a detailed original even when the visitor could use it. The shared graphics settings also imposed different ceilings on images painted in code and maps embedded in models. A close view from the [space cruiser](../assets/cruiser.md) makes both visible together.

## Decision

Remove the site-wide 2K ceiling. On a capable desktop, Auto selects Ultra. Ultra keeps original maps up to the maximum texture dimension reported by the graphics probe. Choosing Ultra directly uses the same policy. Keep lower settings for visitors who choose them and for devices where Auto detects a constraint. This replaces the texture limit in older hand-offs and designs.

## Consequences

### How the browser chooses

1. `src/lib/device.js` reads the quality setting. A visit with `?quality=ultra` takes priority over the saved `tp-quality` choice. Auto considers the screen, memory, core count, graphics hardware and any performance hold for that device. The existing frame pacing and phone support rules still apply.
2. `src/lib/gpu.js` reads `MAX_TEXTURE_SIZE` from the WebGL context during its device probe. This measures the longest side a single texture can have. It says nothing about free memory or the number of large textures a scene can keep. The active rendering backend can impose its own constraints.
3. `src/lib/detail.js` applies the effective level. `texScale` sizes a generated texture from its design dimensions. `modelTexCap` governs maps loaded with models. The table gives dimensions in texels on the longer side.

| Quality | Generated scale | Generated ceiling | Model map ceiling |
| --- | ---: | ---: | ---: |
| Low | ½× | 512 | 512 |
| Mid | 1× | 1,024 | 1,024 |
| High | 1× | 4,096 | 8,192 |
| Ultra | 2× | Device maximum | Device maximum |

Every row respects a smaller reported device maximum. When the probe cannot report a dimension, Ultra falls back to 8,192 for generated surfaces and 16,384 for model maps. A procedural painter can request a smaller maximum for its own surface. A 1,024-pixel design repainted at 2× gets 2,048 real samples across. A 1,024-pixel photograph stays 1,024 pixels across even on a device that allows 16,384.

### How the files reach the renderer

Use the highest genuine source resolution available for a detailed surface. Check the export as well as the original. A downsampled atlas inside a GLB has already lost its fine detail before the runtime sees it. Keep colour maps in sRGB and normal, roughness and metalness maps linear.

`src/lib/three/gltf.js` asks `src/lib/three/lighter.js` for the file to fetch. For a model registered in `src/lib/three/lighterCuts.js`, a model map ceiling of 1,024 or smaller selects `.lo.glb` directly. That covers Low and Mid. High and Ultra normally request the full file. Regenerate the list with `scripts/lighter-cuts.mjs` when adding a lighter model. A world can also supply separate models for distant scenery. The [cruiser](../assets/cruiser.md) is one example. The choice of a traffic model is independent of the quality setting for the pilot’s ship.

`fitTextures` in `src/lib/three/textures.js` fits eligible maps after decoding. It halves oversized images until they fit or drops oversized mip levels from a compressed texture. It leaves alpha-tested and transparent materials alone to protect their edges. Prefer a smaller file for a constrained device because shrinking after download still transfers and decodes the full image.

Texture resolution, screen resolution and frame rate are separate measurements. The camera distance and mip level determine how much of a source a particular frame shows. An 8,192 × 8,192 RGBA8 texture takes 256 MiB at the base level (width × height × four bytes), about 341 MiB with a full mip chain. A compact WebP can still occupy that much memory after decoding. Reuse mapped materials, load them where needed and release them on exit.

### How to check a change

- Run `npx vitest run src/lib/device.test.js src/lib/gpu.test.js src/lib/detail.test.js src/lib/three/lighter.test.js src/lib/three/gltf.test.js src/lib/three/textures.test.js`.
- Inspect the built GLBs with [the asset reader](../../scripts/ai-e2e/assets/glb.mjs). Compare the returned texture dimensions and bytes with the originals. See the [cruiser measurements](../superpowers/evidence/crewed-ships/README.md#the-cruiser-and-its-crew-2026-12-14).
- Open the same view in fresh visits with Auto, `?quality=ultra`, `?quality=high`, `?quality=mid` and `?quality=low`. Check the actual requests in the browser’s Network tab. Compare the decoded texture dimensions with the active level and the hardware limit. `window.__tpCanvasFits` counts canvas reductions on the page. A reduction at Low can be expected even with a 1,024-pixel cut.
- Record the first download, texture memory estimate and frame times on the target hardware separately. Update `WORLD_MB` when a first visit grows and the pack’s `mb` when an install grows. The [standing rules](../health/RULES.md#the-owners-standing-rules) cover device support and the browser checks.

## Revisit when

Recheck the probe if a backend exposes a different maximum. If a tested scene exhausts memory or pauses on upload, measure the affected maps and try native-resolution GPU compression, streaming or a more selective set of loaded assets.
