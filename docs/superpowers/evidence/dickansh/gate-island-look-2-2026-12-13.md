# The terraces’ furniture, the island on foot and the gopuram (2026-12-13)

The second pull request of the Dickansh pass’s gate-island-look lane (pull request #2033), after [the first](gate-island-look-2026-12-13.md). Above the `low` tier, CC0 and CC Attribution models stand in for the furniture built in code that read worst:

- the net centre’s chair, its two stools, the clerk’s stool and its water cooler;
- the towel stall’s stool and its treadle sewing machine.

The rest of the change:

- **Scans.** The island’s red carpet ring has the hall’s pile, the towel area’s cement is a scan, and the stage’s curtains wear the museum’s velvet.
- **Contact shade.** The lecterns and the plinths’ feet stand in a soft shade.
- **The gopuram.** Its storeys are shaded under their cornices, and its niches are framed, arched and darker where they go back.

Measured against `main` at `0629ec72`.

## How it was measured

```
node scripts/dickansh-cost.mjs --tiers low,mid --places gate,island,island-foot,exhibit,towels-foot,talkies-foot,net,net-foot --shots <dir> --out <dir>
```

`main` ran from a checkout of its own with its own `npm ci`. With `node_modules` linked from another checkout, Vite won’t serve the Telugu face and the signs fall back to Latin. The branch ran with `BASE` on a Vite of its own. This was software GL (SwiftShader) at 1280 × 800, one run at a time: counts, bytes and pictures, never frame times.

- `cost-gate-island-look-2-before.json`: `main`.
- `cost-gate-island-look-2-after.json`: the branch.

The table adds up the scene’s own parts and leaves the passes out (the slow frames redraw the shadow map on some readings and not others). Walks on foot end a step or two apart from one run to the next. That shows or hides some of the island’s party, so a few draws either way at a walk are that, not the change.

## Before and after

| tier | place | draws | triangles | textures | downloaded |
| --- | --- | --- | --- | --- | --- |
| low | gate | 65 → 65 | 264.3k → 273.5k | 76 → 76 | 8,265 → 8,360 KB |
| low | island | 232 → 234 | 379.7k → 380.1k | 188 → 191 | 939 → 939 KB |
| low | net | 176 → 178 | 283.4k → 283.8k | 188 → 191 | 0 |
| low | island-foot | 179 → 184 | 273.0k → 275.2k | 188 → 191 | 1,026 → 1,026 KB |
| low | towels-foot | 86 → 88 | 189.0k → 189.5k | 188 → 191 | 0 |
| low | net-foot | 173 → 175 | 348.7k → 349.1k | 193 → 195 | 0 |
| mid | gate | 65 → 65 | 364.1k → 373.3k | 96 → 96 | 10,836 → 11,785 KB |
| mid | island | 232 → 237 | 439.4k → 446.9k | 216 → 239 | 939 → 939 KB |
| mid | net | 176 → 190 | 343.1k → 367.5k | 216 → 239 | 0 |
| mid | island-foot | 180 → 182 | 319.4k → 319.9k | 216 → 239 | 1,026 → 1,026 KB |
| mid | towels-foot | 83 → 94 | 253.7k → 275.7k | 216 → 239 | 0 |
| mid | net-foot | 171 → 182 | 408.4k → 421.5k | 223 → 245 | 0 |

- **The models, above `low` only.** Draws and triangles each:
  - cooler: 3 draws, 6,189 triangles;
  - sewing machine: 2 draws, 7,992;
  - each painted stool: 1 draw, 676;
  - towel stall’s stool: 1 draw, 3,000;
  - monobloc chair: 1 draw, 3,356.

  Each model’s parts that share a material are joined when fetched; the first cooler tried was eight draws and was swapped for one of three. The net centre gains 7 draws and about 12k triangles from them, the towel stall 3 and 11k. The code-built shapes they replace were merged into each terrace’s meshes, so they cost no draws of their own; `low` keeps them, and asks for no model.
- **The island.** It gains 2 draws on every tier: the lecterns’ shade and the plinths’ tighter one, an instanced draw each for every exhibit. The carpet ring is a ring of four rows of corners where it was one, for its wear.
- **The gopuram.** +9.2k triangles at the gate: per niche a frame and an arch of 36 triangles, a capital for each pilaster, and the walls in two rows of corners for their shade. A first try at 20k (finer arches, more rows) read the same from the courtyard and was cut back.
- **Downloads.** +95 KB at the gate on `low` (the cement’s `-sm` copy) and +949 KB on `mid` (the cement’s 1K maps and the models: cooler 95 KB, sewing machine 115 KB, stools 53 and 87 KB, the chair the Tiffin House’s, 120 KB).

## The pictures

Read at low and mid, `main` against the branch, from the same stops. They stayed in the session.

- **The net centre, on foot and from the tour.** The chair is a moulded red monobloc, a chair of the size people sit on, where a red box twice that size with slats stood. The two stools are painted wooden stools, their paint chipped to the grain, one blue and one green. The clerk’s stool is the same stool in its own white paint. The cooler is a white dispenser with its blue can, where a box and a lathe had stood.
- **The towel area.** The sewing machine is a black treadle machine on its wrought-iron stand with the flywheel, where a few black boxes stood on rods. The stool is a turned wooden stool. The cement is stained, patched and worn, where the house’s concrete had read as a flat grey.
- **The island on foot.** The plinths stand in a dark foot rather than on the slabs. Each lectern has a pool of shade. The red ring has a pile and a paler lane down its middle.
- **The picture hall.** The curtains have a velvet’s nap and none of the shared weave’s hand-wide threads.
- **The gate.** The gopuram’s niches have arches and dark tops, and its storeys are shadowed under each cornice. From the courtyard the change is modest.

## Left

- **Meshy has no credits** (1 on the account, about 36 a model). The projector, the cooler, the monitors and the sewing machine are written for it in `scripts/meshy-terraces.mjs`, not run. Sketchfab gave the cooler and the sewing machine, CC Attribution. Its only cinema projectors were CC-BY-SA, outside what the lane may take, so the projector stays code-built under its enamel. The monitors stay code-built too: a model would have to take the page’s screen as a plane over its glass.
- **The gopuram** is still a code-built tower from the courtyard. It is the candidate for the owner’s desktop (`desktop-jobs`, gen3d). That job needs a reference picture, and nowhere real may be looked up for one, so it wasn’t asked from here. A drawing of the owner’s, or a shot of the code-built tower, would do.
- **The island’s brass.** It reflects the room environment `scene.js` gives the island at 0.7 (the smooth lane’s), as it did; nothing here changed what it reflects.
- **The hall’s carpet pattern** (`surfaces.js`’s `carpet()`) reads as woven at eye height under its scanned pile, and stays.
- **The towel stall’s stool** lost its red cushion with the scan.
