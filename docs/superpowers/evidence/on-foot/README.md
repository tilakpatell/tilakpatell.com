# A person on foot: the pictures before, and the counts

The evidence for the on-foot figures’ lane ([the audit](../../../research/2026-12-14-a-person-on-foot-audit.md)): what the Universe’s on-foot scenes drew on 2026-12-14, before any change, so each change after it has a picture to stand beside. Each later pull request adds its `<view>-after.jpg` here, shot from the same camera.

Made in a cloud session: Chromium in software rendering (`--use-angle=swiftshader`), 1280 × 800, `?quality=high#/universe`. How each frame was reached is in the audit, “How it was looked at”. Frame times here say nothing of a real chip’s.

| the picture | the camera | what to look at |
| --- | --- | --- |
| `albuquerque-feet-before.jpg` | Albuquerque’s planet, the RV’s crew, looking down (`foot.look(0, 150)`, then 520 round), the page’s own elements hidden | no shadow under Walt, Jesse or the RV; cloth, skin and gloves shade alike |
| `albuquerque-shoulder-before.jpg` | the same landing, the game’s own camera, turned 120° | the lead cut at the knee under the prompts; the figures lit evenly under a low sun |
| `c137-feet-before.jpg` | C-137’s planet, the cruiser’s crew, looking down | Rick in a toon material, pale and see-through against the grass; no shadow |
| `c137-shoulder-before.jpg` | the same landing, the game’s own camera, turned 120° | Rick and Morty drawn flat; the prompts over the lead |
| `home-hall-before.jpg` | Home’s concourse, `node scripts/home-inside-check.mjs --station home --quality high --no-budget`, `hall-north` | the lead filling half the frame; the regulars with no contact shadow on the floor |

## The counts, 2026-12-14, High

Draw calls and triangles from `renderer.info` after the frame.

| the scene | calls | triangles |
| --- | --- | --- |
| Albuquerque’s planet, the RV’s crew | 115 | 400k |
| C-137’s planet, the cruiser’s crew | 147 | 732k |
| Albuquerque’s planet, the Falcon’s crew | 152 | 330k |
| Middle-earth’s planet, the Falcon’s crew | 219 | 271k |
| Home, the concourse (`hall-north`) | 116 | 260k |
| Home, the cantina (`cantina-north`) | 128 | 297k |

## The sky as the light, 2026-12-14

The first change (`claude/on-foot-sky-light`): on a planet’s ground by day the scene’s environment is the landing’s own sky and ground (`landings/skyLight.js`, `landings/skyEnv.js`), and the star’s fill from below gives way to it. The pairs were shot by `node scripts/foot-figure-shots.mjs --tag before` on `main` and `--tag after` on the branch, 1280 × 720, High, software rendering; they replace the first four pictures above of the same names, shot from the same two cameras at 1280 × 800. The sun stood at the same height in both (the same landing spot and the same moment of the page’s clock: 0.94 on Albuquerque’s planet, 0.98 on C-137’s, the sine of its elevation).

| the pair | what to look at |
| --- | --- |
| `albuquerque-feet-before.jpg`, `albuquerque-feet-after.jpg` | Walt’s and Jesse’s shaded sides take the sky’s light and the sand’s warmth, not a dark even tone; the RV’s awning reflects the sky; the ground is lit by the dome as well as the sun. There is still no shadow: that is the next change |
| `albuquerque-shoulder-before.jpg`, `albuquerque-shoulder-after.jpg` | the same from the game’s camera: the cold blue underlight on the figures’ backs is gone |
| `c137-feet-before.jpg`, `c137-feet-after.jpg` | the least change: Rick and Morty are a toon material, which takes no environment; the grass and the house do |
| `c137-shoulder-before.jpg`, `c137-shoulder-after.jpg` | the same from the game’s camera |
| `albuquerque-feet-low-before.jpg`, `albuquerque-feet-low-after.jpg` | Low gets the same sky light, the same size of environment |

| the frame (High but where said) | calls before | calls after | triangles before | triangles after | the environment after |
| --- | --- | --- | --- | --- | --- |
| Albuquerque, shoulder | 86 | 104 | 373k | 373k | the sky at 0.364, made twice |
| Albuquerque, feet | 88 | 106 | 387k | 387k | the sky at 0.364 |
| C-137, shoulder | 154 | 165 | 731k | 748k | the sky at 0.296, made twice |
| C-137, feet | 152 | 150 | 730k | 731k | the sky at 0.296 |
| Albuquerque, shoulder, Low | 68 | 68 | 190k | 190k | the sky at 0.365, made twice |
| Albuquerque, feet, Low | 76 | 77 | 207k | 207k | the sky at 0.365 |

The lights before: the key (2.23 and 2.35), the fill at 0.36, the probe. After: the key and the probe; the fill at 0 by day. The change adds no draw to a frame (the environment is made in a frame of its own, twice a landing here); Low’s counts are the same before and after; High’s move by up to 18 calls from one run to the next with what else is in view (who has walked into the frame, what has streamed in), down as well as up.

Not seen in software rendering: the cost of making the environment on a real chip (a 256 px PMREM, as space’s is), and the sheen it gives a figure, which at a roughness of 0.8 with no roughness map is slight.

## The walker’s shadow, 2026-12-14

The second change (`claude/on-foot-grounding`): on foot the map’s one shadow box is framed round whoever walks (`landings/grounding.js`, `footScene.js`’s `shade`), and the ground, the rocks, the crew, the troops and the walkers cast and receive. The pairs are in `grounding/`, shot by `node scripts/foot-figure-shots.mjs --tag before` on `main` (with the sky’s light of the change above) and `--tag after` on the branch, 1280 × 720, software rendering. Albuquerque’s were shot with `--spot 13.1,-30.72`, so both stand on the same sand under the same sun (0.986, the sine of its elevation); C-137’s came down on the same grass 20 minutes apart (0.987 and 0.986).

| the pair, in `grounding/` | what to look at |
| --- | --- |
| `albuquerque-feet-before.jpg`, `albuquerque-feet-after.jpg` | Walt’s and Jesse’s shadows on the sand, the RV’s under it and its awning’s beside it; before, nothing stood on anything |
| `albuquerque-shoulder-before.jpg`, `albuquerque-shoulder-after.jpg` | the same from the game’s camera |
| `c137-feet-before.jpg`, `c137-feet-after.jpg` | the cruiser’s shadow on the grass and the crew’s under them (the sun is almost overhead there) |
| `c137-shoulder-before.jpg`, `c137-shoulder-after.jpg` | the same from the game’s camera |
| `albuquerque-feet-low-before.jpg`, `albuquerque-feet-low-after.jpg` | Low has no shadow map (`spaceLight.js`’s plan gives it none), so the change there is the spot alone, which is hard to see from this height: Low gets the shadow the day that plan gives it a map |

| the frame | calls before | calls after | triangles before | triangles after |
| --- | --- | --- | --- | --- |
| Albuquerque, shoulder, High | 103 | 105 | 527k | 610k |
| Albuquerque, feet, High | 107 | 109 | 687k | 770k |
| C-137, shoulder, High | 148 | 172 | 755k | 788k |
| C-137, feet, High | 153 | 182 | 757k | 788k |
| Albuquerque, shoulder, Low | 67 | 67 | 198k | 198k |
| Albuquerque, feet, Low | 78 | 78 | 359k | 359k |

The counts are the last pass of the frame. The 83k triangles more on Albuquerque’s planet are Walt and Jesse drawn once more into the shadow map (41k and 42k); on C-137’s the calls move with who is in view as well. The shadow map was 2048 px at High; the box came out 0.72 units across its half (27 m) before the shade was sized to its reach, and is about half that now.

A thing that looked like a fault and was not: in runs an hour apart Albuquerque’s ground drew dark, on `main` as on the branch, whatever was switched off (the shadow, the traced light, the probe, the finish). A landing comes down where the planet has turned to and its ground takes the planet’s own colour there; the check takes `--spot` now and each row says where it came down.

The box is held to whole texels of the shadow map as it follows the walker (`landings/grounding.js`’s `snapTo`, along the shadow camera’s own axes taken into the landing’s as the ground is drawn, from where the shade first stood), so a shadow’s edge does not crawl as they walk: the check’s `offTexel` read 0.002 and 0 of a texel at this spot (0.49 before it was held). The sun’s own slow turn still moves a shadow, as it should.

Not seen in software rendering: the shadow’s edge at a real chip’s frame rate while walking, and its cost. Both want a look on a real chip.

## A drawn figure under the sky, 2026-12-14

The third change (`claude/toon-sky`, on top of the walker’s shadow): Rick, Morty and the Meshy cast keep their toon material on the map’s planets and take the sky’s light (`src/lib/three/toonSky.js`): the scene’s environment in their indirect light, the ramp’s dark end stretched to nought where the sky is on, the rim put out. The pairs are in `toon/`, shot with `node scripts/foot-figure-shots.mjs --views c137 --spot -10.17,-6.42`, before with the change stashed and after with it, 1280 × 720, software rendering, the sun at 0.994 and 0.999.

| the pair, in `toon/` | what to look at |
| --- | --- |
| `c137-feet-before.jpg`, `c137-feet-after.jpg` | High. Morty’s shirt and jeans a little brighter and less grey-green: the sky’s light added where the ramp’s own half-key fill was. Rick’s white coat, already near white, barely moves |
| `c137-feet-low-before.jpg`, `c137-feet-low-after.jpg` | Low: the same term, the same size of environment |

The frame’s counts are as they were (High 184 → 185 draw calls and 788k triangles; Low 243 → 246 and 897k → 900k, within what moves from one run to the next): the term is a few lines in a shader the figure already ran.

What these pictures do not show: the side of a figure turned from the sun, which is where the change is largest (the ramp gave it 0.52 of the key; it now has the sky’s light and the ground’s bounce alone). On these landings the sun stands overhead wherever a crew comes down (0.99 at two spots 64° apart), and from above nothing is turned from it. A lower sun, or a camera at eye height on a real chip, is needed to judge it; in software rendering it is held by the shader’s tests, not by a picture.

The whole path from landing to lift-off, played by keys and filmed on the game’s clock on 2026-12-17, is [its own page](2026-12-17-the-path-as-it-is.md).
