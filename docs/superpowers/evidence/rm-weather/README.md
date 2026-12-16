# The ten worlds’ weather: old and new, Ultra and Low

Proof for [the ten worlds’ weather is the forecast’s](../../landed/c137/2026-12-15-the-ten-worlds-weather-is-the-forecasts.md): one sheet a world, four frames each, the old build (`main` at c0900bd4, the `main` the change was merged from) above the new one, Ultra beside Low, all four at the same instant and from the same spot. The instant is one the forecast gives the world the weather its atlas entry describes (`scripts/rm-world-sheets.mjs`’s `SHOWN`, found by `rickmorty/air.js`’s `whenOf` from 2026-12-15 12:00 UTC on), so the old frames show that same second without weather. Shot 2026-12-15 in software GL at 960 × 540. Earth C-137 is shown as the cel place it still was on both builds; its whole world came after.

| world (its sheet) | the instant, UTC | the sky as drawn (new, Ultra) | old Ultra | new Ultra | old Low | new Low |
| --- | --- | --- | --- | --- | --- | --- |
| [Gazorpazorp](gazorpazorp.jpg) | 2026-12-19 07:30 | sand 0.48; deck 0.47, sun × 0.69 | 308 calls, 2,025,711 tris | 301 calls, 1,968,079 tris | 180 calls, 754,472 tris | 180 calls, 756,272 tris |
| [Bird World](birdworld.jpg) | 2026-12-15 20:15 | rain 0.85, motes 0.70; deck 0.95, sun × 0.38 | 591 calls, 6,487,393 tris | 591 calls, 6,480,973 tris | 277 calls, 1,374,525 tris | 336 calls, 1,766,335 tris |
| [Earth C-137, the cel place (`cronenberg`)](cronenberg.jpg) | 2026-12-16 03:30 | rain 1.00, pollen 0.00; deck 0.72, sun × 0.35 | 22 calls, 82,003 tris, 618 ms | 23 calls, 82,003 tris, 649 ms | count not read, 169 ms | count not read, 171 ms |
| [Planet Squanch](squanch.jpg) | 2026-12-15 19:15 | rain 0.70, spray 1.00; deck 0.49, sun × 0.54 | 22 calls, 82,003 tris, 772 ms | 24 calls, 82,003 tris, 668 ms | 18 calls, 31,552 tris, 207 ms | count not read, 179 ms |
| [Pluto](pluto.jpg) | 2026-12-23 17:45 | snow 0.70, motes 0.01; deck 0.55, sun × 0.54 | 22 calls, 82,003 tris, 601 ms | 24 calls, 82,003 tris, 633 ms | count not read, 162 ms | count not read, 171 ms |
| [Gear World](gearworld.jpg) | 2026-12-15 15:15 | ash 1.00, sand 0.99; deck 0.00, sun × 0.36 | 30 calls, 132,427 tris, 645 ms | 32 calls, 132,427 tris, 644 ms | count not read, 173 ms | count not read, 183 ms |
| [The Immortality Field Resort](resort.jpg) | 2026-12-15 13:45 | motes 0.92, pollen 1.00; deck 0.00, sun × 1.00 | 22 calls, 82,003 tris, 629 ms | 24 calls, 82,003 tris, 634 ms | count not read, 173 ms | count not read, 181 ms |
| [Nuptia 4](nuptia.jpg) | 2026-12-17 18:30 | pollen 0.00, rain 1.00; deck 0.78, sun × 0.35 | 23 calls, 82,005 tris, 631 ms | 24 calls, 82,005 tris, 642 ms | count not read, 179 ms | count not read, 170 ms |
| [The Purge Planet](purge.jpg) | 2026-12-22 11:45 | ash 1.00, sand 0.49; deck 0.00, sun × 0.68 | 23 calls, 82,531 tris, 674 ms | 25 calls, 82,531 tris, 674 ms | count not read, 173 ms | count not read, 179 ms |
| [Snake Planet](snakeplanet.jpg) | 2026-12-17 15:30 | rain 1.00, pollen 0.00; deck 0.73, sun × 0.35 | 23 calls, 82,015 tris, 609 ms | 24 calls, 82,015 tris, 688 ms | count not read, 170 ms | count not read, 177 ms |

`numbers.json` holds every frame’s numbers as measured.

## What the sheets show, and what they do not

- **The weather shows in every world’s style.** Rain under a grey deck on the wet worlds, frost blown along Pluto’s ground, a dust storm on Gazorpazorp and the Purge Planet, Gear World’s smog with dust in it, the resort’s valley mist.
- **A C-137 landing’s weather is one or two draw calls** (22 or 23 before, 23 to 25 with it, at Ultra; Gear World 30 and 32) and no triangles, as `air.js`’s `COST` holds it to. Its frame times, old against new, are within the run’s own noise (two pages drawing at once): 600 to 770 ms before, 630 to 690 ms after at Ultra; 160 to 210 ms and 170 to 185 ms at Low. They are software GL’s and say nothing about a real chip.
- **Most Low frames of the C-137 places read no draw count** (“count not read”): the Low stage drew nothing on the dozen frames the shot script sampled. The first shots of this change, a few hours earlier, did read them: 18 calls before and 19 or 20 with the weather, 31,552 triangles both. The frame times beside them are real.
- **Gazorpazorp**: 180 calls at Low on both builds, 1,800 triangles more for its sand; at Ultra 308 and 301.
- **Bird World in a thunderstorm costs more at Low than its particles explain: 336 calls and 1,766,335 triangles against 277 and 1,374,525.** At an hour without rain the new build draws 277 and 1,374,749, the old build’s numbers, so it is the storm’s state and not the layers standing ready; at Ultra the storm adds nothing (591 calls on both). It is inside Low’s budget of 350 calls; the cause is not found. [What is left](../../left/c137/the-curves-worlds-what-the-weather-lane-leaves.md) has what was ruled out.
- **Pluto’s deck is too bright**: the cel sky’s cloud is near white whatever the sky under it, so over Pluto’s dark sky a storm deck reads as daylight cloud. Also in what is left.

## Make them again

```
npx vite --port 5188 --host 127.0.0.1                      # the new build, this checkout
git worktree add ../main-wt 05e61316 && (cd ../main-wt && ln -s ../tilakpatell.com/node_modules . && npx vite --port 5189 --host 127.0.0.1)
node scripts/rm-world-sheets.mjs --old http://127.0.0.1:5189 --new http://127.0.0.1:5188 --old-name "main 05e61316"
```

One world: name it (`node scripts/rm-world-sheets.mjs pluto …`). A surface frame takes four to seven minutes in software GL and a C-137 frame about one; `--jobs 1` where memory is short (two surface pages at once ran this container out of it). `--sheet-only` lays the sheets out again from the frames already shot.
