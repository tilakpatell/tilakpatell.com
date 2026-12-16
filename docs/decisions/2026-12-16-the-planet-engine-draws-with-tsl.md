# The planet engine draws its ground with TSL on the node renderer

## Context

Astra's new planet engine (`src/astra/planet/`, [the design](../superpowers/specs/2026-12-16-astra-planet-engine-design.md)) needed a way to draw its ground. There were two:
- a GLSL material on a `WebGLRenderer`, as Astra's ray march and its hosted flight do;
- three's node renderer (`WebGPURenderer`) with TSL.

The orchestrator raised the fork from the rendering research (coordination issue #3001, comment 7775445778). The ground layers and the air lanes write their shaders to match whichever is chosen.
- The owner ruled the planet in flight rebuilt "from scratch" and "AAA" (#3001, 7774542949).
- three r186's GTAO, SSGI, TRAA, tiled shadows, probe grid, compute culling and the site's octahedral impostors are TSL-only.
- `docs/health/RULES.md` makes the runtime's one renderer the node renderer, WebGPU first.

Posted on #3001 as 7777557305.

## Decision

The node renderer with TSL, one code path. Where WebGPU is missing, the same renderer runs on WebGL2.
- The ground is one `MeshStandardNodeMaterial`.
- The CDLOD morph is its `positionNode`.
- The level's range and the chunk's tile origin are per-object uniforms.

## Consequences

- The new engine can use the modern passes, and is not tied to the WebGL path it replaces.
- It cannot be drawn into Astra's WebGL frame:
  - its proof page (`scripts/planet-engine/engine.js`) draws on its own renderer, from the cameras Astra's nav places, with no Astra renderer behind it;
  - the sky there is three's TSL `SkyMesh` until the air lane's air is in TSL;
  - Astra's march is compared on its own page from the same cameras.
- The air lane's GLSL march (#3198) ports to TSL.
- Slice 1 and the workers and stream are pure and do not change.

## Revisit when

- The node renderer's frame time for the same ground is well over a GLSL ground's on the RTX 5090 or on an M chip; the M chip is not yet measured.
- A pass the ground needs exists only in GLSL.
