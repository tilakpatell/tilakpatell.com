# The giant hulks and a fight’s derelict: old and new

2026-12-15, `claude/stations-hulks-kit` (step 5c of the exteriors). One sheet in two groups, old then new, never side by side: a fight’s stood-in derelict and a giant hulk, each as the shape it replaced and as it is built from the hull’s kit now, near and far (eight of its sizes off), at Ultra and at Low. Every frame is native 3,840 × 2,160, held to that by the capture (`node scripts/station-props-shots.mjs --kinds derelict,hulk`, in `scripts/preview/station-kit.html?prop=derelict` and `?prop=hulk`, the map’s picture in space); the numbers are of the pixels that are the thing, in [`props-numbers.json`](props-numbers.json). No graphics chip: software GL, no time taken.

What each was: the derelict a cylinder, a box and a spar at Low and a generated warship from Mid up (`derelict.glb`, 1,233,316 bytes, removed here with its credit); the giant hulk a cylinder with nine boxes for ribs and twenty-four glowing boxes for windows, on every level.

## Old: the shapes they replaced

### A fight’s stood-in derelict, near, Ultra (old)

![A fight’s stood-in derelict, near, ultra, old](props-derelict-near-ultra-old.jpg)

### A fight’s stood-in derelict, far, Ultra (old)

![A fight’s stood-in derelict, far, ultra, old](props-derelict-far-ultra-old.jpg)

### A fight’s stood-in derelict, near, Low (old)

![A fight’s stood-in derelict, near, low, old](props-derelict-near-low-old.jpg)

### A fight’s stood-in derelict, far, Low (old)

![A fight’s stood-in derelict, far, low, old](props-derelict-far-low-old.jpg)

### A giant hulk, near, Ultra (old)

![A giant hulk, near, ultra, old](props-hulk-near-ultra-old.jpg)

### A giant hulk, far, Ultra (old)

![A giant hulk, far, ultra, old](props-hulk-far-ultra-old.jpg)

### A giant hulk, near, Low (old)

![A giant hulk, near, low, old](props-hulk-near-low-old.jpg)

### A giant hulk, far, Low (old)

![A giant hulk, far, low, old](props-hulk-far-low-old.jpg)

| picture | level | triangles | mean luma | spread | warmth (R/B) | lost to black % | texture |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [`props-derelict-near-ultra-old.jpg`](props-derelict-near-ultra-old.jpg) | ultra | 12,000 | 37.4 | 26.93 | 1.05 | 6.39 | 9.28 |
| [`props-derelict-far-ultra-old.jpg`](props-derelict-far-ultra-old.jpg) | ultra | 12,000 | 40.1 | 25.42 | 1.06 | 4.56 | 0 |
| [`props-derelict-near-low-old.jpg`](props-derelict-near-low-old.jpg) | low | 104 | 35.37 | 15.59 | 1.33 | 1.53 | 0.54 |
| [`props-derelict-far-low-old.jpg`](props-derelict-far-low-old.jpg) | low | 104 | 40.08 | 19.69 | 1.28 | 1.25 | 3 |
| [`props-hulk-near-ultra-old.jpg`](props-hulk-near-ultra-old.jpg) | ultra | 788 | 85.49 | 43.36 | 0.99 | 0.01 | 4.77 |
| [`props-hulk-far-ultra-old.jpg`](props-hulk-far-ultra-old.jpg) | ultra | 788 | 88.66 | 45.44 | 0.99 | 0 | 34.17 |
| [`props-hulk-near-low-old.jpg`](props-hulk-near-low-old.jpg) | low | 788 | 85.49 | 43.36 | 0.99 | 0.01 | 4.77 |
| [`props-hulk-far-low-old.jpg`](props-hulk-far-low-old.jpg) | low | 788 | 88.66 | 45.44 | 0.99 | 0 | 34.17 |

## New: built from the hull’s kit

### A fight’s stood-in derelict, near, Ultra (new)

![A fight’s stood-in derelict, near, ultra, new](props-derelict-near-ultra-new.jpg)

### A fight’s stood-in derelict, far, Ultra (new)

![A fight’s stood-in derelict, far, ultra, new](props-derelict-far-ultra-new.jpg)

### A fight’s stood-in derelict, near, Low (new)

![A fight’s stood-in derelict, near, low, new](props-derelict-near-low-new.jpg)

### A fight’s stood-in derelict, far, Low (new)

![A fight’s stood-in derelict, far, low, new](props-derelict-far-low-new.jpg)

### A giant hulk, near, Ultra (new)

![A giant hulk, near, ultra, new](props-hulk-near-ultra-new.jpg)

### A giant hulk, far, Ultra (new)

![A giant hulk, far, ultra, new](props-hulk-far-ultra-new.jpg)

### A giant hulk, near, Low (new)

![A giant hulk, near, low, new](props-hulk-near-low-new.jpg)

### A giant hulk, far, Low (new)

![A giant hulk, far, low, new](props-hulk-far-low-new.jpg)

| picture | level | triangles | mean luma | spread | warmth (R/B) | lost to black % | texture |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [`props-derelict-near-ultra-new.jpg`](props-derelict-near-ultra-new.jpg) | ultra | 8,834 | 104.92 | 55.66 | 1.31 | 0.99 | 22.7 |
| [`props-derelict-far-ultra-new.jpg`](props-derelict-far-ultra-new.jpg) | ultra | 8,834 | 66.81 | 46.12 | 1.38 | 3 | 39.74 |
| [`props-derelict-near-low-new.jpg`](props-derelict-near-low-new.jpg) | low | 1,614 | 81.97 | 45.45 | 1.37 | 1.74 | 18.75 |
| [`props-derelict-far-low-new.jpg`](props-derelict-far-low-new.jpg) | low | 1,614 | 68.67 | 43.75 | 1.39 | 2.43 | 37.76 |
| [`props-hulk-near-ultra-new.jpg`](props-hulk-near-ultra-new.jpg) | ultra | 154,538 | 86.95 | 43.54 | 1.38 | 0.24 | 18.05 |
| [`props-hulk-far-ultra-new.jpg`](props-hulk-far-ultra-new.jpg) | ultra | 154,538 | 45.02 | 33.55 | 1.43 | 1.95 | 0 |
| [`props-hulk-near-low-new.jpg`](props-hulk-near-low-new.jpg) | low | 38,190 | 63.09 | 35.85 | 1.41 | 0.78 | 14.05 |
| [`props-hulk-far-low-new.jpg`](props-hulk-far-low-new.jpg) | low | 38,190 | 45.14 | 33.86 | 1.43 | 2.31 | 0 |

## Judged

- **The giant hulk is a ship now, and a blocky one.** It was a grey cylinder (788 triangles, warmth 0.99: a flat neutral grey). It is one hull of eight sections down a truss spine, broken in two places, with decks open at the breaks, a bridge and an engine block, 154,538 triangles at Ultra and 38,190 at Low, weathered as the wrecks are (warmth 1.38). The first cut drew eight separate boxes with a gap between each, which the picture showed and which was fixed before this sheet. What is still wrong: every section is a box, so its outline is a train’s and not a ship’s, and the plating’s even courses read as masonry from here. [Left](../../left/space-exteriors/the-hulks-want-a-ships-lines.md).
- **The derelict is the one thing on every level, and plainer than what Mid and up had.** At Low it was three primitives (104 triangles, texture 0.54); it is now the wreck field’s frigate snapped in two (1,614 triangles at Low, 8,834 at Ultra). From Mid up it was a generated warship, dark, ribbed and torn, and that model is the better-looking wreck of the two close up: the kit’s frigate is boxier and paler (mean luma 104.92 against 37.4). It goes because the owner’s rule is one picture on every level and the hand-off’s is built before generated; the same left line covers it.
- **Low is a lighter cut.** The hulk at Low is built under the kit’s fine parts (the giants’ own `DETAIL`, 0.5), so its small fittings are gone and it is 63.09 of mean luma to Ultra’s 86.95: the same ship, not quite the same picture.
- **Far off** (eight sizes) both read by the star on their hulls alone; neither glows.
