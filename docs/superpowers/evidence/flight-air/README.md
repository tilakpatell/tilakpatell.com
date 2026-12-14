# The planet flight’s air: before and after

Two generated planets at `tp-quality` high, 1280 × 720, Playwright’s Chromium on SwiftShader, 2026-12-14, from `scripts/flight-survey-shot.mjs`’s cameras at the spot whose sun is overhead (`@noon`), the page’s clock pinned (`FREEZE=1797000000000`). Before is `main` at `96fa4710` served from a second checkout; after is the branch. The pictures are remade by the script, not kept:

```
OUT=lab/survey LABEL=after FREEZE=1797000000000 node scripts/flight-survey-shot.mjs e:1,0:0:1@noon e:1,0:0:6@noon
```

## Numbers

`renderer.info` a frame. The fog is in the materials’ own shaders, so the counts do not move (the differences are a ship of the traffic in or out of view).

| view | before: calls, triangles | after: calls, triangles |
| --- | --- | --- |
| Selimo (forest, over its sea), high | 73, 2.48 M | 72, 2.48 M |
| Selimo, low | 91, 2.64 M | 91, 2.64 M |
| Selimo, hovering to land | 92, 2.65 M | 90, 2.63 M |
| Vaemalo (desert), high | 67, 2.18 M | 68, 2.18 M |
| Vaemalo, low | 90, 2.37 M | 90, 2.37 M (the before’s frame; the after’s run was stopped before its count) |

What comes through the air, by `aerial.js` from each planet’s own numbers, an eye 40 m up looking level (red, green, blue):

| planet | gas a metre (green), its scale height | haze a metre, its scale height | through 1 km | through 20 km |
| --- | --- | --- | --- | --- |
| Selimo, forest | 2.4 × 10⁻⁵, 4,765 m | 2.4 × 10⁻⁵, 762 m | 0.97, 0.95, 0.93 | 0.49, 0.39, 0.23 |
| Vaemalo, desert | 1.5 × 10⁻⁵, 4,209 m | 2.7 × 10⁻⁵, 673 m | 0.96, 0.96, 0.96 | 0.44, 0.45, 0.43 |
| Taecle, ice | 0.6 × 10⁻⁵, 9,680 m | 0.8 × 10⁻⁵, 1,549 m | 0.99, 0.99, 0.98 | 0.80, 0.77, 0.68 |
| Tephaemom, rock, and Ramsaex, lava (no air) | 0 | 0 | 1 | 1 |

## What the pictures show

- **Selimo, high.** Before, the sea under the ship is one grey sheet to the horizon: the linear fog had taken it all. After, the sea is dark under the ship and pales with distance into a haze that lies low, with its islands and whitecaps showing through the near air.
- **Selimo, low.** Before, a bright lime band along the horizon under a closed sky. After, the band is the deck’s shade (greyer, darker) and the far water runs into it. The near water reads greener: the sky’s light is the dome’s, and the dome is now darker at its foot, so the environment’s gain rose from 0.83 to 1.45 to keep an up face’s light.
- **Vaemalo, high.** Before, the dunes are gone into the fog two thirds of the way out. After, they run to the end of the ground, paling as they go; the last of them still meets the sky on a line where the leaves end, which the horizon’s own curve would hide on a real planet and a longer reach will here.
- **Vaemalo, low.** Little changes: in clear air a few hundred metres of path take nothing, as they should not.

## Owed

A graphics chip: the fog adds an `exp` a colour a fragment to every lit material, and SwiftShader’s frame times say nothing of what that costs. Dusk and night, an ice world and an authored one were not shot.
