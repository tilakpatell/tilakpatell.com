# <World>: one perfect place, then the whole world

<!-- M/PLAN.md. Written and changed by the manager alone. Ask for a change by message. Keep it under about 30 KB: long lists for one builder go in M/notes/check/<builder>.md. Save each old version as M/old/PLAN-<yyyymmdd-hhmm>.md and post the whole text as the PLAN comment on the issue, edited in place. -->

Written <date> by the manager of <World>, who alone edits this page.

## Changed <date>, <hh:mm> UTC: <what, in a line>

<!-- Newest change first. Each says what changed and why, and ends: "Where this part and a later one differ, this part counts." A builder who has read the plan once reads only these. -->

## What the owner asked for, word for word

- “<...>”

## The steps

1. **One place, perfect.** <its name, a square of <size> m centred on (<x>, <z>) in region metres>. Every part is in it. Its shots pass at 3840 x 2160 beside photographs at 100%.
2. **The region**, <size> km a side, from the same recipes, with no hand work a recipe cannot repeat.
3. **The planet at its real size**, with the region set in without a seam.
4. **The website**: each part as the browser loads it, on the same cameras.
5. **The last test**, then the pictures, then the finished guide.

## The shots

| shot | camera | what it tests |
| --- | --- | --- |
| `<name>` | <eye height, lens, where it looks> | <what only this shot shows> |

Lights: <names, sun heights>. Lens lengths are for a full-frame (36 mm) sensor. The same cameras from the first day to the last.

## What photoreal means here

See `docs/worldmaking/what-photoreal-is.md`. What is special to this world: <...>.

## Scale

- Before a thing is made, its true size is a row in `M/planet/sizes.json` with its source. Sources in this order: film as seen, series, Databank and reference books, Legends, real filming places, ours.
- Before it is published, its file’s own bounds are measured and match the row: within 5% for a built thing, inside the stated range for a rock, plant, animal or person.
- Detail follows size: texels a metre at least what the nearest shot shows (<shot>: <n> a metre at <distance>).
- A 1.8 m person stands in every judged frame, on a layer that can be hidden.

## One owner for each shared thing

| what | held by | where |
| --- | --- | --- |
| the camera’s response and the air for each camera height | weather | `scripts/houdini/world/sky/camera.py`, `aerial.py` |
| where the cameras stand | scene | `M/stage/cameras.usda` |
| the list of rock beds (or ice layers, or building kinds) | land | `M/land/<tile>/meta.json` |
| the colour of each bed | surfaces | its recipe |
| the binding of materials to the land | surfaces | `M/surfaces/binding_<tile>.usd` |
| true sizes | planet | `M/planet/sizes.json` |
| the prevailing wind | planet | `M/planet/wind.json` |
| wear, dust, drifts on built things | weathering | `M/weathering/out/` |

**Who makes which size**

| size | ground and rock face | loose things within 40 m of a camera | further away |
| --- | --- | --- | --- |
| over 0.5 m | land | placement | placement |
| under 0.5 m | surfaces | 15 mm and up placement, smaller surfaces | 20 cm and up placement, smaller surfaces |

**The ground in front of a camera is made once, in this order:** land gives the height; surfaces writes the finished ground at 5 mm for 40 x 40 m in front of each low camera; placement sets every thing on that file and gives back a map of where things touch; surfaces and weathering bank sand and dust where that map asks, and move nothing under a stone.

## The frame, the units, the folder

- Metres. Region data x east, z north. Houdini and USD Y-up: (x, y, z) = (east, up, −north), `metersPerUnit = 1`, `upAxis = "Y"`.
- A tile, patch or model keeps its points near its own origin and a `double3` translate puts it in place; textures read an `st` in metres from the patch’s corner, never world position.
- Every random choice comes from the recipe’s seed and the thing’s place, never from a row number.
- Prim paths: `/World/Land/<tile>`, `/World/Looks/<surface>`, `/World/Placed/<tile>/<model>`, `/World/Life/<name>`, `/World/Sky`, `/World/Cameras/<shot>`.

| folder of M | written by | holds |
| --- | --- | --- |
| `stage/` | scene | `<world>.usda` (sublayers only), `cameras.usda`, `layers.json` |
| `land/<tile>/` | land | heights, masks, wall meshes, `meta.json` |
| `surfaces/` | surfaces | the library, the binding, the ground patches |
| `placement/` | placement | instancers, contact maps, sites |
| `sky/` | weather | `sky.usd`, volumes |
| `planet/` | planet | `sizes.json`, `places.json`, `wind.json`, the map |
| `models/<name>/` | models lane | the model, `textures/`, `meta.json`, `credit.json` |
| `weathering/` | weathering | the layers in `out/` |
| `renders/<date>-<shot>-<light>/` | whoever renders | the frame and `settings.json` |
| `refs/` | scene | photographs with `credits.json` |
| `notes/` | anyone | short notes, a file each; `check/` from the manager |
| `NEWS.md` | everyone | one line for each thing others can use |

**To publish:** a new folder `<part>/<name>/v<nnn>/`, never changed again; the name the others read points at it; change that by writing beside and renaming over; keep the last three versions and every version a judged frame used; add a line to `NEWS.md`. Nobody writes in another part’s folder.

**Materials:** one MaterialX Standard Surface or OpenPBR each, scalar displacement in metres, blended by height on the inputs. What overhangs is geometry. A displaced mesh states True Displacement, dicing quality 1 and its displacement bound. Colour maps sRGB; height, roughness, normal and masks raw. Karma in Houdini 22 writes linear Rec.709.

## The sessions

| name | holds | branch, pull request | page in `docs/worldmaking/` |
| --- | --- | --- | --- |
| `<world>-scene` | stage, cameras, renders, sheets, refs | | `assembly.md` |
| `<world>-land` | | | `land.md` |
| <...> | | | |

Ordered from other lanes: <models and people, with the issue comment of the orders>.

## The PC

Read `C:\houdini-space\QUEUE.md` before each heavy job and start it through `take_place.py`. Four threads, below-normal priority, 40 GB and 45 minutes at most. Karma: `--frame 1 --frame-count 1`, `KARMA_XPU_DISABLE_EMBREE_DEVICE=1`. No `npm test` or `npm run build` here. 960 x 540 and crops until the form is right.

## The guide

Each builder keeps its page in `docs/worldmaking/` current with every push, every recipe marked proven, in test or planned. Frames that failed are kept.
