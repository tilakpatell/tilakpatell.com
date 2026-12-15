# The planet flight’s day: one spot at noon, dusk and night

Selimo (`e:1,0:0:1`, forest) where it spawns you, `tp-quality` high, 1280 × 720, Playwright’s Chromium on SwiftShader, 2026-12-14. Before this change one visit had one hour; these are one visit, its day turned by `window.__FLIGHT__.day.at(t)` and held. The pictures are remade, not kept:

```
OUT=lab/day node scripts/flight-survey-shot.mjs e:1,0:0:1@t:noon e:1,0:0:1@t:dusk e:1,0:0:1@t:midnight --views low
```

## Numbers

Selimo’s day is 5,939 s (99 minutes: its `spin` of 2.06 days times the 48-minute day). The visit began with the sun 15.7° up.

| hour | the day’s clock | the sun’s height (sine) | exposure | the fog’s far, clear | the environment’s gain |
| --- | --- | --- | --- | --- | --- |
| noon | 4,639 s | 1.000 | 1.00 | 23,968 m | 0.99 |
| dusk | 186 s | 0.098 | 1.35 | 23,560 m | 0.99 (the dome not yet baked again: once in three seconds) |
| night | 742 s | −0.392 | 1.35 | 21,096 m and closing to the night’s reach | 2.00 |

Draw calls and triangles are the hour’s own scene’s (nothing is added to draw): the shader reads three bytes a vertex of light where it read two, and one `vec4`.

## What the pictures show

- **Noon.** The sun overhead: the wood lit flat from above, the sky its day’s green, no shade from the land.
- **Dusk.** The sun 5.6° up: the deck lit warm from under, the ground a deep green in long light, the far ridge dark against the sky. The exposure has opened to its bound.
- **Night.** The stars and the catalogue’s sky over a ground lit by the moons, dim and readable; the trees keep their form.

## Owed

A graphics chip (the look asked again every 0.086° is a few dozen uniform writes; the dome’s bake at most once in three seconds is the cost to measure). The shadow map’s texels move with the sun; whether that swims on a real screen is to be looked at. A settlement’s lamps and the morning’s haze are in the hand-off.
