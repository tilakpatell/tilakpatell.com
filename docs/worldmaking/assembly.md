# Assembly

Part of [making a world](README.md). Held by `tat-scene`: how the parts are put on one stage, how the real materials are laid on the land, the cameras, the render command, how a frame is developed, the judge’s sheet, the reference photographs, and the faults only the whole shows. The tools are in `scripts/houdini/world/stage/`; a world’s stage numbers are its recipe, `scripts/houdini/world/recipes/tatooine/stage.json`. Measured numbers to hold a world to are in [numbers](numbers.md).

## What goes in

Every part publishes into the shared working folder on the desktop (`C:\Users\tilak\tatooine-master\`, outside git), at a fixed path, and adds a line to `NEWS.md` there. `assemble.py` writes `stage/tatooine.usda`, sublayers only, and `stage/layers.json` beside it saying which file each part was. Stronger layers first:

| order | part | its file | until it exists |
| --- | --- | --- | --- |
| 1 | cameras | `stage/cameras.usda` | — |
| 2 | sky | `sky/sky.usd` | `stage/standin/sky.usda`: two plain suns and a plain dome |
| 3 | placement | `placement/mouth.usd` | `stage/standin/placed_mouth.usdc`, only while the land is a stand-in too |
| 4 | the person for scale | `life/scale/stand_mouth.usda` | — |
| 5 | weathering | every file in `weathering/out/`, in name order | skipped |
| 6 | the ground’s binding | `surfaces/binding_mouth.usd` | `stage/ground_mouth.usda`, made by `ground.py` (below) |
| 7 | close ground patches | `surfaces/ground/<shot>/ground_<shot>.usdc` | skipped |
| 8 | surfaces | `surfaces/surfaces.usd` | `surfaces/surfaces.usda` |
| 9 | walls (scanned rock over the cliffs) | `walls/mouth/walls.usd` | skipped |
| 10 | town (Mos Eisley’s first street) | `town/street.usda` | skipped |
| 11 | land | `land/mouth/land.usd`, then `land/region/land.usd` | `stage/standin/land_*.usdc` |

**Why this order.** USD lets a stronger layer change what a weaker one says, so the order is a decision about who may change whom. Weathering (wear, dust, streaks) has to lie over every real material, of the ground, the walls and the town, so it sits above them all. Nothing plain may ever sit above a real material: until 17 December a stand-in colour, one flat albedo per mask, sat above `surfaces.usda` and hid the real materials in every frame. It is gone, and the script that made it with it. A part with no file yet is skipped with a line in the log, never a stand-in that hides another.

**The region under the tile.** The 24 km region stand-in has a hole where the land lane’s 2 km tile is, so it never roofs the low cameras: an earlier region, sunk only 3 m, stood 35 to 90 m above the `walk`, `ground` and `wall` eyes where the two lands disagreed. `standin.py` checks that no region vertex lies within 30 m of a camera.

## A new land: its own stage version

When the land lane publishes a new version beside the old one (`land/mouth-v2`), everything that stands on the old land keeps working: nothing others read changes under them (PLAN, 17 December). So a land version gets a stage version of its own, in a folder:

```
hython cameras.py --place mouth-v2       # stage/v2/cameras.usda, eyes on the new heights
hython scale.py --place mouth-v2         # life/scale/stand_mouth-v2.usda, the people on the new drawn ground
hython ground.py --place mouth-v2        # stage/v2/ground.usda, the real ground on the new land
hython carry.py --from mouth --to mouth-v2   # stage/v2/placed_carried.usdc (below)
hython render.py walk morning --place mouth-v2 --label land2   # assembles stage/v2/tatooine.usda, renders
python assemble.py --swap 2              # publish: stage/tatooine.usda points at v2
```

- **A version folder, then a pointer.** `assemble.py --place mouth-v2` writes `stage/v2/tatooine.usda` and `stage/v2/layers.json`, with paths from that folder. Its close patches come from `surfaces/ground-v2/`. The shared `stage/tatooine.usda` does not change until `--swap 2`, run once the gate frame is right: it keeps the stage as it stood as `stage/v1/`, turns `stage/tatooine.usda` into a one-line pointer at `v2/tatooine.usda`, writes `stage/current.json`, and marks `stage/v2/PUBLISHED`. A published version is never written again; a part published after it goes into `stage/v3` (`--stage 3`).
- **Stones carried from the old land** (`carry.py`), a stand-in until placement sets them on the new one. Each stone moves up or down by how far the ground under it moved: the close patch where it reaches, the land beyond, on both lands. Where the land's own move differs by more than 5 cm across a metre (its shape changed, about 3° of new slope), or is over 40 m, or the new ground is unknown, the stone is hidden. The shape is read on the land alone: the first try read it on the patches too and hid 76% of the stones, every boulder by the cameras with them, because two patches' millimetre relief differs grain by grain. The layer sublayers placement's file and writes only `positions` and `invisibleIds` over it. It leaves the stage as soon as `placement/mouth-v2.usd` exists.
- **The people for scale stand on the drawn ground** (the close patch where it reaches), not the 1 m land: the patch stands up to 37 cm off the raster (NEWS, 17 December).
- **No displacement on a mesh already finer than 0.25 m.** The close patches are 2 cm meshes and the land's wall meshes 0.2 m; diced again by Karma they filled the card's 32 GB (black frames, `cudaErrorMemoryAllocation`). Their displacement is cut in the stage; detail below the mesh needs a normal map from the surfaces lane.

## The whole stage, packaged (`stage/full`)

Inside a `take_place.py` job, `render_full.py --version v004 --shots world` uses the same bent stage for four views. `world_high` looks north from 3 km above the flats, `world_town` looks east from 300 m over Mos Eisley, `world_street` looks out past the farmer and skiff, and `world_dusk` repeats the first camera at sunset. The lineup is a separate studio view. The world views keep the town, placements, surface patches and planet backdrop together.

Use `--shots world_high --size 480x270 --spp 16 --label gate` first. The full town exhausted a 32 GB card even at gate size. The world, town and Imperial views default to Karma CPU at the queue’s thread limit. `--engine xpu` selects the card explicitly. A critical device error fails the job even when husk saves an EXR and exits successfully.

`hython full.py --version v002` builds the world as one package: `stage/full/<version>/tatooine_full.usda`, sublayers only, every part through its own published pointer, resolved at build time to the version folder (a part's `current.json`, or a pointer layer's single sublayer). Each part is its own sublayer, listed with its version, prim count and bytes on disk in `manifest.json`; `stage/full/switches.json` turns a part off. `--swap` publishes: `stage/full/tatooine_full.usda` and `current.json` point at the version.

| part | what | from |
| --- | --- | --- |
| sphere | the stage bent onto the planet; on only for shots wider than 2 km | `sphere.py` |
| cameras, figures | every shot; our own 1.75 m figure before each camera (no game or film figure) | `cameras.py`, `figure.py` |
| lineup, context | every model at its true size in a labelled row; and in its place (the Pit, Mos Espa, the palace, the homestead, the canyon walk) | `lineup.py`, `gen_convert.py` |
| stones, placement-region | placement's stones for the land, else tat-scene's re-seat from the scanned limestone set; placement's other places | `stones.py` |
| weathering, cuts, surfaces-binding, ground-patches, surfaces, walls | each lane's newest for the land in use | their pointers |
| town | Mos Eisley set at its region origin | `town/street.usda` |
| land, horizon | the land in use; the planet map when it has a USD, else the region stand-in | their pointers |

`hython render_full.py --shots all --size 960x540` renders every shot from the current package into `renders/<date>-full-<shot>/`, each with `settings.json` (parts, versions, seconds, peak memory, the horizon check), and a summary and contact sheet in `renders/<date>-full-<version>/`.

**The sphere.** The stage's frame is the planet's chart: azimuthal equidistant about lat 33.6, lon 8.0, metres of arc, heights radial over the 5,232.5 km datum. Bent, a point at arc distance d and height y lies (R + y) sin(d/R) out along its bearing and (R + y) cos(d/R) − R up. Big meshes get every point bent, instancers their positions, placed things and cameras ride the point under their origin (cameras turn with the ground). The ground drops d²/2R: 0.4 m at 2 km, so near shots stay flat. The horizon from height h is √(2Rh): 4.6 km from 2 m, 160 km from 2 km.

**The checks before husk** (`looks.py`, `scale_check.py`): a visible prim with no material, a plain grey base colour, a texture that does not resolve, a model whose size disagrees with `planet/sizes.json` (its range, or 5%), or a shot with no 1.8 m person (within 5%) stops the frame.

## The real ground on the land

`ground.py` (hython) lays `desert_pavement`, `wash_sand_rippled` and `limestone_cap` on the land by the land lane’s masks, which `land.usd` carries as vertex primvars (`sand`, `silt`, `gravel`, `pavement`, `rock`, `ledge`, `talus` and others). It copies each surface’s own texture nodes out of `surfaces.usda`, renamed, so it follows whatever the surfaces lane publishes, and blends them on their inputs, never as finished surfaces:

- **score** of a surface = its masks’ weight (clamped to 0..1; pavement never under 0.15, so bare ground is never empty) + 0.6 × its own height over its 99th percentile + a three-octave fractal 3 m across with an amplitude of 0.35;
- **weight** = how far each score comes within 0.08 of the highest, normalised.

So where two grounds meet, the higher texture wins grain by grain: pavement stones stand out of the sand and sand lies in the gaps between them, and the line wanders over metres. A border is never a soft fade. Colour, roughness and displacement (metres) use the same weights.

The three numbers were chosen so each does one job. The masks fade over about a metre (one land vertex), so 0.6 of the relief decides the middle of that fade: a pavement stone 1 cm proud beats sand that the mask favours a little. The 3 m wander at 0.35 breaks a mask’s straight edge without moving a ground into a place its mask does not allow. An edge of 0.08 leaves a few millimetres of mixed texture at each grain’s rim, as dust does, and no more.

**Displacement.** The land states what PLAN asks of a displaced mesh: `primvars:karma:object:truedisplace = 1`, `dicingquality = 1`, and `displacebound`, the largest surface’s bound plus 10%. The names were read from Houdini’s Render Geometry Settings node and `RenderProperties.json`.

**Close ground patches.** By the low cameras the surfaces lane publishes 40 m squares of ground at 2 cm, baked from the same three surfaces with their own height (`surfaces/ground/<shot>/ground.json` gives where and how). They lie on the land’s own heights, so the land’s displacement would pierce them. Under each patch, 0.5 m inside its edge, `ground.py` sinks the land 0.3 m, so the patch is the ground there and always covers the drop.

## The cameras

Each eye and target is east, north and metres above the ground; `cameras.py` reads the ground from the land’s `heights.json` each time and writes `stage/cameras.usda`. Lenses are for a 36 mm sensor.

| shot | eye (east, north, up) | towards | lens | what it tests |
| --- | --- | --- | --- | --- |
| `walk` | 5380, 1560, 1.7 m | 5500, 1950 | 28 mm | everything at once, up the canyon |
| `ground` | 5200, 1420, 0.3 m | 1 m ahead, down | 50 mm | sand, stones and their contact |
| `wall` | 5218, 1706, 1.7 m | 5170, 1745, pitched +12° | 35 mm | the escarpment from 20 to 30 m |
| `over` | 5150, 1300, 120 m | 5400, 1700 | 28 mm | how the grounds meet |
| `far` | 3800, 300, 2,000 m | 5600, 2400 | 35 mm | pattern and repeats; judged inside the 2 km square only |
| `people` | 5330, 1480, 1.7 m | 5360, 1540 | 50 mm | people 5 to 12 m away |
| `ship` | 5130, 1380, 1.7 m | 5220, 1480 | 28 mm | a ship framed whole |
| `horizon` | 2490, −1720, 2,000 m | the mouth, pitched −13° | 35 mm | step 2: the region and its horizon, 145 km away |

A 1.8 m person stands in every judged frame (`life/scale/`), turned 20° off the camera, made by `person.py` from the site’s own figure, posed and scaled to 1.800 m. `render.py --no-person` leaves it out of one frame.

## The render

```
hython scripts/houdini/world/stage/render.py walk morning                       # 960 x 540, 64 samples
hython scripts/houdini/world/stage/render.py walk morning --size 1920x1080      # any size
hython scripts/houdini/world/stage/render.py walk morning --judge               # 3840 x 2160, 512 samples
hython scripts/houdini/world/stage/render.py walk morning --pair                # a second seed, for the judge
hython scripts/houdini/world/stage/render.py walk morning --off ground-patches  # one layer left out of this frame
hython scripts/houdini/world/stage/five.py noon                                 # the five judged shots
```

- **The queue.** Each `husk` call goes through the keeper’s `C:\houdini-space\tools\take_place.py`: it waits for room on the PC, takes a named place on the card, runs below normal priority with four threads, writes `queue.log` and gives the place back, also on failure. Several frames in a row are one job: `take_place.py … -- <a script>` around `render.py --held`.
- **`husk`** runs Karma XPU with `--frame 1 --frame-count 1` and `KARMA_XPU_DISABLE_EMBREE_DEVICE=1`, both from the check of 17 December, so a frame renders the same way every time.
- **Light paths**: diffuse 4, volume 2, reflection 6. **No denoiser** on a judged frame: it smooths exactly the sand grain and crack edges the judge looks for. `--denoise` writes a second picture to compare.

### How a frame is developed

Karma in Houdini 22 writes linear Rec.709. One development serves every frame of the lane, so frames can be set side by side:

1. **Back to light.** The sky’s lights carry an exposure of −13, so the beauty is divided by 2^−13 to give candelas per square metre.
2. **The air.** Karma’s camera depth is saved with the beauty (`depth.npy`, infinite where the sky shows). For each pixel, the weather lane’s `apply_aerial.py` takes the distance along its ray and adds the air between the camera and the land, L = L_land × T + L_air, from the table the weather lane made for the setting at the height nearest the camera (`sky/<setting>/aerial-<setting>-<height>m.npz`: 0.3, 1.7, 30, 120 and 2,000 m). The rays are rebuilt from the same eye, target and lens as `cameras.py`.
3. **The camera.** The weather lane’s `camera.py`: Daylight white balance, an incident meter on the setting’s level illuminance (`levelLux` in `sky/<setting>/suns.json`), and its photographic tone.

There is no automatic exposure and no ACES view any more. Until 17 December each frame was exposed on its own log-average and shown through ACES 2.0. Every frame then had a different exposure, came out one to two stops darker than the photographs, and had no air. Without the weather lane’s camera or the setting’s `suns.json`, `render.py` now stops, rather than make a frame that cannot be set beside the others.

### What comes out

`renders/<date>-<shot>-<light>[-<label>]/`: `frame.exr` (linear Rec.709, as Karma wrote it), `frame.png` (developed), `depth.npy`, `stage.usda` (this frame’s own stage, every part’s file written out, so the frame can be made again after the parts move on), `render.usda`, `husk.log`, and `settings.json` (the command, the commit, each part’s file with its size and time, the `husk` line and its environment, the development).

## The judge’s sheet

`judge.py RENDER_DIR`: the frame beside photographs of a real place of that kind, four crops a quarter of the frame each way (960 × 540 at 100% from a 3840 frame), the two charts and the numbers; `judge.png` and `judge.json` beside the frame. One sheet a round, looked at once: the owner wants the work spent on making, not judging.

- **A photograph is never enlarged.** An enlarged photograph is soft and would let a soft frame pass. One wider than the frame is brought down to it; a narrower one is measured at its own pixels, against our frame brought down to the same width.
- **The smoothness gate** (`FAIL: SMOOTH`): the frame’s power at the finest sizes (2 to 4 pixels a cycle) over its power at 16 to 32 pixels, as a fraction of the same in the photographs; under 0.5 fails. Render noise reads as detail, so it is measured on what two renders with different seeds share (the real part of one spectrum times the other’s conjugate), which removes about 97% of the noise.
- **The flat share** (`FAIL: FLAT`): PLAN’s limit, more than 15% of the ground and rock flat. Tiles of 32 pixels on a 960 frame; in each, the contrast at 3 to 8 pixels (linear luma blurred 1.2 pixels, less the same blurred 4) over the tile’s mean; under 0.02 is flat. The sky is left out by depth, and so is land outside the 2 km square. The photographs’ ground is 0 to 2% flat. The noon frames on the stand-in land and colour were 79% (`ground`), 65% (`wall`), 48% (`walk`), 35% (`over`) and 7% (`far`).
- **The site’s frame**: `--site FRAME.png` puts the running site’s frame from the same camera beside ours (from step 4). The Tatooine on the live site is wrong and is never a source.

## The reference photographs

`refs/<shot>/` in the working folder, credited in `refs/credits.json` (title, author, licence, page): three to six a shot, Tunisia first (Tamerza, Tamaghza, Mides, Sidi Bouhlel, Chott el Djerid), and for the ground, sand ripples in the Negev, the reg of Adrar and two desert pavements. All are from Wikimedia Commons under free licences, found by `commons.py`. Not in git and not on the bucket: they are other people’s photographs, kept only to judge beside. One, `Canyons-of-Tamerza.jpg`, has had its colour pushed (median saturation 0.89) and is left out of the colour numbers. Six more are kept back, unopened, outside the working folder, for the last test.

## The tool

| file | does | tested by |
| --- | --- | --- |
| `frame.py` | the shared frame as plain maths: region to USD, the sun, look-at, lens | `test_frame.py` |
| `assemble.py` | the stage and `layers.json`, a stage version per land, the pointer swap | `test_assemble.py` |
| `carry.py` | placement's stones carried onto a new land, a stand-in | `test_carry.py` |
| `looks.py` | before husk: every visible thing has a material, no plain grey base colour, every texture resolves, no stale `.rat` | `test_looks.py` |
| `tusken_standin.py` (Blender) | the generated Tusken with its gaffi as a 1.9 m test stand-in for the scale person | by eye: `front.png` beside it |
| `ground.py` | the real ground on the land, and the land sunk under the close patches | — |
| `cameras.py` | `stage/cameras.usda` | `test_cameras.py` |
| `scale.py`, `person.py` | the 1.8 m person in each shot | `test_scale.py` |
| `render.py` | one shot in one light, developed | — |
| `five.py` | the five judged shots in one light | — |
| `gpulock.py` | the lane’s own lock, used only when the keeper’s tool is not there | `test_gpulock.py` |
| `standin.py` | the stand-in land and the region with its hole | — |
| `metrics.py`, `judge.py` | the sheet and its numbers | `test_metrics.py`, `test_judge.py` |
| `commons.py` | finds and fetches reference photographs from Wikimedia Commons, free licences only, with credits | — |

The tests are plain `unittest`: `python -m unittest discover -p "test_*.py"` in the folder, with numpy, scipy and Pillow.

## How it is checked

By eye, beside photographs of the same kind of place, and by the faults only the whole shows: a stone that floats, sand that stops at a wall instead of piling against it, a colour that does not sit with the light, a thing at the wrong size, a repeat, a seam. When a part is published, the five shots are rendered small and the owning session gets a crop and one sentence.

## How long it took

On the desktop (RTX 5090, Houdini 22.0.508 Education): Karma XPU renders 3840 × 2160 with no watermark and no cap. With the stand-ins, a 960 × 540 shot at 64 samples took 21 to 33 s, about 20 s of it loading. The PC is shared by many lanes, so a render now mostly waits for room: the keeper’s queue starts a job when the processor is under 70%, 38 GB of memory and 8 GB of the card are free.

## What failed, and why

- **The first `ground` camera stood in the east wall’s morning shadow**, so the low sun never reached its sand: moved onto the open fan in front of the mouth.
- **The first `wall` camera looked straight into the talus**, then, at the new mouth, at a sand slope 2 to 9 m away: moved to 20 to 30 m from the foot of the escarpment and pitched up 12°.
- **Sand with no depth** (the owner, 17 December: “the sand texture is really bad … so smooth”). The 16 December sand had nothing below a metre: a 1 m land mesh, a 4 m tiled photograph with its colour pulled to grey, a 6 cm gravel displacement, and a denoiser over all. Lighting was the smaller part; there were no ripples to light. The fix is geometry at the sand’s own sizes (the surfaces lane’s rippled sand, 7.7 cm apart, 5 mm high), true displacement, a grazing light and no denoiser.
- **A plain colour over the real materials.** The stand-in look sat above `surfaces.usda` in the stage, so the real materials were in no frame until 17 December. A lesson for every world: nothing plain sits above a real material, and a missing part is skipped, not stood in for over another.
- **Each frame exposed on its own** (log-average and ACES): frames could not be compared, and were darker than the photographs and without air. Replaced by one development for the lane.
- **The first frames on land 2 read as grey clay** (the owner, 17 December: “Where's the color and fully rendered version”), and the judge's numbers had passed them. Three faults, each with its own cause. *Spikes*: blades 10 to 20 cm high across the `ground` patch were the land's own displacement (bound 0.41 m) poking through a patch the land sank under by only 0.3 m; the surfaces lane's binding for land 2 cuts the land's faces under each patch instead, and the spikes are gone. *Floating stones*: 263,000 of placement's 1.2 million stones lay 0.5 to 95 m off even the land they were set on; `carry.py` now hides any stone that did not rest on the old ground. *Grey*: nothing was unbound; the albedos themselves are pale (saturation 0.17 against 0.40 in the photographs). So two gates were added: `looks.py` stops a frame before husk when anything visible has no material, a plain grey base colour, or a texture that does not resolve, and the judge fails a frame whose land is less than 0.6 of the photographs' saturation (`FAIL: CLAY`). A number that passes is not a frame that passes: the frame is looked at too.
- **A glTF figure that lay wrong.** Blender brings glTF objects in with quaternion rotation, so setting an euler turn did nothing: the first Tusken's gaffi came out 5.9 m long and the figure faced sideways. Now the rotation mode is set first, and a front view is written beside the figure to check by eye.
- **A lock held while waiting.** A render took a place on the card and then waited eight minutes for the processor. Now the keeper’s tool waits first and takes the place only to run.
