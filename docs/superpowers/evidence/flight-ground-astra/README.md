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

## Astra’s erosion field in the flight’s ground (2026-12-14)

`claude/flight-ground-erosion`. Each pair is one frame of one flight: above with the field held at nought, below as the branch draws it (`--without asErode.w`; the ship sinks a little between the two, so the lower frame sits a few pixels lower). The planet’s spot `@day`, 1280 × 720.

```sh
OUT=lab/ground LABEL=erosion QUALITY=high FREEZE=1765700000000 node scripts/flight-ground-shots.mjs e:1,0:0:4@day --views high,mid,low --without asErode.w
```

Taedixa (`e:1,0:0:4`, a rock world with no air), High, from 600 m: smooth dunes, then spurs and furrows across the middle distance.

![Taedixa from 600 m on High: without the field, with it](erosion-600m-high.jpg)

The same from 3,500 m, where the field is the land’s grain to the far edge:

![Taedixa from 3,500 m on High: without, with](erosion-3500m-high.jpg)

And from 70 m, where it has gone from under the ship (it comes in from 220 to 870 m, as in Astra) and shows on the far slopes only:

![Taedixa from 70 m on High: without, with](erosion-70m-high.jpg)

Selimo (`e:1,0:0:1`, a forest world, in rain), High, from 600 m:

![Selimo from 600 m on High: without, with](erosion-600m-high-selimo.jpg)

The frame, the branch as it draws (the field on), software GL:

| view | draw calls | triangles | textures |
| --- | --- | --- | --- |
| Taedixa, High, 3,500 m | 54 | 1,661,738 | 37 |
| Taedixa, High, 600 m | 76 | 1,839,436 | 37 |
| Taedixa, High, 70 m | 88 | 1,950,958 | 37 |

The field is a term in the ground’s own shader: it adds no draw call and no triangle (the two halves of a pair are the same draws), and one texture, which is the orbit view’s where that has already brought it in. The ground’s program reads 10 samplers (`gl.getProgramParameter`, the page’s own program) of the 16 WebGL2 guarantees. The field’s live values on Taedixa: radius 17,596 m, 1.432 tiles a radius (12,288 m a tile), 287 m.

Tried first and dropped: the tile laid as the orbit view lays it (13.9 tiles a radius on Taedixa: a 1.26 km tile, 3.3 m of relief). From 600 and 3,500 m it was a streaky texture; [the decision](../../decisions/2026-12-14-the-grounds-erosion-keeps-astras-metres.md).

Not measured: a frame’s time with and without the field (the two halves of a pair are one flight, a few seconds apart, in software GL), and any real chip. The field costs four reads a plane it reads, on one to three planes, in every ground pixel past 220 m.
