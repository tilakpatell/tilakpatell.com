# The developed frame: before and after

Vaemalo (`e:1,0:0:6`, desert) at the spot under its noon sun, 2,500 m up looking across the sun (the survey’s `high` view: no landing, the same camera in every run), 1280 × 720, Playwright’s Chromium on SwiftShader, four cores, 2026-12-15. Before is `origin/main` at 2670cd06; after is `claude/flight-light-chain`, forced to develop with `?develop` (a software renderer is not developed by default, below). The pictures beside this file: `2026-12-15-developed-high-{before,after}.jpg` and `2026-12-15-developed-low-{before,after}.jpg`.

```
BASE=<main's dev server> OUT=lab/dev QUALITY=high LABEL=before FREEZE=1797000000000 node scripts/flight-survey-shot.mjs e:1,0:0:6@noon --views high
DEVELOP=1 BASE=<the branch's> OUT=lab/dev QUALITY=high LABEL=after FREEZE=1797000000000 node scripts/flight-survey-shot.mjs e:1,0:0:6@noon --views high
```

## Numbers

Draw calls and triangles a frame, every pass counted (the survey counts a chained frame whole since this change); the median of twenty frames under SwiftShader, a count of work and never a chip’s time.

| level | before: calls, triangles, ms | after: calls, triangles, ms |
| --- | --- | --- |
| High | 70, 2.30 M, 1,583 | 81, 2.32 M, 1,833 |
| Low | 70, 1.04 M, 433 | 80, 1.04 M, 617 |

The added calls are the chain’s: the veil’s mips (five down and four up on High, four down and two up on Low), the one last draw and, on Low, SMAA’s passes (this run predates the chain giving none to a row with no anti-aliasing, and was forced to develop). Texture reads a drawn pixel for the develop, counted (`develop.js`’s `tapsOf`): Ultra 19.7, High 19.7, Mid 11.6, Low 5.9.

Which pass costs it at Low, from the same view, turning one off at a time (`__FLIGHT__.post()`), with #2551 merged into both sides: main 175 ms; the branch 417, of which the veil, the local exposure and the grade together are within the noise (417 with them, 400 without), and the chain itself (a half-float target and one full-screen pass) is the rest: 250 with the last pass off and the scene drawn straight to the canvas. SMAA was 80 more before the chain gave none to a row with no anti-aliasing.

The shared world’s check (`RELAY=fake node scripts/online-check.mjs --fly`, two pages at Low, with #2551): Bravo shot the turret down in 29.3 s on main, 55.9 s on the branch developed, and 30.5 s on the branch as it stands (a software renderer draws straight to the canvas, `lightRules.js`’s `develops`). All three ALL OK here; by #2551’s measure 32 s here was over 120 s on CI’s runner.

## What the pictures show

- **High.** The far ground fades into the dome’s own horizon, where before a pale haze met a bluer sky in a band; the rocks below are blued by the 2.5 km of air between, as in a photograph from that height; the sky is deeper. The sand keeps its ripples.
- **Tatooine** (an authored planet, its painted dome: `dome.js`; `--views low`, 220 m up where it spawns, High; `2026-12-15-developed-tatooine-{before,after}.jpg`; 409 to 421 calls). The dome keeps the colours it was painted in; the sand reads as sand where before it was a washed, near-white cream, and the far dunes meet the sky with no band. The two runs’ heights differ by 18 m (the survey puts the ship at its spawn’s own height).
- **Low.** A dust event is up in both runs (the same weather): the developed frame is warmer and deeper in the dust, the ship the same.

The landed views (`--views landed,low`) were shot too at noon and dusk, High and Low, and are not kept: landing puts the ship down a little differently each run, and at dusk a sandstorm came up in one run and not the other, so the cameras and the weather did not match.

## Owed

A graphics chip: nothing here is a chip’s time. The local exposure has no edge-aware filter; a halo at a hull against the sky is to be looked for on a real screen. Hoth, and the other authored planets, are not shot.
