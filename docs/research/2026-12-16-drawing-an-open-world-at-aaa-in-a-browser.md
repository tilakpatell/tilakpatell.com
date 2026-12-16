# Drawing an open world at AAA in a browser

16 December 2026. Research for Astra’s terrain lanes (#3001; the owner’s guideline 7774453785, the bar 7774508180, the engine’s design 7774674478, the ground’s layers 7774924042). No code is changed by this note.

**The question.** The owner wants Astra’s ground “AAA not faded and weird and KOTOR 2000s looking”. How do the open worlds shipped since 2018 draw their land, light it, cover it and stream it? How much of that runs in three.js r186 on WebGL 2 and WebGPU, on an RTX 5090 and on an Apple M chip? And why does ours read as faded?

## 1. What the site already has (checked first)

- **three 0.186.1.** The classic `WebGLRenderer` runs every `glsl` module. `src/runtime/backend.js` gives a `nodes` module (TSL materials) `WebGPURenderer` on WebGPU, or the same renderer on WebGL 2 (`nodes-webgl`).
- **r186 ships, in TSL only** (`examples/jsm/tsl/…`): `GTAONode` (Activision’s ground-truth AO), `SSGINode` (screen-space indirect light with visibility bitmasks, after SSRT3), `SSRNode`, `TRAANode` and `TAAUNode` (temporal AA and upscaling), `CSMShadowNode` (cascades), `TileShadowNode` (a tiled shadow map, the closest thing to a virtual shadow map), `LightProbeGridNode` (a grid of irradiance probes), `Lut3DNode`, `DenoiseNode`, `FSR1Node`, `SMAANode`. Also `IndirectStorageBufferAttribute` and compute, so the GPU can cull and write its own draw arguments on WebGPU.
- **Classic GLSL has** `examples/jsm/csm/CSM.js`, the `KTX2Loader` with the Basis transcoder (`node_modules/three/examples/jsm/libs/basis/`), and the site’s own `src/lib/three/ktx2.js`, `impostor.js`, `probeEnv.js`, `bloomChain.js`, `gameLut.js` and `filmTone.js`.
- **The film today.**
  - `src/components/universe/post.js`’s default tone map is the shoulder of Khronos PBR Neutral **with no toe**: everything under 0.8 is kept exactly as drawn. The grade adds contrast 0.07 and saturation 1.06.
  - The map’s optional film (`filmTone.js`) is Narkowicz’s ACES fit with its toe raised (b = 0.07 for 0.03).
  - Astra resolves its own frame through the ACES fit and writes it with a power of 0.46.

**The fork the engine lead must see now.** The new engine’s `mesh.js` is planned as a GLSL `ShaderMaterial` on the classic renderer. On that path, none of the r186 nodes above can be used: GTAO, SSGI, TRAA, the tiled shadow, the probe grid and compute culling would all be written again by hand in GLSL. If the ground is written in TSL instead, it runs on WebGPU and falls back to WebGL 2 by itself (`backend.js` already does this). The catch is the hand-off with Astra’s sky pass, which is a classic-WebGL program that reads the ground’s depth. One renderer cannot hand a depth texture to another. Either the sky and the air move to TSL with the air lane’s rewrite, or the ground stays GLSL and its AO, TAA and shadows are written for it. This is the lead’s call. It is cheaper to make it before slice 5 than after.

## 2. Why ours reads faded

Measured in 7774508180, the ice world at 8 m: darkest 1% at 0.30, spread 0.52, fine detail 0.016. The hangar: 0.04, 0.95 and 0.124.

1. **It is not the tone map.** Through the ACES fit, an encoded 0.30 is a scene light of about 0.07 of a lit white face. Neither curve lifts a true black to that level. Neutral-with-no-toe passes 0.07 through unchanged, and the ACES fit maps 0.073 to 0.079. Changing curves moves the darkest 1% by a few hundredths. **The floor is light that is added before the curve.**
2. **What adds it.**
   - An ambient or sky term with no visibility in it. The sky lights a crevice as fully as an open plain, so nothing goes dark.
   - Aerial perspective that is too strong at short range. It tints the Falcon lavender at 30 m. Real air at 30 m changes almost nothing: the optical depth of clear air is about 0.01 per km at 550 nm, plus aerosols.
   - On an ice world, some of it is physics. Snow in the shade of a clear sky still reflects 10 to 20% of what it reflects in sun. A photograph of a snowfield gets its darks from rock, crevices, contact shadows and the undersides of objects. Those are geometry and visibility, which our ground lacks.
3. **What it lacks besides.** There is no specular response (ice with no glint) and no fine relief. The fine-detail number (0.016 against 0.05) is the bigger gap, and it is the one a tone map cannot touch.

**What the film should still do.** Once the floor is gone, a curve with a toe gives the darks their weight, and every shipped AAA game has one.
- **AgX** (Troy Sobotka; `THREE.AgXToneMapping` since r160) desaturates toward white as light rises, so a hot sky or sun goes white, not cyan or orange. The base look is flat, and needs its “punchy” look (a slope and power on the log curve, about +0.35 contrast) to match a game.
- **ACES** (`ACESFilmicToneMapping`, the Hill fit) is contrasty and saturated, with a known hue skew: a bright blue goes purple and a bright red goes orange.
- **Khronos PBR Neutral** (`NeutralToneMapping`) is built to keep a product’s base colour exact under 0.8. That is right for a catalogue and wrong for a landscape, because it leaves the darks as flat as they are drawn.
- **GT** (Uchimura, Gran Turismo Sport; CEDEC 2017 “HDR theory and practice”) has an explicit toe, a linear mid and a shoulder, each with its own parameter. It is the easiest curve to tune to a measured bar.

**The recommendation for the air and sky lane:**
- Kill the floor first: sky light times visibility (section 3), and an aerial perspective that is physically near zero inside 100 m.
- Then put the ground through AgX with its punchy look, or GT with a toe of about 1.3 power under 0.22. Hold it to the bar’s numbers: darkest 1% under 0.06, spread at least 0.8.
- Keep one exposure, metered on what is sunlit, as `filmTone.js`’s meter already does.
- Grade last: a 3D LUT (`gameLut.js` or `Lut3DNode`), never contrast and saturation sliders that hide the floor.

## 3. Light

| technique | what shipped games do | in a browser | cost at 4K on a 5090 / on an M2 or M3 | maturity |
| --- | --- | --- | --- | --- |
| **Sky visibility on the terrain** (baked horizon or bent-normal AO) | RDR2 bakes sky visibility into the terrain and scales ambient by it (Bauer, SIGGRAPH 2019 Advances). Far Cry 5 bakes a terrain sky-occlusion map (Moore, GDC 2018). | Bake it in the chunk worker with the heights: eight horizon angles per vertex (Sloan and Cohen 2000; Timonen and Westerholm 2010, “Scalable height field self-shadowing”), packed in 8 bytes. Visibility is the integral of cos over the open sky; the sun’s own horizon gives terrain self-shadowing at any range with no shadow map. The flight already keeps a 3-byte horizon toward sunrise and sunset (`horizon.js`). | Bake: about 1 to 2 ms per 33² chunk, in a worker. Shade: one fetch. | Shipped in many games; simple. **The largest single win on “faded”.** |
| **Screen-space AO** (GTAO) | Every AAA title, for contact darkening under objects and in small cracks. | `GTAONode` (TSL). On GLSL: three’s `GTAOPass`, or the N8AO library. | 0.5 to 1 ms at half resolution / 2 to 4 ms. | Mature. |
| **Screen-space indirect light** (SSGI, SSILVB) | UE5 Lumen’s screen traces; many console games use SSGI as the fill. | `SSGINode` (TSL, r177 onward), with `TRAANode`’s history. | 1 to 3 ms at the medium preset / 4 to 8 ms on M chips. Low: off, with the probes kept. | New in three; temporal noise needs TAA. |
| **Irradiance probes** | Probe grids with relighting: DDGI (Majercik 2019), Frostbite, The Division. | `LightProbeGridNode`, or the site’s `probeEnv.js`. On open terrain, use a coarse camera-centred grid relit when the sun moves. | Under 0.3 ms. | Good for things standing on the ground; the ground itself gets more from the horizon bake. |
| **Cascaded shadows** | Four cascades, or a cached distant cascade (Far Cry, Horizon). | `CSMShadowNode` or `CSM.js`. The flight has two squares to 160 m (`sunShadowRules.js`). | 2 to 4 ms for four at 2048 / about double on M. | Mature. |
| **Virtual or tiled shadow maps** | UE5 virtual shadow maps: 16k² pages, cached, drawn only where dirty. | `TileShadowNode` (r18x) splits one map into tiles; no page cache yet. | Unknown on M; test first. | Experimental. |
| **Terrain self-shadow at range** | Horizon maps or a low-res heightfield shadow cascade. | From the horizon bake above: beyond 160 m the sun’s horizon angle decides lit or shadowed, softened by the sun’s 0.5°. | Free once baked. | Mature. |
| **Aerial perspective** | Hillaire 2020 (EGSR): a 32³ froxel volume of in-scatter and transmittance, built each frame. Used by UE4/5’s sky, Frostbite, MSFS. | One compute or fragment pass per frame (32×32×32) and one 3D fetch per pixel. The site already has `aerial.js` by optical depth. | Under 0.5 ms. | Mature, and the right model. The bug to fix is magnitude near the eye, not the model. |
| **Cloud shadows** | Every open world: the cloud layer’s density projected along the sun onto the ground, scrolled. | One 2D fetch of the cloud lane’s coverage along the sun in the ground’s shader. | Free. | Mature. Without them, a landscape at 10 km reads as studio-lit. |

## 4. Terrain shading

| technique | what it solves | shipped by | in a browser | cost |
| --- | --- | --- | --- | --- |
| **Hex-tiling or stochastic tiling** | A scan never shows its repeat. | Heitz and Neyret 2018 (HPG, histogram-preserving blend); Mikkelsen 2022 (JCGT, “Practical Real-Time Hex-Tiling”, used in Unity HDRP). | Plain maths in any shader; already the ground lane’s plan. | 3 fetches for 1 per layer. Ultra and High only. Low: 1 fetch with a random rotation per cell. |
| **Triplanar on slopes only** | No stretching on cliffs. | Everyone. Far Cry 5 projects only cliffs, by slope. | As planned: planar where the slope is under 30°, triplanar above, two projections where it is in between. | 3 times the fetches, on steep pixels only. |
| **Height-blended layers** | Edges between soil, rock and snow follow the grains of each, not a soft smear. | Frostbite’s procedural shader splatting (Andersson 2007); every AAA terrain since. | `max(h_a + w_a) − depth` blend. | Free beyond the height fetch, which is packed in the albedo’s alpha. |
| **Virtual texturing** | The ground’s near look is baked once per page, so 8 or 16 layers cost one fetch. | Far Cry 4 adaptive VT (Chen, GDC 2015); Battlefield; RAGE. | Possible: a page cache in a texture array, filled by a feedback pass. No three helper; costly to build. On WebGPU, compute fills pages. | 1 fetch to draw; 0.5 to 2 ms a frame to bake pages. **Not first.** With 6 layers and hex-tiling the direct path is affordable on a 5090; VT pays off on M chips at 6 layers and up. |
| **Parallax occlusion mapping** | Pebbles and cracks with depth under 2 m. | Most AAA terrain near the eye (The Witcher 3, Far Cry). | Plain GLSL or TSL: 8 to 32 steps on the blended height, faded out by 10 to 20 m. Shadows from the same march (soft POM self-shadow) give the micro-darks the bar wants. | 1 to 3 ms full screen at 4K; it touches only the near band. |
| **Tessellation and displacement substitutes** | Silhouettes of rocks and ruts. | Hardware tessellation on consoles and PC. | Neither WebGL 2 nor WebGPU has tessellation. Substitutes: the CDLOD mesh’s own finest level at 0.25 m (the engine already plans it), plus detail meshes (rocks, scree) instanced on top, plus POM below that. On WebGPU, a compute pass can refine a near patch to 5 cm. | The finest level is in the engine’s budget already. |
| **Detail normal and micro-specular** | Grain at 1 to 5 cm, and the glint that says “real”. | Everyone. | A detail normal at 2 to 4 times the base frequency, faded by footprint. Specular anti-aliasing (Toksvig, or Kaplanyan 2016) keeps it from shimmering. | Cheap. **The second biggest win** on the bar’s fine-detail number. |
| **Material wetness and puddles** | | Lagarde (2012, “Water drop” series) | Planned by the ground lane. | |

## 5. Vegetation at scale

- **Placement on the GPU.** Horizon Zero Dawn places from density maps on the GPU, in compute, around the camera, deterministically (van Muijden, GDC 2017). In a browser: WebGPU compute writes instances into a storage buffer and an `IndirectStorageBufferAttribute`, with frustum and Hi-Z culling in the same pass. On WebGL 2, the same is done in a worker, per chunk, as the site does today.
- **Grass.** Ghost of Tsushima draws each blade as a Bézier-curved strip, generated and culled per tile on the GPU, with wind from a scrolling noise and per-blade stiffness (Wohllaib, GDC 2021). About 100k visible blades at 1 to 2 ms on a PS4.
- **Trees at range: octahedral impostors.** Ryan Brucks’ technique, used in Fortnite (shaderbits.com, 2018). Each tree is rendered from 8×8 or 12×12 directions over a hemi-octahedron into one atlas with depth and normals. Each impostor blends the three nearest views and is lit live. It beats billboards from above, which matters in flight. The site already has one: `src/lib/three/impostor.js` is hemi-octahedral, blends three views and lights through baked normals. It is TSL only (“the classic renderer draws no impostors”), which is one more reason behind section 1’s fork.
- **LOD.** Use three to four mesh LODs plus the impostor, with dithered cross-fades (Fortnite, UE5). On WebGPU, choose the LOD in the same cull pass.
- **Wind.** One wind field (the climate lane’s), sampled in the vertex shader. Use a trunk sway, a branch sway and a leaf flutter, as in GPU Gems 3 chapter 16 (Crytek).
- **Cost.** On a 5090: about 1 million instanced trees within 4 km, with impostors past 300 m, in 2 to 3 ms. On an M2: a quarter of that, at the same distances, with sparser stands. Never shorter range: Low is the same picture made cheaper (`RULES.md`).

## 6. Streaming

- **Worker-built chunks.** This is the engine’s plan. Measured: 2 to 9 ms per 33² chunk. Transfer `ArrayBuffer`s; never structured-clone them. Upload with a per-frame byte budget: under 4 MB a frame on M chips keeps the GPU queue from stalling.
- **GPU-driven culling on WebGPU.** One compute pass does frustum, horizon and Hi-Z occlusion over the chunk list and writes indirect draws. On WebGL 2, cull on the CPU in float64 as `select.js` does. On open terrain the CPU path is fine (hundreds of chunks). It matters for vegetation (millions of instances).
- **KTX2 with Basis.** Ship every scan as KTX2.
  - UASTC for normal maps and the hero albedo (BC7 or ASTC 4×4 on the GPU).
  - ETC1S for far and secondary layers (BC1 or ETC2).
  - Measured by Khronos and Binomial: 4 to 8 times less GPU memory than RGBA8, at a small cost to quality.
  - Apple M chips transcode to ASTC or BC. Safari on Apple Silicon supports BC through `texture-compression-bc`.
  - Load through `src/lib/three/ktx2.js`; the transcoder runs in a worker.
- **Memory on M chips.**
  - Unified memory, but Safari and Chrome cap a tab well below the machine’s RAM. WebKit kills a tab’s GPU process at roughly 1.5 to 4 GB depending on the machine; Chrome on macOS is more lenient.
  - Plan for 1.5 GB of GPU resources on an 8 GB M chip and 3 GB at 16 GB and up. Read `adapter.limits` and `navigator.deviceMemory`.
  - A texture array of 8 layers × 4 maps at 2048, as BC7, is 8 × 4 × 4 MB × 1.33 for the mips ≈ 170 MB. At 4096 it is 680 MB, so 4096 is for the 5090 or a virtual texture.

## 7. Order of wins against the bar

1. **The darks.**
   - Sky visibility from a horizon bake, per vertex in the chunk worker.
   - GTAO near the eye.
   - Aerial perspective near zero inside 100 m.
   - Owners: the engine (the bake), the ground lane (the shading) and the air lane.
   - Expected: darkest 1% from 0.30 to under 0.08, before any curve.
2. **The fine detail.**
   - The 0.25 m mesh, POM out to 15 m with its self-shadow, detail normals.
   - Instanced rocks and scree on the surface.
   - Expected: fine detail from 0.016 toward 0.05.
3. **The response.** Specular with roughness from the scans, a glint on ice and wet rock, and specular anti-aliasing.
4. **The film.** AgX punchy or GT with a toe, one metered exposure, a LUT last.
5. **Cloud shadows**, and **octahedral impostors** for distant trees.
6. **Then the heavy ones:** SSGI on Ultra, tiled shadows, virtual texturing for M chips.

## Sources

- Andersson, J. “Terrain Rendering in Frostbite Using Procedural Shader Splatting.” SIGGRAPH 2007 course. https://www.ea.com/frostbite/news/terrain-rendering-in-frostbite-using-procedural-shader-splatting
- Bauer, F. “Creating the Atmospheric World of Red Dead Redemption 2.” SIGGRAPH 2019, Advances in Real-Time Rendering. https://advances.realtimerendering.com/s2019/index.htm
- Brucks, R. “Octahedral Impostors.” 2018. https://shaderbits.com/blog/octahedral-impostors
- Chen, K. “Adaptive Virtual Texture Rendering in Far Cry 4.” GDC 2015. https://www.gdcvault.com/play/1021761/Adaptive-Virtual-Texture-Rendering-in
- Heitz, E. and Neyret, F. “High-Performance By-Example Noise using a Histogram-Preserving Blending Operator.” HPG 2018. https://eheitzresearch.wordpress.com/722-2/
- Hillaire, S. “A Scalable and Production Ready Sky and Atmosphere Rendering Technique.” EGSR 2020. https://sebh.github.io/publications/egsr2020.pdf
- Jimenez, J. et al. “Practical Realtime Strategies for Accurate Indirect Occlusion” (GTAO). SIGGRAPH 2016 course (cited in three’s `GTAONode.js`).
- Khronos. “PBR Neutral” tone mapper. https://github.com/KhronosGroup/ToneMapping
- Lottes, T. “Advanced Techniques and Optimization of HDR Color Pipelines.” GDC 2016. https://gpuopen.com/wp-content/uploads/2016/03/GdcVdrLottes.pdf
- Mikkelsen, M. “Practical Real-Time Hex-Tiling.” JCGT 11(3), 2022. https://jcgt.org/published/0011/03/05/
- Moore, J. “Terrain Rendering in Far Cry 5.” GDC 2018. https://www.gdcvault.com/play/1025480/Terrain-Rendering-in-Far-Cry
- Sloan, P.-P. and Cohen, M. “Interactive Horizon Mapping.” Eurographics Rendering Workshop 2000.
- Sobotka, T. AgX. https://github.com/sobotka/AgX
- Timonen, V. and Westerholm, J. “Scalable Height Field Self-Shadowing.” Eurographics 2010.
- van Muijden, J. “GPU-Based Procedural Placement in Horizon Zero Dawn.” GDC 2017. https://www.guerrilla-games.com/read/gpu-based-procedural-placement-in-horizon-zero-dawn
- Wohllaib, E. “Procedural Grass in Ghost of Tsushima.” GDC 2021. https://www.gdcvault.com/play/1027033/Advanced-Graphics-Summit-Procedural-Grass
- three.js r186 source: `examples/jsm/tsl/display/` (`SSGINode`, `GTAONode`, `TRAANode`), `examples/jsm/tsl/shadows/TileShadowNode.js`, `examples/jsm/tsl/lighting/LightProbeGridNode.js`, `src/constants.js` (tone maps).

**The costs above are estimates**, scaled from the papers’ console figures and three’s presets. They are not yet measured here. The first desktop run of any one of them should replace its row’s number.

## What the site should take

- **Engine lead:** decide GLSL or TSL for the ground before slice 5 (section 1). Bake eight horizon angles per vertex in the chunk worker (section 3).
- **Ground layers:** hex-tiling, height blends and triplanar as planned. Add POM with self-shadow to 15 m, detail normals with specular anti-aliasing, and KTX2 UASTC for the scans.
- **Air and sky light:** the floor is additive light, not the curve. Make aerial perspective physical near the eye and the sky term times visibility. Then use AgX punchy or GT, and cloud shadows.
- **Oceans:** the same film and the same aerial term. Specular anti-aliasing on the swell’s normals.
- **Climate and biomes:** GPU or worker placement from your density fields, deterministic from the seed. Octahedral impostors past 300 m.
