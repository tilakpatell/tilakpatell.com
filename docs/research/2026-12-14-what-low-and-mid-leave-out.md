# What Low and Mid leave out or fake

## Question

The owner, 2026-12-14: “Give low everything too just make it work. for low and weak systems u need to make it work just increase performance or lower draw distance etc”. So: where do Low and Mid today leave a feature out, or draw a stand-in for it, instead of drawing the same thing lighter?

## Findings

A read of `src/` on 2026-12-14 (Battlefront and the tests left out), by searching for the levels’ gates (`tier === 'low'`, `!== 'low'`, `small`, each table’s Low and Mid rows). Things that only scale an amount are not listed. Line numbers are that day’s; read the line before editing it. Nothing here was measured.

One line does much of it: `small = tier !== 'high' || compact` (`src/components/universe/scene.js:517`, `src/components/galaxy/scene.js:279`, `src/components/galaxy/surface/scene.js:236`) puts every Mid device on Low’s stand-ins.

**The shared tables**

- `src/lib/device.js:72`, Low: no multisampling, no shadows, no bloom.
- `src/lib/budgets.js:55`, Low: no falling leaves.
- `src/lib/detail.js:51`, Low, Mid and High: no clear coat.
- `src/lib/three/light/post.js:154`: Mid’s chain is render, occlusion, bloom, SMAA and output (no bounce, reflections, volumes, fog march, motion blur, LUT or TRAA); Low’s is render, bloom and output.
- `src/lib/video.js:57` to `75`, the presets: Low has anti-aliasing, sun shadows, cloud shadows, the bounce, bloom and aberration off; Low and Mid have contact shadows, volumetric light and motion blur off and reflections from probes only; the lens flare and god rays are Ultra’s alone.

**The runtime and `src/lib/three/`**

- `src/runtime/chain.js:66`: occlusion on the high tier only; no dither on Low.
- `light/apply.js:163`, `:198`, `:203`: no shadow map on Low, god rays on Ultra only, no cloud shadows on Low. `light/shadows.js:89`: none on Low, PCF for PCSS on Mid. `light/sun.js:91`: no cascades on Low. `light/volumetrics.js:41`: no lit cones under High.
- `surface/gameMaterial.js:169`: Low draws the plain model’s material for the game’s physical shader; `:70`: Mid keeps only its detail and emissive. `surface/hair.js:59`, `:131`: plain on Low, no scattering on Mid. `surface/families.js:51`: no parallax under High.
- `core.js:252`, `coreNodes.js:251`, `grain.js:144`, `rock.js:165`, `rockNodes.js:125`, `surface.js:132`: on Low no scanned maps, no grain normals, no rock relief, no anti-tiling or detail normal.
- `kitScatter.js:45`, `scatter/scatterScene.js:163`: no shadows on Low. `groundLook.js:87`, `:117`, `:129`: no sparkle, scanned detail or splat layers on Low or `small`.

**The universe map (`src/components/universe/`)**

- `sky/index.js:50`: a procedural band for the real Milky Way on Low and `small`. `sky/survey.js:11`: no measured survey under High. `sky/starField.js:59`: a plain star shader under High. `sky/deepField.js:133`: off on Low. `sky/galaxyField.js:40`: a flat disc and a sprite for the volumetric galaxies.
- `planets.js:1266`: a halo for the scattering atmosphere on Low. `planetShading.js:227`: no clouds or surface detail on Low. `deepScans.js:29`: off under High.
- `spaceLight.js:54`: on Low no bounce from worlds, no shadow, no probe, no lights. `skyReflect.js:48`: no probe on Low.
- `scene.js:558` (and `src/lib/three/light/shafts.js:51`): no shafts on Low. `scene.js:1260` and `qualityStep.js:28`: a pop for the full blast. `scene.js:2379`: no pilot on Low, the rich cabin on High only. `scene.js:6183`: no lens flares on Low. `post.js:182`: no aberration on Low; `post.js:586`: SMAA on the high tier only.
- `leviathans.js:163`, `places/stationLook.js:51`, `places/home/terminalScene.js:569`: a procedural body for a model on Low.

**The planet flight (`src/components/expanse/flight/`, `src/lib/land/flight/`)**

- `lightRules.js:65`, `flightLight.js:95`: no shadows and no sky light under High.
- `sky.js:378`: no atmosphere on Low but round a giant. `astraAir.js:27`: no weather fronts under High. `scene.js:144`: no real night chart on Low.
- `astraSurface.js:25`: no surface maps on Low. `ground.js:67`: no splat on Mid. `water.js:40`, `:55`, `:103`: no wave map on Low, the rich water off on Mid. `shore.js:60`: no shore band on Low.
- `src/lib/land/flight/tufts.js:48`, `:66`: no tufts on Low, no clover on Mid. `kitClutter.js:62`, `:75`: no kit clutter on Low, no native woods or tree shadows on Mid. `landmarkFiles.js:48`: kits not fetched on Low. `module.js:233`, `wonderScene.js:280`: no hero tower or modelled wonders on Low.

**The galaxy (`src/components/galaxy/`)**

- `surface/scene.js:275`, `:318`, `:392`, `:701`: no shadows, grade or flare light on `small`. `surface/amounts.js:47`: no relief, splat or clouds on `small`.
- `scene.js:343`: no sky streaks on Low. `bodySkin.js:51`, `nodes/bodies.js:436`: no skin maps or detail scans on Low.
- `surface/level/index.js:222`, `levelLights.js:27`, `levelScatter.js:33`, `levelPack.js:72`, `crewSurface.js:61`, `placer.js:566`, `heroStage.js:34`, `living.js:75`: on Low plain materials, no level lights, scatter, game models, hero stage or grass clumps.

**Other worlds, the plain ones only**

- `hogwarts/world/grounds.js:184` (no tree crowns), `middleearth/cast3d.js:97` (no folk), `middleearth/towns/bree/scene.js:419` (no splashes), `cybertron/game/scene.js:70` (shadows on High only), `avengers/incursion/scene.js:375` (no bloom), `deathstar/inside/scene/views.js:604` (no explosions), `albuquerque/world/scene.js:658` (no adobe scan), all on Low.

## What the site should take from it

- The largest gaps, in order: the post chain (Low and Mid have a different chain, not a lighter one); shadows (none on Low anywhere, none on Mid in the flight or on a galaxy surface); the sky and atmosphere stand-ins; the plain materials on Low; the `small` line.
- Each is closed by giving the level the feature at a smaller share, in `src/lib/shed.js`’s weak order: resolution, draw distance, counts, map sizes, steps, update rates. A feature a weak chip cannot run at any share is measured and taken to the owner.
- The work belongs to the lane that holds each file; the coordinator of the photoreal work has this list.
