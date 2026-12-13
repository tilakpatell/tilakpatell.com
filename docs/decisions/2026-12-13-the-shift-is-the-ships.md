# The HUD’s shift to a new skin plays the ship’s own scene, not a rain of code

## Context

The owner, 2026-12-13: “Get rid of the matrix shift when we switch GUI made it more based on the theme of the vehicle and improve the performance.” Then, seeing a first pass of plain sweeps and rings: “make the themed switch better and more like their theme not just basic but also perfrmant not laggy at all.”

The shift came from [the universe wears a character](2026-12-07-the-universe-wears-a-character.md) and was made gentler in [the shift is a dissolve](2026-12-07-the-shift-is-a-dissolve.md). It had three parts, and each one cost something:

- **A rain of code.** About 36 columns of glyphs at 1280 px (one every 36 px), each a run of 10 to 25 characters with a glowing head. They were blended (`mix-blend-mode: screen`) over the canvas and masked top and bottom.
- **A blur on every part as it faded.** `filter: opacity() blur(3px) brightness()` on the twelve parts in `PARTS`, the nav map among them, redrawn every frame of the fade.
- **A half-second colour ease on every element under those parts.** A rule set it on each element and its `::before` and `::after` for the whole shift, so the swap repainted the whole HUD for half a second.

These were measured on the shift’s effect alone, on a page of twelve HUD-sized panels with no 3D, five shifts each in headless Chromium in software GL. The old effect drew 35 to 39 frames a second. The renderer spent 280 ms on style, 12 ms on layout and 17 ms on paint. In the real app (`node scripts/hud-shift-check.mjs`’s flight into Hogwarts’ region and out, four shifts) the shift spent 87 ms of style, 17 ms of layout and 13 ms of paint each.

## Decision

**The scene is the ship’s you fly** (`universe/hudSkin.js`’s `SHIFT_STYLE` and `shiftStyle`, tested; `hudSkin()` now also returns the ship’s `dress`). Each one is played over the fading HUD (`universe/shiftPieces.js` says what it’s made of, `universe/shift.css` draws and moves it):

- **The cruiser.** Rick’s portal springs open: a green disc, a lit rim, its light and dark spiral arms turning against each other, goo splashing off it. It snaps shut as the HUD comes back through.
- **The X-wing.** The targeting computer comes up: scanlines and a darkened edge, its line sweeping the screen, a ticked reticle spinning in, an inner ring of arcs, four crosshairs closing, a bracket locking in each corner and an orange lock that blinks as the HUD returns.
- **The Falcon.** Lightspeed: 28 stars stretch into streaks round a blue tunnel, a flash as it jumps, and the streaks fly past and out.
- **The RV.** The show’s green element tiles (Br, Ba, C, H, N, Hg) pop up through the desert’s yellow haze, blue crystals glint, and the cook’s smoke rises and takes them.
- **No ship.** A sheen crosses the house glass, its edge bright and a fainter one behind it.

The scene belongs to the ship flown when the shift starts. If you switch ships, it is the new ship’s. It doesn’t change partway through.

**It costs the page almost nothing:**

- A scene is small elements, each drawn once, that only move and fade (`transform` and `opacity`), which the compositor does without the page. There’s no blend mode, filter or layout, and nothing is drawn again as it plays. The spirals are shapes in an SVG, drawn once at the size they open to.
- What makes a piece differ from the next (its angle, length, place, start, which corner it mirrors into) is set on it as a plain property (`rotate`, `scale`, `left`, `width`, `--d`) by `shiftPieces.js`, never in a keyframe. Every keyframe is the same for its kind, so the compositor can run it alone.
- A piece that grows is drawn at its largest and starts scaled down. It is never scaled past 1, because the browser draws a layer at the largest scale it will be shown at.
- No scene stacks more than one layer the size of the screen. The X-wing’s brackets are four corner pieces, and its sweep is a band a quarter of the screen high.
- The parts fade by `filter: opacity()` alone, with no blur.
- No colour is eased under the HUD. The new skin goes on while the parts are faint, so there is nothing to see change.

The timing, the order (down, then the swap once faint, then back up), `shiftFor` and reduced motion all stay as the dissolve decided.

## Consequences

- On the same panel page, five shifts of each scene draw 60 frames a second, against 35 to 39 for the rain (the X-wing’s 59.7 to 60, once its brackets and sweep stopped covering the screen; 52 to 54 before). Raster work, done once a shift on the raster threads, is 6 ms a shift for the sheen, 10 for the jump, 12 for the tiles, 23 for the portal and 36 for the scan (headless Chromium, software GL). In the real app (four shifts into Hogwarts’ region and out) the Falcon’s scene, the most pieces, spends 55 ms of style, 8 ms of layout and 8 ms of paint a shift, against 87, 17 and 13 for the rain.
- `hud-shift-check.mjs` passes, with the skin put on at 0.05 and one shift for each region.
- The world you fly into still dresses the HUD that comes back up. The scene only says whose ship carried you there.
- A new ship’s dress needs a scene: a style in `SHIFT_STYLE`, its pieces in `shiftPieces.js` and their drawing and keyframes in `shift.css`. The tests (`hudSkin.test.js`, `shiftPieces.test.js`) fail until all three are there. They also fail on:
  - a keyframe with anything but `transform` and `opacity`;
  - a keyframe that reads a property;
  - a scale past 1;
  - a blend, a filter or a lit text.

## Revisit when

- The owner wants the scene to be the world’s you enter rather than the ship’s.
- A supported tablet drops a frame in a scene. Its screen-sized layer (the scan’s lines, the haze) goes first, then its biggest disc is drawn smaller.
