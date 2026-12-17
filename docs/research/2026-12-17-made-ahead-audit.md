# What to make ahead of time, and with what: an audit for a photoreal universe

17 December 2026. An audit, not a change: no file of the site is touched by it. Its parts are in [`2026-12-17-made-ahead-audit/`](2026-12-17-made-ahead-audit/), one a section the owner named, each within one read.

## The question

The owner, 17 December 2026, about 04:11 UTC, to the cloud orchestrator (posted word for word on #3001, comment 7794841195):

> Make sure you stress everything must be photorealistic and AAA style and work on makign everything AAA. I want you to spawn a audit on what things we can futher make amazing with houdini and stuff. Houdini needs to maek space photorealistic and tatooine and astra pipeline needs a lot of work. The goal of astra pipeline is to amke one planet thats custom (tatooine) perfect and use meshy or sketchfab or blender to generate 4-8k models and stuff. we want this planet to be a example with everything (photorealistic with real terrain, weather, scaling etc).

So: across the whole site (the Universe and every world, space, ships, characters, effects, transitions, cutscenes and the Classic page’s moving parts), what would look far better, photoreal and of AAA quality, if it were made ahead of time with a stronger tool than the shader or the hand-built mesh it is today? Houdini first, then Blender, then generated, bought or scanned models at 4K to 8K. Each finding says where it is, what is wrong with it, what a AAA game or a film does there, the tool and the method, what the browser would load and how it tiers down, the cost in desktop and graphics-card hours, the lane it belongs to and its rank.

## How it was read

- **The code:** `main` at `61f31a17e`, read file by file where a finding rests on it, and swept by three searches: how space is drawn, every effect and transition, and every mesh built from primitives (7,359 `new …Geometry(` calls outside the tests, before the wrapper kits).
- **The rules and the record:** `docs/health/RULES.md` (“Photoreal”, “Made ahead of time”), `docs/health/GRAPHICS.md`, `docs/health/WORLD-AUDIT.md`, `docs/health/WORLD-GENERATION.md`, [the decision](../decisions/2026-12-16-made-ahead-of-time-with-the-best-tool.md), the research notes of 13 to 16 December, `docs/superpowers/HANDOFF-desktop-lanes.md`, `docs/architecture/tatooine.md` and `graphics.md`, `scripts/houdini/tatooine/HANDOFF.md`, the open pull requests (#3221, #3266, #3270, #3271, #3276, #3277) and the lanes’ `STATE` comments on #3001 up to 04:15 UTC. The owner’s Astra repository (`tilakpatell/astra-universe` at `116b347`) for its authoring inputs.
- **The pictures:** the built site, served by `vite preview` and shot in headless Chromium on SwiftShader at 1280 × 720 on High (the script and its frames are linked from each part). **Software GL shows what is drawn, not its final look:** its light, its film and its frame time are not the RTX 5090’s. Every judgement of a look that matters is left to a frame on the owner’s card, asked for by a `PICTURE REQUEST` line in the part.
- **Not measured:** every cost below is an estimate from the lanes’ own measured runs where there is one (a 256³ Pyro solve in 8 to 14 minutes on the 5090, a 2 km hero tile in about a minute, a 1280 × 720 Karma frame in 2 to 6 minutes on the Mac’s processor) and judgement where there is none.

## How each finding is ranked

**Score = gain × reach ÷ cost class**, highest first; ties go to the larger gain.

| | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- |
| **gain**: how far the visitor’s picture moves where it shows | a detail | noticeably better | a class better | from obviously made to nearly a photograph | from a stand-in to a photograph |
| **reach**: how often it is seen | one world or a moment | a common route | nearly every visit: the front, the map, a fight, a jump, Tatooine | | |
| **cost class**: desktop hours plus graphics-card hours | up to 8 | 8 to 30 | 30 to 60 | over 60 | |

*Desktop hours* are a session’s working time on the owner’s PC (setting up, scripting, judging, publishing); *GPU hours* are the RTX 5090 busy with a solve, a bake or a render, which can run unattended while the card is free.

## Not repeated here

What these notes settled is cited, not redone; the parts go further from them.

- [Drawing an open world at AAA in a browser](2026-12-16-drawing-an-open-world-at-aaa-in-a-browser.md): the darks come from sky light with no visibility; a horizon bake is the largest single win; hex-tiling, triplanar, POM, detail normals; KTX2 tiers; octahedral impostors.
- [How open worlds make their land](2026-12-16-how-open-worlds-make-their-land.md): no AAA world makes its large forms live from noise; ship a stack of world-data maps a tile; everything small is a function of them.
- [How modern games make worlds look real](2026-12-16-how-modern-games-make-worlds-look-real.md): the ten things the eye reads first, and what a browser can and cannot do (no hardware ray tracing: bake, screen space and probes).
- [Terrain with a cause](2026-12-16-terrain-with-cause.md) and [the physics behind real landforms](2026-12-16-the-physics-behind-real-landforms.md): stream power, strata, dunes by wind regime, with their constants.
- [Real planets as targets](2026-12-16-real-planets-as-targets.md): what real ground measures, by kind of world.
- [How space games light space](2026-12-13-how-space-games-light-space.md), [how a star is drawn](2026-12-13-how-a-star-is-drawn.md) and [how a ship takes space light](2026-12-16-how-a-ship-takes-space-light.md): one key, no fill, metals as measured.
- [The asset census](2026-12-14-asset-census.md): 248 people with no normal map, the ships at 256, the skies at 512.
- `scripts/houdini/tatooine/HANDOFF.md`: the region at 3 m, three hero tiles, colour calibrated against Tozeur, Matmata and Chott el Djerid. Its next steps stand; this audit ranks what comes beside and after them.

## The top twenty

| rank | finding | part | lane | score | desktop h | GPU h |
| ---: | --- | --- | --- | ---: | ---: | ---: |
| 1 | Tatooine’s land on `main` carries none of Houdini’s light: `land.json` says `light: false, horizon: false`. Bake sky visibility, occlusion and horizons for the whole region and ship them | [Tatooine](2026-12-17-made-ahead-audit/tatooine.md#t1) | Tatooine and Astra’s pipeline | 12 | 2 | 0.5 |
| 2 | Every explosion is a noise ball on a card. A library of Pyro explosions, in vacuum and in air, rendered as lit flipbooks with motion vectors | [the rest](2026-12-17-made-ahead-audit/ships-cast-effects.md#e1) | ships, animations and effects | 7.5 | 14 | 6 |
| 3 | Detail at 1 m exists only inside one 2 km tile. Run the hero-tile pass over all 144 tiles of the 24 km region and stream them by tile | [Tatooine](2026-12-17-made-ahead-audit/tatooine.md#t2) | Tatooine and Astra’s pipeline | 7.5 | 16 | 8 |
| 4 | The hand-made rings are 512 × 4 canvas strips. Radial strips from a particle-density solve, at 8K, with optical depth and phase | [space](2026-12-17-made-ahead-audit/space.md#s1) | Houdini space | 6 | 4 | 1 |
| 5 | Real ground at 1 m: measured lidar of dunes, badlands and desert pavement as Houdini’s exemplars, beyond GLO-30’s 30 m | [Tatooine](2026-12-17-made-ahead-audit/tatooine.md#t3) | Tatooine and Astra’s pipeline | 6 | 8 | 2 |
| 6 | The ground reads eight classes at 24 m a texel. Ship Houdini’s world-data maps (flow, deposit, varnish, damp, sand depth, wind) at 1 to 3 m | [Tatooine](2026-12-17-made-ahead-audit/tatooine.md#t4) | Tatooine and Astra’s pipeline | 6 | 16 | 3 |
| 7 | Rocks from their own cliff: fracture the strata column, settle the blocks on the talus by physics, wear the cliff’s own stone | [Tatooine](2026-12-17-made-ahead-audit/tatooine.md#t5) | Tatooine and Astra’s pipeline | 6 | 10 | 4 |
| 8 | From orbit Tatooine is a 24 km square whose edges smear into stripes. A globe bake with the region set into it | [Tatooine](2026-12-17-made-ahead-audit/tatooine.md#t6) | Tatooine and Astra’s pipeline | 5 | 30 | 10 |
| 9 | Not one plant stands on Tatooine. Scanned desert scrub and dead brush, placed by the flow and damp maps, with impostors | [Tatooine](2026-12-17-made-ahead-audit/tatooine.md#t7) | Tatooine and Astra’s pipeline | 4.5 | 10 | 2 |
| 10 | The four animals stand still. Rigs and walk, graze and turn clips, made ahead | [Tatooine](2026-12-17-made-ahead-audit/tatooine.md#t8) | saber combat and rigging | 4.5 | 8 | 2 |
| 11 | Dunes grown on 24 m cells. The same wind model run at 2 m offline for the dune sea, with its slip faces and ripple directions as maps | [Tatooine](2026-12-17-made-ahead-audit/tatooine.md#t9) | Tatooine and Astra’s pipeline | 4.5 | 6 | 6 |
| 12 | Every asset is finished by hand, once. One kit pipeline: source, clean, bake, cut, impostor, WebP, credit | [the pipeline](2026-12-17-made-ahead-audit/astra-pipeline.md#p3) | Tatooine and Astra’s pipeline | 4.5 | 16 | 2 |
| 13 | The judge runs by hand. A path-traced twin and the photoreal measures at fixed cameras, run on every bake | [the pipeline](2026-12-17-made-ahead-audit/astra-pipeline.md#p4) | Tatooine and Astra’s pipeline | 4.5 | 12 | 4 |
| 14 | Planets from orbit are painted maps of 1K to 4K. Cube-face maps at 4K to 8K from an erosion and climate bake, with their clouds | [space](2026-12-17-made-ahead-audit/space.md#s2) | Houdini space, with the pipeline | 4 | 30 | 15 |
| 15 | The six home stations, the site’s own menu, are merged primitives with 1K plates. Kitbashed hero models, trim sheets and baked light | [the rest](2026-12-17-made-ahead-audit/ships-cast-effects.md#w1) | none of the five | 4 | 40 | 6 |
| 16 | No ship breaks apart. Pre-fractured hero ships and a rigid-body break-up, played back from textures | [the rest](2026-12-17-made-ahead-audit/ships-cast-effects.md#e2) | ships, animations and effects | 4 | 30 | 10 |
| 17 | The pipeline is Python written for one world. A Houdini digital asset driven by a world’s spec, farmed by PDG | [the pipeline](2026-12-17-made-ahead-audit/astra-pipeline.md#p1) | Tatooine and Astra’s pipeline | 4 | 30 | 4 |
| 18 | The playable cast: albedo-only skins, hair as shading, no cloth but capes. 4K surfaces, hair cards and Vellum cloth turned into bones | [the rest](2026-12-17-made-ahead-audit/ships-cast-effects.md#c1) | saber combat and rigging | 4 | 40 | 10 |
| 19 | Ships seen in space at 256 to 512 (the Executor, the light cruiser, the Mon Calamari, the shuttle). Rebaked at 4K with trim sheets and occlusion | [the rest](2026-12-17-made-ahead-audit/ships-cast-effects.md#e3) | ships, animations and effects | 4 | 14 | 4 |
| 20 | The Star Destroyer’s hull: greebles at the sizes that tell scale, occlusion and panel tone baked at 8K | [the rest](2026-12-17-made-ahead-audit/ships-cast-effects.md#e4) | the Star Destroyer builder (bakes on the desktop) | 4 | 12 | 3 |

**By lane.** Tatooine and Astra’s pipeline: 1, 3, 5, 6, 7, 8, 9, 11, 12, 13, 17. Ships, animations and effects: 2, 16, 19. Houdini space: 4, 14. Saber combat and rigging: 10, 18. The Star Destroyer builder: 20 (its Houdini and baking runs go to the desktop through the desktop jobs). **Fits none:** 15, the home stations, and below the twenty the worlds’ towns and buildings, their waterfalls, the entry films and the Classic page’s landing. Each part ranks its own findings in full.

**What the ranking says about space.** The owner named space first, and the twenty hold only two of its findings. That is the measure, not a slight: space is already drawn as volumes, measured skies and real maps, and the first Houdini nebula measured level with today’s on fine detail (the Houdini space lane’s `STATE`, 7793269889). Where space gains most for its cost is in what is still painted or primitive: the rings, the planets from orbit, the rocks, the black hole’s disc and the far galaxies. The space part ranks them all.

## The parts

- [Space](2026-12-17-made-ahead-audit/space.md): what Houdini must make for space to be photoreal.
- [Tatooine](2026-12-17-made-ahead-audit/tatooine.md): the one perfect example planet, and all that it still lacks.
- [The Astra pipeline](2026-12-17-made-ahead-audit/astra-pipeline.md): where it is hand work today, and what it needs so the next world runs through it.
- [Ships, the cast, effects and the worlds](2026-12-17-made-ahead-audit/ships-cast-effects.md): everything else, the transitions, the films and the Classic page included.
- [How it ships](2026-12-17-made-ahead-audit/delivery.md): the formats, sizes, streaming and tiers every finding above uses, and the licences.
