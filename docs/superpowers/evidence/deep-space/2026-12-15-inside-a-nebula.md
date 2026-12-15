# Deep space: inside a nebula, a dim glow with dark lanes (2026-12-15)

The orchestrator, on the heart pair of #2586: the after was “one bright teal veil filling the whole screen”. A nebula’s gas is so thin that from inside it you see almost nothing in front of you: a dim glow with dark lanes, its threads and its lit star standing out, the stars sharp through it. `before` is `main` at `1eaab487`, `after` the branch `claude/deep-space-nebula-inside`, by `node scripts/nebula-look.mjs --quality <high|low> --radii 0.85,0.3 --inside no --frames 1`.

| | High | Low |
| --- | --- | --- |
| four in one: top row just inside the edge (0.85 radii), bottom row near the heart (0.3); before left, after right | `nebula-inside.jpg` | `nebula-inside-low.jpg` |

A real one to hold it against: the Orion Nebula, ESA/Hubble, `esahubble.org/images/heic0601a`.

The cause: the eye adapted to the glow round it by half at the heart (`rules.js`’s `adaptGain`), so the long, even columns of gas every way filled the frame near the top of the tone curve. Now it adapts by Weber’s law, a quarter at the heart (`ADAPT` 3): unchanged far off (0.99 at ten radii), 0.8 at two radii, 0.4 at the skin.

`scripts/nebula-check.mjs`’s new measure, `heart`, on Low: the frame at 0.3 radii keeps 0.6 of the contrast (the luminance’s spread over its mean) of the frame at 0.85, and a third of its dark share (under 40 of 255).

| | contrast, 0.85 → 0.3 | dark share, 0.85 → 0.3 | `heart` |
| --- | --- | --- | --- |
| before | 0.400 → 0.220 (0.55) | 0.060 → 0.001 (2 %) | fails |
| after | 0.546 → 0.359 (0.66) | 0.233 → 0.113 (48 %) | passes |

Parallax, roll, inside and edge pass on both. Software GL in headless Chromium; no GPU.

Seen while shooting, not this lane’s: on `main`, a soft green rectangle in the Cradle’s view on Low, which stays with the nebulae hidden (another sky layer).
