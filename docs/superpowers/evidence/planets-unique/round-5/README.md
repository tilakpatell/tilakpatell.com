# No two generated planets alike, round 5: a giant’s pole and its ovals

Lane P1’s fifth round, 2026-12-06: the coordinator’s polish notes on round 3. Every picture is headless software GL’s (SwiftShader), and every count here is exact.

## The pictures

| | picture |
| --- | --- |
| close in, 400 px each, before over after: Veehai’s pole hexagon (`--aim pole`) and Neifouhaeo’s chain of ovals (`--aim chain`) | [close-mid.jpg](close-mid.jpg) |
| twelve generated giants and ringed worlds, after, at mid | [giants-mid.jpg](giants-mid.jpg) |

The before is `main` at `a78885a5`. The sheets come from `node scripts/planet-look-sheet.mjs --mode giants --count 2 --names Veehai,Neifouhaeo --aim pole,chain --disc 400 --tier mid` and `--mode giants --count 12 --tier mid`.

**What to look for:**

- **The pole.** Before, the bands’ turbulence showed through inside the hexagon as a dark, ragged blotch: the stain. After, a round, calm vortex lies over the bands there. Its tone (between the giant’s first and third bands) fades softly from the middle out, so its edge is round, never the hexagon’s. Three slow arms wind in, gone where they get finer than the pixel, round a small dark eye. The jet is drawn as it was.
- **The ovals.** Before, a chain’s ovals were copies. After, each oval takes its own size and core whiteness, a seeded ±20 %. Both come from its place in the chain and the giant’s storm longitude (a golden-ratio step, the same on both renderers), so there is no new uniform or param.

## The canon giants, unchanged

The canon giants were rendered at the same pose before and after: Endor’s giant, Yavin, Bespin and a belt’s dust disc. They were compared byte for byte: **0 of 120,000 bytes differ** on each. Every term reads `pack`, which is 0 on every canon giant. The gas shader’s text did change, so `bodySkin.test.js`’s two gas hashes and `bodies.fixture.json`’s Bespin case are renewed, with a note.

## The node renderer

`galaxy/nodes/bodyFamilies.js` carries the same terms, line for line. On `scripts/twin-parity.mjs galaxy-bodies`, `giant-face` (every pack term on, seen from above its pole) scores 57.0 dB with 0.00 % off. Every canon case is as it was (`yavin-giant` 56.9 dB).

## The frame

These are shader terms only. There is no new geometry, draw, uniform, texture or shader variant: the gas program is still one, with the same defines. The extra work is a handful of arithmetic per pixel inside the hexagon and per oval.

## Not checked

- A real graphics chip, or the high and ultra tiers beyond what the parity cases draw.
