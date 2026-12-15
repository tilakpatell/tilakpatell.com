# The flight’s ground, before and after

The pictures and numbers behind the flight-ground lane’s changes (the owner, 2026-12-14: the ground of a generated planet to match Astra’s and go past it, on every level). Each section is one pull request. All of it is software GL (SwiftShader) in a container with no graphics chip: the pictures, draw calls, triangles and textures are real; a frame’s time is the software rasteriser’s, good for one run against another on the same machine and for nothing else. **No frame time here was taken on a real chip.**

Every pair is made by `scripts/flight-ground-shots.mjs` against two dev servers, the left of `main` and the right of the branch, the same planet, the same spot (`@day`: the sun a third of the way down), the page’s clock pinned (`FREEZE=1765700000000`), 1280 × 720:

```sh
OUT=lab/ground LABEL=after QUALITY=low FREEZE=1765700000000 node scripts/flight-ground-shots.mjs e:1,0:0:1@day --views low,foot,feet
```

## The Astra ground on every level (2026-12-14)

`main` at 8debe452 against `claude/flight-ground-every-level`. Selimo (`e:1,0:0:1`, a forest world). On `main` Low drew none of the Astra ground and Mid drew it without its scans; both now draw all of it, from the masters’ own mips.

Low, from 70 m: the bare palette, then the moss, soil and stone of the Astra patch.

![Low from 70 m: main, the branch](every-level-low-low.jpg)

Low, out of the walker’s eyes, looking down: green noise, then the forest floor’s scan at 512.

![Low at the walker’s feet: main, the branch](every-level-feet-low.jpg)

Mid, the same look down: the galaxy’s grass scan, then the forest floor’s scan at 1024 (the plant in the left frame is a kit plant that had come in for that run; the ground is the comparison).

![Mid at the walker’s feet: main, the branch](every-level-feet-mid.jpg)

What a level fetches for the ground, from the files (`ls -l public/astra/`):

| level | the pair | bytes, the heaviest pair |
| --- | --- | --- |
| High, Ultra | the 4096 masters, as before | 19,007,666 (the molten pair) |
| Mid, and any level by touch | `-md`, 1024 | 1,308,528 (the forest pair) |
| Low | `-sm`, 512 | 305,846 (the forest pair) |

The frame, `main` then the branch, the median of sixty frames, each run twice on an idle machine and the two agreeing to the millisecond:

| view | draw calls | triangles | textures | software GL, a frame |
| --- | --- | --- | --- | --- |
| Low, 70 m | 97 → 97 | 1,121,425 → 1,121,425 | 16 → 18 | 250 → 367 ms |
| Low, the feet | 41 → 40 | 978,948 → 971,640 | 16 → 18 | 167 → 417 ms |
| Mid, the feet | 49 → 49 | 1,535,374 → 1,535,374 | 30 → 36 | 300 → 717 ms |

So no draw call and no triangle is added; the cost is in the ground’s pixels: the scan’s nine reads a projection (three of the noise that turns each cell, six of the pair). Software GL makes a texture read far dearer against the rest of a frame than a graphics chip does, so the 2.4 to 2.5 times on the closest view is an upper bound of a kind, not a forecast. High and Ultra are as they were (the same maps, the same range): not shot again.

Not measured: any real chip. Owed: Low and Mid on an integrated chip and a tablet, walking, with `scripts/perf-probe.mjs`.
