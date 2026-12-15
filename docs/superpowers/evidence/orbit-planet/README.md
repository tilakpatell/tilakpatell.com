# A generated planet from orbit, before and after

Taken 2026-12-14 on `claude/orbit-planet-photoreal`, the before from `main` at 2dca42d4. Software GL (SwiftShader), 1280 × 720, one device pixel a pixel. Made by:

```
node scripts/orbit-planet-shots.mjs --quality high --out lab/universe/orbit-planet/after-high
node scripts/orbit-planet-shots.mjs --quality low --out lab/universe/orbit-planet/after-low
```

run once in a checkout of `main` and once on the branch. The script finds its three worlds on the page: the rocky one is `E:1,0:164:0` (a desert), the giant `E:1,0:164:3` (ringed), the ocean world `E:3,1:14:0`. `full` is the lit side filling the frame; `half` is square to the star, the terminator down the middle. A pair is `<view>-before.jpg` and `<view>-after.jpg` at High, and `<view>-low-before.jpg` and `<view>-low-after.jpg` at Low.

What the rig does not do yet: the ship and the HUD are in the frame, the planet sits above the middle (the camera is the ship’s chase camera), and the pace is not held at its whole picture (`__RUNTIME__.quality.setLevel(0)`), so a software frame may have been drawn a step down. Both sides of a pair were shot the same way. The frame times are software’s, taken while two runs shared four cores: they are not a real chip’s and are not compared.

## Every level wears the orbit shading (the first pull request)

High does not change: its pairs are here to show that. Low is the change. Before, a generated world on Low and Mid was lit by the simpler rule: its night side stayed bright and it had no erosion relief. After, Low is lit by the same program as High, with the weather at 2048 × 1024 and the erosion tile at 1024².

| view | High, before and after | Low, before and after |
| --- | --- | --- |
| rocky, half phase | `rocky-half-before.jpg`, `rocky-half-after.jpg` | `rocky-half-low-before.jpg`, `rocky-half-low-after.jpg` |
| rocky, full | `rocky-full-before.jpg`, `rocky-full-after.jpg` | `rocky-full-low-before.jpg`, `rocky-full-low-after.jpg` |
| ocean, half phase | `ocean-half-before.jpg`, `ocean-half-after.jpg` | `ocean-half-low-before.jpg`, `ocean-half-low-after.jpg` |
| ocean, full | `ocean-full-before.jpg`, `ocean-full-after.jpg` | `ocean-full-low-before.jpg`, `ocean-full-low-after.jpg` |
| giant, half phase | `giant-half-before.jpg`, `giant-half-after.jpg` | `giant-half-low-before.jpg`, `giant-half-low-after.jpg` |
| giant, full | `giant-full-before.jpg`, `giant-full-after.jpg` | `giant-full-low-before.jpg`, `giant-full-low-after.jpg` |

## The rows

On Low the ringed giant’s lit side is darker and its bands lower in contrast than the old look’s: it is now High’s deck, which reads the same way on `main`. The giants’ pull request takes that up.

Draw calls and triangles of the frame and the textures the renderer holds, `main` then the branch. The frame’s counts move with the traffic passing, by a few calls between two runs of one pose.

| view | level | calls | triangles | textures |
| --- | --- | --- | --- | --- |
| rocky, full | High | 61 → 58 | 1,361,058 → 1,346,050 | 296 → 294 |
| rocky, half | High | 57 → 57 | 1,339,864 → 1,315,480 | 300 → 302 |
| giant, full | High | 52 → 51 | 1,258,998 → 1,252,968 | 301 → 302 |
| giant, half | High | 56 → 52 | 1,256,872 → 1,253,018 | 304 → 302 |
| ocean, full | High | 53 → 54 | 1,266,894 → 1,269,628 | 305 → 304 |
| ocean, half | High | 78 → 61 | 1,331,358 → 1,309,272 | 327 → 312 |
| rocky, full | Low | 48 → 44 | 198,169 → 155,545 | 101 → 100 |
| rocky, half | Low | 50 → 50 | 207,161 → 207,161 | 107 → 107 |
| giant, full | Low | 40 → 43 | 149,285 → 164,293 | 107 → 108 |
| giant, half | Low | 43 → 44 | 158,313 → 164,329 | 108 → 108 |
| ocean, full | Low | 40 → 44 | 155,059 → 157,987 | 103 → 106 |
| ocean, half | Low | 47 → 43 | 191,705 → 152,895 | 118 → 109 |

The downloads a level makes for a world large on the frame, from `scripts/astra-assets.mjs`: High and Ultra `weather.webp` 4,851,764 bytes and `relief.webp` 25,465,182, as before; Mid `weather-sm.webp` 2,160,364 and `relief-sm.webp` 7,991,664; Low `weather-sm.webp` and `relief-xs.webp` 2,176,018. Mid and Low fetched neither before.

## The same seed is not the same world (2026-12-14)

The owner, the same day: “Also the generated planets 1:1 to astra first then we will differentiate.” So the first question was whether a generated row on the site is an Astra world at all. It is not, in two ways.

**No address.** Astra’s worlds come from its own galaxy and are addressed like `u1:mw:0:2`; the site’s rows come from the site’s generator, and `src/lib/space/astra.js`’s `astraOf` makes a row an Astra-style profile with a hash of its own. Nothing maps one address to the other.

**Not the same ground.** `node scripts/astra-seed-compare.mjs --astra <a checkout of Astra at a9405ee>` reads both CPU height fields at the same 4,000 directions, Astra’s `terrainHeight` handed the seed, kind, radius and temperature `astraOf` gives the row:

| row type | Astra’s radius, km | the flight sphere’s, km | Astra’s heights, km | the site’s, m | under water: site, Astra | correlation, same axes | best of 48 axis orders |
| --- | --- | --- | --- | --- | --- | --- | --- |
| forest | 5,757 | 44.4 | 0 to 8.71 | −200 to 632 | 61 %, 69 % | −0.075 | 0.109 |
| ocean | 9,182 | 49.6 | 0 to 8.60 | −200 to 449 | 77 %, 65 % | 0.041 | 0.120 |
| lava | 7,454 | 29.7 | −3.54 to 6.35 | −200 to 706 | 26 %, 46 % | −0.038 | 0.121 |
| desert | 7,629 | 33.2 | −3.22 to 5.49 | −200 to 698 | none, 53 % | −0.007 | 0.170 |
| rock | 8,482 | 38.4 | −3.60 to 3.18 | −200 to 649 | none, 51 % | −0.027 | 0.091 |
| ice | 3,191 | 37.5 | −2.06 to 2.61 | −200 to 524 | none, 51 % | −0.029 | 0.079 |

A correlation near 0 is two unrelated worlds: other continents, coasts and ranges. `src/lib/land/flight/astraRelief.js` keeps Astra’s shelf frequencies and its seed offset but samples the site’s own value noise where Astra samples its fixed 512 lattice, then adds the site’s biomes, characters, drainage, plates and volcanoes. (“Under water” for Astra is the share at or below its datum; a dry kind has no sea there either.)

**Not the same picture.** `node scripts/orbit-planet-astra-side.mjs` lays each of the rig’s worlds’ profiles over an Astra world of its kind in Astra’s bundled build (`public/astra/explorer/`), at the rig’s camera. The site at High on the left, Astra on the right:

- `astra-side-rocky-full.jpg`, `astra-side-rocky-half.jpg`: `E:1,0:164:0`, a desert row, whose profile is an iron-oxide dust world of 6,160 km at 247 K. The site paints it green and tan; Astra draws rust.
- `astra-side-giant-full.jpg`, `astra-side-giant-half.jpg`: `E:1,0:164:3`, a ringed row, cold ammonia belts at 68 K. The site’s deck is dark brown and low in contrast; Astra’s is pale, banded and bright. (Astra’s side was drawn without the ring.)

The ocean world, `E:3,1:14:0`, gave no frame in the screenshot’s time in software GL and is not shown. Astra’s framing is its own (its field of view and its panel offset), and its star is on the other side: the pairs compare the world’s look, not a pixel.

## Astra’s orbit program on a renderer it did not make (2026-12-14)

The route chosen the same day is that Astra’s own renderer draws a generated planet and the site plays on it; the owner’s word on it was “Whatever looks visually best”, so it is judged by eye. This is its first step, with no default changed and nothing in `src/`: `node scripts/astra-hosted-orbit.mjs --astra <a checkout of Astra at a9405ee>` copies Astra’s `src/`, applies the host patch (14 changed lines of `render.js`; since vendored with Astra as `vendor/astra/host.patch`, and the script draws from that copy), and has a page make a `WebGLRenderer` as the site’s runtime does, hand it to Astra’s `renderer()`, drive Astra’s own `nav` to a literal address and a free camera, draw, and then draw a thing of its own into the same frame.

- `astra-triptych-ocean.jpg`: Astra’s own page (the bundled build, `u1:mw:0:2`, its home ocean world), the hosted view at the same address and camera, and the site today at High (`E:3,1:14:0`, its ocean row; High is the same with or without the first pull request). The first two are the same world to the eye: the same continents, cloud bands and cyclone. The third is another world drawn another way.
- `astra-triptych-ocean-low.jpg`: the site at Low on `main`, the site at Low with the first pull request, and the hosted view.
- `hosted-pelara-with-host-thing.jpg`: the hosted view with the host’s own mesh drawn after Astra’s pass, in the same frame.

What the run says (software GL, 1280 × 720, one device pixel a pixel, Astra’s quality 1):

| | |
| --- | --- |
| ready (Astra’s orbit and sky programs compiled, catalogues in) | 31 to 38 s, against 82 s for Astra’s own page, which also loads its Earth grids and UI |
| frames drawn in the 15 s after ready | 8 to 9, about 1.7 s a frame; the site’s own map frame on this world at High was 1.2 to 1.5 s in the same container |
| the hook before the edge resolve | called once a frame |
| the renderer after Astra’s draw | tone mapping, `autoClear` and target as the host set them (the script fails otherwise) |
| page errors, failed requests | none |

Astra’s own page drew at 2304 × 1296 for the same window (its Ultra pixel ratio is its own, 1.8 here); the hosted view drew at the host’s 1280 × 720. Not done yet: the hosted view inside the site’s runtime and its post chain, depth shared with the site’s things (the mesh here is drawn over a cleared depth), a site row bound to an Astra address, and any frame time on a graphics chip.

## Astra’s ground through the same host (2026-12-14)

The owner, of the site’s ground the same day: “I HATE how smooth and soft it looks”. The harness with `--ground` also runs Astra’s `prepareGround` (its descent program and materials), finds dry land near the camera’s sub-point with Astra’s own `terrainHeight`, and puts the camera a chosen height over it:

```
node scripts/astra-hosted-orbit.mjs --astra <Astra at a9405ee> --ground --km 0.0017 --look -0.04 --fov 60 --round 0.6 --up 0.25 --no-thing --wait 60000
node scripts/astra-hosted-orbit.mjs --astra <Astra at a9405ee> --ground --km 2 --look -0.3 --fov 60 --round 0.6 --up 0.25 --no-thing --wait 40000
```

- `astra-ground-standing.jpg`: left, Astra’s home ocean world from a walker’s eye, 1.7 m, drawn by the host’s renderer: its trees with cast shadow, grass, flowers and stones. Right, the site’s flight today at High, landed on its ocean row `E:3,1:14:0` (`node scripts/flight-survey-shot.mjs e:3,1:14:0 --hours noon --views high,landed`).
- `astra-ground-2km.jpg`: the same two from 2 km and 2.6 km up.

Said plainly: these are two different worlds and two different cameras (Astra’s is a free eye, the site’s is the ship’s chase camera with its HUD), so the pair shows the kind of ground each draws, not a pixel. The site’s two shots were taken with its ground still streaming after 120 s (the script’s own note) in a container running three other shoots. In software GL the hosted ground was ready 99 to 120 s after the page opened and drew 5 to 7 frames in the next 40 to 60 s; the renderer came back as lent every frame and no page error was raised.
## No night fill, as Astra has none (the night level’s pull request)

Taken 2026-12-14 on `claude/orbit-planet-night-level`, the before from `claude/orbit-planet-photoreal` at 5a5c9f52 (the first pull request’s head). The rig now puts the HUD away and holds the pace at its whole picture; one panel that holds a canvas of its own still shows. `night` is from the dark side, the star four fifths of the way behind the world.

```
node scripts/orbit-planet-shots.mjs --quality high --only rocky,giant --views half,night --out lab/universe/orbit-planet/night-after-high
```

and the same at `--quality low`, once on each branch. Astra lights a surface’s shade with the sky’s share of the sun’s light at the point and a bounce that carries the sun’s height (its `src/terrain.js`, lines 1640 to 1650), so past the terminator a world is black but for what it emits. The site’s orbit shading kept 0.155 of the family shader’s night light and two floors over that; they are gone on Astra-shaded worlds.

| view | High, before and after | Low, before and after |
| --- | --- | --- |
| rocky, from the dark side | `night-rocky-night-before.jpg`, `night-rocky-night-after.jpg` | `night-rocky-night-low-before.jpg`, `night-rocky-night-low-after.jpg` |
| rocky, half phase | `night-rocky-half-before.jpg`, `night-rocky-half-after.jpg` | `night-rocky-half-low-before.jpg`, `night-rocky-half-low-after.jpg` |
| giant, from the dark side | `night-giant-night-before.jpg`, `night-giant-night-after.jpg` | `night-giant-night-low-before.jpg`, `night-giant-night-low-after.jpg` |
| giant, half phase | `night-giant-half-before.jpg`, `night-giant-half-after.jpg` | `night-giant-half-low-before.jpg`, `night-giant-half-low-after.jpg` |

Both sides of every pair here were shot again after a first set went wrong: the checkout the before was shot from had stayed on an older `main`, which showed when Low’s before wore the old shader.

What to look at: the dark side. Before, the ground’s own colours show faintly over the whole night hemisphere; after, it is black to the limb, where the air still glows. A painted world (the hand-made ones) keeps its night light: this touches generated worlds alone.

## Not measured

No frame time on a graphics chip, and no memory on one: an M-series Mac, an RTX card and a supported tablet are owed. Mid was not shot.
