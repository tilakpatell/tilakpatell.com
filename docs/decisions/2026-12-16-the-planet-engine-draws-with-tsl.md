# The planet engine draws with TSL on the node renderer

**Date:** 2026-12-16 · **Status:** accepted · **Posted:** coordination issue #3001, comment 7777557305

## The question

How does Astra's new planet engine (`src/astra/planet/`) draw its ground? There are two ways:
- a GLSL material on a `WebGLRenderer`, as Astra's ray march and its hosted flight do;
- three's node renderer (`WebGPURenderer`) with TSL.

The orchestrator raised the fork from the rendering research (#3001, 7775445778). The ground layers and the air lanes write their shaders to match whichever is chosen.

## The choice

The node renderer with TSL.
- The ground is a `MeshStandardNodeMaterial`.
- The CDLOD morph is its `positionNode`.
- The level's range and the chunk's tile origin are per-object uniforms (`onObjectUpdate`).
- Where WebGPU is missing, the same renderer runs on WebGL2.

## Why

- The owner ruled the planet in flight rebuilt "from scratch" and "AAA" (#3001, 7774542949).
- three r186's GTAO, SSGI, TRAA, tiled shadows, probe grid, compute culling and the site's octahedral impostors are TSL-only.
- `docs/health/RULES.md` already makes the runtime's one renderer the node renderer, WebGPU first.
- A GLSL ground would tie the new engine to the WebGL path it replaces.

## What it costs

- The engine cannot be drawn into Astra's WebGL frame. Its proof page (`scripts/planet-engine/engine.js`) draws on its own renderer, from the cameras Astra's nav places, with no Astra renderer behind it.
- The sky there is three's TSL `SkyMesh` until the air lane's air is in TSL.
- Astra's march is compared on its own page (`host.js`) from the same cameras.
- The M chip's frame time is still owed: no runner here has one.

## What does not change

Slice 1 (the cube faces, lattice, selection, chunk build and floating origin) and the workers and stream are pure and renderer-free.
