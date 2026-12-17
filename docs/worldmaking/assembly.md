# Assembly

Part of [making a world](README.md). Held by `tat-scene`: how the parts are put on one stage, the five cameras, the render command and its lock, the judge’s sheet, the reference photographs, and the faults only the whole shows. The tools are in `scripts/houdini/world/stage/`; a world’s stage numbers are its recipe, `scripts/houdini/world/recipes/tatooine/stage.json`.

## What goes in

Every part publishes one USD file into the shared working folder on the desktop (`C:\Users\tilak\tatooine-master\`, outside git), at a fixed path:

| part | its file | until it exists |
| --- | --- | --- |
| sky | `sky/sky.usd` | `stage/standin/sky.usda`: two plain suns and a plain dome |
| placement | `placement/mouth.usd` | `stage/standin/placed_mouth.usdc`: the 16 December scatter, 441 k scanned rocks |
| surfaces | `surfaces/surfaces.usd` | the stand-in land’s plain albedo look |
| land | `land/mouth/land.usd`, `land/region/land.usd` | `stage/standin/land_mouth.usdc` (the 16 December 1 m tile) and `land_region.usdc` (the region every 12 m, sunk 3 m under the tile) |

`standin.py` (run in hython) made the stand-ins from the 16 December bake, so that every part could be seen in place on the first day.

## The tool

| file | does | tested by |
| --- | --- | --- |
| `frame.py` | the shared frame as plain maths: region to USD, the sun’s direction, a distant light’s rotation, look-at, lens | `test_frame.py` |
| `gpulock.py` | the graphics card’s lock: take, wait, let go also on failure, a stale lock taken | `test_gpulock.py` |
| `assemble.py` | `stage/tatooine.usda`, sublayers only: each part’s own file, else its stand-in; `stage/layers.json` says which | `test_assemble.py` |
| `cameras.py` | `stage/cameras.usda`: the five cameras, each standing on the land as it is now | `test_cameras.py` |
| `render.py` | one shot in one light: a top layer (stage, sky setting, camera, size), the lock, Karma XPU through `husk`, EXR and PNG, `settings.json` with the commit | — |
| `five.py` | the five shots in one light, and a sheet of them | — |
| `standin.py` | the stand-ins | — |
| `metrics.py` | the judge’s numbers: brightness histogram, saturation, detail by size (radial power spectrum and its slope), repeats (autocorrelation of the detail), evenness of spacing (Clark-Evans ratio of the detail’s peaks) | `test_metrics.py` |
| `judge.py` | one sheet a shot: the frame beside its photographs, four crops at 100%, the two charts and the numbers, each photograph measured at the frame’s width; `judge.png` and `judge.json` beside the frame | — |
| `commons.py` | finds and fetches reference photographs from Wikimedia Commons, free licences only, with their credits | — |

### The smoothness gate

The owner, 17 December 2026: “anything like this weird smoothness should not be like that everything should have textures and stuff and be very good and photorealistic”. So smoothness is not left to the eye alone. The judge’s sheet carries a verdict, `pass` or `FAIL: SMOOTH`, from one number: the frame’s power at the finest sizes (2 to 4 pixels a cycle) over its power at middle sizes (16 to 32 pixels), as a fraction of the median of the same ratio in the shot’s photographs. Under 0.5 fails, whatever else is in the frame.

Render noise looks like fine detail, so a single render cannot be measured this way: one noisy render of a smooth surface scored 8.5 times the photographs’ detail. `render.py --pair` renders the frame twice with different seeds, and the gate keeps only what the two have in common (the real part of one’s spectrum times the other’s conjugate), which takes away about 97% of the noise (`test_metrics.py`). Photographs keep their own sensor noise and JPEG loss, so the bar errs strict on the first and lenient on the second; the eye still decides.

### The flat share

PLAN’s limit: a frame fails if more than 15% of its ground and rock is flat. A ratio of fine to middle detail alone lets a frame with neither pass, so this one is absolute. It is measured as the manager measures it: tiles of 32 pixels on a 960 frame (30 across, at any size), and in each the contrast at about 3 to 8 pixels (linear luma blurred 1.2 pixels, less the same blurred 4) over the tile’s own mean luma; a tile under 0.02 is flat. On a render the contrast is what the seed pair shares, as for the smoothness gate; with no pair there is no verdict, because a single render’s noise reads as detail. The sky is left out: on a render, the tiles Karma’s depth puts at infinity; on a photograph, tiles that are neutral or blue, or among the brightest, and joined to the top edge (desert ground is redder than it is blue). The photographs’ ground is 0 to 2% flat; the paired noon frames on the stand-in land were 79% (`ground`), 65% (`wall`), 48% (`walk`), 35% (`over`) and 7% (`far`).

### The site’s frame

`judge.py --site FRAME.png` puts the running site’s frame from the same camera beside ours, with its numbers, so the Houdini frame, the site and the photographs are judged on one sheet (from step 4).

## The reference photographs

`refs/<shot>/` in the working folder, credited in `refs/credits.json` (title, author, licence, page): three to six a shot, Tunisia first (Tamerza, Tamaghza, Mides, Sidi Bouhlel, Chott el Djerid), and for the ground, sand ripples in the Negev, the reg of Adrar and two desert pavements. Not in git and not on the bucket: they are other people’s photographs, kept only to judge beside.

The tests are plain `unittest`: `python -m unittest` in the folder, with numpy.

```
hython scripts/houdini/world/stage/render.py walk morning              # 960 x 540
hython scripts/houdini/world/stage/render.py walk morning --judge      # 3840 x 2160, 512 samples, takes the lock
hython scripts/houdini/world/stage/render.py ground sunset --crop 0.4,0.6,0.25 --size 3840x2160   # a 100% window
hython scripts/houdini/world/stage/five.py noon
```

### Settings that matter

- **The cameras stand on the land.** Each eye and target is east, north and metres above the ground; `cameras.py` reads the ground from the land’s `heights.json` each time, so a 0.3 m camera stays 0.3 m up as the land changes, and the five views stay the same from the first day.
- **The sky’s setting is a variant** (`setting`: `morning`, `noon`, `sunset`) on `/World/Sky`; the render picks it with an `over`.
- **No denoiser on a judged frame.** `--denoise` writes a second, denoised picture beside the frame to compare; the frame is the raw one.
- **Exposure** is set on the frame’s log-average (an eye’s adaptation), then Houdini’s ACES 2.0 SDR view. No grade.
- **Light paths**: diffuse 4, volume 2, reflection 6.

## What comes out

`renders/<date>-<shot>-<light>[-<label>]/`: `frame.exr` (linear Rec.709), `frame.png`, `render.usda` (to render it again), `husk.log`, `settings.json`.

## How it is checked

By eye, beside photographs of the same kind of place (the judge’s sheet: to come), and by the faults only the whole shows: a stone that floats, sand that stops at a wall instead of piling against it, a colour that does not sit with the light, a thing at the wrong size, a repeat, a seam.

## How long it took

On the desktop (RTX 5090, Houdini 22.0.508 Education): Karma XPU renders 3840 x 2160 with no watermark and no cap; six renders at once ran with no licence refused. With the stand-ins, a 960 x 540 shot at 64 samples takes 21 to 33 s, about 20 s of it loading.

## What failed, and why

- **The first `ground` camera stood in the east wall’s morning shadow**, so the low sun never reached its sand: moved onto the fan in front of the mouth, open to the morning and the evening sun.
- **The first `wall` camera looked straight into the talus at the wall’s foot**: stepped back to 60 m from the face, where the beds above the talus show.
- **Sand with no depth** (the owner, 17 December: “the sand texture is really bad … so smooth”). The 16 December frames’ sand had nothing below a metre: the land was a 1 m mesh, the sand a 4 m tiled photograph with its colour pulled to grey, its only relief a 6 cm gravel displacement, and the denoiser smoothed what was left. Lighting is the smaller part: in shade or under a high sun even real ripples go flat, but there were no ripples to light. Sand needs geometry at its own sizes (ripples 5 to 15 cm apart and about a centimetre high, drifts in the lee of stones, grains and granules), a grazing light to show it, and no denoiser. That is the surfaces’ and the land’s; the `ground` shot is where it is judged. The first judge’s sheet (`ground`, morning, stand-ins, 17 December) measures it: the frame’s power at the finest sizes is one to two orders of magnitude under all five photographs’, and its brightness is one narrow peak (1st to 99th percentile 0.15 to 0.55) where theirs spread over 0.05 to 0.93.
