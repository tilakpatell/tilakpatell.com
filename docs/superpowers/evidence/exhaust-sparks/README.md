# Themed exhaust and the shorter burn: the evidence

2026-12-09, `claude/themed-exhaust-sparks` ([the decision](../../../decisions/2026-12-09-exhaust-themed-by-whose-ship.md)). The owner: “Improve the exhaust flames so it looks like sparks are coming out … for star war vehicles its like star wars stuff and for rick and morty its that themed from the vehicle”; of the first take, “I dont think star wars would have like sparks but the rv would and idk if bubbles fit rick and morty”; and of the flame, “dont make the exhuast so long when its super long it looks werid”.

## What the films and the show do

YouTube refused the clips’ download to a script (its bot check, not got round), so the look was read from each clip’s four public preview frames and from ILM’s own account.

- **Star Wars: no sparks.** A sublight engine is a steady glow in its own colour: the Falcon’s blue band, the X-wing’s red-pink engines. ILM on Rogue One’s Blockade Runner ([ILM](https://www.ilm.com/creating-the-blockade-runner-engine-look-for-rogue-one/)): the original film’s hue, an organic flicker inside each engine chamber from helicopter-engine footage, each engine out of step, and a few crisp lens flares like the original X-wing’s. Clips: Star Wars’ own “Luke Skywalker Destroys the Death Star” (`_J3EIFYsRVs`), the Falcon and the TIEs (`XmLPmdaUUdM`, `fBagc1Ww0_Y`), the Battle of Yavin (`3yWrXPck6SI`).
- **Rick and Morty: no bubbles.** Rick’s cruiser’s thrusters are two trash cans on ducts; in Adult Swim’s “Buckle Up, Bitches” (`PuFlV2pB6G0`) and “Flat Tyre In Space” (`IHHYHmf3yx0`) and the others looked at, it flies with no plume to speak of and never bubbles. The show’s mark on its travel is the green portal swirl. No frame showed the cans firing.
- **The RV**: a camper with a rocket strapped on; a rough fire suits it.

## The flame’s length

The longest flame as a share of its ship, at half throttle, full throttle and the full of the boost, read from each handle’s `lengths` over the ship’s length on `scripts/preview/exhaust.html` (`main` 2b9209bc, then this branch):

| ship | half | full | boost, `main` | boost, now |
| --- | --- | --- | --- | --- |
| Falcon (the band’s longest section) | 0.20 | 0.32 | 1.21 | 0.67 |
| X-wing | 0.25 → 0.22 | 0.41 → 0.36 | 1.53 | 0.75 |
| Rick’s cruiser | 0.28 → 0.24 | 0.45 → 0.40 | 1.68 | 0.82 |
| RV | 0.24 | 0.39 | 1.47 | 0.82 |

The Falcon’s and the RV’s cruise are their nozzles’ own (a flame of so many radii), under the cap either way; the X-wing’s and the cruiser’s are the cap’s.

## The frame

One frame of a boost on the universe map at high, software GL, 1280 × 720, `scripts/boost-shots.mjs` (draw calls / triangles; cruise, as the burn lights, held, let go):

| | cruise | lighting | boost | let go |
| --- | --- | --- | --- | --- |
| Falcon, `main` | 99 / 240,273 | 99 / 240,355 | 87 / 187,279 | 56 / 127,101 |
| Falcon, now | 99 / 240,247 | 100 / 240,401 | 87 / 179,985 | 56 / 127,097 |
| cruiser, `main` | 70 / 423,278 | 103 / 397,416 | 95 / 351,700 | 59 / 284,476 |
| cruiser, now | 70 / 423,278 | 105 / 397,430 | 95 / 351,850 | 60 / 284,310 |

The sparks and flares are one instanced draw of two triangles a particle, shown while there are any; the rest of a frame’s calls move with where the ship ends up. The cruiser sat at its start for the cruise (the script timed out waiting for speed, on `main` as here).

## The pictures

- `chase.jpg`: the four ships from the map’s chase seat at a full boost, `main` along the top, this branch below (`scripts/exhaust-clips.mjs`’s page, 640 × 400 each).
- `boost.jpg`: a frame 3.5 s into each clip at the full of the boost, `main` left and this branch right: the Falcon from the chase seat, the X-wing, the cruiser and the RV from a quarter off.

## Remake it

With the dev server up (`npx vite --port 5173`), and `main` served the same way on 5174:

```bash
VIEW=chase WEAVE=0.12 BEFORE=0 node scripts/exhaust-clips.mjs falcon falcon-chase.mp4
```

```bash
PORT=5174 BEFORE=0 node scripts/exhaust-clips.mjs falcon falcon-main.mp4
```

```bash
node scripts/boost-shots.mjs cruiser shots
```
