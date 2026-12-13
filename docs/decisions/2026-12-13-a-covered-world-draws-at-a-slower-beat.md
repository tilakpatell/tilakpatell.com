# A world under a cover that hides the whole page draws at every fourth beat

## Context

The 3D side’s render performance design (`docs/superpowers/specs/2026-12-13-universe-render-performance.md`, “The owner’s to decide”) found that while a jump’s dark, the view’s veil or the entry film covers the whole page, the world runtime still steps and draws the world under it every beat (`src/runtime/runtime.js`), and the film did not say it covered anything. Nobody sees those draws; the chip they hold is the one the cover’s own animation wants. The runtime’s standing rule was “a world draws every frame on screen unless its `wants()` says no” (`docs/superpowers/HANDOFF-runtime.md`, the owner’s rules). The owner, asked, answered on 2026-12-13: “go with your recommendations on all the open decisions”, and the recommendation was yes, on conditions.

## Decision

Under a cover that hides the whole page, a world is drawn at every fourth beat; its step, its input and its sound keep every beat. The conditions:

1. **Only a whole cover.** An owner says so through `src/lib/screenCover.js`’s `setScreenOpaque`, apart from `setScreenCover` (which only lets the frames go by unjudged): the jump while its dark is total (from the jump till 100 ms before the tunnel opens; not the portals’ crossings; its say waits for pull request #2101’s rewrite of the overlay to merge, the runtime hand-off has it), the view’s veil from the end of its fade in till 100 ms before it lifts (`ViewWay.jsx`), the entry film’s sheet till its dissolve begins (`cutscene/Scene.jsx`, said off before the dissolve’s first frame is painted). Never a fading or partial one.
2. **The picture lifted off is fresh.** The say goes off before the cover starts to clear, and the first beat after it is drawn whatever the count, so a world is back at every beat before anything of it shows. A world’s first frame, and a frame a snapshot or a copy is taken of, are drawn under a cover all the same.
3. **Time is kept.** A draw is given the time since the last one drawn, so what moves in a draw moves as far.
4. **Only a world that steps apart from its draw.** A world with no `step` of its own does its simulation in its draw (the `fromScene` modules, the universe map, the galaxy and its surfaces and the curve, and any other world with no `step`, such as the Road), so thinning its draw would thin its simulation; it is drawn every beat, as before, until it is split.
5. **`wants()` still wins.** A world that asks for no frames gets none; the beat only thins what it asks for. The cadence’s judge is not told of a beat whose draw went by.

`src/runtime/coverBeat.js` (tested) holds the count. The rule in the runtime’s hand-off now reads: a world draws every frame on screen unless its `wants()` says no, or a cover hides the whole page, when it draws every fourth.

## Consequences

Under the film (seconds to tens of seconds while Hogwarts is made behind it) and a jump’s tunnel over a world that steps, the chip draws a quarter of the world’s frames, and the cover’s own animation has the rest. Measured in headless Chromium (software GL, so counts, not times; [the record](../superpowers/landed/runtime.md)), the world’s draws over its frames under each cover, `main` then after: the sheet over Hogwarts as it is made (the Falcon’s way in: this Chromium has no H.264, so the film itself cannot play, but its sheet and its say are the same) 3 of 7 after (the map under it before Hogwarts mounts, a `fromScene` world, 12 of 12 both times); the Death Star’s own jump, all its frames drawn on `main` (23 of 23 on a desktop, 20 of 21 on a tablet), 3 of 9 and 2 of 5 across its whole dark with the jump’s say wired in (counted before it was held back for #2101); the view’s veil 8 of 8 both times, the map being the only world under it. Every stretch began and ended with a drawn frame, and a frame-by-frame capture of each lift showed no stale or blank world. On a chip at 60 frames a second, a quarter is 15 draws a second under the cover. Under the veil and the galaxy’s own jumps nothing changes until those worlds step apart from their draw (the runtime hand-off’s lane P2). A world with a `step` that also does work in its draw (a mixer advanced there, a reading taken) does it a quarter as often under a cover, with the time carried; Hogwarts already carries its own (`drawDt`). The crossings at the great portals are not thinned: their cover is the portal’s own picture.

## Revisit when

A frame-by-frame capture on a real chip shows a stale or blank world frame as a cover lifts; a cover is added that hides the page whole (it says so with `setScreenOpaque`); or a world is found that keeps time by its draws.
