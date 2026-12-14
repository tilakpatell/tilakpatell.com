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

## Astra’s units, one sky on every level, far worlds at true size (PR #2493)

Software GL, 1280 × 720. The before is `main` without any of the three pull requests; the after is #2493 (which holds #2463 and #2477). `core` here faces the galactic heart (`HOME_BEARING`); in the sections above the view called `core` did not, and is an off-plane direction.

| pair | before | after | look at |
| --- | --- | --- | --- |
| Ultra, `core` | ![before](decode-ultra-core-before.jpg) | ![after](decode-ultra-core-after.jpg) | the band is the brightest thing after the stars; the stars are fine and unequal, the faint ones nearly gone |
| Ultra, `pole` | ![before](decode-ultra-pole-before.jpg) | ![after](decode-ultra-pole-after.jpg) | the black between the stars; no even snow |
| Low, `core` | ![before](decode-low-core-before.jpg) | ![after](decode-low-core-after.jpg) | Low’s procedural cloud is the measured Milky Way with its dust lanes |
| Low, `pole` | ![before](decode-low-pole-before.jpg) | ![after](decode-low-pole-after.jpg) | the same stars as Ultra’s |
| Ultra, home toward Marvel | ![before](far-ultra-home-marvel-before.jpg) | ![after](far-ultra-home-marvel-after.jpg) | no fandom world stands out as a light; the red glare and the white disc are a landmark sun and a body, the picture lane’s |
| Ultra, Marvel toward Invincible | ![before](far-ultra-marvel-invincible-before.jpg) | ![after](far-ultra-marvel-invincible-after.jpg) | the neighbour world at its true size |
| Low, home toward Marvel | ![before](far-low-home-marvel-before.jpg) | ![after](far-low-home-marvel-after.jpg) | the same on Low |
| Low, Marvel toward Invincible | ![before](far-low-marvel-invincible-before.jpg) | ![after](far-low-marvel-invincible-after.jpg) | the same on Low |

**Low beside Ultra, the same camera**: `decode-low-core-after.jpg` and `decode-ultra-core-after.jpg`, `decode-low-pole-after.jpg` and `decode-ultra-pole-after.jpg`. The band, its lanes and the stars are the same; Low’s plate is 2048 wide and softer close to, and it has no 16K strip.

The page asked, after, for `hyg-ultra.bin`, `ngc-ultra.bin` and the survey on both levels (`milky-way-4k.webp` on Low, drawn down to 2048; `milky-way-8k.webp` and `galactic16.webp` on Ultra). Before, Low asked for nothing.

Time a frame over ten frames, software GL, one run at a time:

| view | Low before | Low after | Ultra before | Ultra after |
| --- | --- | --- | --- | --- |
| `home` | 505 ms | 630 ms | not timed alone | 1875 ms |
| `core` | 405 ms | 510 ms | not timed alone | 1502 ms |
| `anti` | 411 ms | 498 ms | not timed alone | 1500 ms |
| `pole` | 482 ms | 426 ms | not timed alone | 1331 ms |

Low’s before was timed with another run sharing the cores, so its true gap is wider than shown. Got worse: Low’s frame in software GL, by about a quarter where the band fills the frame. Not measured on a real chip; if a real Low machine cannot hold it, the disc’s samples go first (three to two), then the sky’s resolution, never the sky.

The orbit lane’s frame, three ways (the site on High before, the site after, Astra’s own build; the orbit lane’s `scripts/orbit-planet-shots.mjs` and its Astra picture): ![three-way](orbit-rocky-three-way.jpg) The background goes from a crowd of equal dots to a near-black with fine faint points and a few brighter, as Astra’s is.

What still differs from Astra after this, by eye on that frame: Astra’s soft blue-grey haze behind the stars away from home (its regional sky’s level against the site’s), and everything that is not this lane’s (landmark glares, the suns’ coronas, the nebula ellipsoids, bloom).

## The sky beside Astra’s own, no planet filling the frame (`claude/astra-star-power`)

![the site on Ultra, and Astra’s build](sky-site-beside-astra.jpg)

Left, the site on Ultra from the home system (`side`), with Astra’s star intensity of 1.55 on the catalogue and the neighbours. Right, Astra’s bundled build (`public/astra/explorer/`) at its defaults (stars 1.55, exposure 0.84), 900 radii off its start world, which is the dot in the middle. They are not the same place or direction: Astra’s frame is a generated system’s sky, the site’s is home’s. What to compare is the kind of picture: both are a near-black with fine unequal points. What the site’s frame has that Astra’s has not is not the stars: the nebula ellipsoids, the landmark’s blue glare, the bodies’ white discs and the gate, other lanes’ all. Astra’s faint brown-grey haze is its regional sky; the site draws the same shader away from home and the survey at home.

Low on the real plates: with #2493, Low and a small screen take the observer sky and the survey wherever the survey applies and the regional sky elsewhere; the baked band is reachable only by a caller with no level (`sky/survey.test.js`, “gives every level and a small screen the observer sky”). On `main` before #2493, Low still bakes.

## What is left

`lib/three/starLookNodes.js` to Astra’s profile and decode; the film tone’s reference levels; generated stars by magnitude at their real distance (with the real Milky Way’s frame); a far disc for the six wonders with no body; the landing’s night sky as Astra’s `exposedSky`; then the step past Astra (a flux-true star law, Tycho-2’s stars).
