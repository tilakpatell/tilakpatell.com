# The HUD’s shift to a new skin plays the ship’s own motion, not a rain of code

## Context

The owner, 2026-12-13: “Get rid of the matrix shift when we switch GUI made it more based on the theme of the vehicle and improve the performance.”

The shift came from [the universe wears a character](2026-12-07-the-universe-wears-a-character.md) and was made gentler in [the shift is a dissolve](2026-12-07-the-shift-is-a-dissolve.md). It had three parts, and each one cost something:

- **A rain of code.** About 36 columns of glyphs at 1280 px (one every 36 px), each a run of 10 to 25 characters with a glowing head. They were blended (`mix-blend-mode: screen`) over the canvas and masked top and bottom.
- **A blur on every part as it faded.** `filter: opacity() blur(3px) brightness()` on the twelve parts in `PARTS`, the nav map among them, redrawn every frame of the fade.
- **A half-second colour ease on every element under those parts.** A rule set it on each element and its `::before` and `::after` for the whole shift, so the swap repainted the whole HUD for half a second.

These were measured on the shift’s effect alone, on a page of twelve HUD-sized panels with no 3D, five shifts each in headless Chromium in software GL. The old effect drew 35 to 39 frames a second. The renderer spent 280 ms on style, 12 ms on layout and 17 ms on paint. In the real app (`node scripts/hud-shift-check.mjs`’s flight into Hogwarts’ region and out, four shifts) the shift spent 87 ms of style, 17 ms of layout and 13 ms of paint each.

## Decision

**The motion is the ship’s you fly** (`universe/hudSkin.js`’s `SHIFT_STYLE` and `shiftStyle`, tested; `hudSkin()` now also returns the ship’s `dress`). Each one plays in that ship’s colour (`universe/shift.css`):

- The cruiser opens a portal. Its green ring swirls out from the middle.
- The X-wing scans. The targeting computer’s line sweeps down the screen twice, and its brackets close in and lock.
- The Falcon jumps to lightspeed. Streaks stretch out, with a flash at the swap.
- The RV’s lab tiles rise through the cook’s blue haze.
- With no ship, a sheen of light crosses.

The motion belongs to the ship flown when the shift starts. If you switch ships, it is the new ship’s. It doesn’t change partway through.

**It costs the page almost nothing:**

- The motion is one element (`.hud-shift`) with two layers. Each layer is drawn once and then only moves and fades (`transform` and `opacity`), which the compositor does without the page. There’s no text, blend mode, filter or layout.
- A layer that grows is drawn at its largest and starts scaled down. It is never scaled past 1, because the browser draws a layer at the largest scale it will be shown at.
- The parts fade by `filter: opacity()` alone, with no blur.
- No colour is eased under the HUD. The new skin goes on while the parts are faint, so there is nothing to see change.

The timing, the order (down, then the swap once faint, then back up), `shiftFor` and reduced motion all stay as the dissolve decided.

## Consequences

- On the same panel page the new effect draws 58 to 59 frames a second (the screen’s 60), with 120 ms of style, 2 ms of layout and 2 ms of paint over five shifts. In the real app each shift spends 46 ms of style, 9 ms of layout and 6 ms of paint. `hud-shift-check.mjs` passes: the skin goes on at 0.05, with one shift for each region.
- What moved off the page is raster work. It is done once a shift on the raster threads: about 13 ms for the scan, 7 for the sheen, 21 for the tiles, 50 for the portal and 58 for the jump, all in software. The portal’s and the jump’s gradients over a screen-sized disc are the dearest.
- The world you fly into still dresses the HUD that comes back up. The motion only says whose ship carried you there.
- A new ship’s dress needs a motion: a style in `SHIFT_STYLE`, its keyframes and its colour in `shift.css`. The tests fail until all three are there. They also fail on a keyframe with anything but `transform` and `opacity`, or a scale past 1.

## Revisit when

- The owner wants the motion to be the world’s you enter rather than the ship’s.
- A supported tablet drops a frame in the portal or the jump. Their discs are then drawn smaller, or as one gradient.
