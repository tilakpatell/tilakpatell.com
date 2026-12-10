# The party at Granby Ct: Meshy's animals and soft shadows (2026-12-09)

Lane 4’s third pull request: the code-built temple elephants and gangireddu bulls replaced by Meshy’s models once they load (the code-built ones their stand-ins until then), a soft shadow under every prop, stall, bull and elephant, and the bulls round on every tier while they stand in. Measured against `main` at `38c41e45`.

## How it was measured

```
BASE=http://localhost:<port> node scripts/dickansh-cost.mjs --tiers <tier> --places party,party-foot --out <dir> --shots <dir>
```

Headless Chromium on SwiftShader at 1280 × 800, one browser at a time. `party-foot` is on foot at the gate (0.5, 3.3, 46.3). The overview’s reading (`party`) now comes out the same as the entry’s on both `main` and the branch (69 draws at low, 82 above): since the loading screen holds the party until its shaders are made, the measure reads it before the party is drawn. That’s the measure’s to fix (it should wait on the loading’s `done`), so only the walk is compared here.

## Before and after, on foot

| tier | draws | triangles | textures | geometries | downloaded for the party |
| --- | --- | --- | --- | --- | --- |
| low | 233 → 217 | 688k → 712k | 162 → 156 | 511 → 496 | +0.9 MB |
| mid | 319 → 298 | 1,888k → 1,794k | 199 → 194 | 583 → 562 | +2.6 MB |
| high | 330 → 309 | 2,111k → 2,017k | 201 → 197 | 591 → 570 | +2.6 MB |

- The elephants: one instanced draw for the herd (the code-built ones were 9 at low, 15 above), 30k triangles each above low and 20k at low (the `.lo` cut), against the code-built herd’s 219k at mid. Their rig still walks them in; the model’s legs swing from its hips by region (`feetOf`).
- The bulls: one instanced draw, 20k triangles each on every tier (their `.lo` cut is as big as their top one: `budget.mjs` cuts nothing under 20k; a smaller cut would take 40k off low).
- The soft shadows: one instanced draw for the kit’s (props, stalls, bulls), one for the elephants’.
- Downloads: `party-elephant` 1.4 MB (0.45 at low), `party-bull` 1.2 MB (0.41 at low), fetched as the party is made, after it’s shown.

## Screenshots

From the same camera on `main` and the branch at mid: the elephants at the floor’s side (from 3.2, 27, looking across) are Meshy’s grey, wrinkled temple elephants in a gold forehead caparison, a red velvet cloth with gold embroidery and tassels, ankle bells and marigold garlands, where `main` had spheres with a painted cloth, a mahout and an umbrella; the bull by the carpet is a white zebu with painted horns and a patchwork quilt. Kept in the session, not committed (a megabyte a picture).

## Left

- The Meshy elephants don’t lift their trunks on a drop (no trunk in a rig they haven’t got); the petals still spray from where the trunk’s tip would be. Their mahouts and umbrellas are gone with the code-built ones.
- Read it on a supported tablet: frame time and the 2.6 MB more.

## The follow-up (2026-12-10)

- An elephant past 16 m from the eye (`NEAR_MODEL`) is drawn as the `.lo` cut: 20k triangles instead of 30k above `low`, 0.45 MB more to fetch on mid and high. At the overview all four are far; on foot at the floor’s side they are near, and that view’s count is unchanged (1,955k triangles at mid either way).
- The mansion’s marble floors stand 8 mm proud of the slab instead of 4 (inlays 13 mm, thresholds 16): at near 0.15 and 80 m from the overview one depth step is about 2.5 mm, so 4 mm was under two steps. The dais’s discs were already 10 mm proud.
- `aim(yaw)` holds the party’s overview: aimed at 0.6, its eye stays at (30.7, 32.7, 46.9) across 8 s, so a frame measure sees the same view before and after a change.
