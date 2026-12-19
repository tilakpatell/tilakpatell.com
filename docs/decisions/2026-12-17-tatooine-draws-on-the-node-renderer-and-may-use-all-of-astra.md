# Tatooine draws on the node renderer, and may use all of Astra

## Context

The owner, 17 December: the Houdini world must be seen on the site "and how it looks in there", and "it has to look better, if not at least the same as desktop". The site's Tatooine (`#/tatooine`, `src/tatooine/`) drew on the classic `WebGLRenderer` with GLSL `ShaderMaterial`s and `onBeforeCompile` patches, tone-mapped by ACES. The Houdini frames are developed by one camera (`camera.develop_frame` on `claude/tatooine-weather-2`: an incident meter, Daylight white balance, a max-channel shoulder and a film look), and the light the world needs (cascaded shadows for two suns, screen-space contact shadows and GTAO, a temporal resolve, compute particles) is three's node renderer's: `CSMShadowNode`, `GTAONode`, `TRAANode` and TSL compute run on `WebGPURenderer` only. The import fence (`src/tatooine/fence.test.js`, the owner's ruling to reuse none of the site's code) let in `three`, its addons, and Astra's top-level files only, so neither `three/webgpu`, `three/tsl` nor Astra's sky, air and fog modules under its folders could be used.

## Decision

`#/tatooine` draws with `WebGPURenderer` from `three/webgpu` (WebGPU where the device has it, WebGL 2 by itself where not), with TSL node materials and one TSL post chain: the scene pass, TRAA (WebGPU only), the Houdini camera ported line for line (`src/tatooine/world/film.js`, `filmNode.js`), and the output. The fence lets in `three/webgpu`, `three/tsl`, and the whole of `src/astra/` (its sky, air and fog among them); `src/lib/**` and `src/components/**` stay out.

## Consequences

- No new `ShaderMaterial`, `onBeforeCompile` or `EffectComposer` in `src/tatooine/`: each lane's GLSL is ported to TSL nodes, or kept off behind a flag until it is.
- The tone map is the Houdini camera's, nowhere else: no lane tone-maps or grades on its own.
- A device without WebGPU draws through the node renderer's WebGL 2 backend, without TRAA.

## Revisit when

Three's node renderer stops falling back to WebGL 2, or the owner reopens the fence.
