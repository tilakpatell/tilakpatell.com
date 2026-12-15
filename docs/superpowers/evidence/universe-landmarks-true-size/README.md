# The landmarks at their true size: before and after

Branch `claude/universe-landmarks-true-size`: `src/components/universe/landmarks.js` holds no star, the Maw or the Lantern at a least size on the sky ([the decision](../../../decisions/2026-12-14-landmarks-at-their-true-size.md)).

## How they were made

2026-12-14, in a container with no graphics chip (SwiftShader), 1280 × 720, High, the pace held at its whole picture:

```
node scripts/universe-check.mjs --url <a dev server> --quality high --level 0 --poses far-rim,maw,overview --frames 3
```

`maw-before.jpg` is `main` at `d42d1004`; `maw-after.jpg` is the branch, cut from that `main`.

## The pair

`maw-before.jpg`, `maw-after.jpg`: by the Maw, a far sun held at 4 degrees stood behind the hole and was bent into a thick red ring round it; at its true size it is a thin trace. The disk and the shadow are as they were. Across the map from the rim (`far-rim`) and over the home system (`overview`) the two shots were all but the same and are not kept: no sun is held on that part of the sky, and the home sun this near is the real thing.

A 400 px square round the hole (440, 160), mean r/g/b of 255 and the share of it over 16 and 32:

| | mean | over 16 | over 32 |
| --- | --- | --- | --- |
| before | 52/32/27 | 51.7% | 31.2% |
| after | 41/28/23 | 43.5% | 23.8% |

## What is left

- The far worlds’ own beacons are `farStars.js`’s, changed in #2493 (the stars’ lane), not here.
- A generated sun’s corona sprite (`farStars.js`’s disc kind, 2.6 times its body) is not touched: that file is #2493’s until it lands.
- A star’s glare close to (`sun.js`, `flare.js`, the deep-space stars’ glow quads) is as it was.
- The four places the owner’s remark asks to be checked: by the Maw and across the map were shot; beside a hand-made world and inside the Curve were not shot (usage), and the rule has no place or tier in it: a landmark’s size is its true angle everywhere.

Draw calls and triangles did not move (the Maw’s view 53 calls before and after).
