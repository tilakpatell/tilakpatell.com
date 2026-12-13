# Hand-off: Hogwarts’ grounds in high definition

A lane of the worlds area: the light Hogwarts’ grounds are seen in on High and Ultra (`src/components/hogwarts/world/`, not Hogsmeade, the landing, the arrival’s steam, the cast or the rooms, which other lanes hold). The high-definition audit’s second wave found the grounds flat: the castle unshadowed at any distance, nothing under the figures and the trees, the sky lighting nothing. Since 2026-12-13 the castle and the grounds round it take a far shadow past the cascades, the grounds’ own sky is the light the models take from it, and the chain has its occlusion on High as on Ultra. Mid and Low are as they were.

## The designs

- `../research/2026-12-13-high-definition-audit.md`: the audit, its second wave naming this lane.
- `../decisions/2026-12-13-hogwarts-far-shadow-is-a-fixed-box-from-the-sun.md`: why the castle’s shadows are a fixed box drawn from the sun and not more cascades or a map following the view, and why the sky is baked here and not through `lib/three/skyEnv.js`.
- `../architecture/worlds.md`, Hogwarts’ entry: where the parts live.
- `specs/2026-10-21-hogwarts-world-design.md`: the world’s design, its budgets (§4.14) and its poses.

## Landed

What has landed here is recorded in [`landed/worlds.md`](landed/worlds.md), an entry a change, the newest at its end: search it for `farShadow` or `skyLight` rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Owed: frame times on a real chip** (`scripts/perf-probe.mjs`, and `scripts/hogwarts-check.mjs` at `high` and `ultra`; its counts in software GL are in the record, every pose well under the budget): the far map (three draws into a 2,048 or 4,096 map, a few times a minute; four taps a far fragment), the occlusion on High and the sky’s bake (a 64-texel cube and its filter, every five world minutes at most). Nothing here was timed on a graphics chip; every picture is SwiftShader’s.
- **The occlusion is not shed under the pace.** The chain is built once by `module.js` (`rt.gfx.post(grounds.passes)`), and `grounds.lower(level)` cannot take a pass out of it. Ultra had the same before this lane. Once `module.js` is free (pull request #1962 holds it today), its `lowerQuality` should build the chain again without `ao` at the first level, before the far map and the mirror.
- **The opening view is lit edge-on.** The world opens at 13:00 ([the decision](../decisions/2026-12-12-hogwarts-opens-by-day.md)), with the sun due south, and the first view looks west at the castle’s east front: every face it sees takes the sun edge-on, so the front reads flat whatever the shadows do (the far shadow shows from the air, at a low sun and wherever the sun is to the side; seen there, the castle is modelled by its own). An opening an hour or two either way, or a first view from the south-east, would show it; that is the owner’s to choose, not this lane’s.
- **The house does not count the sky’s environment.** `daylight.js` hands the house `light({ sun, hemi })` alone, so the standard materials that take `skyLight.js`’s environment (the placed buildings, the cast, the train) read a little light in shade against what the house measures as full light. `skyLight.js` could hand the house its level (`env: { level, intensity }`, the sky’s mean radiance at `SKY_LIGHT.intensity`); the Lambert castle and ground take no environment and are right as they are. Not done.
- **The ground’s surface close up** (the audit’s fourth point): the lawn already wears the scans at two sizes with their relief (`ground.js`); a roughness that varies needs a material that answers one, and the house’s ground is a Lambert. Not started.
- **What the far map leaves out**: the trees round the walker, the figures and the train move, and the placed buildings (hut, greenhouses, boathouse) are not in it; past 60 m they take the occlusion only. The station’s arm and Hogsmeade lie outside the box.

## Checks

- `npx vitest run src/components/hogwarts/world/`: the fit covers the box and is tight (`farShadow.test.js`), the bake’s throttle and its stepping aside for a room (`skyLight.test.js`), the chain’s occlusion on High and Ultra only (`hooks.test.js`).
- `cd proofs && lake build`: `Proofs/FarShadow.lean`, the fit.
- `node scripts/hogwarts-check.mjs lawn shore airCastle` with `TIERS=high`: the draws and triangles against the design’s table (400 draws, 1,400,000 triangles outside on High), and the pictures.

## The owner’s rules

- “stop reading as a web game of the 2010s … look really good and high-definition on the web” (2026-12-13, through the audit).
- What costs a frame is High and Ultra only, and shed before resolution is (the audit’s rule, `docs/health/RULES.md`).
