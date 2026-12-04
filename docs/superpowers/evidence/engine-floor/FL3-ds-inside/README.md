# FL3, the Death Star’s inside: the port’s numbers, and where it stands

Lane FL3’s second world (`/deathstar/inside`, `src/components/deathstar/inside/module.js`), started from lane P1’s `claude/perf-p1-ds-inside` (four commits ahead of `main`: the parity views, the explosions and dye twins, the inside’s own twins, the flip to `'nodes'`), with `origin/main` and this lane’s Mario 64 branch merged in (the runtime pieces it needs: a render pass’s `samples`, the bloom’s `composer` glow, a chain freed when disposed early; pull request #1015). Every number was read in the cloud container on 2026-10-16, on SwiftShader. The `webgpu` rows are the owner’s machines’, left empty.

**Since 2026-12-03 the three world views pass on WebGL 2** (“After `main` again”, below): October’s two failures were a probe the node renderer’s shader cache handed from room to room, a bloom buffer a row short, and before pictures of a page `main` had since changed. The WebGPU legs and the High row are still the owner’s machines’.

## The closure

```bash
node docs/superpowers/evidence/perf/tools/glsl-closure.mjs src/components/deathstar/inside/module.js   # 148 files reached, 0 with GLSL
npx vitest run src/runtime/shading.test.js                                                              # green
node scripts/health.mjs --only glsl-sites                                                               # 604 (after Mario 64) → 591
```

On `main` the inside had 13 GLSL sites in eight files of its own (`scene/fx.js`, `saber.js`, `views.js`, `rooms/ds2/space.js`, `rooms/deep/parts.js`, `compactor.js`, `rooms/hangar.js`, `rooms/shaft/depths.js`). P1 moved them into `scene/glsl/`; this lane moved that folder to `scripts/twin-parity/originals/deathstar/`, beside the check that reads it: the 13 sites leave `src/`. `lib/three/explosions.js` and `dye.js` keep their originals: the universe map and Rick and Morty’s planets still draw with them (their twins, `explosionsNodes.js` and `dyeNodes.js`, are P1’s new files).

## The twins (`node scripts/twin-parity.mjs deathstar explosions dye`, the node side on WebGL 2)

| case | PSNR | off |
| --- | --- | --- |
| `deathstar:sky:stars` | 49.8 dB | 0.05 % |
| `deathstar:sky:band` | 69.8 dB | 0.00 % |
| `deathstar:sky:sun` | 75.5 dB | 0.00 % |
| `deathstar:sky:planet` | 71.4 dB | 0.00 % |
| `deathstar:sky:giant` | 71.5 dB | 0.00 % |
| `deathstar:sky:flashes` | 57.2 dB (P1’s: 16.8 dB, 52.26 %) | 0.00 % |
| `deathstar:sky:sunlit` | 57.4 dB | 0.00 % |
| `deathstar:rooms:glow` | 60.6 dB | 0.00 % |
| `deathstar:rooms:haze` | 46.6 dB | 0.00 % |
| `deathstar:rooms:bayField` | 73.1 dB | 0.00 % |
| `deathstar:rooms:ds2Field` | 76.7 dB | 0.00 % |
| `deathstar:rooms:water` | 63.1 dB | 0.00 % |
| `deathstar:rooms:stars` | 69.1 dB | 0.00 % |
| `deathstar:fx:glows` | 70.8 dB | 0.00 % |
| `deathstar:fx:puffs` | 61.2 dB | 0.00 % |
| `deathstar:fx:scorches` | 57.2 dB | 0.00 % |
| `deathstar:saber` | 70.7 dB | 0.00 % |
| `explosions` | 58.7 dB (P1’s: 32.1 dB, 9.23 %) | 0.00 % |
| `dye` | 67.6 dB | 0.00 % |

Two of P1’s twins failed, both the same way: **a node material multiplies its colour by an instanced mesh’s `instanceColor` itself** (`three/src/materials/nodes/NodeMaterial.js:847`), and the battle’s flashes and the blasts’ rings multiplied by it again, drawing each in its colour squared. The flashes’ colour was also a bare float, which three takes as the alpha too, so the additive blend weighed the glow by itself (found by drawing each term of the shader alone on both sides: each matched; the whole matched only as a `vec3`).

## The world in October (`node scripts/gpu-parity.mjs /deathstar/inside --before a3e97892 --view bay,tractor,throne`)

`a3e97892` is P1’s first commit: the parity views on the classic renderer.

| view | webgl leg (nodes-webgl) | webgpu leg |
| --- | --- | --- |
| bay | 22.53 dB, 16.28 % off, **fail** | the owner’s |
| tractor | 33.52 dB, 3.15 % off, **fail** | the owner’s |
| throne | 49.92 dB, 0.00 % off, pass | the owner’s |

The chain’s two asks (`samples: 0`, `composer: true`, what the classic backend’s `EffectComposer` and `UnrealBloomPass` drew) are right: without them both views fall to 16.5 dB, 53 % off.

What October made of it, from looking at the pictures and the scene in the page (`scratchpad` scripts, not kept). **Two of the four were wrong** (1 and 2: the probe was right and read from the wrong room, and nothing z-fought; “After `main` again” has what they were):

1. **The bay’s floor is dark on the node renderer.** The deck is near-black and glossy (`scene/kit.js:482`, `reflect: true`): what shows on it is the room’s reflection probe (`scene/probe.js`). The lamps are the same on both sides (the pool’s thirteen `PointLight`s read 180, 900, 650, 320 and nine at 0 on each). Every `envMapIntensity` in the scene × 10 brightens the Falcon (re-probed later, `rooms/hangar.js:425`) and leaves the floor as it was; shooting the room’s probe again every second for six seconds changes nothing. So on the node WebGL path the bay’s own probe gives the floor nothing: the cube’s picture (taken through `CubeRenderTarget` and `CubeCamera` from `three/webgpu`, `probe.js:61-74`) or its prefilter (`PMREMGenerator.fromCubemap` into the same target a second time). Next: read the probe’s cube back (`readRenderTargetPixelsAsync`) on both sides; try `fromCubemap` without reusing `env`; then the floor copy’s `envMap` at draw time.
2. **A far row of floor strips glows on the node renderer** where the classic one draws a thin dim line: the strip is 1 mm above a black box (`rooms/hangar.js:45-46`), and at that distance the two share a depth value; the classic renderer sorts opaque things by material and happens to draw the black last, the node one sorts by depth. The classic picture is the artefact. The fix is to lift the strip clear of the box, a picture change the owner should see.
3. **The troopers’ poses differ in the parity pictures, not in the world**: held at the view in real time on both sides, they match. Their clips run on frames the view does not hold.
4. **The tractor’s console and the floor under it** are darker on the node side, most likely the same probe as (1).

## After `main` again (2026-12-03)

The branch had stood since 2026-10-16. `main` was merged in twice (`648d493f3`, then `0f953d0f7` with the view switch), through the Mario 64 branch each time; of the inside’s own files only `scene/index.js` (its ghosts, below) and `module.js` (the view’s line in `view.sync`, both sides kept) needed a hand. The closure is 179 files reached, 0 with GLSL; `glsl-sites` reads 584; the nineteen twins read as in the table above, to the decimal.

Six things stood between the port and a matching picture. Two were the port’s, one the node chain’s, three the check’s:

1. **The others online** (the port’s). `main` gave the inside its ghosts through `middleearth/shared/ghosts`, the towns’ GLSL rim, which the closure must not reach. They are drawn with `ghostsOf.js` and `ghostNodes.js`’ material, as Mario 64’s are.
2. **Each room’s deck drew another room’s reflection** (the port’s; October’s 1 and 4). The probes themselves are right: read back cube for cube (`readRenderTargetPixelsAsync`), the bay’s has the same mean and peak on both renderers. The node renderer builds one shader graph for every material of a shape and keys a texture by its `mapping` alone (`RenderObject.getMaterialCacheKey`), and the graph keeps the probe it was first built with (`EnvironmentNode.setup`): every room’s copies drew the first room’s probe, and nothing once that one was freed (the bay’s is taken again when the Falcon lands). `scene/probe.js` now puts a node of the room’s own for its probe (`pmremTexture`) on each copy’s twin, so a room’s copies are keyed and built for the room’s probe (`probe.test.js`). A patch of the bay’s deck read 15.9 of 255 before and did not move at ten times the strength; it reads 24.4 and 74.8 now (the classic renderer: 33.0, 81.9; what is left of that gap is 3 and 4).
3. **The bloom’s buffers were a row short** (the node chain’s; October’s 2). Nothing z-fights: hiding the black box under the far strips, or offsetting them, changes neither picture. `UnrealBloomPass` halves the picture with `Math.round` and `BloomNode` with `Math.floor`: at the check’s 1600 × 905 buffer the half-size buffers are 453 and 452 rows, and a strip one pixel thick, near the look’s threshold (2.2, the strip’s emissive about 3.2), falls on a row that blooms in one and not in the other. `runtime/webgpu.js`’ `composerSizes` sizes a chain’s bloom as the composer does when it asks for the composer’s glow (`webgpu.test.js`).
4. **The before pictures were of another page** (the check’s). `a3e97892` is October’s `main`: the HUD has changed since (the players’ chip among it). The before leg is `main` with the views’ commits picked onto it, as `../FL3-mario64/README.md` has it, and with 5 and 6 below picked on too (`269707d99`, `762804ce0`, `4622812d1`), so both legs hold the view the same way.
5. **The crew stood somewhere else at every load** (the check’s; October’s 3). Every figure’s animator took its seed from `Math.random`, so where a trooper’s idle began was the page’s dice: no two loads matched, on either renderer. `people.js` gives each of the crew a seed of their id (`seedFor`), the player’s figure has its own (`scene/index.js`), and `figures.js`’ loaders take it. A fixed game is now a fixed picture; nobody aboard moves differently for it.
6. **The view ran its scene before all of it had landed** (the check’s). `world.view` ran its sixty steps at once, so a figure landing part-way through had moved on by what was left of them; and a view of the first station kept the scene behind the start screen, whose figures had been moving since the page opened. The view now makes its scene again, and `world.settled` runs the sixty steps once nothing more is coming in (`module.js`, development’s).

Read in the cloud container, on SwiftShader, the branch at `main` `0f953d0f7`:

```bash
git worktree add ../ref origin/main && git -C ../ref cherry-pick a3e97892 cfe1a4365   # then 269707d99, 762804ce0 and 4622812d1 of this branch
node scripts/gpu-parity.mjs /deathstar/inside --before <that> --view bay,tractor,throne
node scripts/gpu-parity.mjs /deathstar/inside --view bay,tractor,throne
```

| view | webgl leg (nodes-webgl) | webgpu leg |
| --- | --- | --- |
| bay | 36.59 dB, 0.57 % off, pass | the owner’s |
| tractor | 65.78 dB, 0.00 % off, pass | the owner’s |
| throne | 67.69 dB, 0.00 % off, pass | the owner’s |

What is left in the bay is your own figure, the trooper in the middle: its chest and its gun arm are turned a little differently on the two legs, the same way in three runs (36.59 dB each time), while the two of the crew beside it and everything else match. Nothing in how it is posed asks which renderer draws it (`scene/index.js`, `figures.js`), and putting you at the view’s spot before the scene is made changes nothing; why it differs was not found. It is within the bar (32 dB, under 2 %).

**The blasts’ twin, after `main` once more.** `main` then gave `lib/three/explosions.js` new shaders (#1439: the fireball a ball of five octaves of noise that erodes, sparks that streak, each ring in a plane of its blast’s own), which left `explosionsNodes.js` behind it. The twin is brought up to them, its noise now `noiseNodes.js`’ `fbm`: `node scripts/twin-parity.mjs explosions` reads 60.0 dB, 0.00 % off (58.7 dB on the old shaders), and the closure is 180 files, 0 with GLSL. That merge touched nothing else under the inside, so the three views above stand as read.

`npm run lint`, `npm test` (23,588 passed), the closure and the twins were read on the branch with `main` in; `npm run build` and `node scripts/health.mjs --check --skip build` after. The frames below are October’s, not measured again.

## The frames (`CAP=on VIEW=800x500@1 perf-probe.mjs deathstarInside`, one run each, the play phase)

| | p50 ms | worst 1 % ms | main ms | draws |
| --- | --- | --- | --- | --- |
| Low, classic (`origin/main`) | 444 | 1218 | 8.4 | 43 |
| Low, nodes | 196 | 425 | 7.6 | 34 |
| High, classic | 584 | 1299 | 8.6 | 46 |
| High, nodes | 593 | 1167 | 11.3 | 50 |
| WebGPU, Low and High | the owner’s | | | |

One pair each, so a first read only: Low no slower; High slower on the main thread (+2.7 ms), level on the median, better on the worst 1 %. `CAP=on`: see `../FL3-mario64/README.md`.

## Left

- The WebGPU legs of the three views, and the probe at High, three runs a side, on the owner’s machines; then the rebuild if the main thread holds slower (the pool’s lights, the rooms’ meshes).
- `HANDOFF-every-world-on-webgpu.md`’s row struck when this merges.
