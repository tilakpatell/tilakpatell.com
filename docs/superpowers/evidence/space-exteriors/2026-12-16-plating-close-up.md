# A station’s plating from close by: old and new

2026-12-16, `claude/stations-plating-detail`. One sheet in two groups, old then new, never side by side: the weathered station `st-sw-mining` from three close cameras and one whole, with its plating’s maps read once (old: the preview’s `&fine=0`, which is `main` before this) and read a second time six times finer in colour, roughness and normal (new: `places/stationMeshes.js`’s `FINE_READ`, `lib/three/hull/materials.js`’s `fine`), at Ultra and at Low. Every frame is native 3,840 × 2,160, held to that by the capture (`node scripts/station-plating-shots.mjs`); each file is its own pixels as a JPEG under a megabyte. The numbers are of the pixels that are hull, in [`plating-numbers.json`](plating-numbers.json); `texture` is the spread of luma inside 32-pixel blocks, the median block’s. No graphics chip: software GL, and no time was taken, so what the two extra reads a map cost on a chip is not known.

Why: the grime sheet found that at 4K a station’s plating is soft from close by, one 4,096 tile covering many metres of hull, so a rivet is a blur of twenty pixels and the weathering’s scratches are sharper than the plate they lie on. The finer read is a ratio of the map to its own blurred self, so the plate keeps its tone; it lies under the weathering, and is faded out where a repeat of it is under a few dozen pixels.

## Old: the plating read once

### A roof panel close (Ultra, old)

![A roof panel close, ultra, old](plating-panel-ultra-old.jpg)

### A roof panel close (Low, old)

![A roof panel close, low, old](plating-panel-low-old.jpg)

### The same roof closer still, the sun low across it (Ultra, old)

![The same roof closer still, the sun low across it, ultra, old](plating-rivets-ultra-old.jpg)

### The same roof closer still, the sun low across it (Low, old)

![The same roof closer still, the sun low across it, low, old](plating-rivets-low-old.jpg)

### The ring’s outer wall close (Ultra, old)

![The ring’s outer wall close, ultra, old](plating-wall-ultra-old.jpg)

### The ring’s outer wall close (Low, old)

![The ring’s outer wall close, low, old](plating-wall-low-old.jpg)

### The whole station, where the finer read is faded out (Ultra, old)

![The whole station, where the finer read is faded out, ultra, old](plating-whole-ultra-old.jpg)

### The whole station, where the finer read is faded out (Low, old)

![The whole station, where the finer read is faded out, low, old](plating-whole-low-old.jpg)

| picture | level | mean luma | spread | warmth (R/B) | texture | JPEG quality |
| --- | --- | --- | --- | --- | --- | --- |
| [`plating-panel-ultra-old.jpg`](plating-panel-ultra-old.jpg) | ultra | 51.53 | 17.77 | 1.23 | 3.9 | 92 |
| [`plating-panel-low-old.jpg`](plating-panel-low-old.jpg) | low | 54.26 | 12.98 | 1.24 | 3.03 | 92 |
| [`plating-rivets-ultra-old.jpg`](plating-rivets-ultra-old.jpg) | ultra | 80.25 | 50.43 | 1.11 | 9.19 | 92 |
| [`plating-rivets-low-old.jpg`](plating-rivets-low-old.jpg) | low | 88.41 | 47.03 | 1.11 | 8.16 | 92 |
| [`plating-wall-ultra-old.jpg`](plating-wall-ultra-old.jpg) | ultra | 57.05 | 30.68 | 1.26 | 6.79 | 92 |
| [`plating-wall-low-old.jpg`](plating-wall-low-old.jpg) | low | 51.4 | 31.1 | 1.29 | 6.44 | 92 |
| [`plating-whole-ultra-old.jpg`](plating-whole-ultra-old.jpg) | ultra | 58.44 | 37.3 | 1.28 | 16.14 | 92 |
| [`plating-whole-low-old.jpg`](plating-whole-low-old.jpg) | low | 58.81 | 35.69 | 1.27 | 13.88 | 92 |

## New: read again, finer

### A roof panel close (Ultra, new)

![A roof panel close, ultra, new](plating-panel-ultra-new.jpg)

### A roof panel close (Low, new)

![A roof panel close, low, new](plating-panel-low-new.jpg)

### The same roof closer still, the sun low across it (Ultra, new)

![The same roof closer still, the sun low across it, ultra, new](plating-rivets-ultra-new.jpg)

### The same roof closer still, the sun low across it (Low, new)

![The same roof closer still, the sun low across it, low, new](plating-rivets-low-new.jpg)

### The ring’s outer wall close (Ultra, new)

![The ring’s outer wall close, ultra, new](plating-wall-ultra-new.jpg)

### The ring’s outer wall close (Low, new)

![The ring’s outer wall close, low, new](plating-wall-low-new.jpg)

### The whole station, where the finer read is faded out (Ultra, new)

![The whole station, where the finer read is faded out, ultra, new](plating-whole-ultra-new.jpg)

### The whole station, where the finer read is faded out (Low, new)

![The whole station, where the finer read is faded out, low, new](plating-whole-low-new.jpg)

| picture | level | mean luma | spread | warmth (R/B) | texture | JPEG quality |
| --- | --- | --- | --- | --- | --- | --- |
| [`plating-panel-ultra-new.jpg`](plating-panel-ultra-new.jpg) | ultra | 51.48 | 18.39 | 1.23 | 6.72 | 92 |
| [`plating-panel-low-new.jpg`](plating-panel-low-new.jpg) | low | 54.28 | 14.03 | 1.24 | 6.58 | 92 |
| [`plating-rivets-ultra-new.jpg`](plating-rivets-ultra-new.jpg) | ultra | 80.64 | 51.1 | 1.11 | 13.37 | 84 |
| [`plating-rivets-low-new.jpg`](plating-rivets-low-new.jpg) | low | 89.15 | 47.85 | 1.11 | 12.15 | 88 |
| [`plating-wall-ultra-new.jpg`](plating-wall-ultra-new.jpg) | ultra | 56.95 | 31.07 | 1.26 | 8.77 | 92 |
| [`plating-wall-low-new.jpg`](plating-wall-low-new.jpg) | low | 51.41 | 31.4 | 1.29 | 8.22 | 92 |
| [`plating-whole-ultra-new.jpg`](plating-whole-ultra-new.jpg) | ultra | 58.44 | 37.5 | 1.28 | 16.9 | 92 |
| [`plating-whole-low-new.jpg`](plating-whole-low-new.jpg) | low | 58.69 | 35.81 | 1.27 | 14.79 | 92 |

## Judged

- **Close to, a panel has its own detail now.** Texture on a roof panel went from 3.9 to 6.72 at Ultra and 3.03 to 6.58 at Low; closer still under a low sun, 9.19 to 13.37 and 8.16 to 12.15; on the ring’s wall, 6.79 to 8.77 and 6.44 to 8.22. In the pictures: panel lines, vents, access plates and rows of rivets inside what was one soft plate. Tone is kept: the mean luma moves by under one of 255 at every camera.
- **Far off it changes almost nothing,** as meant: whole, texture 16.14 to 16.9 at Ultra, the mean the same.
- **What is still wrong.** The finer read is the same set laid smaller, so the eye can find the same panel pattern at two sizes; it is detail, not new information, and a detail set of its own would be better. The broad plate under it is still soft at its edges. Only stations take it: the lattice’s things, the wrecks and the small props are built at a denser repeat already. And it has not been seen in motion or timed on a chip.
