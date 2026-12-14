# FL3, the Death Star: the hero and the trench on the node renderer

Lane FL3 for the Death Star ([the plan](../../../plans/2026-10-15-engine-floor-laneFL3-ports.md), [the hand-off](../../../HANDOFF-engine-floor.md)), from `main` at `1f17f216` (2026-12-13), after FL2 (#1994) put both pictures on the runtime as views and #2076 gave the station its glow sprites (`glowMap()`). The module is `'nodes'` (#2230).

## The closure

The module (`components/deathstar/module.js`) makes the world. The pictures are loaded by the page’s components (`Hero3D.jsx`, `TrenchRun.jsx`), so the closure is that of the two scenes (`docs/superpowers/evidence/perf/tools/glsl-closure.mjs`). Before:

| file | GLSL | twin |
| --- | --- | --- |
| `components/deathstar/DeathStar3D.js` | two `ShaderMaterial`s (the atmosphere’s shell, the stars’ points); `EffectComposer`, `RenderPass`, `OutputPass` | `nodes.js`’s `atmosphere` and `starField`; the runtime’s node chain (`chain`) |
| `components/deathstar/Trench3D.js` | `EffectComposer`, `RenderPass`, `OutputPass` | the runtime’s node chain (`chain`) |
| `lib/three/house.js` | `onBeforeCompile` | `lib/three/houseNodes.js` |
| `lib/three/groundmap.js` | `onBeforeCompile` | `lib/three/groundmapNodes.js` |
| `lib/three/bloomPass.js` | `UnrealBloomPass` | `lib/three/bloomNode.js` (the composer’s bloom: `composer: true`) |

After: `Hero3D.jsx` reaches 45 files, `TrenchRun.jsx` 130, none with GLSL.

## What the port is

- **The two shaders** are TSL in `nodes.js`: the atmosphere’s shell (its varyings as the GLSL wrote them), and the stars, a sprite drawn once a star (a Points’ `gl_PointSize` is a sprite with a `count` on the node renderer).
- **The lit materials** are made as node materials (MeshStandardNodeMaterial, and Lambert for the gas giant and its moon), in the house look (`houseNodes`). The scene swaps their maps later, and a twin made by the house’s `adopt` is a copy that would miss the swap.
- **The trench’s sky and sparks** are classic sized Points. On the node renderer those draw one pixel wide, so `pointCloud` draws them as a sprite once a point, its attributes instanced on a quad of its own.
- **The post** is the runtime’s node chain: the scene into a plain buffer (`samples: 0`, as the composer’s), the composer’s bloom (`composer: true`), the output. Without bloom it is built again and the old chain is drawn till the new one is ready.
- **The room the metal sees** is three’s RoomEnvironment. Three 0.186’s node PMREM `fromScene` leaves one cube face black (a mirror ball 20.7 dB off the classic in `twin-parity`), so `roomLight` draws the room with a CubeCamera into the node renderer’s own cube target and prefilters that (`fromCubemap`: 32.3 dB on the mirror ball, 60.3 on a rough one).
- **The Lamberts.** Classic three lights a Lambert with a PMREM environment’s irradiance (`lights_fragment_maps`); the node Lambert takes no scene environment. `roomLambert` adds it: the roughest level along the normal, × π × the scene’s `environmentIntensity`.

## What the compare found

Two bugs, each fixed:

- **The room light was black on the page, and right in `twin-parity`.** It was baked between frames, at the scene’s construction. Read back at once, the bake held the room: six faces and the atlas, all lit. By the shot, the same GL texture read zero. The draw that cleared it was `runtime/views.js`’s whole-canvas clear before a view’s first frame. On the WebGL 2 backend, three’s `clear()` with no target clears whatever framebuffer GL still has bound, and `setRenderTarget(null)` binds nothing, so the clear landed on the PMREM’s own target. `views.js` now binds the canvas through three’s state cache before it clears (tested). The trench’s deck had been a third darker, the hero’s dish dark.
- **The gas giant was dim.** It is a Lambert; see `roomLambert` above.

And one cost the probe found, fixed:

- **The hero’s shadow map, drawn every frame.** Switch by switch in the probe (bloom, the room light, the house look, the whole chain, the stars, the atmosphere, anisotropy, the shadow), only the shadow moved the hero alone much: 230 → 117 ms a frame at Low without it, where main draws the hero with it at 105. It is a 2048 map of the hull and the dish’s lip, which move only as the station arrives, under a sun that never moves. It is drawn again only when the station’s place, scale or visibility changes, or while the pipeline guard still holds back a draw (`DeathStar3D.js`’s `cast`). The hero alone: 230 → 121 ms. The pictures are unchanged by it (the shots below are with it).

## The pictures: within the bar

`tools/ds-parity.mjs` (`--gpu webgl`) shoots the hero and the trench, clock and seed pinned, on main’s classic renderer (`--ref origin/main`, `781da74c`) and on the branch’s node renderer over WebGL 2 in the container (SwiftShader). The bar is `scripts/gpu-parity/diff.mjs`’s: 32 dB or better, under 2 % of pixels off by more than 16/255.

| shot | PSNR (dB) | off > 16/255 | the bar |
| --- | --- | --- | --- |
| high-hero | 38.7 | 0.24 % | passes |
| high-trench | 52.8 | 0.00 % | passes |
| low-hero | 38.5 | 0.25 % | passes |
| low-trench | 52.7 | 0.00 % | passes |

The hero’s 0.24 % is the dish’s rim and the stars’ edges: the node renderer’s points and its PMREM prefilter, each within a level or two.

## The probe

`CAP=on QUALITY=<q> node scripts/perf-probe.mjs deathstar` (1470 × 956 at 2×), today’s `main` (`781da74c`, a worktree, classic) and the branch (`nodes-webgl`), run in turn in the same container on 2026-12-13, software GL. `CAP=on` because uncapped SwiftShader fills its command buffer and every GL call waits on it (FL3 Mario 64’s finding). The phases are the probe’s: the load, 4 s settling, 6 s on the hero alone (idle), then the trench started and flown (trench); the table is the probe’s whole play.

### First round: the gate missed

| side | quality | ready s | fps | p50 ms | worst 1 % ms | main ms | programs |
| --- | --- | --- | --- | --- | --- | --- | --- |
| main | low | 26.5 | 11.3 | 110 | 716 | 1.2 | 75 |
| branch | low | 24.8 | 8.1 | 136 | 995 | 2.3 | 55 |
| main | high | 26.8 | 6.0 | 169 | 735 | 2.1 | 74 |
| branch | high | 25.9 | 5.9 | 158 | 1,075 | 3.0 | 58 |

The worst 1 % was the trench’s first frame: one task of 1.4–1.5 s against 0.5 s on main. Taken apart (GL calls timed, the pipelines made logged with their materials, scratch):

- **The first frame was drawn outside the world’s frame.** `TrenchRun.jsx` drew it as its shaders came in, from the `ready` callback’s `resize()`. The pipeline guard paces what is left to link only inside the runtime’s frames (`holding()`), so every pipeline the compile ahead had not made linked in that one task: the bloom’s eight passes and the output, which a chain’s `compile()` does not link (it waits for the chain to load). 12 links, 211 ms of `getProgramParameter`.
- **Its copy waited for the GPU’s first use of everything.** The trench’s first frame is never the lead’s (`views.js`), so it is copied out with `drawImage`, which waits for the frame to be drawn: 1.05–1.15 s, SwiftShader compiling every pipeline at its first draw.

The fix (`TrenchRun.jsx`): the first 3D frame is left to the world’s own frame (`resize(false)`), where the guard links what is left a few at a time, and the 2D canvas is not resized when its size has not changed, so the dark of space stays up until that frame draws over it. The first frame now links 3 programs (10 ms); the copy’s wait for the GPU’s first use (about 1 s) is left, a software cost: a real chip compiles at the link.

Then #2294 (merged): a chain’s `compile()` (`runtime/webgpu.js`) now warms the chain’s own passes through the guard and waits for the chip, so the trench’s `ready` waits for them. Measured with it: the trench’s first frame 968 ms with 7 links → 552 ms with none, its worst task the trench’s code import (570 ms, as on main).

### Second round: with the fix, twice

| side | quality | p50 ms | worst 1 % ms | main ms (probe) | main ms, the trench’s drawn frames |
| --- | --- | --- | --- | --- | --- |
| main | low | 127 / 105 | 843 / 677 | 1.9 / 1.0 | 2.1 |
| branch | low | 137 / 136 | 797 / 737 | 2.6 / 2.9 | 3.5 |
| main | high | 177 / 178 | 946 / 906 | 2.0 / 2.2 | 2.5 |
| branch | high | 168 / 145 | 909 / 623 | 4.0 / 2.5 | 4.0 |

(Two runs each, run in turn; the last column from the second run’s frames. The probe’s `main` is a median over every tick, and main’s classic loop has ticks that draw nothing (130 to 103 drawn in the trench at Low), which pulls its median down; over drawn frames only it is the last column.)

- **The worst 1 %:** at or under main at High in both runs. At Low, under main in one run and over in the other; the two sides’ spread between runs (main 843 and 677) is wider than the gap.
- **The main thread:** still about 1.5 ms more a drawn frame in the trench. It is not the copy: in steady play the trench leads the canvas and nothing is copied. Counted at GL, 463 calls a drawn frame against main’s 350, about 82 draws on both: the node backend binds and writes uniform buffers per draw (`bindBufferBase` 126, `bindBuffer` 93, `bufferSubData` 68) where classic three sets uniforms (`uniformMatrix4fv` 136). In software every GL call is a command the GPU process must take; the renderer’s JavaScript in the profile is under 2 ms a frame.

**The gate:** the worst 1 % is met at High and within the noise at Low. The main thread’s median is not met: about 1.5 ms more a drawn frame, from the node backend’s uniform-buffer calls. That is how three’s node renderer draws, not anything this world adds. The owner ruled on 2026-12-14 to land it so (#2230): the software gate yields to the real chip’s and WebGPU’s rows, as Mario 64’s High did.

## Left

- The main thread’s median in software (above): accepted by the owner on 2026-12-14; a real chip’s probe says whether it shows there.
- The WebGPU leg is the owner’s: the shots and the probe on a real WebGPU device (`ds-parity.mjs --gpu webgpu`, `GPU=webgpu node scripts/perf-probe.mjs deathstar`), and the probe on a real chip over WebGL 2 (`GPU=webgl`).
