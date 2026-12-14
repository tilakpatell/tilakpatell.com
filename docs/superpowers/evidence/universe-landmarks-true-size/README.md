# The landmarks at their true size: before and after

Branch `claude/universe-landmarks-true-size`: `src/components/universe/landmarks.js` holds no star, the Maw or the Lantern at a least size on the sky ([the decision](../../../decisions/2026-12-14-landmarks-at-their-true-size.md)).

## How they were made

2026-12-14, in a container with no graphics chip (SwiftShader), 1280 × 720, High, the pace held at its whole picture:

```
node scripts/universe-check.mjs --url <a dev server> --quality high --level 0 --poses far-rim,maw,overview --frames 3
```

`-before.jpg` is `main` at `d42d1004`; `-after.jpg` is the branch, cut from that `main`.

## The pairs

| the view | what to look at |
| --- | --- |
| `maw-before.jpg`, `maw-after.jpg` | by the Maw: a far sun held at 4 degrees stood behind the hole and was bent into a thick red ring round it; at its true size it is a thin trace. The disk and the shadow are as they were |
| `far-rim-before.jpg`, `far-rim-after.jpg` | across the map from the rim: no sun is held on this part of the sky, so the two are all but the same; the faint glow low on the left is gone |
| `overview-before.jpg`, `overview-after.jpg` | the home system from above: the home sun is the real thing this near and is unchanged |

## What is left

- The far worlds’ own beacons are `farStars.js`’s, changed in #2493 (the stars’ lane), not here.
- A generated sun’s corona sprite (`farStars.js`’s disc kind, 2.6 times its body) is not touched: that file is #2493’s until it lands.
- A star’s glare close to (`sun.js`, `flare.js`, the deep-space stars’ glow quads) is as it was.
- The four places the owner’s remark asks to be checked: by the Maw and across the map are shot here; beside a hand-made world and inside the Curve were not shot (usage), and the rule has no place or tier in it: a landmark’s size is its true angle everywhere.

Draw calls and triangles did not move (the Maw’s view 53 calls before and after).
