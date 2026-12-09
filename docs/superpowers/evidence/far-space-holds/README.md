# Far space holds: the uploads counted again, and a long jump’s landing let go by the pace

2026-12-09, `claude/serene-clarke-f0027p`, on `main` at `99883512` (lane 1 of [the hand-off](../../HANDOFF-docks.md), part A of [the design](../../specs/2026-12-09-docks-stations-and-far-space-design.md)). It answers [far from home](../far-from-home/README.md), which is dated and stays as it was: two of its numbers were the recorder’s error, and this says which and what they are. The owner: “When i juped really far from home the game got really laggy and background got weird etc.”

## The buffer uploads were counted twenty-fold

`scripts/lib/perf-recorder.mjs` wraps the page’s WebGL calls and adds up what each frame uploads. Its `bufferSubData` counted the whole array handed in. three.js sends only the changed range of an attribute (`addUpdateRange`) as `bufferSubData(target, offset, array, srcOffset, length)`, `srcOffset` and `length` in elements, so a frame that sent a few kilobytes of the far stars’ 314 KB attribute was counted as the whole 314 KB, as many times as the range was sent. It now counts `length` elements, or the array from `srcOffset` when no length is given. Every script that reads the recorder counts the same from here on (`scripts/perf-probe.mjs`, `scripts/hogwarts-check.mjs`, `scripts/hogwarts-castle-shots.mjs`).

Probe 6 is far from home’s probe 2 again, on the same build and pages, with the recorder mended: Playwright against the dev server, Chromium from `scripts/lib/chromium.mjs`, 1280 × 800 at device scale 1, `?quality=mid#/universe`, the X-wing, the parked ship teleported along x with `__universeDebug.teleport`.

| | page ms p50 / p95 / max | worker answers (n, ms) | uploaded a frame | the worst frames |
| --- | --- | --- | --- | --- |
| home, at rest | 18 / 23 / 34 | 15, 1 | 0.1 MB | 34 ms of page work, 0.3 MB of texture, 107 draws |
| home, boosting | 19 / 23 / 24 | 1, 0 | 0.1 MB | nothing over 24 ms |
| 1e7, arrival | 14 / 39 / 102 | 32, 64 | 0.1 to 0.2 MB | a frame of 1,575 ms with 40 ms of page work and a **3 MB** texture, 76 draws (both skies drawn); **102 ms** of page work with a program linked, eight textures and 0.2 MB of buffers; 13 s on, a frame of 813 ms with 3.3 MB of texture (the band made again where the ship is) |
| 1e7, at rest | 7 / 16 / 22 | 0, 0 | 0.1 MB | nothing over 22 ms |
| 1e7, boosting | 9 / 20 / 27 | 0, 0 | 0.1 MB | nothing over 27 ms |
| 3e7, arrival | 7 / 26 / 48 | 33, 86 | 0.1 to 0.2 MB | 48 ms with two programs linked |
| 3e7, boosting | 8 / 16 / 17 | 0, 0 | 0.1 MB | nothing over 17 ms |

So far from home’s “2.6 MB a frame”, at home and far out, is 0.1 MB, and its arrivals’ bursts of 26 to 47 MB are 0.2 MB. Its probe 4 stands: the far stars’ attributes are marked changed every frame (`farStars.js`), but what goes up is a small range of them, and there is nothing there to mend. The rest of it stands too: the 1.5 to 1.9 s frame each long jump lands with is the GPU’s (both skies drawn, the new one’s 3 MB uploaded), then about 100 ms of the page’s own work with a shader linked, and once there the page is no slower than at home (slower at home, with more drawn).

## The pace through a landing: probe 7

The runtime’s pace (`lib/three/pace.js`, through `runtime/quality.js`) steps the picture down when a run of frames comes late, to half size at its last steps, and the universe’s quality steps shed the sky’s effects there (`qualityStep.js`). It climbs back only on a later run with room in it (`universe/module.js`’s `pace`). The galaxy’s jump to hyperspace already lets its frames go by unjudged under its dark (`lib/screenCover.js`); the universe map’s own jump and its landing did not. `src/components/universe/arrivalHold.js` covers the page through the jump and for 2.5 s after it lands, and the same after any frame the ship moves more than a sector, counted from the frame after the landing.

Probe 7, the same set-up, wraps `window.__RUNTIME__.quality.hold` (the runtime calls it each frame a cover is up, `runtime.js`) and teleports 1.5 s in, watching 9 s:

| | `main` (`99883512`) | the hold counted from the landing’s frame (this branch’s first cut) | the hold counted from the frame after (this branch) |
| --- | --- | --- | --- |
| to 1e7: frames in the 7.5 s after | 12 | 13 | 16 |
| to 1e7: frames let go by, and when | 0 | 2, 2.5 to 3.2 s after | 6, 2.2 to 5.0 s after |
| to 3e7: frames in the 7.5 s after | 21 | 17 | 23 |
| to 3e7: frames let go by, and when | 0 | 4, 0.9 to 3.5 s after | 6, 0.8 to 3.4 s after |

On `main` the pace judged every frame of both landings. On this branch it lets them go, from the frame after the landing (the runtime reads the cover a frame late: `scene.js` sets it as it draws) to 2.5 s and the runtime’s own 0.3 s past it. The first cut counted the 2.5 s from the landing’s own frame, and a far landing’s next frame, the one that draws both skies, took most of it (at 1e7 the first frame let go came 2.5 s in and only two were); counted from the frame after, the hold is the same length whatever that frame takes. Frames here are 300 to 500 ms, so the counts are small; on a real chip at 60 a second the same 2.8 s is about 170 frames.

## The word on the HUD

`between-the-galaxies.jpg`: the ship teleported from sector 30, 0, 0 to 31, 0, 0, where home’s band ends (`regionOf.js`’s `galaxyNote`, the first sector out along x whose centre is past `BAND_OUT`’s far end), at 1280 × 800, device scale 2. The prompt line reads “Between the galaxies · the nearest is The Home Galaxy”; the sky behind is the deep field’s galaxies and the gas, no band. Teleported on to the heart of the Ashax Bar, 2,973 sectors out, the scene’s note was “Into The Ashax Bar” (read from `__universeDebug.state.note`; the shot was taken before the slow frames after that jump had drawn it).

## What this does not show

- **The step itself.** In this container every frame is a quarter of a second or more, and the pace takes a gap over 250 ms for a pause and judges nothing (`pace.js`), so it never stepped down here, on either build. What is shown is the runtime holding the pace through the landing on this branch and not on `main`. That the hold keeps the picture sharp on a real chip, where a landing’s frames are 20 to 100 ms and are judged, is read on a laptop and a supported tablet (the hand-off’s lane 1).
- **A real jump.** The probes teleport, which skips the jump’s dark (where `mapSky.js` makes the next sky a face a frame). Whether a real jump still lands with one frame that draws both skies is read with the jump flown, on a real chip.
- Touch: the probes drove the page with the dev hooks.
