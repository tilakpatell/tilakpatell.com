# The night side made dark: before and after

Pull request #2480 (`claude/universe-night-side`): a world’s night side takes a fiftieth of its day where it took a seventh, all but neutral, and a hand-made world’s rim keeps a thirtieth of itself there ([the decision](../../../decisions/2026-12-14-the-night-side-is-dark.md)).

## How they were made

2026-12-14, in a container with no graphics chip (SwiftShader: the picture is a chip’s, the frame times are not), 1280 × 720, the pace held at its whole picture:

```
node scripts/universe-check.mjs --url <a dev server> --quality high --level 0 --poses middleearth-night,middleearth-limb,inner-night --frames 3
node scripts/universe-check.mjs --url <a dev server> --quality low --level 0 --poses middleearth-night --frames 3
```

`-before.jpg` is `main` at `af4f52e4` (with the map’s film, #2458); `-after.jpg` is the branch with that `main` merged in. A pose is held but the worlds’ markers go by the clock, so the Ring stands elsewhere in each.

## The pairs

| the view | what to look at | mean of the picture, r/g/b of 255, before → after |
| --- | --- | --- |
| `middleearth-night-before.jpg`, `middleearth-night-after.jpg` | Middle-earth from its dark side, its star at the limb: a second, blue-green day before, its continents plain; a dark disc with a lit ring after | 77/60/79 → 73/54/71 |
| `inner-night-before.jpg`, `inner-night-after.jpg` | a generated giant and its moon against their star: lit navy before; black against the star’s corona after, the far world still lit by day | 39/37/41 → 37/31/26 |
| `middleearth-limb-before.jpg`, `middleearth-limb-after.jpg` | across the terminator: the day side as it was, the night half falls to dark | 70/52/64 → 65/45/57 |
| `middleearth-night-low-before.jpg`, `middleearth-night-low-after.jpg` | the same change on Low | 48/46/54 → 45/43/50 |

## What is left, and what got worse

- The clouds on a hand-made world’s night side are still lit grey: they are a mesh of their own that takes the map’s ambient and fill, which go with the map’s lighting change (the one-picture lane’s), not with this rule.
- The rim is still violet on High; its colour is the air’s shell.
- A world with no air and no lights is hard to find from behind: that is what it is, and the decision says when to reopen it.
- Seen while shooting, not this change’s: Low draws another picture than High at the same camera (a yellow halo for the scattering shell, another sky). The levels’ rule covers it; the shell’s is this lane’s later change.

Draw calls and triangles did not move (High `middleearth-night` 53 calls and 1.30 M triangles before and after; Low 40 and 0.13 M).
