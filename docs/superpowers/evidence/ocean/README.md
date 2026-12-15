# The sea: before and after

2026-12-14. The pictures behind [the sea’s hand-off](../../HANDOFF-ocean.md): `main`’s sea before the spectral sea, and after it. Every picture is software-drawn (Chromium on SwiftShader, 1280 × 720): the frame times say which of two pictures costs more and nothing of a real chip.

Made by `scripts/flight-sea-shot.mjs`, the before from a checkout of `main` on one dev server and the after from the branch on another, alternated, the page’s clock pinned (`FREEZE=1797163200000`):

```
OUT=docs/superpowers/evidence/ocean QUALITY=low LABEL=before VIEWS=open-eye,open-low node scripts/flight-sea-shot.mjs e:2,3:7:0@noon e:2,3:7:0@dusk
OUT=docs/superpowers/evidence/ocean QUALITY=low LABEL=before VIEWS=shore-eye,shore-low node scripts/flight-sea-shot.mjs e:2,3:7:0@noon@beach
```

The planet is Sturkskudro (`e:2,3:7:0`), an ocean world. A file is `<spot>-<view>-<level>-<before|after>.jpg`: the spot is `noon` (under its sun), `dusk` (its sun a few degrees up) or `beach` (the nearest beach to the noon spot); the view is `open-eye` (1.7 m over open water, toward the sun), `open-low` (35 m up, flying), `shore-eye` (at the waterline) or `shore-low` (12 m up, along the shore).

## What to look at

- **Scarif** (`scarif-open-eye-high`, `scarif-open-low-high`, and `-low`): an authored world. Before, a flat sheet on every level; after, a clear sea with waves to the horizon.
- **Open sea at noon** (`noon-open-eye`, `noon-open-low`, High and Low): before, on Low a flat sheet, on High three sine swells, red in the troughs and a dark disc under the ship; after, waves to the horizon, foam only where it breaks, no red.
- **The beach** (`beach-shore-eye`, `beach-shore-low`): the sea breaking toward the sand in the gale the planet’s weather gives that coast, the shore’s foam band now on Low too.
- **Dusk** (`dusk-open-eye`, `dusk-open-low`): shot before the last changes to the foam and the light, so the afters there show the earlier foam.

The weather is the planet’s own and runs on the page’s clock, so a pair’s sky is not always the same sky.

## Astra’s own sea, beside them

`astra-noon-open-eye.jpg` and `astra-noon-open-low.jpg`: the bundled Astra page (`/astra/explorer`, a9405ee) on its home ocean world `u1:mw:0:2`, open water on the sunlit side, from 1.7 m and from 35 m, by `scripts/flight-sea-astra.mjs` (`OUT=… node scripts/flight-sea-astra.mjs`). Astra’s world, not Sturkskudro: the same kind of sea, never the same address or sky. The run that made these two did not keep its log, so their wind is not recorded; a spot on the same world read 5.1 m/s and 1.18 m.

Set beside `noon-open-eye-high-before.jpg` (today’s) and `noon-open-eye-high-after.jpg` (the held sea), Astra’s is plainly the best of the three: its crests stand against the horizon, they are lit green from behind, its foam is fine lace along the crests and its water has depth of colour. The held sea has the waves and the foam’s place but not that light.

## The numbers

Draw calls / triangles, and the mean of the frames after the shot in milliseconds (12 frames on Low, 3 on High), before → after. Software GL: the times rank two pictures and say nothing of a real chip.

| view | Low: draws / triangles | Low: mean ms | High: draws / triangles | High: mean ms |
| --- | --- | --- | --- | --- |
| noon, a walker’s eye | 88 / 763,984 → 92 / 837,716 | 96 → 128 | 71 / 1,507,080 → 75 / 1,856,016 | 2,378 → 2,867 |
| noon, 35 m up | 97 / 871,457 → 101 / 945,189 | 117 → 161 | 98 / 2,276,151 → 102 / 2,643,797 | 3,100 → 3,633 |
| dusk, a walker’s eye | 77 / 738,006 → 80 / 811,738 | 96 → 122 | 65 / 1,438,944 → 62 / 1,735,656 | 1,917 → 2,355 |
| dusk, 35 m up | 83 / 840,871 → 86 / 914,603 | 186 → 160 | 77 / 2,089,561 → 81 / 2,447,201 | 2,589 → 3,233 |
| the beach, at the waterline | 69 / 797,846 → 69 / 871,644 | 71 → 107 | 56 / 1,513,840 → 55 / 1,837,956 | 2,961 → 3,483 |
| the beach, 12 m up | 94 / 944,487 → 95 / 1,020,589 | 83 → 260 | 104 / 2,435,151 → 103 / 2,745,239 | 2,955 → 3,217 |

The sheet is 193 × 193 vertices on Low (74,000 triangles more than the old two) and 449 × 449 on High (about 350,000 more than the old 163 × 163). The three draws more are the wave tiles. On High in software the sea costs about half a second a frame more, a fifth of the frame.

The sea’s state in the afters, by the planet’s own weather as the sea reads it: noon 5.6 m/s and 0.9 m significant height; dusk 18 to 20 m/s and 2.3 to 2.6 m; the beach 21 to 23 m/s and 2.8 to 3.2 m.

## What is wrong in the afters

- Beside Astra’s own sea this one is still flatter: its crests do not stand against the horizon as Astra’s do (no sideways push of the water), and the sky it reflects is two colours.
- At the beach in a gale the foam is heavy and grey; the weather gives that coast 21 to 23 m/s on an ordinary day (the weather lane has the lines).
- The bed and the shoaling stop where the 128 m contact chart ends.
- The numbers above were taken before the last changes to the foam and the light; the draws and triangles are as they are, the frame means within the run’s noise.

## The beach, foam as lace and the shallows to 200 m (2026-12-15)

`lace-shore-eye-high-three.jpg`, `lace-shore-low-high-three.jpg` and their `-low-` twins: each is before (this branch at 7442f3aa, before the change), after (the change) and Astra’s own sea (its open-sea frames above; it has no beach), the same pose and pinned clock, shot once by the commands above with `VIEWS=shore-eye,shore-low … e:2,3:7:0@noon@beach`, the before from a checkout of #2562 on port 5189.

- From 12 m up: the foam that lay in flat, hard-edged sheets like ice floes is torn patches and streaks; the brown streaks in the water are gone; the water over the sand shoals green-blue to the beach, where before it stopped 55 m from the ship.
- At the waterline: the dark band where the near chart ended is gone; the sand shows through clear shallows and the water deepens to blue.
- Low and High are the same picture. The weather still runs on the page’s clock: the High pair at 12 m up meets a storm in the after and a clear sky in the before (fault 5 in the hand-over).
- Cost: no draw and no triangle more (85 / 845,954 on Low at the waterline, before and after); one more 256 × 256 texture, redrawn on the CPU when the ship has crossed 64 m. Software GL’s frame times moved within its noise.

