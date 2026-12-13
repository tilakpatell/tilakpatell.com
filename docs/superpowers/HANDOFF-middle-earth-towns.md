# Hand-off: Middle-earth’s towns, their sun and sky

A lane of the worlds (`src/components/middleearth/towns/`, the towns’ stage `src/components/middleearth/nodes/stage.js`), from the high-definition audit’s second wave: the twelve towns stood on their ground with nothing under them (every stage asked for `shadows: false`, the floor a baked shade and blobs), lit by a hemisphere light and no sky. Since 2026-12-13 a town handed its stage, sky and sky light by `groundTown` (`grounded.js`) is lit by them through `sunlight.js`: on High and Ultra the sun’s shadow map follows the view (Albuquerque’s rule, the statics through one merged proxy drawn on the light’s own layer, so the pass is a few draws), the town’s own dome is baked as its environment in place of most of the sky light, and a town’s stage sheds its shadows before its sharpness. The stage can draw GTAO (`occlusion`), but no town asks for it yet (below). Mid and Low draw as they did. Which towns have it, and which kept their own light, is under “Left”.

## The designs

- `../research/2026-12-13-high-definition-audit.md`: the audit; its second wave names this lane.
- `../architecture/worlds.md`, the towns’ entry: where the parts are.
- `../../src/components/albuquerque/world/sunlight.js`: the pattern on the classic renderer (the view-following map, the sky bake); `proofs/Proofs/SunShadow.lean` proves its snap, which the towns share.
- `proofs/Proofs/TownLight.lean`: the sky’s share handed to the environment, and the bake’s wait.

## Landed

What has landed here is recorded in [`landed/worlds.md`](landed/worlds.md), an entry a change, the newest at its end: search it for `sunlight.js` or `townStage` rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Owed: frame times on a real chip (`scripts/perf-probe.mjs`)**, at High and Ultra, for a town with its shadow map, its environment and its occlusion, against `src/lib/budgets.js`’s High row (700 calls, 3 M triangles); then `SHADOW_SPAN` and the proxy’s smallest caster by what is seen. Every picture so far is SwiftShader’s.
- **Contact: the occlusion.** `nodes/stage.js` has `occlusion` (the node chain’s GTAO after the scene, before bloom, High and Ultra, shed first) and its tests; no town asks for it, because what is see-through blends into the scene pass’s normals that GTAO reads: Rivendell’s light shafts (additive, writing no depth) and window glass drew dark bands across Frodo’s bed and a black corner. A per-material MRT that writes a zero normal with zero alpha (`material.mrtNode`) stopped the bands but left a dark wedge where the shaft fell; not understood. Next: read how three’s `PassNode` draws transparent objects into an MRT (a pass of their own, or the opaque normals copied before them), or draw the occlusion’s normals in a pass of opaque things alone; then `townStage` asks for `occlusion: true` and each town is photographed again.
- **A late cast model’s first frames.** A figure whose model loads after the stage’s precompile (`cast3d.js`) is given its shadow flags then (`castMovers`), and its shader with them is built on its first frames: in SwiftShader that is seconds, and the figure drew black meanwhile (Gimli at Edoras, 20 s in; lit by 60 s). Setting the flags before the cast loads (on the template) would fold it into the precompile.
- **The towns made a zone at a time.** The Dead Marshes and Orthanc make one `groundTown` a zone (`clip`), and `sunlight.js` lights one ground: lighting them wants one light over the shown zone’s ground (its outdoors, its floor, its sky), not a light each. Cirith Ungol, Mount Doom and Moria were left on their own light on purpose (a pass in Mordor’s gloom, a mountain of fire under ash, a cave lit by torches and its own environments, `nodes/towns/moria/env.js`): a sky bake would put a daylight sky where none is seen.
- **Bree and Weathertop** take the sky and the occlusion but keep the bake for their shadows (`townStage({ sun: false })`): Bree is under rain cloud, and its hedges took acne under a weak sun; Weathertop is fought by night. A clear-sky mood for either could take the sun back.
- **A finish for the albedo-only models.** Middle-earth’s 29 Meshy models have no normal map. Albuquerque’s `finish.js` is GLSL (`onBeforeCompile`) for the classic renderer; the towns draw on the node renderer, so it wants a TSL twin, lifted to `src/lib/three/` rather than copied (the cast is `src/components/middleearth/cast3d.js`, outside this lane). Asked of the coordinator; not started.
- **The sky’s share, handed to the house look.** Since the shade keeps its form (pull request #2004), `house.light({ sun, hemi, ambient, env })` measures the sky’s share, and a world that trims its sky light without saying so reads light in shade. The towns hand the look their light through `nodes/shire/sky.js`’s `lookFrom`, which calls `house.light({ sun, hemi })` with no `env`. In Edoras `lookFrom` runs each frame after the mood sets the sky light to full and before `sunlight.js` trims it to 35%, so the look reads the whole share and nothing shows. A town that sets its sky light only on a mood change would hand the look the trimmed value: not checked, nor Weathertop’s own `makeAtmosphere`. The mend is `env: { level }` into `house.light`, from `sunlight.js` or `lookFrom`.
- **Two sky bakes on the node renderer, to become one.** `src/lib/three/skyEnv.js` is for the classic renderer. `towns/sunlight.js` here and `src/components/hogwarts/world/skyLight.js` (pull request #2047) each bake a dome into the node renderer’s cube for `scene.environment`, written the same afternoon. They want lifting to one shared file under `src/lib/three/`, `skyEnv.js`’s node twin, with its entry in `docs/architecture/shared.md`.
- **Minas Tirith, more of it** (after `docs/superpowers/specs/2026-12-13-minas-tirith-citadel-alive-design.md`): the lower six levels are seen only from the ride, never walked; townsfolk on their streets and at their gates, as the court now has; the Houses of Healing as a place, where the kingsfoil picked in the court (`errands.js`) could be taken; the far beacon peaks (`props.js`’s `beaconPeaks`) placed on the land’s own high points, or the builder taken out; the court’s night pools only the nearest four or six lamps (`scene.js`’s `POOL`).
- **The Shire.** Its grass and fog (the audit’s) and the same light wait for pull request #1998, which holds `src/components/middleearth/shire/` whole.

## Checks

- `npx vitest run src/components/middleearth/towns src/components/middleearth/nodes/stage.test.js`: the shadows’ plan, the focus and snap, the sky’s throttle and share; the stage’s occlusion and its lit ladder.
- `cd proofs && lake build`: `TownLight.lean` with the rest.
- Pictures: the dev server, then a town at `/#/middle-earth/<place>` with `tp-quality` `high` in Playwright’s Chromium on SwiftShader; the town’s DEV global (`window.__EDORAS__`, `__MINAS__`, …) has `api.ground.light.info()` (shadows, map, proxy triangles, environment strength, bakes); a frame’s draws and triangles are counted on the WebGL calls (the towns’ `renderer.info` adds up across frames) and `sim.debugCam` (`{ at, look }`) to frame a view.

## The owner’s rules

- “Phones use the Classic site in both orientations” (`docs/health/RULES.md`): the towns are never drawn on a phone; real shadows are never drawn by touch.
- What costs a frame is gated to High and Ultra and shed before resolution (the audit’s brief, 2026-12-13).
