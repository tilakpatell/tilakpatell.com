# Deep space: inside a nebula, a dim glow with dark lanes (2026-12-15)

The orchestrator, on the heart pair of #2586: the after was “one bright teal veil filling the whole screen”. A nebula’s gas is so thin that from inside it you see almost nothing in front of you: a dim glow with dark lanes, its threads and its lit star standing out, the stars sharp through it. `before` is `main` at `0c239e1f` (with the outline), `after` the branch `claude/deep-space-nebula-inside`, by `node scripts/nebula-look.mjs --quality <high|low> --radii 0.85,0.3 --inside no --frames 1`.

| | High | Low |
| --- | --- | --- |
| four in one: top row just inside the edge (0.85 radii), bottom row near the heart (0.3); before left, after right | `nebula-inside.jpg` | `nebula-inside-low.jpg` |

A real one to hold it against: the Orion Nebula, ESA/Hubble, `esahubble.org/images/heic0601a`.

The cause: the eye adapted to the glow round it by half at the heart (`rules.js`’s `adaptGain`), so the long, even columns of gas every way filled the frame near the top of the tone curve. Now it adapts by Weber’s law, a quarter at the heart (`ADAPT` 3): unchanged far off (0.99 at ten radii), 0.8 at two radii, 0.4 at the skin.

`scripts/nebula-check.mjs`’s new measure, `heart`, on Low: at 0.3 radii the frame keeps a third of the dark pixels (under 40 of 255) it has with the nebulae hidden (nothing lifting the blacks), and 0.6 of the contrast of the rim, the frame where the eye is first a quarter deep in the gas on the same line (0.4 radii on this one, since the outline). After: 0.378 dark against 0.967 bare (39 %), contrast 0.427 against 0.466: passes, with parallax, roll, inside, edge and round. Main’s figures under this final form are still to be measured (the session stopped); by the pictures, its heart is 2 to 3 % dark (`nebula-inside*.jpg`). Software GL in headless Chromium; no GPU.

Seen while shooting, not this lane’s: on `main`, a soft green rectangle in the Cradle’s view on Low, which stays with the nebulae hidden (another sky layer).
