# The ten worlds’ weather: old and new, Ultra and Low

Proof for [the ten worlds’ weather is the forecast’s](../../landed/c137/2026-12-15-the-ten-worlds-weather-is-the-forecasts.md). One sheet a world, four frames each: the old build (`main` at 05e61316) above the new one, Ultra beside Low, all four at the same instant and from the same spot. The instant is one the forecast gives the world the weather its atlas entry describes (`scripts/rm-world-sheets.mjs`’s `SHOWN`, found by `rickmorty/air.js`’s `whenOf` from 2026-12-15 12:00 UTC on), so the old frames show that same second without weather.

**Not finished** (the session stopped to save the owner’s usage, 2026-12-15 16:25 UTC): nine of the ten sheets are here and some of their frames are missing or have a count of 0, as the table says; Bird World was not shot. And the new frames of the eight places in C-137 show the weather too faintly to stand as proof: [what is left](../../left/c137/the-curves-worlds-what-the-weather-lane-leaves.md), item 1, says what to change before they are shot again.

| world (its sheet) | the instant, UTC | the sky as drawn (new, Ultra) | old Ultra | new Ultra | old Low | new Low |
| --- | --- | --- | --- | --- | --- | --- |
| [Gazorpazorp](gazorpazorp.jpg) | 2026-12-19 07:30 | sand 0.48; deck 0.47, sun × 0.69 | shot; its count read 0 (to be shot again) | 298 calls, 2,012,756 tris | 180 calls, 754,472 tris | 180 calls, 756,272 tris |
| Bird World (no sheet yet) |  | not shot | not shot | not shot | not shot | not shot |
| [Earth C-137 (the map’s `cronenberg`)](cronenberg.jpg) | 2026-12-16 03:30 | rain 1.00, pollen 0.00; deck 0.73, sun × 0.35 | 22 calls, 82,003 tris, 763 ms | 23 calls, 82,003 tris, 654 ms | 18 calls, 31,552 tris, 199 ms | 19 calls, 31,552 tris, 194 ms |
| [Planet Squanch](squanch.jpg) | 2026-12-15 19:15 | rain 0.70, spray 1.00; deck 0.48, sun × 0.55 | 22 calls, 82,003 tris, 689 ms | 24 calls, 82,003 tris, 742 ms | 18 calls, 31,552 tris, 212 ms | 20 calls, 31,552 tris, 228 ms |
| [Pluto](pluto.jpg) | 2026-12-23 17:45 | snow 0.70, motes 0.01; deck 0.55, sun × 0.54 | 22 calls, 82,003 tris, 666 ms | 24 calls, 82,003 tris, 775 ms | 18 calls, 31,552 tris, 178 ms | 20 calls, 31,552 tris, 174 ms |
| [Gear World](gearworld.jpg) | 2026-12-15 15:15 | ash 1.00, sand 0.96; deck 0.00, sun × 0.37 | 30 calls, 132,427 tris, 652 ms | 32 calls, 132,427 tris, 688 ms | shot; its count read 0 (to be shot again) | shot; its count read 0 (to be shot again) |
| [The Immortality Field Resort](resort.jpg) | 2026-12-15 13:45 | motes 0.92, pollen 1.00; deck 0.00, sun × 1.00 | 22 calls, 82,003 tris, 694 ms | 24 calls, 82,003 tris, 647 ms | shot; its count read 0 (to be shot again) | shot; its count read 0 (to be shot again) |
| [Nuptia 4](nuptia.jpg) | 2026-12-17 18:30 | pollen 0.00, rain 1.00; deck 0.78, sun × 0.35 | 23 calls, 82,005 tris, 722 ms | 24 calls, 82,005 tris, 687 ms | shot; its count read 0 (to be shot again) | shot; its count read 0 (to be shot again) |
| [The Purge Planet](purge.jpg) | 2026-12-22 11:45 | ash 1.00, sand 0.39; deck 0.00, sun × 0.75 | not shot | 25 calls, 82,531 tris, 671 ms | shot; its count read 0 (to be shot again) | shot; its count read 0 (to be shot again) |
| [Snake Planet](snakeplanet.jpg) | 2026-12-17 15:30 | rain 1.00, pollen 0.00; deck 0.73, sun × 0.35 | 23 calls, 82,015 tris, 610 ms | 24 calls, 82,015 tris, 721 ms | shot; its count read 0 (to be shot again) | 20 calls, 31,564 tris, 208 ms |

`numbers.json` holds every frame’s numbers as measured.

## How to read the numbers

- **Calls and triangles** are the renderer’s own count for the frame shown. The weather is at most two draws a world (`air.js`’s `COST`, held by `air.test.js`), and a particle layer adds no triangles to a C-137 landing’s count (points) and Gazorpazorp’s Low frame gains 1,800 (its sand is 2,400 grains at full strength where it was 400; the small tier draws 45 % of them, two triangles each).
- **Frame times** (the median gap of twenty frames) are software GL’s (SwiftShader, no graphics chip, two pages drawing at once), measured only on C-137’s engine. They compare old with new on this one machine and say nothing about a real chip: that is in [what is left](../../left/c137/the-curves-worlds-what-the-weather-lane-leaves.md).
- **Gazorpazorp and Bird World** are on the galaxy’s surface engine, the other eight on C-137’s cel engine, so their counts are of different scenes. Bird World’s Low frame is over Low’s triangle budget (`src/lib/budgets.js`: 800,000) on the old build too: found here, not changed here.
- The sky as drawn is the page’s own report (`__C137__.api.air()`, `__surfaceDo('air')`, dev builds only): each layer’s share of its full strength, the cloud deck, and what the sun is multiplied by.

## Make them again

```
npx vite --port 5188 --host 127.0.0.1                      # the new build, this checkout
git worktree add ../main-wt 05e61316 && (cd ../main-wt && ln -s ../tilakpatell.com/node_modules . && npx vite --port 5189 --host 127.0.0.1)
node scripts/rm-world-sheets.mjs --old http://127.0.0.1:5189 --new http://127.0.0.1:5188 --old-name "main 05e61316"
```

One world: name it (`node scripts/rm-world-sheets.mjs pluto …`). A surface frame takes four to seven minutes in software GL and a C-137 frame about one; `--jobs 1` where memory is short (two surface pages at once ran this container out of it). `--sheet-only` lays the sheets out again from the frames already shot.
