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

`CAP=on QUALITY=<q> node scripts/perf-probe.mjs deathstar` (1470 × 956 at 2×), today’s `main` (`781da74c`, a worktree, classic) and the branch (`nodes-webgl`), run in turn in the same container on 2026-12-13, software GL. `CAP=on` because uncapped SwiftShader fills its command buffer and every GL call waits on it (FL3 Mario 64’s finding). The phases are the probe’s: the load, 4 s settling, 6 s on the hero alone (idle), then the trench started and flown (trench).

| side | quality | ready s | fps | p50 ms | worst 1 % ms | main ms | programs |
| --- | --- | --- | --- | --- | --- | --- | --- |
| main | low | 26.5 | 11.3 | 110 | 716 | 1.2 | 75 |
| branch | low | 24.8 | 8.1 | 136 | 995 | 2.3 | 55 |
| main | high | 26.8 | 6.0 | 169 | 735 | 2.1 | 74 |
| branch | high | 25.9 | 5.9 | 158 | 1,075 | 3.0 | 58 |

By phase, p50 ms, main → branch: the hero alone, Low 112 → 118 and High 151 → 127; the trench, Low 18 → 137 and High 179 → 162.

**The gate is not met.** The plan’s gate is the main thread’s median and the worst 1 % no worse on `nodes-webgl`, and both are worse at both tiers.

- **The main thread’s extra time is the GPU’s, in software.** The CPU profiles put it in `runtime/views.js`’s copy: `drawImage` of the shared canvas onto a view’s own, which waits for the frame to be rasterised. In the trench phase that was 324 ms on main against 1,278 on the branch, before the shadow fix. The longest busy stretch in the trench phase is 5.3 s of `(program)`, native time the profiler can’t attribute.
- **The draws are the same.** Counted at the GL calls, about 92 draws a drawn frame on both sides, the same passes: two scenes of about 40, ten bloom passes, one to the canvas. The probe’s own `draws` column differs because the runtime’s cadence does: main’s classic loop has about four ticks that draw nothing to every one that draws, the branch’s one. That cadence is also why main’s trench p50 reads 18 ms.
- **Steady state, nothing between them.** The same page held, at the probe’s viewport: both sides deliver 2.5 drawn frames a second on the hero and in the trench, the pace set by compositing a 2× page in software.
- **The worst 1 % is the trench’s first frame.** One task of three’s async build chain (`Scheduler.yield`), 1.4–1.5 s, as the trench’s node materials are built when it first comes on screen; main’s worst there is 0.5 s.

What would move it, not done here:

- build the trench’s materials before it is on screen, or a build at a time;
- a copy that doesn’t wait, for the view that isn’t the lead.

The owner’s machines are the measure that can settle it: the real chip, where the readback costs little.

## Left

- The speed gate in software (above): the owner’s ruling, or the two changes named there.
- The WebGPU leg is the owner’s: the shots and the probe on a real WebGPU device (`ds-parity.mjs --gpu webgpu`, `GPU=webgpu node scripts/perf-probe.mjs deathstar`), and the probe on a real chip over WebGL 2 (`GPU=webgl`).
