# The gate, the island and its terraces: scans and contact (2026-12-13)

The gate-island-look lane of the Dickansh pass (pull request #2011). The surfaces painted on canvases for a material, or worn as a scan whose seams showed, became CC0 scans: the net centre’s plywood, its mosaic floor and its tin awning, the picture hall’s carpet pile, and the laterite past the gate’s courtyard. Each terrace’s floor is darkened under what stands on it. The projector’s enamel is hammered paint, the seats’ weave is drawn at its size, and the temple wall’s stripes are weathered. Measured against `main` at `e05941a9`.

## How it was measured

```
node scripts/dickansh-cost.mjs --tiers low,mid --places gate,island,exhibit,towels,talkies,net,island-foot,towels-foot,talkies-foot,net-foot --shots <dir> --out <dir>
```

Headless Chromium on SwiftShader at 1280 × 800, one run at a time: `main` in a worktree of its own, the branch with `BASE` on a Vite of its own. The frame times mean nothing there, so this page keeps to counts, bytes and pictures.

- `cost-gate-island-look-before-low.json`: `main` at low.
- `cost-gate-island-look-before-mid.json`: `main` at mid.
- `cost-gate-island-look-after.json`: the branch at low and mid.
- `cost-gate-island-look-after-gate.json`: the gate again, after its ground went from 64 to 40 squares a side.

At mid a place’s total draws wander from run to run with the shadow pass. The slow frames redraw it on some readings and not others: the towel area’s overview read 138 then 88 with its parts unchanged. The walks on foot also end a step apart (the eye at 40.9 or 39.5, −6.3, 20), which shows or hides part of the island’s party (`Group[127]`). So the table below adds up the scene’s own parts and leaves the passes out. Where the eye moved, it says so.

## Before and after: the scene’s draws and triangles

| tier | place | draws | triangles | textures | downloaded |
| --- | --- | --- | --- | --- | --- |
| low | gate | 65 → 65 | 258.4k → 264.3k | 74 → 76 | 8,106 → 8,265 KB |
| low | island | 229 → 232 | 379.7k → 379.7k | 173 → 188 | 939 → 939 KB |
| low | towels | 72 → 73 | 194.1k → 194.2k | 173 → 188 | 0 |
| low | talkies | 69 → 71 | 221.0k → 221.1k | 178 → 193 | 0 |
| low | net | 172 → 175 | 283.4k → 283.4k | 178 → 193 | 0 |
| low | island-foot | 178 → 179 | 273.0k → 273.0k | 178 → 193 | 1,026 → 1,026 KB |
| low | net-foot | 169 → 169 | 348.7k → 339.3k | 179 → 194 | 0 |
| mid | gate | 65 → 65 | 358.2k → 364.1k | 95 → 96 | 9,819 → 10,836 KB |
| mid | island | 229 → 232 | 439.5k → 439.4k | 205 → 216 | 939 → 939 KB |
| mid | towels | 73 → 74 | 262.9k → 262.9k | 205 → 216 | 0 |
| mid | talkies | 70 → 72 | 280.8k → 280.8k | 209 → 223 | 0 |
| mid | net | 171 → 174 | 343.2k → 343.1k | 209 → 223 | 0 |
| mid | towels-foot | 91 → 92 | 266.6k → 266.6k | 209 → 223 | 0 |
| mid | net-foot | 168 → 171 | 408.2k → 408.1k | 210 → 224 | 0 |

- **Draws.** One more for each terrace (its contact shade) and one more in the picture hall (the enamel, a surface of its own). The awning’s 80 ridges went, and its sheet is one quad.
- **Triangles.** The gate gained 5.9k: the laterite went from a disc of 64 triangles to a 40 × 40 grid (3,200), so its drifts have corners to be coloured at; the temple wall’s 88 stripes went to five rows each, for their weathering. Nothing else moved past the noise.
- **Textures.** 15 more on the chip: the five scans’ maps, the three terraces’ soft discs (128 px each) and the enamel’s grain (two 128 px maps).
- **Downloads.** +159 KB at the gate on `low` (the `-sm` copies it prepares) and +1,017 KB on `mid`. On disk the five sets are 1.93 MB at 1K and 0.43 MB the `-sm` copies (`public/cc0/README.md`). The world has no `WORLD_MB` row (it opens behind its password), so there is none to raise.
- **The walks that moved.** At low, `towels-foot` read 79 → 87 draws and `talkies-foot` 106 → 113, with 239k → 286k triangles. Each one’s eye ended about a metre from the last run’s, and the difference is all in the island’s party (`Group[127]`, 3 → 7 draws in the hall) and the terrace’s own +1 or +2. At mid, `island-foot` and `talkies-foot` moved the same way.

## The pictures

Read at low and mid, `main` against the branch, from the same stops. They stayed in the session and were not committed.

- **The net centre.** The cabins are plywood: a fine, even veneer with banded edges, where the weathered planks drew a dark joint every hand across each partition. The floor is marble chips set in 25 cm squares, with a grout line, a sheen and wear. Before, it was a painted check that read as lino at mid and as a plain chessboard at low. The awning is a weathered galvanised sheet, its paint gone in patches to zinc and rust, where it had been a grey corrugation of 80 mesh ridges. The desks, stools, chair, counter and cooler each stand in a soft dark patch, deepest under the desks.
- **The picture hall.** The carpet keeps its woven lattice and now has a pile: the scan’s normal, roughness and occlusion, under a soft dark band beneath each row of seats. The seats’ weave was a checker of threads a hand wide and is now a fine cloth. The projector was green with the metal plate’s rust and stains on it and is now a smooth, half-gloss hammered green.
- **The towel area.** A soft dark patch sits under the bench, the stand, the basket and each post. The cement is the house’s concrete, as before.
- **The gate.** The ground past the courtyard is red sand with a grain and a relief. Drifts tens of metres across darken and redden it, where the red soil’s 4 m repeat had laid one pebbled picture edge to edge. The temple wall’s stripes are a shade apart from each other, darker under the coping, and splashed red at the foot. From the courtyard the change is slight.

## The garbage a step makes on the island

The smooth lane’s `scripts/dickansh-smooth.mjs` (its draft pull request #2008: Chrome’s sampling heap profiler over the scene’s step, every allocation counted) found two of this lane’s files on the island. The picture hall’s `update` made 8 to 24 KB a step: 340 scraps of paper, six numbers each through `setXYZ`, boxed while the step ran unoptimised. `terrace.js`’s bulb chase made about 3 KB a step through `setColorAt`, every bulb every frame.

Now the scraps are written straight into their attributes’ arrays. The chase redraws only when its count steps, a few times a second, straight into the colours’ array. Each sign’s rule for which bulb is lit is kept, not made again each frame.

Measured with `node scripts/dickansh-smooth.mjs --tiers low --parts steady`, run from this branch with #2008 merged in, in a scratch copy:

| place | `talkies.js` `update` | the six largest sites, the smallest of them |
| --- | --- | --- |
| island | 24.1 KB a step → not among them | 17.6 → 3.0 KB |
| island-foot | 23.7 KB a step → not among them | — → 1.6 KB |

The step’s totals (398 → 64 KB on the island) move far more with the crowds’ bones from one run to the next than with this, so they aren’t the measure here.

## Left

- The gopuram’s storeys still read as painted boxes from the courtyard. Its stucco is the house’s adobe scan on vertex colours, so the next step would be relief in the niches and figures.
- The hall’s curtains (`stage.js`, in no lane) wear the shared weave once a metre, a hand-wide thread, as the seats did. A clone at eight repeats, as `seats.js` now takes, or the velvet scan would mend them.
- `surfaces.js` (the party-look lane’s) keeps `mosaic()`, which nothing calls now. Its `carpet()` still works out a relief that the hall throws away.
- The towel area’s cement is the house’s concrete with no normal map on `low`. A crack-and-stain scan would suit a roadside stall better.
- The island on foot: the cases already stand in pools of their own; its brass and its rim’s red band were not touched.
- Models (the owner lifted the cap on Meshy partway through this lane). The terraces’ code-built furniture read well enough at mid on foot: the net centre’s monitors, towers, chair and stools, and the hall’s seats are round where they’re round and creased. So this pull request kept to surfaces. The first candidates for a model are the hall’s projector (still a stack of boxes under its new enamel) and the towel stall’s sewing machine, through the `scripts/meshy-*.mjs` pattern with a `LO` copy.
- Light: each terrace already has its own (the hall’s screen and lamps, the net centre’s bulb and monitor, the stall’s sodium lamp), and none was added. They are still to be read on a real chip and a supported tablet.
