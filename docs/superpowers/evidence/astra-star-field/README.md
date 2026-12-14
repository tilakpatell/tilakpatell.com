# Astra’s star field: before and after

The pictures for [a star is Astra’s point, and the whole catalogue is drawn](../../decisions/2026-12-14-stars-are-astras-points.md) (2026-12-14, PR #2463). Software GL (SwiftShader), High, 1280 × 720, the canvas itself at JPEG quality 88. The before is `main` at 96fa4710; the after is `claude/astra-star-field`. Both are the same place above the home system (1110, 380, 531) turned four ways:

```
node scripts/star-sky-shots.mjs <out> --quality high [--root <a checkout of main>]
```

| view | before | after | look at |
| --- | --- | --- | --- |
| `home`: the sun and a planet in the frame | ![before](home-before.jpg) | ![after](home-after.jpg) | the catalogue’s stars are points where they were round dots three pixels wide; the band’s dust lanes are finer (the 8192 survey) |
| `core`: along the galactic plane, toward the heart’s bearing | ![before](core-before.jpg) | ![after](core-after.jpg) | many more faint stars (109,400 where there were 15,167), none of them fattened |
| `anti`: along the plane, away from the heart | ![before](anti-before.jpg) | ![after](anti-after.jpg) | the same, over the thinner side of the sky |
| `pole`: up out of the plane | ![before](pole-before.jpg) | ![after](pole-after.jpg) | the dark sky: points on black, the brightest still the brightest |

## What the page asked for

| | before | after |
| --- | --- | --- |
| stars | `hyg-high.bin` (15,167) | `hyg-ultra.bin` (109,400) |
| galaxies | `ngc-high.bin` (1,731) | `ngc-ultra.bin` (10,008) |
| all-sky survey | `milky-way-4k.webp` (4096 × 2048) | `milky-way-8k.webp` (8192 × 4096) |
| midplane strip | `galactic16.webp` | `galactic16.webp` |

The headless browser reported an 8192 texture limit and 16 GB.

## What these do not show

- Nothing here was measured on a real chip: no frame time, no memory, no look at a Retina screen’s two pixels a point. SwiftShader draws the same shaders, so what is drawn is what a chip draws; how fast is not known.
- Steadiness as the ship turns is worked out, not filmed: an unresolved star’s summed light moves by 3% at most as it crosses a pixel (`lib/three/starLook.test.js`).
- The big lights with a glare or a cross in every picture are `farStars.js`’s places (worlds and suns as beacons), which this change stills but does not redraw. They are the next pull request.
- Mid and Low were not shot. Mid’s survey and both tiers’ catalogue are held by tests (`sky/survey.test.js`, `sky/catalogSky.test.js`).

## Low’s sky and the far places (PR #2477)

Software GL, 1280 × 720, the same poses. The before is #2463 ahead of its catalogue fix, which on Low is `main`’s picture but for the star’s profile; the after is #2477.

| pair | before | after | look at |
| --- | --- | --- | --- |
| Low, `home` | ![before](home-low-before.jpg) | ![after](home-low-after.jpg) | the procedural cloud band is the measured Milky Way; the catalogue’s 15,167 stars are there |
| Low, `core` | ![before](core-low-before.jpg) | ![after](core-low-after.jpg) | the same along the plane |
| High, `home` | ![before](far-home-before.jpg) | ![after](far-home-after.jpg) | the far places: no cross of spikes |
| High, `core` | ![before](far-core-before.jpg) | ![after](far-core-after.jpg) | the far place by the blue landmark is a round point |

Low’s page asked for nothing before and for `hyg-high.bin`, `ngc-high.bin` and `milky-way-4k.webp` after (drawn down to 2048). Its time a frame over ten frames, software GL, other runs sharing the four cores:

| view | before | after |
| --- | --- | --- |
| `home` | 479 ms | 615 ms |
| `core` | 436 ms | 478 ms |
| `anti` | 422 ms | 515 ms |
| `pole` | 382 ms | 366 ms |

That is the cost of a full-screen sky shader where Low read two cubes, on a processor drawing every pixel; what it costs a real weak chip is not measured. Got worse: Low’s frame in software by up to 28% in the heaviest view. A small screen still has the baked sky.

## Ultra, both pull requests together

Ultra, 1280 × 720, software GL. The before is `main` at the day’s head without #2463; the after is #2463 and #2477 together. Ultra already had the whole catalogue and the 8192 survey, so what changes here is the stars themselves.

| view | before | after |
| --- | --- | --- |
| `home` | ![before](ultra-home-before.jpg) | ![after](ultra-home-after.jpg) |
| `core` | ![before](ultra-core-before.jpg) | ![after](ultra-core-after.jpg) |
| `anti` | ![before](ultra-anti-before.jpg) | ![after](ultra-anti-after.jpg) |
| `pole` | ![before](ultra-pole-before.jpg) | ![after](ultra-pole-after.jpg) |

Three times life size, before on the left: ![core](ultra-core-zoom.jpg) ![home](ultra-home-zoom.jpg). The far place with a cross of spikes is a round point; the catalogue’s stars are a little finer. The blue glare and the warm disc are a landmark and a sun’s corona, which are not this lane’s and are unchanged. The page asked for the same four plates before and after. Frame time in software GL was the same within the noise of two runs at once (1.57 to 1.88 s both).

## What is left

A small screen’s baked sky; 384 neighbours a cell on High (`sky/starNeighbours.js`); `sky/galaxyField.js`’s march on every tier; `lib/three/starLookNodes.js` to Astra’s profile; the film tone’s reference levels.
