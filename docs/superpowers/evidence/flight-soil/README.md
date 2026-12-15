# The flight’s ground: a soil on the flats, and the grain carried to the haze

Vaemalo (`e:1,0:0:6`, desert) and Taecle (`e:1,0:0:3`, ice) at `tp-quality` high, 1280 × 720, Playwright’s Chromium on SwiftShader, 2026-12-14, from `scripts/flight-survey-shot.mjs`’s cameras at each planet’s noon spot, the page’s clock pinned. The pictures are remade, not kept:

```
OUT=lab/soil FREEZE=1797000000000 node scripts/flight-survey-shot.mjs e:1,0:0:6@noon e:1,0:0:3@noon --views high,low,landed
```

Before is [the survey’s](../../../research/2026-12-14-a-planets-surface-against-the-photoreal-list.md) Vaemalo, on `main` at `96fa4710`. Between the two, `main` also took #2438 and #2516 (Astra’s terrain and the scan’s placement by the world’s seed), so the after is their ground and this change together; the soil’s share is what is said of the flats and the grain.

## Numbers

`renderer.info` a frame. The soil and the bands are in the ground’s own shader: no draw or triangle is added.

| view | before: calls, triangles | after: calls, triangles |
| --- | --- | --- |
| Vaemalo, low | 90, 2.37 M | 91, 2.51 M |
| Vaemalo, landed | 94, 2.41 M (hovering; the Land press set nothing down then) | 92, 2.51 M (down) |
| Taecle, low | not shot | 91, 2.33 M |
| Taecle, landed | not shot | 94, 2.36 M (down) |

What a visit fetches for its soil, one pair: on High 1.70 MB (sand), 2.17 MB (snow) or 3.92 MB (gravel); on Ultra 4.90, 8.22 or 14.64 MB ([each file](../../../assets/flight-soils.md)). A texel on the ground: 0.7 to 1.2 mm on High, 0.4 to 0.6 mm on Ultra.

Texture reads a fragment added to the ground’s shader: 4 for the two bands (8 where soil and rock meet), 6 for the soil’s lattice while the fine scan is drawn.

## What the pictures show

- **Vaemalo, landed.** Before, a lawn: one tint over a scan held to an eighth of its strength, nothing to say what the ground was made of. After, sand: wind ripples a hand’s width apart run across the dune from the ship to the middle distance, and the far slope keeps a broader mottle where the ripples are too fine to draw.
- **Vaemalo, low.** The dunes’ faces show the sand’s grain near the eye and its larger pattern beyond; where a ridge breaks through, bedrock.
- **Taecle, low and landed.** Snow on the flats with the scan’s own drift lines; the mountains behind stand in layers of the planet’s haze ([the air’s fog](../flight-air/README.md)), their rock showing where it is steep.

## A first try that was taken out

The bands first carried the bedrock’s scan everywhere. On a dune that drew slabs the size of a house (the scan is cracked rock), flat-shaded and hard-edged from 40 m. The bedrock’s bands are now only where rock shows.

## Owed

A graphics chip: the reads above, on High and Ultra, at a full screen of ground. Dusk on sand (the ripples’ relief in long light is where the normal map earns its bytes). A rock and an ocean world’s gravel, not shot.
