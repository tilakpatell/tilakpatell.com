# The real bodies’ measured maps: before and after

Pictures for [the real bodies’ maps](../../../assets/real-bodies.md), taken 2026-12-14. “Before” is `main` at `b7f53de5`; “after” is `claude/real-bodies-measured-maps`. The globe’s pictures are headless Chromium 1243 on software WebGL (textures to 8,192, 16 GB reported), 1280 × 720, at the `travel-day` pose of `src/components/universe/poses.js`: the same camera, the same lit side, the same level in each pair. No frame times are given: software rendering’s say nothing of a graphics chip.

| Pair | What to look at |
| --- | --- |
| `earth-day-before.jpg`, `earth-day-after.jpg` | Earth at High. The painted blue and green of Solar System Scope’s map gives way to NASA’s Blue Marble: the Sahara’s real tones, the sea floor’s shelves off Africa and South America, the sun’s glint on a sea whose edge follows the true coast. The seas and forests are darker: it is the measured ground |
| `earth-day-ultra-before.jpg`, `earth-day-ultra-after.jpg` | the same at Ultra |
| `earth-day-low-before.jpg`, `earth-day-low-after.jpg` | Earth at Low: the same measured day, night, relief and seas as High, at 1,024 |
| `map-europe-before.jpg`, `map-europe-after.jpg` | the 8,192 day map itself, one texel a pixel, over Europe: what the globe shows when flown close |
| `scan-mars-before.jpg`, `scan-mars-after.jpg` | the 8,192 Mars scan itself, one texel a pixel: USGS’s Viking mosaic against the file it replaces |

## The scans at Low and Mid

Taken 2026-12-14 the same way at the `wanderer` pose; “before” is `main` at `34242a0f`, “after” is `claude/scans-every-level`. High and Ultra are unchanged by that branch, so they have no pair.

| Pair | What to look at |
| --- | --- |
| `wanderer-low-before.jpg`, `wanderer-low-after.jpg` | the Wanderer at Low: its paint alone, then the Moon’s measured brightness mottling the dark face between the craters. Before, the page fetched no scan; after, `scans/moon-sm.webp`, 69,626 bytes, as the ship came near |
| `wanderer-mid-after.jpg` | the same at Mid, from `scans/moon-md.webp`, 262,948 bytes (no before was shot at Mid: it fetched none, as Low did) |

## What each level fetched

Bytes as the responses carried them, read from the page’s network log.

| Level | From the start | Put on near |
| --- | --- | --- |
| High, after | `earth.webp` 182,562, `earth-night.webp` 65,380, `earth-clouds.webp` 140,598, `earth-normal.webp` 143,314, `earth-rough.webp` 28,116 | `earth-8k.webp` 3,602,868, `earth-night-8k.webp` 1,311,766, `earth-normal-8k.webp` 3,058,994, `earth-clouds-4k.webp` 3,134,130, `earth-rough-4k.webp` 182,742 |
| High, before | `earth.webp` 148,312, `earth-night.webp` 82,522, `earth-clouds.webp` 140,598, `earth-rough.webp` 26,694 | `earth.jpg` 4,565,076, `earth_nightmap.webp` 885,302, `topo.jpg` 413,118, `earth-clouds-4k.webp` 3,134,130 |
| Low, after | `earth-sm.webp` 59,830, `earth-night-sm.webp` 18,524, `earth-clouds-sm.webp` 37,772, `earth-normal-sm.webp` 29,588, `earth-rough.webp` 28,116 | nothing |

At High and Ultra the chip was sent three textures of 8,192 × 4,096 for Earth (day, night, normals) and two of 4,096 × 2,048 (clouds, seas); before, two of 8,192 × 4,096. No page raised an error.

## How to take them again

`node scripts/universe-check.mjs --quality high --poses travel-day` takes the globe’s picture at that pose on a tree; run it on `main` (which has no such pose before this change) and on the branch. The map crops are 1280 × 720 cut from the files at (3900, 700) for Europe and (2800, 1400) for Mars.
