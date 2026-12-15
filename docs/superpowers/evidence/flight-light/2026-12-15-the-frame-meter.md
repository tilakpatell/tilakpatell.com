# The frame meter: what frames measure

The developed frame’s own meter (`lib/three/light/develop.js`’s `frameLight`, `components/expanse/flight/lightRules.js`’s `FRAME_METER`), read at seven scenes and four views each, `tp-quality` low with `?develop`, 1280 × 720, Playwright’s Chromium on SwiftShader, 2026-12-15. Each cell is the luminance of the veil’s coarsest level (about 40 × 22 cells), in stops; a frame’s light is their log mean, the middle 0.7 of the frame whole and the edges at a quarter. The light is the scene’s, before the exposure. Views (the survey’s): `high` 2,600 m up looking across the sun, `low` 38 m up level with it, `sun` toward the sun, `anti` away from it. Vaemalo (`e:1,0:0:6`, desert) and Selimo (`e:1,0:0:1`, forest) at the spot under their noon and dusk suns; Tatooine, Hoth and Mustafar where they spawn.

Made by a scratch script that sets `window.__FLIGHT__.ship` to each view, waits seven seconds and reads `__FLIGHT__.post()`’s meter cells (`develop.cells`).

## Numbers

| scene | view | frame light (log2) | the meter’s stops |
| --- | --- | --- | --- |
| Vaemalo@noon | high | -1.35 | +0.01 |
| Vaemalo@noon | low | -1.65 | +0.10 |
| Vaemalo@noon | sun | -1.41 | +0.03 |
| Vaemalo@noon | anti | -1.54 | +0.07 |
| Vaemalo@dusk | high | -2.00 | +0.21 |
| Vaemalo@dusk | low | -2.48 | +0.36 |
| Vaemalo@dusk | sun | -2.19 | +0.27 |
| Vaemalo@dusk | anti | -2.62 | +0.40 |
| Selimo@noon | high | 0.82 | -0.64 |
| Selimo@noon | low | -1.28 | -0.01 |
| Selimo@noon | sun | -1.56 | +0.08 |
| Selimo@noon | anti | -1.98 | +0.20 |
| Selimo@dusk | high | -1.05 | -0.07 |
| Selimo@dusk | low | -2.52 | +0.36 |
| Selimo@dusk | sun | -2.03 | +0.22 |
| Selimo@dusk | anti | -2.43 | +0.34 |
| tatooine | high | 0.09 | -0.42 |
| tatooine | low | -0.80 | -0.15 |
| tatooine | sun | -0.92 | -0.12 |
| tatooine | anti | -1.14 | -0.05 |
| hoth | high | 0.73 | -0.61 |
| hoth | low | -0.89 | -0.12 |
| hoth | sun | -1.07 | -0.07 |
| hoth | anti | -0.82 | -0.14 |
| mustafar | high | -2.44 | +0.34 |
| mustafar | low | -4.79 | +1.05 |
| mustafar | sun | -6.09 | +1.44 |
| mustafar | anti | -4.39 | +0.93 |

The stops are `FRAME_METER`’s: 0.3 of the distance from −1.3 (a daylit frame: the mean of the noon views level with the horizon over Vaemalo, Selimo, Tatooine and Hoth, −1.26), within −1 and +1.5 as first set; the table’s stops are those. The meter as it landed opens at most half a stop (below).

## Mustafar, opened a stop and then half

Mustafar, `--views low`, High, `?develop`: the chain alone (`mustafar-before`) and the meter at +1.5 stops’ bound (exposure 2.36, +1.24 stops). Opened that far its black rock read as tan sandstone, and the world’s dark lost: basalt sends back a tenth of the light or less, and a photograph of a lava field keeps it near black. The bound up is half a stop since (`FRAME_METER.up`), the bound down a stop: a dark world and a dark hour lift a little, haze is closed for as a camera would. The pictures were looked at and not kept.

## Mustafar as it landed

`2026-12-15-meter-{high,low}-{before,after}.jpg`: before is the developed frame alone (`claude/flight-light-chain`), after is the meter on it, both with `?develop`. High: `--views low` (41 m up), frame light −5.11, the meter at its half stop (exposure 1.00 to 1.41), 108 calls, 1.32 M triangles. Low: `--views high` (2,489 m up; Low’s own low view had the ship in the ground in both runs), frame light −4.45, the same half stop; 89 calls, 0.54 M triangles before (the after’s count read 0 calls: no frame was drawn between the two ticks it counts). The rock half a stop lighter and still dark; the lava channels glow as they did.

## What was tried first, and why not

The first meter measured a frame against the prediction’s own light (the sky’s light on ground of the planet’s albedo) and followed half of the gap. Level with the horizon, the gap ran from −1.0 stop (Vaemalo) to +2.2 (Selimo) at the same hour: the prediction’s albedo is the palette’s, and the drawn ground (its scans, its clutter, its haze) is not. Followed, it would have moved each planet’s tuned exposure by its error. Trimming the brightest cells (a fifth to a half of them) did not bring a scene’s views closer together (their spread rose from 1.7 to 1.9 stops): what brightens the `high` view is the haze over the far ground, not the sky alone, and a camera closes for it too.

## Owed

A graphics chip. A frame under the ship’s hull and a lamp-lit night, measured: neither is in this table. Hoth and the authored worlds’ own hours.
