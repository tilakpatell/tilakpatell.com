# The empty sky at Astra’s level: before and after

Branch `claude/universe-empty-sky`: a body of a region’s gas gives its whole glow only from outside itself ([the decision](../../../decisions/2026-12-14-gas-is-seen-from-outside-itself.md)).

## How they were made

2026-12-14, SwiftShader (no graphics chip), 1280 × 720, the pace held at its whole picture: `node scripts/universe-check.mjs --url <a dev server> --quality high|low --level 0 --poses heartward,middleearth-limb --frames 3`. `heartward-before.jpg` is `main` at `d42d1004`; `heartward-after.jpg` is the branch with that `main` merged in. `sky-astra.jpg` is the vendored Astra viewer’s opening view, controls hidden.

## The numbers

One pair is kept (`heartward`, High); the other squares were measured from shots not kept.

A 300 px square of sky with no body in it, cropped and then averaged, r/g/b of 255.

| the square | before | after | Astra |
| --- | --- | --- | --- |
| `heartward`, High (900, 380) | 106/74/109 | 39/32/34 | its band 34/29/28 |
| `middleearth-limb`, High (960, 400) | 97/63/68 | 47/42/37 | its dark sky 10/9/9 to 17/15/15 |
| `heartward-low`, Low (900, 380) | 78/59/60 | 76/59/58 | |

With the gas given no light at all the first two squares are 28/24/26 and 32/28/29. A region seen from outside (`region-edge`) is unchanged: its cloud 96/73/110 and the sky beside it 10/8/13, before and after.

## A correction

`../universe-beside-astra/README.md` first gave Astra’s sky as 39/39/42 and the map’s as 71/52/63 and 111/73/91: the means of whole pictures, as the crop was not applied before the statistics. It now gives the squares’ figures above.

## What is left

- Low is not changed by this: on `main` at this commit Low still bakes a painted band (`sky/index.js`, `level !== 'low'`); #2493 gives Low the real plate. Measure Low again once it lands.
- Beside Middle-earth the square is still above Astra’s dark sky: neighbouring bodies seen from outside, which the rule leaves as clouds.
- The Curve’s sky was not shot beside it.
