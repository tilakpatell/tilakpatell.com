# three.js

**Version** `three@^0.187.0` · **Page owner** `src/lib/three/` · **Decision** [three.js over Babylon.js](../decisions/2026-10-08-three-over-babylon.md)

## What it is, and why it is here

The WebGL library every 3D thing on the site draws with: the classic pages’ scenes, the universe map and every world. It gives a scene graph, materials, loaders and the add-ons under `three/examples/jsm/`; the site builds its own engine-shaped pieces on top (the renderer’s care, the frame guard, the house look), which is why a switch to an engine was turned down (see the decision). Its node renderer, `three/webgpu`, has its own page: [webgpu-tsl.md](webgpu-tsl.md).

## Where it is used

`three` is the most imported package on the site; the census row in [README.md](README.md) gives the count. Run `node scripts/stack-census.mjs` for the folders that import it most: on 2026-10-08, `src/components/universe`, `src/components/rickmorty`, `src/components/middleearth`, `src/components/galaxy` and `src/lib/three`.

The entry points to open first:

- `src/lib/three/renderer.js`: the renderer every page scene draws with.
- `src/lib/three/useScene.js`: how a page loads a scene only near the viewport and draws it only while it is on screen.
- `src/runtime/webgl.js`: the world runtime’s WebGL backend, built on the same renderer, with an `EffectComposer` for a post chain described as data.

three.js is loaded only by lazily loaded scene modules, so a page that never draws in 3D never downloads it (`renderer.js`’s header).

## How the site uses it

Go through the shared pieces in `src/lib/three/` rather than three directly; each exists because a scene got it wrong on its own.

- **Renderer** (`src/lib/three/renderer.js`): `createRenderer` gives sRGB output, a pixel ratio the device can afford, a watchdog that trades sharpness for frame rate, context loss reported rather than thrown, and a dispose that frees everything (`disposeTree`, `releaseContext`). `fitRatio` keeps the drawing buffer inside the chip’s limits (`maxSide`).
- **Shaders before the first frame**: `precompile` and `precompilePasses` in `renderer.js`, so something new coming into view doesn’t stop the page while the chip catches up.
- **The frame guard** (`src/lib/three/frameGuard.js`): no frame waits for a shader or a picture; what isn’t ready on the chip is left out of the frame and readied behind it, under a budget.
- **The GPU work queue** (`src/lib/three/gpuWork.js`): a world’s warm-up (pictures, shaders, one draw of everything) in slices, with a fence between them, never a synchronous question to the chip.
- **Textures** (`src/lib/three/textures.js`): every loader and painted canvas goes through `sharpen`, so anisotropy comes from the device’s tier; `loadTexture` decodes off the main thread where the browser can; `variant` picks the `-sm` file for a smaller tier; `warm` uploads before the first draw.
- **Models** (`src/lib/three/gltf.js`): one loader for every GLB, meshopt always on, KTX2 read with the transcoder fetched only when a file carries one, and Draco (three’s own `DRACOLoader`, its decoder from three’s `libs/draco`, one or two workers) loaded only for a file that carries `KHR_draco_mesh_compression` (`usesDraco`, `dracoLoader`); `prepare` gives each model the same care (shadows, skinned meshes never culled, sharp maps).
- **The house look** (`src/lib/three/house.js`): one look for every world, patched on after three has lit the point: shade as a colour, fog as the sky, and the light the ground bounces up.
- **Pace** (`src/lib/three/pace.js`): watches the time between frames and draws a step softer when frames come late, sharper once they don’t; or never sharper (`climb: false`) where each step resizes the canvas, as on the world runtime. On a stage world (`src/lib/stage3d.js`, `stage.scale`) and the universe a step is the composer’s buffers drawn smaller and scaled up to the canvas, which keeps its size.
- **The house bloom** (`src/lib/three/bloom.js`, `bloomPass.js`, `bloomNode.js`): three’s bloom with a bright pass of the house’s (only the light over the threshold glows, over a soft knee, under a soft peak) and its mips falling away from the sharpest by the radius. A classic world makes `HouseBloomPass`, never `UnrealBloomPass` itself; the runtime’s node chain hands its `BloomNode` to `houseGlow` (the decision: `docs/decisions/2026-12-05-bloom-glows-the-light-over-the-line.md`).
- **The sun’s two shadow squares** (`src/components/expanse/flight/flightSun.js`, on the planet flight): the `SunLight` add-on (`three/examples/jsm/lights/SunLight.js`, r186), which `WebGLRenderer` draws as two cascades in one map, its `SunLightShadow` subclassed to place the squares by our rules (`updateMatrices`, which also writes its `_viewports`, `_cascadeData`, `_cameras` and `_matrices`: the renderer reads those, and an upgrade checks them) and its filter replaced in the light loop by `flightShade.js` ([the decision](../decisions/2026-12-15-the-suns-shadow-is-two-squares-with-one-edge.md)). <!-- planet flight -->
- **Device tiers** (`src/lib/device.js`): `budget()` is the renderer’s numbers for this device (pixel ratio, multisampling, shadows, bloom, anisotropy); `src/lib/budgets.js` says how much a scene draws at each quality level (triangles, draw calls, props).

Add-ons come from `three/examples/jsm/` (`src/runtime/webgl.js` is the example to copy). `three/addons/` is the same folder under another name; under `src/` only the node renderer’s files use it, `src/runtime/webgpu.js` for its bloom and `src/lib/three/light/` for the game light’s lights and passes ([webgpu-tsl.md](webgpu-tsl.md)), so a classic-renderer file follows the `examples/jsm` spelling the rest of the site uses.

## What the site does not use, and why

- **`OrbitControls` and the other control add-ons**: no file under `src/` imports them; each world has its own controls for flying, walking and driving.
- **`THREE.Clock`**: no file under `src/` makes one; time comes from the frame loop’s own `ms` and `now` (`useScene.js`’s `render(ms, now)`).
- **Physics add-ons**: physics is Rapier, under `src/lib/physics/` ([physics-rapier.md](physics-rapier.md)).
- **`WebGPURenderer`**: it is `three/webgpu`’s, reached only through the runtime ([webgpu-tsl.md](webgpu-tsl.md)).

## Rules

- `src/lib/three` knows Three.js and nothing about any world, and imports no page or component (`docs/health/RULES.md`, Layers; the measure’s `boundary-breaks` counts the imports that cross).
- Every scene starts from `lib/device`’s tier (`budget()`), lowers itself under `lib/three/pace`, loads only when near (`lib/three/useScene`) and is disposed on leave (the owner’s standing rules in `docs/health/RULES.md`; nothing measures this).
- Textures go through `sharpen`; `SRGBColorSpace` on colour maps only (the same standing rules; `src/lib/three/textures.test.js` tests `sharpen` itself).
- Models go through `gltf.js`’s loader, so meshopt, KTX2 and Draco are set once (no measure; reviews hold it).
- GLSL (`ShaderMaterial`, `onBeforeCompile`, `EffectComposer` and the passes) stays in worlds that draw with the classic renderer; the measure’s `glsl-sites` counts it, and each world ported to node materials lowers it ([webgpu-tsl.md](webgpu-tsl.md)).

## Upgrading

```
npm install three@<version>
npm test
npm run build
node scripts/autopilot-check.mjs --only smoke
node scripts/health.mjs --check --skip build
```

On a new release, re-read the two files that reach inside the renderer: `src/lib/three/frameGuard.js` wraps the instance’s `renderBufferDirect`, and both it and `src/lib/three/gpuWork.js` read `renderer.properties`. Either breaks quietly if three renames what it holds there. The GPU clock (`src/lib/three/gpuTime.js`) and the tier probe lean on three’s timestamp names (r186’s, the same in r187; r188 adds a `GPUTimer`): `backend.trackTimestamp` (read on the backend, set from the renderer’s parameters, not on the renderer), `renderer.resolveTimestampsAsync('render')` (`TimestampQuery.RENDER`) and `renderer.info.render.timestamp`; the reference shots’ jitter (`src/lib/three/jitter.js`) wraps the instance’s `render`, which three’s `PassNode` calls for a post chain’s scene. Check all four still mean the same. Then `node scripts/stack-census.mjs --write` for the version in the index.

For the node renderer's picture, also re-check `SharpenNode`, `Renderer`'s `reversedDepthBuffer` (and `Camera.reversedDepth`, a getter it sets), whether `Texture` has gained a `mipmapBias` of its own (the site biases at the sample: `src/lib/three/mipBias.js`), and `getRoughness`'s floor (0.045 since r187, 0.0525 before) under `surface/compose.js`'s `specularAA` ([webgpu-tsl.md](webgpu-tsl.md), Gotchas).

The GPU scene leans on four hooks inside three’s node renderer, all taken in one file, `src/lib/three/gpuScene/three.js`, and pinned by `three.test.js` beside it: `IndirectStorageBufferAttribute` (the draws’ arguments, written by compute), `BufferGeometry.setIndirect(attribute, offsets)` read back per draw through `renderObject.getIndirect()` and `getIndirectOffset()` (an array of offsets is one `drawIndexedIndirect` each, `WebGPUBackend.draw`), `StorageBufferNode.toAttribute()` (a storage buffer read per instance, as `particles/sprites.js` reads its pools) and `BundleGroup`. Two behaviours it relies on are r186’s and worth re-checking on an upgrade: the WebGPU backend asks the device for every feature the adapter has (`indirect-first-instance` carries each sub-draw’s base), and the shadow pass’s override material takes the drawn material’s `positionNode` (the override block in `Renderer.renderObject`), which is how the pulled rows cast. After an upgrade run `node scripts/gpu-scene-parity.mjs` (the compute pass and the draws against their CPU twin and an InstancedMesh, on any WebGPU device, SwiftShader’s included).

**The compile override** (`src/runtime/webgpu.js`’s `compileUnder` and `notePassDepth`, behind `gfx.compile`). What: a compile for a world drawn through a post chain starts under the chain’s scene pass (its render target and MRT) and at the call depth that pass was last seen drawing at, and all of it is given back at once. Why: three keys a render context by attachments, MRT, call depth and (since r187) camera type (`RenderContexts.get(renderTarget, mrt, callDepth, camera)`) and a render object and its pipeline through that context and the scene and camera’s lights node, but `Renderer.compileAsync` asks with the renderer’s own target and at its call depth plus one (r186: no depth at all), so what it compiled was never what the frame drew, and every program a room or a cut first showed linked inside that frame (the Great Hall on `high`: 70 of 77). How: the depth is passed by wrapping the instance’s `_renderContexts.get` for its first call, `compileAsync`’s own (synchronous, before its first await, once the renderer is initialised and while the standard drawing pipeline’s `prepareAsync` gives nothing to await), and the pass’s depth is noted by wrapping that pass’s `updateBefore`. Since r187 `compileAsync` also builds its queued pieces after that await, each under the target and MRT it was queued with, and gives back after each the `outputRenderTarget` and `outputMRT` of the state it began with (`_beginPreCompile`); `compileUnder` wraps `_beginPreCompile` for that one call to point those at the caller’s target and MRT, so a piece built between two frames leaves the canvas bound, not the pass’s buffer. three’s files are untouched. Callers must compile with the world’s own camera (the lights node is cached by scene and camera), the whole scene as the root (so the lights gather in the frame’s order) and once per direction the set will be seen from (`compileAsync` compiles only what the camera sees). `src/runtime/webgpu.test.js` reads three’s installed `three.webgpu.js` and fails if `compileAsync` stops taking its context that way, stops giving back its state’s outputs after each piece, or the frame stops taking it at `_callDepth`. To drop it: when upstream’s `compileAsync` takes a call depth (or compiles for a pass by itself), pass the depth there or call `PassNode.compileAsync`-style without the wrapper, then delete `compileUnder`’s wrapper and its source test.

Last upgrade: 0.186.1 → 0.187.0 on 2026-12-19, with `three-mesh-bvh` 0.9.1 → 0.10.1 ([the record](../superpowers/landed/runtime/2026-12-19-three-r187.md)). What it broke, all of it at run time and none of it in `vite build`: the WebGL PMREM became a mip-mapped cube (`isPMREMTexture`, read with `textureLod` at `roughnessToMip`) and `cube_uv_reflection_fragment` went, so the toon figures’ sky (`toonSky.js`) and the cockpit glass (`cockpit/liveProbe.js`) no longer compiled; `RE_Direct_Physical`’s diffuse line became `irradiance * diffuseBRDF * ( 1.0 - F )` (EON’s rough diffuse beside Lambert’s), which `pictureRamp.js`, `light/finish.js`’s Burley and `rock.js`’s airless light hang on; `compileAsync`’s context and its per-piece state (above); the geometries’ dispose tracking (`leftBehind`); a freed shadow node now draws its pass into `setRenderTarget( null )` instead of throwing (`shadowGuard.js` still passes it by); `CubeUVReflectionMapping` (`scripts/material-audit.mjs`); `TempNode`, deprecated (Astra’s bloom extends `Node`). r187 fixed the clustered lights’ array-for-a-count itself, so `light/three.js`’s mend went. Tests that build node shaders against an un-initialised renderer give it `_bindings = { getSharedBindGroup: (g) => g }` (r187 shares bind groups through it).

## Gotchas

- **KTX2Loader picks the transcode target itself** (r186’s `FORMAT_OPTIONS`, inside its worker): UASTC goes to ASTC 4×4, else BC7, else BC3, else ETC2-EAC, else raw RGBA; there is no BC5 or EAC RG11 option for a two-channel normal, short of patching the worker’s source. Lane N4 asks for a UASTC row only where the chip takes one of the compressed three (`src/lib/three/gltf.js`’s `textureFormats`), and the development build says the targets once (“KTX2 targets”).
- **A finer row swapped into a bound texture** (`levelGltf.js`’s `swapInto`): `dispose()` it first, then give it the new `source` and `mipmaps`; three uploads a disposed texture again when next drawn, on WebGL and WebGPU alike, and a node that captured the texture draws the new one. Changing the source of a texture still holding its GPU copy reuses the old immutable storage at the old size.
- **The drawing buffer has a side limit.** A canvas wider than the chip’s smallest texture, renderbuffer or viewport limit draws wrong; `fitRatio` keeps the ratio a hair under it (`renderer.js`, `maxSide`).
- **A synchronous question waits on the chip.** Asking whether a shader has linked straight after compiling it makes the page wait for everything queued before it; ask after a fence (`gpuWork.js`’s header).
- **Colour space is opt-in.** `sharpen(texture, { color })` sets sRGB for `true`, none for `false` and leaves the texture alone when `color` is not given, so a data map (normals, roughness) must say `false` or keep what its loader set (`textures.js`).
- **`SunLight` points from its place to the origin**, with no target, and its shader’s filter is a count of texels across a map two tiles wide: the same `radius` is half as wide down the map as across it. The flight’s own filter works in each square’s texels on the ground (`flightShade.js`).
- **A composer's buffers aren't whole pixels.** `EffectComposer.setSize` sizes its targets at width × pixel ratio unrounded (1470 × 1.75 = 2572.5) while the renderer floors the canvas (2572), and WebGL truncates the buffer to 2572. Compare a buffer with the canvas in whole pixels, `Math.floor(target.width)`, as `frameGuard.js`'s `frameTarget` does.
- **GTAOPass draws every mesh with one `MeshNormalMaterial`**, which knows no cut-out and no moving vertices: a leaf card is a solid square to it, a wave a flat sheet, and the shade follows. `src/lib/three/stageOcclusion.js` leaves those out of its normals (`occludes`), and its background with them.
- **The first draw compiles.** three compiles a material’s shader and sends its pictures the first time it is drawn, and that frame waits for both; that is what the frame guard and `precompile` are for (`frameGuard.js`’s header, `docs/research/2026-10-07-frame-hitches.md`).
