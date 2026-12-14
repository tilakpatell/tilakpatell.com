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
