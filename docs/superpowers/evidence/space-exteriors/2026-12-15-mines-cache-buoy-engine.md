# Mines, the cache, the buoy and the towed engine: old and new

2026-12-15, `claude/stations-mines-kit` (step 5b of the exteriors). One sheet in two groups, old then new, never side by side: each of the four small things an event brings, as the shape it replaced and as it is built from the hull’s kit now, near (filling the frame) and far (eight of its sizes off), at Ultra and at Low. Every frame is drawn at native 3,840 × 2,160, the scene’s target and the canvas both checked by the capture, which fails on a smaller one; each file is its own pixels as a JPEG under a megabyte (quality 92 throughout). Made by `node scripts/station-props-shots.mjs`, in `scripts/preview/station-kit.html?prop=…`, which draws the map’s picture in space (its film at its one exposure, the sky’s light in the shade). The numbers are of the pixels that are the thing (the same camera with no sky), in [`props-numbers.json`](props-numbers.json). There is no graphics chip here: every picture is software GL, and no time was taken.

What each was: the mine, a ball with twelve spikes at Low; from Mid up a generated model (`mine.glb`, 412,784 bytes, now removed with its credit); the drifting cache, a crate of three boxes at Low; from Mid up the generated canister (`canister.glb`, which the loose cargo still uses); the navigation buoy, a lathed shape with an emissive tint and a glowing torus round it, on every level; the towed engine, a lathed shape with an emissive tint and a glowing torus round it, on every level.

## Old: the shapes they replaced

### The mine, near, Ultra (old)

![The mine, near, ultra, old](props-mine-near-ultra-old.jpg)

### The mine, far, Ultra (old)

![The mine, far, ultra, old](props-mine-far-ultra-old.jpg)

### The mine, near, Low (old)

![The mine, near, low, old](props-mine-near-low-old.jpg)

### The mine, far, Low (old)

![The mine, far, low, old](props-mine-far-low-old.jpg)

### The drifting cache, near, Ultra (old)

![The drifting cache, near, ultra, old](props-cache-near-ultra-old.jpg)

### The drifting cache, far, Ultra (old)

![The drifting cache, far, ultra, old](props-cache-far-ultra-old.jpg)

### The drifting cache, near, Low (old)

![The drifting cache, near, low, old](props-cache-near-low-old.jpg)

### The drifting cache, far, Low (old)

![The drifting cache, far, low, old](props-cache-far-low-old.jpg)

### The navigation buoy, near, Ultra (old)

![The navigation buoy, near, ultra, old](props-buoy-near-ultra-old.jpg)

### The navigation buoy, far, Ultra (old)

![The navigation buoy, far, ultra, old](props-buoy-far-ultra-old.jpg)

### The navigation buoy, near, Low (old)

![The navigation buoy, near, low, old](props-buoy-near-low-old.jpg)

### The navigation buoy, far, Low (old)

![The navigation buoy, far, low, old](props-buoy-far-low-old.jpg)

### The towed engine, near, Ultra (old)

![The towed engine, near, ultra, old](props-engine-near-ultra-old.jpg)

### The towed engine, far, Ultra (old)

![The towed engine, far, ultra, old](props-engine-far-ultra-old.jpg)

### The towed engine, near, Low (old)

![The towed engine, near, low, old](props-engine-near-low-old.jpg)

### The towed engine, far, Low (old)

![The towed engine, far, low, old](props-engine-far-low-old.jpg)

| picture | level | triangles | mean luma | spread | warmth (R/B) | lost to black % | texture | JPEG quality |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [`props-mine-near-ultra-old.jpg`](props-mine-near-ultra-old.jpg) | ultra | 3,140 | 36.19 | 32.02 | 1.4 | 4.3 | 8.39 | 92 |
| [`props-mine-far-ultra-old.jpg`](props-mine-far-ultra-old.jpg) | ultra | 3,140 | 47.36 | 40.63 | 1.46 | 2.95 | 31.12 | 92 |
| [`props-mine-near-low-old.jpg`](props-mine-near-low-old.jpg) | low | 896 | 44.15 | 53.15 | 1.25 | 7.68 | 0.97 | 92 |
| [`props-mine-far-low-old.jpg`](props-mine-far-low-old.jpg) | low | 896 | 42.07 | 55.63 | 1.23 | 8.6 | 7.18 | 92 |
| [`props-cache-near-ultra-old.jpg`](props-cache-near-ultra-old.jpg) | ultra | 4,000 | 131.49 | 59.52 | 1.12 | 0.02 | 11.01 | 92 |
| [`props-cache-far-ultra-old.jpg`](props-cache-far-ultra-old.jpg) | ultra | 4,000 | 133.38 | 61.29 | 1.13 | 0.03 | 45.44 | 92 |
| [`props-cache-near-low-old.jpg`](props-cache-near-low-old.jpg) | low | 36 | 41.59 | 24.21 | 1.3 | 0.01 | 0.43 | 92 |
| [`props-cache-far-low-old.jpg`](props-cache-far-low-old.jpg) | low | 36 | 51.49 | 29.55 | 1.28 | 0.01 | 0.46 | 92 |
| [`props-buoy-near-ultra-old.jpg`](props-buoy-near-ultra-old.jpg) | ultra | 544 | 172.6 | 34.87 | 0.6 | 0 | 1.57 | 92 |
| [`props-buoy-far-ultra-old.jpg`](props-buoy-far-ultra-old.jpg) | ultra | 544 | 168.35 | 36.06 | 0.58 | 0 | 9.56 | 92 |
| [`props-buoy-near-low-old.jpg`](props-buoy-near-low-old.jpg) | low | 544 | 172.6 | 34.87 | 0.6 | 0 | 1.57 | 92 |
| [`props-buoy-far-low-old.jpg`](props-buoy-far-low-old.jpg) | low | 544 | 168.35 | 36.06 | 0.58 | 0 | 9.56 | 92 |
| [`props-engine-near-ultra-old.jpg`](props-engine-near-ultra-old.jpg) | ultra | 608 | 153.17 | 28.89 | 2.08 | 0 | 0.74 | 92 |
| [`props-engine-far-ultra-old.jpg`](props-engine-far-ultra-old.jpg) | ultra | 608 | 152.33 | 28.74 | 2.11 | 0 | 4.16 | 92 |
| [`props-engine-near-low-old.jpg`](props-engine-near-low-old.jpg) | low | 608 | 153.17 | 28.89 | 2.08 | 0 | 0.74 | 92 |
| [`props-engine-far-low-old.jpg`](props-engine-far-low-old.jpg) | low | 608 | 152.33 | 28.74 | 2.11 | 0 | 4.16 | 92 |

## New: built from the hull’s kit

### The mine, near, Ultra (new)

![The mine, near, ultra, new](props-mine-near-ultra-new.jpg)

### The mine, far, Ultra (new)

![The mine, far, ultra, new](props-mine-far-ultra-new.jpg)

### The mine, near, Low (new)

![The mine, near, low, new](props-mine-near-low-new.jpg)

### The mine, far, Low (new)

![The mine, far, low, new](props-mine-far-low-new.jpg)

### The drifting cache, near, Ultra (new)

![The drifting cache, near, ultra, new](props-cache-near-ultra-new.jpg)

### The drifting cache, far, Ultra (new)

![The drifting cache, far, ultra, new](props-cache-far-ultra-new.jpg)

### The drifting cache, near, Low (new)

![The drifting cache, near, low, new](props-cache-near-low-new.jpg)

### The drifting cache, far, Low (new)

![The drifting cache, far, low, new](props-cache-far-low-new.jpg)

### The navigation buoy, near, Ultra (new)

![The navigation buoy, near, ultra, new](props-buoy-near-ultra-new.jpg)

### The navigation buoy, far, Ultra (new)

![The navigation buoy, far, ultra, new](props-buoy-far-ultra-new.jpg)

### The navigation buoy, near, Low (new)

![The navigation buoy, near, low, new](props-buoy-near-low-new.jpg)

### The navigation buoy, far, Low (new)

![The navigation buoy, far, low, new](props-buoy-far-low-new.jpg)

### The towed engine, near, Ultra (new)

![The towed engine, near, ultra, new](props-engine-near-ultra-new.jpg)

### The towed engine, far, Ultra (new)

![The towed engine, far, ultra, new](props-engine-far-ultra-new.jpg)

### The towed engine, near, Low (new)

![The towed engine, near, low, new](props-engine-near-low-new.jpg)

### The towed engine, far, Low (new)

![The towed engine, far, low, new](props-engine-far-low-new.jpg)

| picture | level | triangles | mean luma | spread | warmth (R/B) | lost to black % | texture | JPEG quality |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| [`props-mine-near-ultra-new.jpg`](props-mine-near-ultra-new.jpg) | ultra | 4,028 | 57.79 | 46.71 | 1.23 | 1.96 | 3.93 | 92 |
| [`props-mine-far-ultra-new.jpg`](props-mine-far-ultra-new.jpg) | ultra | 4,028 | 45.68 | 46.82 | 1.27 | 9.37 | 29.09 | 92 |
| [`props-mine-near-low-new.jpg`](props-mine-near-low-new.jpg) | low | 2,332 | 46.21 | 44.82 | 1.27 | 8.16 | 7.76 | 92 |
| [`props-mine-far-low-new.jpg`](props-mine-far-low-new.jpg) | low | 2,332 | 45.28 | 46.76 | 1.27 | 9.02 | 29.17 | 92 |
| [`props-cache-near-ultra-new.jpg`](props-cache-near-ultra-new.jpg) | ultra | 1,504 | 45.64 | 26.33 | 1.43 | 2.34 | 3.22 | 92 |
| [`props-cache-far-ultra-new.jpg`](props-cache-far-ultra-new.jpg) | ultra | 1,504 | 48.39 | 26.88 | 1.37 | 1.67 | 13.97 | 92 |
| [`props-cache-near-low-new.jpg`](props-cache-near-low-new.jpg) | low | 1,488 | 32.14 | 21.88 | 1.46 | 3.46 | 5.51 | 92 |
| [`props-cache-far-low-new.jpg`](props-cache-far-low-new.jpg) | low | 1,488 | 31.52 | 21.71 | 1.43 | 3.79 | 12.83 | 92 |
| [`props-buoy-near-ultra-new.jpg`](props-buoy-near-ultra-new.jpg) | ultra | 6,684 | 110.48 | 62.66 | 1.22 | 0.71 | 10.78 | 92 |
| [`props-buoy-far-ultra-new.jpg`](props-buoy-far-ultra-new.jpg) | ultra | 6,684 | 108.64 | 64.56 | 1.24 | 0.65 | 50.74 | 92 |
| [`props-buoy-near-low-new.jpg`](props-buoy-near-low-new.jpg) | low | 5,878 | 89.99 | 52.36 | 1.26 | 2.2 | 22.09 | 92 |
| [`props-buoy-far-low-new.jpg`](props-buoy-far-low-new.jpg) | low | 5,878 | 88.27 | 53.43 | 1.29 | 2.22 | 32.84 | 92 |
| [`props-engine-near-ultra-new.jpg`](props-engine-near-ultra-new.jpg) | ultra | 2,912 | 65.2 | 43.98 | 1.2 | 1.8 | 7.19 | 92 |
| [`props-engine-far-ultra-new.jpg`](props-engine-far-ultra-new.jpg) | ultra | 2,912 | 53.7 | 38.82 | 1.21 | 5.49 | 30.65 | 92 |
| [`props-engine-near-low-new.jpg`](props-engine-near-low-new.jpg) | low | 2,592 | 50.68 | 37.3 | 1.18 | 4.35 | 9.91 | 92 |
| [`props-engine-far-low-new.jpg`](props-engine-far-low-new.jpg) | low | 2,592 | 53.97 | 39.03 | 1.21 | 5.43 | 30.64 | 92 |

## Judged

- **Every level is now the one thing.** The old mine and cache were two different things by level: a primitive at Low (896 and 36 triangles, texture 0.97 and 0.43: flat) and a generated model from Mid up. The new ones are the same plan at both: the mine 4,028 triangles at Ultra and 2,332 at Low, the cache 1,504 and 1,488, the buoy 6,684 and 5,878, the engine 2,912 and 2,592. The cache, the buoy and the engine keep every rib, fin and plate at Low (`PROP_DETAIL` is never under the kit’s `FINE`; the first cut dropped them, which the Low pictures showed, and it was fixed before this sheet). The mine’s Low cut still goes without the plates bolted over its seam, as a field is sixty of them.
- **The buoy and the engine no longer glow.** The old ones were a tinted emissive shape with a torus of light (mean luma 172.6 for the buoy, none of it from the star: warmth 0.6, the tint’s own blue). The new ones are lit by the star and their lamps alone. Far off (eight sizes), the buoy still reads by its pale drum and the lamp on its mast (mean 108.64); the engine reads by the star on its housing and bells (mean 53.7) and has no lamp, so on a star’s dark side it is found by the tug’s tow line, as a dead engine would be. The lead that they “lost their glow” is so, and is meant.
- **The towed engine was off its tow.** Its plan ran from −2 to +7 along its length about the point it is put at, so the tow line met it two and a half units from its middle. Every kit prop is now built about its middle (`buildKitProp`; the test holds it to a hundredth of its size).
- **The mine’s lamp fits its housing.** It was a glowing ball a third of the mine’s radius, the brightest thing in the frame; it is now 0.14 of the radius, in the housing on the pole, and reads far off by its light through the bloom.
- **What the old had that the new does not.** From Mid up the old cache was the generated canister: stencilled markings, hazard stripes, chipped paint in its own maps. The new container is plainer than that at Ultra (texture 3.22 against 11.01), and darker (mean 45.64 against 131.49): the kit has no decals. It is the same at every level, which the canister was not, and that is the owner’s rule; its markings are [left](../../left/space-exteriors/the-cache-wants-its-markings.md). The old generated mine was likewise busier than the new one close up.
- **None of them throws a shadow on itself.** The map’s shadow covers the ship and a station by it; a mine’s horns and a container’s ribs are lit as if nothing stood over them. [Left](../../left/space-exteriors/the-small-things-throw-no-shadow-on-themselves.md).

Against a photograph: the mine and the engine read as worn steel things under a hard star, the buoy as a small spacecraft; none is at the hangar’s bar close up, for the two reasons above and the plating’s softness at 4K ([left](../../left/space-exteriors/the-platings-detail-close-up.md)).
