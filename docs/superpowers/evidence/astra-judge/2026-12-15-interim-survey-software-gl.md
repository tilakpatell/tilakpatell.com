# Astra judge, interim survey in software GL (2026-12-15, work in progress)

Branch `claude/astra-judge-survey` (PR #2712), on `main` at 05e61316 with the judge's scripts merged in. Astra as `main` draws it (`src/astra/`, every elevation switch off: `cover`, `plants`, `clouds`, `air`, relief and drainage all at their defaults). 512 x 288, SwiftShader, three jobs.

**Not the verdict.** The orchestrator ruled that the verdict, which gates the `ASTRA_WORLDS` flip (#2698), is made on real-GPU frames at Ultra 3,840 px (the owner's RTX 5090, `scripts/desktop/proof.mjs`), not on software GL. These numbers are the starting point for the lanes that fix the faults.

## What ran

```
node scripts/astra-judge.mjs --jobs 3 --keep --shots ultra-orbit-noon,ultra-high-noon,ultra-low-noon,ultra-foot-noon,ultra-foot-dusk,low-high-noon,low-foot-noon,shimmer-a,shimmer-still,shimmer-moved
node scripts/astra-judge-measure.mjs
```

12 of the 30 worlds finished (pelara-jungle, -forest, -taiga, -savanna, -desert, -tundra, -glacier, -alpine, -coast, vey-volcanic, asiavan, superearth-ocean) before the run was stopped: the container killed a worker for memory, then the owner's usage stop. pelara-grassland and pelara-ocean failed on a 30 s page load under three jobs (`page.goto` now waits up to 10 minutes). `faults.json` and `faults.md` beside this note are that run's: 73 faults, 29 high, 44 medium.

## The two old high faults, on today's `main`

1. **Grey haze at 60 km: still stands.** Chroma at 60 km is 0.14x to 0.35x the ISS photographs' (pelara-tundra 1.2 against 8.4; pelara-glacier 1.6 against 10.4; pelara-taiga 2.2 against 12.0; pelara-forest 4.3 against 12.0). The threshold is 0.54x. Low matches Ultra (0.15x to 0.35x), so it is the picture, not a level. At 2 km it is worse: pelara-tundra 0.11x, pelara-taiga 0.30x. The ground at 2 km reads as fog with no relief or cover on every vegetated site. The land at 60 km has a lavender-pink cast (pelara-savanna Lab b -17.6 against the photographs' -2.8). Lanes: ground lighting and the air (clouds). The `air`/`clouds` fix (#2641) is behind its switch and was not judged here.
2. **Tree scale: still stands with `plants` off.** Pond cypress 60% (8.9 m against 15 to 25 m), Maple 68%, Red oak 73%, Ash 75%, Water tupelo 77%. The fix is behind `plants` (verified earlier at 0.95 or more); off is unchanged. Lane: ground cover.

## Other faults, provisional

- **Shimmer at 2 km**: 54% to 93% of fine detail changes across a 0.23 degree turn on nine of twelve worlds. The still recapture changed nothing (0%), so the clock does not run between frames and wind is not in it. At 512 px a 0.23 degree turn is under a pixel, so this needs the 3,840 px real-GPU frames before it is ranked. Lanes: ground shape and ground cover.
- **pelara-coast on foot**: a straight edge across 52% to 78% of the frame and a 12 px repetition. This is a tiled, axis-aligned ground pattern. Lane: ground shape.
- **No fall-off on the far ground on foot** (superearth-ocean, pelara-tundra, pelara-desert at dusk). Lane: weather and air.
- **Colour**: pelara-desert on foot is 2.7x the photographs' chroma, with a yellow cast (b 24 against 4). superearth-ocean at 60 km is 2.5x, too blue. Lanes: ground lighting and sea.
- **Silhouettes**: foliage crushed black on foot (0.06% to 0.15%; the threshold is 0.05%). Lane: ground lighting and cover; the `plants` fix was not judged.

## What software GL can and cannot show

Software GL can show colour and haze chroma, casts, aerial fall-off, tree heights, tiling and straight edges, clipping and crushed blacks: these are the same on any chip. It cannot settle shimmer and aliasing (the resolution is too low and there is no temporal AA history at speed), texture sharpness at 4K, frame time, or anything that differs on a real driver. Those wait for the 5090.

## Next

1. On the 5090: the two old-fault worlds (pelara-taiga, pelara-forest), at orbit, 60 km, 2 km and foot, Ultra at 3,840 px, with `main`'s defaults and with `--elevate air,clouds,plants`.
2. The other 28 in batches of three or four a run.
3. Then the ranked list, the sentence on high faults, the sheets, and a file a fault under `docs/superpowers/left/orbit-planets/`.
