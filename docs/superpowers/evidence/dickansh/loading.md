# Dickansh’s world: the loading screen

The front door while the world loads (`src/components/dickansh/DickanshLoading.jsx`, 2026-12-09): what it was checked on, the stages it showed and what it changed in the scene’s cost. Software GL (SwiftShader) in the container, so the times say how the stages follow one another, not how long a real chip takes.

## How it was watched

A scratch Playwright script sealed the cost script’s made-up museum, opened `/?quality=high#/dickansh` on Vite at 1280 × 800, 1024 × 768 with touch, 744 × 1133 with touch and 1280 × 800 under reduced motion, and recorded every change of the stage line and the bar’s `aria-valuenow` (a `MutationObserver`), then shot the screen at each stage. Then, on the desktop, it went to the party (`hero(true)`) and walked up to the Tiffin House.

## The stages, as seen

The world (ms from the screen’s first stage; the first visit to the dev server spends about 30 s more fetching modules unbundled, all of it under “Opening the temple doors”):

| stage | desktop | tablet, landscape | tablet, portrait |
| --- | ---: | ---: | ---: |
| Opening the temple doors | 0 (0 %) | 0 (0 %) | 0 (0 %) |
| Painting the Telugu signs | 628 (8 %) | 745 (8 %) | 703 (8 %) |
| Raising the gopuram | 654 (13 %) | 790 (13 %) | 750 (13 %) |
| Floating the island | 1,869 (25 %) | 1,965 (25 %) | 2,012 (25 %) |
| Carrying in the stone and the brass | 3,443 (34 %) | 3,153 (40 %) | 3,279 (38 %) |
| Drawing the kolam | 4,112 (60 %) | 3,580 (60 %) | 3,804 (60 %) |
| Lighting the lamps | 6,966 (71 %) | 4,548 (71 %) | 5,798 (71 %) |
| Opening the gates | 12,554 (93 %) | 6,916 (93 %) | 11,830 (93 %) |
| The gates are open | 17,661 (100 %) | 8,120 (100 %) | 14,310 (100 %) |

In every run the bar never went back. Under reduced motion the same stages came in the same order, and the screen went at once. In software GL the shaders come as one step (no `KHR_parallel_shader_compile`), so “Lighting the lamps” holds at one figure until they are done.

The party’s first build, from `hero(true)`: “Sending for the band” 0 %, then “Lighting the lamps” from 55 % rising in slices (55, 56, 58, 62 … 89, 91 %) over 20 s as its shaders compiled, then “Ready”; the full overlay over the gate, lifted on the party drawn whole. The Tiffin House’s, walking up to it: “Heating the tawa” then “Ready”, as the card at the top. (“Stringing the lights at Granby Ct” was not painted in that run: the build started in the same frame. A painted frame was put before the build after it, as the world’s own stages have.)

## What it changed in the scene

`node scripts/dickansh-cost.mjs --tiers low,high --places gate,island`, `main` at `2b9209bc` (`cost-loading-before.json`) and the branch (`cost-loading-after.json`), the same made-up museum:

| place | draws | triangles | programs |
| --- | --- | --- | --- |
| gate, low | 69 → 69 | 372,602 → 372,602 | 80 → 77 |
| island, low | 231 → 234 | 372,649 → 379,733 | 142 → 89 |
| gate, high | 82 → 82 | 526,105 → 526,105 | 97 → 96 |
| island, high | 331 → 335 | 561,242 → 568,764 | 163 → 110 |

The island’s shaders were compiled behind the gate against the canvas (`compileAsync`), whose shaders are tone mapped and sRGB, while the island is drawn into the composer’s buffer: 53 programs made that were never drawn with. Compiled now for the buffer it is drawn into, those go. The island’s three or four more draws are in its groups of moving things (a group of seventeen meshes one draw more, the crowd’s), not looked into further; textures are the same, geometries one more at the gate (81 → 82) and the same on the island.

## The pictures

The screenshots are remade by the script above and are not committed (the evidence README’s rule).
