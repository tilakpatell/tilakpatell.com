# The stations’ hangar mouths: read off each model, lit, and why the light was lost by a star

2026-12-10, `claude/docks-bay-1796861788`, lane 2 of [the hand-off](../../HANDOFF-docks.md), after [the models](../stations-of-every-kind/README.md).

## Each mouth, read off its model

`views.jpg`: each of the twenty from five sides, orthographic, under a grid of 0.1 in the frame the map draws it in (centred on its box, its longest side 1), with the mouth `places/stationKit.js`’s `MOUTHS` gives it drawn over it: a magenta frame as wide as the light (2r across, 1.4r high), a dot at its middle, and a magenta fill where the hull lets the light be seen. `node scripts/station-views.mjs` (its own dev server; Chromium from `scripts/lib/chromium.mjs`), the twenty in the order `scripts/meshy-stations.mjs` lists them, the universe’s own eight down the left, the cartoon six and the weathered six down the right. In every one the frame sits on the opening the concept picture drew as the hangar, facing out of it, and the fill shows from the side it faces.

## Why the light was lost in the map, and the fix

At first the light showed whole in the map for one model in three; for the rest it was gone or a thin strip at the top of the opening, while the same code drew it whole in a page of its own, at the map’s coordinates (364,000 out, drawn round the camera) too. A probe in the map (the ship 3.5 sizes off Dykry Dock, sector 0, 0, 3) found the light where it should be and facing the camera (0.99), and showed it whole once it stopped reading depth. Of the visible things drawn see-through that write depth there was one, the system’s star (`star:E:0,3:219`), and with it let off writing depth the light was whole. A star’s corona (`lib/three/starSurface.js`) writes, beside the star, the depth of the point where the line of sight passes nearest its middle, so a planet behind the star is covered while the corona adds over it; a generated station sits over its star’s pole, often past that point, and the light, drawn after the corona (it was `renderOrder` 2), failed the depth test. It is drawn first now (`renderOrder` −1): it only needs the hulls’ depth, and they are solid, drawn before anything seen through; the corona adds over it as over any light, and covers it where the star’s face is in front.

`corona.jpg`: Dykry Dock dressed as the universe’s mining station, the ship 3.5 of its sizes off its mouth, before and after.

## Every model in the map

`mouths.jpg`: the map at Dykry Dock (sector 0, 0, 3), every station dressed as each model in turn and the ship put out in front of its mouth, the built station first (`node scripts/stations-look.mjs --sectors 0,0,3 --models all`, headless Chromium drawing in software). Every model’s mouth is lit (`__universeDebug.places.lit()` is 1 in each), in its family’s colour: the universe’s own a pale blue, the cartoon family lime, the weathered family amber. The light is a haze, brightest a little under the mouth’s middle and fading to nothing well inside its corners, at 0.45 (`stationLook.js`’s `GLOW`), so the bay’s own floor and walls show through it. It was first a flat-topped quad at 2.4, then 1.2: in the map, after its grade and exposure, either read as a lit panel laid over the bay, and the levels between differed little; the round falloff at about a third of that let the bay show (shot side by side at four levels and three falloffs on four models before choosing). The graveyard’s is small: its bay is the ring at the end of its spine, seen end on. The built station is drawn small beside a model and its shot shows only its name.

## What a model costs

The whole frame’s draw calls and triangles (`renderer.info.render`), the ship at the station’s mouth, from `report-held.json` (six models, the cleaner run: the frame’s other things were the same throughout):

| dressed as | draw calls | triangles | models held | their maps on the chip |
| --- | ---: | ---: | ---: | ---: |
| the built station | 43 | 270,929 | 1 | 32 MB |
| own mining | 49 | 291,008 | 2 | 64 MB |
| own farming | 46 | 286,352 | 3 | 96 MB |
| cartoon research | 48 | 291,017 | 3 | 96 MB |
| cartoon frontier | 48 | 291,073 | 3 | 96 MB |
| weathered military | 44 | 286,225 | 3 | 96 MB |
| weathered industry | 49 | 290,631 | 3 | 96 MB |
| flown 60,000 off, 35 s on | 43 | 67,465 | 0 | 0 |

A model in view is a draw call a cut (an instanced mesh for every station of it in view) and one more for every mouth lit, and its full cut is at most 16,000 triangles: the frame’s calls rose by 1 to 6 over the built station’s and its triangles by about 20,000, most of it the rest of the station’s sector coming in with the ship. `report-held.json` was shot before the light was softened, which costs the same. `report-models.json` is the twenty in one run, the run `mouths.jpg` is from (41 to 73 calls, 270,675 to 352,837 triangles; the frame’s other things grew as it ran, so its rows do not compare one to one; at most three models held, 96 MB, from the third on, and none once the ship had flown off).

The chip’s memory is the cost that counts. A model’s full cut carries a 2,048-pixel colour map and 1,024-pixel normal and metal-roughness maps: about 32 MB on the chip with their mipmaps (`held()`’s count), a light cut 2 MB. Kept for the page’s life, as `lib/three/gltfCache` keeps every file, the twenty would have come to about 640 MB as the ship went by them, more than a tablet gives a page. Now a cut neither drawn nor asked for in 30 seconds (`stationLook.js`’s `LINGER`) is let go, its mesh and its file (`gltfCache.js`’s `forgetGLTF`, which frees the file’s maps): in the run above, through six models in a few minutes, at most three were held, and none once the ship had flown off. And a cut is drawn only once its maps are on the chip, sent 8 MB a frame (`gpuWork.js`’s `uploadSlices`, the scene’s `sendSlicedAndWarm`), and its shaders compiled, so no frame sends a model’s 32 MB at once or compiles on the draw.

Not read here: a real chip’s frame times beside a station. This container draws in software, every frame is late, and its times say nothing of a laptop’s or a tablet’s.
