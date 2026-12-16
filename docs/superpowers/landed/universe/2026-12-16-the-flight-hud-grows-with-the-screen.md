# The flight HUD grows with the screen

On 2026-12-16, `claude/flight-hud-scales` gave the flight HUD of both maps one scale.

The first frames of the fight from the owner’s RTX 5090 at 3840 by 2160 (run 49655644295) showed it: the flight panel about a tenth of the screen wide, the reticle some 14 px across and the lock’s name about 9 px tall, unreadable. Every size was a bare pixel count or a rem, the same at 1280 wide and at 3840.

Now `--hud-zoom` on `:root` (`src/runtime/hud/flight/flight.css`) is 1 up to a 1080p view and a third more a step: 1.33 from 2400 by 1200, 1.67 from 3000 by 1500, 2 from 3600 by 1800 (both sides needed, so a tall narrow window is not scaled; each step leaves room for a browser’s bars). One rule zooms every part over the map a pilot reads or presses: the panel, the touch controls, the top row, the comms, the hold, the prompt, the altitude, the wanted strip, and the galaxy’s war line and buttons. The overlay is not zoomed, because the frame loop places its marks in the view’s pixels: its marks take the scale through `--sight-u`, which was the height over 1080 and is now the same steps, and its words through the label’s size.

Read off the universe map at Low in software GL by `scripts/flight-hud-scale-check.mjs` (new):

| view | scale | reticle’s box | the pick’s least | the panel | smallest type |
| --- | --- | --- | --- | --- | --- |
| 1280 × 720 | 1 | 56 px | 18 px | 421 px, 32.9% of the width | 11.2 px |
| 1920 × 1080 | 1 | 56 px | 18 px | 421 px, 21.9% | 11.2 px |
| 2560 × 1440 | 1.33 | 74.7 px | 24 px | 559 px, 21.8% | 14.9 px |
| 3840 × 2160 | 2 | 112 px | 36 px | 842 px, 21.9% | 22.4 px |

The smallest type is the radar’s “Scan”, at the 0.7 rem floor times the scale at every size. `sight.test.js` holds the steps, the views that must not be scaled (a tablet either way up, a wide short window) and the list of parts.

Not measured: the galaxy (its parts are in the rule; the script opens the universe map only), a tablet’s touch controls (a tablet is at scale 1), and any of the layout checks (`hud-overlap-check.mjs`, `touch-flight-check.mjs`, `devices-check.mjs`), none of which opens a view past 1080p as far as this change knows. Not on a real GPU.

Left: [what over the map does not grow yet](../../left/universe-flight/the-hud-scale-what-does-not-grow.md).
