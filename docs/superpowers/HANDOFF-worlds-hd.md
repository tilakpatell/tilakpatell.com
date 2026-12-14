# Hand-off: the worlds’ high definition (Albuquerque’s stage and the Avengers’ compound)

A lane of the worlds (`src/components/`), from the second wave of [the high-definition audit](../research/2026-12-13-high-definition-audit.md): the first wave’s shared helpers (a stage’s occlusion and ladder, the sky as a light, form in the shade) taken into two places. One is the office stage (`src/components/office/stage3d.js`), which Albuquerque’s town and Casa Tranquila draw through. The other is the Avengers’ compound (`src/components/avengers/world/`, on `src/components/avengers/hq/stage.js`). Since 2026-12-13 the office stage steps down and climbs back on the proved ladder, and Albuquerque’s High is back under its row. Ambient occlusion is ready on the stage but off in the town, which has no room in its draw calls for it. The compound has contact shade on High and Ultra (`hq/stage.js`’s `occlusion`), and its river no longer shows its repeat.

## The designs

- `../research/2026-12-13-high-definition-audit.md`: the audit, its second wave naming this lane.
- `src/lib/three/stageLadder.js` and `proofs/Proofs/Ladder.lean`: the ladder the office stage now keeps.
- `src/lib/three/stageOcclusion.js`: the occlusion pass a scene hands the office stage (`usePasses`).

## Landed

What has landed here is recorded in [`landed/worlds.md`](landed/worlds.md), an entry a change, the newest at its end: search it for `office/stage3d` or `HANDOFF-worlds-hd`. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **Albuquerque’s ambient occlusion.** The stage takes it (`stage.usePasses({ occlusion, bloom })`, shed first), but the town’s normal pass draws every opaque mesh again: 90 to 310 more calls, so about 1,000 down Central against High’s 700 (2026-12-13, software GL, `scripts/abq-qa.mjs`, `central-slant`). It needs fewer draws before it fits: the town’s buildings merged a block a draw, or the street trees in a few pooled draws. A pass that leaves out what is far would also do, but that is `stageOcclusion.js`, a shared helper.
- **The street trees’ triangles.** Every tree is drawn at LOD1 in the picture and in the shadow pass: 0.41 M triangles each. Squares of the town (`cells.js`) cut the shadow’s share to 0.27 M over Walt’s street, but cost 54 calls down Central, so they were left out. The kit’s pool (`lib/three/kit.js`’s `createPool`: LOD1 near, a puff far) would cut both, if its LOD1 level may cast.
- **The sun’s own shed.** `sunlight.js` sheds the map at 26 ms and never takes it back, beside the stage’s ladder, which climbs back. The two could be one rung.
- **The compound’s glass curtain takes the shade.** `stageOcclusion` draws the crescent’s glazing into its normals (it is opaque `roomGlass`), so the mullion grid darkens a little across the façade. A flag in `occludes` for glass that should not occlude would fix it; that is `stageOcclusion.js`, a shared helper.
- **The HQ games** draw through the same `hq/stage.js` and could ask for `occlusion` too (Ricochet, Infiltration, Titan): one line each, measured against the row first.
- **The compound’s sky** uses Poly Haven’s `airfield` at 512 × 256 (`public/hq/sky/airfield/env.hdr`). The glass reflections are soft. Fetch a higher-resolution HDR source for the [desktop levels](../decisions/2026-12-14-native-texture-detail.md) and compare the glass at the same viewing angle.
- Owed: frame times on a real chip (`scripts/perf-probe.mjs`), and Casa Tranquila looked at on the new ladder (it drew through the old watchdog the same way).

## Checks

- `npx vitest run src/components/office/ src/components/albuquerque/world/`: the stage’s sizing, its ladder (steps down, climbs back, sheds a scene’s passes first, never turns on shadows its scene turned off) and its end; the town’s cells.
- `node scripts/abq-qa.mjs --quality high --times golden --view walt,central-slant,central --size 1440x900`: calls and triangles a frame against `src/lib/budgets.js`’s High row (700, 3 M), and pictures. It waits for the loading screen to go.

## The owner’s rules

- The site should stop reading as a web game of the 2010s and look really good and high-definition on the web (2026-12-13, the owner’s ask as the audit’s coordinator relayed it).
- Phones use Classic only; touch is tested on a supported tablet (`docs/health/RULES.md`).
