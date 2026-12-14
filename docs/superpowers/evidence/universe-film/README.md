# The map shot on film: before and after

Pull request #2458 (`claude/universe-film-tone`): the universe map’s last pass maps light through `src/lib/three/filmTone.js`’s curve at one fixed exposure, where it had the Neutral shoulder and an exposure that moved with the sun ([the decision](../../../decisions/2026-12-14-the-map-is-shot-on-film.md)).

## How they were made

2026-12-14, in a container with no graphics chip (SwiftShader: the picture is a chip’s, the frame times are not), 1280 × 720, High, the pace held at its whole picture:

```
node scripts/universe-check.mjs --url <a dev server> --quality high --level 0 --poses overview,station,middleearth-limb,belt --frames 3
```

`-before.jpg` is `main` at `2dca42d4`; `-after.jpg` is the branch. The branch had `main` merged into it between the second and third poses, so the last two afters (`middleearth-limb`, `belt`) also carry what landed on `main` in that half hour. A pose is held, but the rocks, the markers and the worlds go by the clock: `belt` and `middleearth-limb` are the same camera at a different moment.

## The pairs

| the view | what to look at | mean of the picture, r/g/b of 255, before → after |
| --- | --- | --- |
| `station-before.jpg`, `station-after.jpg` | the sun behind the station: flat orange with an even grain before; a hot yellow that rolls to white, its grain kept, after. The hull is brighter (a white face at 0.78 of white) and its shade deeper | 161/131/112 → 167/149/125 |
| `overview-before.jpg`, `overview-after.jpg` | the sun’s disc goes from orange paint to near white at its core; the sky between the stars is darker under the film’s toe | 24/24/25 → 20/19/20 |
| `middleearth-limb-before.jpg`, `middleearth-limb-after.jpg` | the day side has more contrast and the glint on the sea holds a core; the violet rim and the lifted night side are untouched here (pull request #2480) | 63/50/60 → 71/52/64 |
| `belt-before.jpg`, `belt-after.jpg` | the rocks’ lit faces keep their tone and their shade is deeper; the band of the sky is a little darker | 60/54/53 → 52/47/48 |

## What got worse

The faint sky is darker (the overview’s mean falls by a fifth). It is the film’s toe, and it is for the sky’s own gain to answer against `filmTone.js`’s `ASTRA.sky`, not for a lift in the curve.

The draw calls and triangles did not move with the change (station 103 calls and 1.44 M triangles before, 104 and 1.46 M after, the difference the clock’s; belt 60 and 1.28 M, 60 and 1.30 M).
