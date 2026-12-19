# Placement: the run, step by step

Part of [placement](placement.md). How the mouth tile's `placement/mouth.usd` was made on 17 December 2026, command by command, with what each step cost on the shared desktop and what went wrong. The numbers behind each step are in [every number](placement-numbers.md).

## In one command

`scripts/houdini/world/placement/mouth.ps1` runs every step below for the canyon mouth on any land folder, from the repository's root, through the queue:

    python -I C:\houdini-space\tools\take_place.py LANE "mouth placement" 30 solve --log LOG -- powershell -NoProfile -ExecutionPolicy Bypass -File scripts\houdini\world\placement\mouth.ps1 -Land C:\Users\tilak\tatooine-master\land\mouth-v2

It reads the drawn ground where its patches exist, swaps in the scans named by `-Scans` and writes `-Out` (by default `placement/mouth.usd`). Open: on land v1 the apron's blocks stop above the apron's top (5th-percentile shadow angle 7 degrees where the floor is 22), even falling over the land alone; `rockfall.py`'s apron top needs looking at on the jointed walls before its frames are judged.

## Before you start

- **Programs.** Houdini 22.0.508 (`hython` for the steps that need Houdini: the models, the settle, the USD, the clay frames); Python 3 with numpy and scipy (the venv at `C:\Users\tilak\houdini-terrain\venv`) for the rest. The Python steps do not import Houdini, so they run anywhere.
- **Inputs.** The land lane's tile (`land/mouth/`: `height.npy`, its masks, `meta.json` with the beds), the models lane's models (`models/<name>/<name>.usd` with `meta.json` and `proxy.usd`), the stage's cameras (`stage/cameras.usda`), and, near the cameras, the surfaces lane's drawn ground (`surfaces/ground/<shot>/height.npy` and `ground.json`).
- **The desktop is shared.** Every heavy step goes through the queue tool, below normal priority and four threads (`C:\houdini-space\QUEUE.md`):

      python -I C:\houdini-space\tools\take_place.py tat-placement "WHAT" MINUTES solve --log LOG -- COMMAND ...

  Put the small steps of one build together in a single job.
- **Frames.** The land's data are x east, z north. Houdini and USD are Y up, so a point is (east, up, -north); `frames.py` converts. Metres throughout.

## 1. The models, read once (`protos.py`, hython)

    hython protos.py WORK/protos MODELS/sandstone-01/sandstone-01.usd MODELS/cap-01/cap-01.usd

For each model: a `usdimport` SOP (purpose parms set to `default proxy render guide`, or a model whose render geometry is under a purpose comes in empty), `unpack`, `convert`, turned to Y up, its origin moved to the centre of its base. Its axes a, b, c (longest to shortest) are measured. Its collision proxy is the model's own `proxy.usd` when it has one, imported the same way and given the same turn; otherwise a `polyreduce::2.0` to 300 polygons. Writes `protos.json` (axes, family, bed, sink, the file) and `proxy.bgeo.sc` (every proxy, one `name` a model).

**Failed:** the first import of a model's own proxy gave nothing: its prims are under purpose `guide`, which `usdimport` leaves out by default. Seen as a proxy of 0 polygons; fixed by setting the purpose parms, with `polyreduce` kept as the fallback.

## 2. The apron under a wall (`apron.py`, then `settle.py`)

    python apron.py TILE WORK/protos WORK/apron --box 5160 1680 80 --ground SURF/wall
    hython settle.py WORK/apron/settle_in.npz WORK/protos WORK/apron/settle_out.npz

`apron.py` finds the faces, draws 100,000 blocks by bed, runs each down the slope (`rockfall.py`), keeps those that stop inside the box and lays them biggest first with `pack.py`, which slides a stone that lands on another to the nearest room or lets it perch. Those of 0.3 m and over go to `settle_in.npz` with the ground under them. On the mouth tile: 22,632 stopped in the box, 13,577 laid, 353 to settle, in 8 s.

`settle.py` builds, in hython: a `file` SOP with the proxies; a Python SOP making one point a stone (position, orientation, `name` of its model); `copytopoints::2.0` with packing on and the id attribute `name`; the ground as a Python SOP mesh; then `rbdbulletsolver` with density, friction, bounce and margin from the recipe, collision representation `concave`, and sleeping time 0.5 s. It runs 72 frames and writes each stone's final transform. 289 stones settled in 140 s on the bare land.

**Failed:** on the drawn ground sampled at 10 cm, the 88 m box became a floor of 1.5 million triangles; the settle had used 17 minutes of processor in 10 without ending. Stopped, and the ground is now sampled at 25 cm, still finer than any stone that is settled.

**Failed, the next run** (17 December, 10:51 UTC): with the drawn ground attached, `apron.py` let the blocks fall and roll over it too. At a cliff the patch's 5 mm samples part from the 1 m land by up to 3.4 m, and the patches were being rewritten while the run read them. Blocks stopped above the apron's own top (shadow angles down to -75 degrees, where the floor is 22) and half as many were laid. Seen in the run's own `shadowFromApronTop` line. Now a block falls over the land alone and only rests and sinks on the drawn ground. Read a patch only when its lane says it is finished, and never while another job is writing it.

## 3. A wash (`wash.py`, then `settle.py`)

    python wash.py TILE WORK/protos WORK/wash --start 5384 1698 --length 140 --ground SURF/walk
    hython settle.py WORK/wash/settle_in.npz WORK/protos WORK/wash/settle_out.npz

`channel.py` traces the wash down the land's flow map from the start; `wash.py` lays keystones and their clusters, jams, bars, the inner bend and the bed along it, and writes `marks.npz` (each keystone and the flow there) for the contact map. On the mouth tile the trace ran 180 m east to (5486, 1594); 195,839 stones were laid in a few seconds and 309 settled.

## 4. Pavement, scatter, plants, a built thing's site

    python pavement.py TILE WORK/protos WORK/pave --box 5180 1420.5 40 --mask --ground SURF/ground
    python scatter.py TILE WORK/protos WORK/scatter_near --zone near --exclude 5160 1680 80 --exclude 5370 1590 120 --exclude 5180 1420.5 40 --ground SURF/ground --ground SURF/walk --ground SURF/wall
    python scatter.py TILE WORK/protos WORK/scatter_far --zone far (the same excludes)
    python plants.py TILE WORK/plants --box 5300 1500 200
    python siting.py TILE placement/sites --thing vaporator

The pavement of a 40 m square on the drawn ground took 65 s (233,241 stones). The near scatter laid 94,877 stones and the far 884,536. `--exclude` keeps the scatter out of the boxes another part has filled. `siting.py` tries every flat old cell within reach of `walk` and keeps those both cameras see.

## 5. Finish, join, write

    python finish.py TILE WORK/protos WORK/pave --out WORK/pave/out --box 5180 1420.5 40 --ground SURF/ground --plants WORK/plants/plants.npz
    python finish.py TILE WORK/protos WORK/scatter_far --out WORK/scatter_far/out --box 3976 776 2048 --margin 0 --no-contact
    python merge.py WORK/all WORK/apron/out WORK/wash/out WORK/pave/out WORK/scatter_near/out WORK/scatter_far/out
    hython usd.py WORK/protos WORK/all/placed.npz placement/mouth.usd --tile mouth

`finish.py` takes the settled stones from `settle_out.npz` and the rest as laid, sinks each by what it lies on, and writes `placed.npz`, the website's `instances.bin` (eleven float32 a stone: model, x, y, lift, normal xyz, up xyz, scale) and the contact map. `--no-contact` skips the map for the tile-wide scatter, where it would be 40,000 samples wide. `merge.py` joins the parts and applies the distance rule. `swap.py WORK/all WORK/protos WORK/swap --model MODELS/namaqualand_boulder_02-limestone` then puts the scanned stones in, and `usd.py` reads `WORK/swap/protos` and `WORK/swap/placed.npz`. `usd.py` writes one `UsdGeom.PointInstancer` a model at `/World/Placed/mouth/<model>`, with `primvars:size` and `primvars:sink` on each, to a new name beside the old file, then renames it over and keeps the last two in `old/`.

The first `mouth.usd`: 1,212,306 stones, 48 MB. Laying, finishing, joining and writing took under 5 minutes in all.

## 6. Looking at it (`clay.py`, hython and Karma)

    hython clay.py TILE placement/mouth.usd WORK/clay --box 5180 1420.5 40 --shot ground --cameras stage/cameras.usda

A clay frame: the land (a fine patch over the box, a coarse one round it) and every stone in one grey (0.30, roughness 0.85), lit by the sun, through the stage camera's own transform, focal length and aperture. Karma XPU, OIDN denoiser, diffuse limit 2. Work at 960 x 540; 3840 x 2160 only for a frame to be judged, under the queue. Every `husk` call carries `--frame 1 --frame-count 1` and sets `KARMA_XPU_DISABLE_EMBREE_DEVICE=1`.

**Failed:** a crack between the fine and the coarse land: the fine patch's rim did not meet the coarse grid. Fixed by setting the rim's heights from the coarse grid between its 2 m knots, and cutting the coarse hole 2 m smaller than the box. Also: the first pavement frame had bare ground in its foreground, because the box began 20 m ahead of the camera; it now starts at the camera.

## Memory

The land tile is 2,049 x 2,049 samples at 1 m: 17 MB an array in float32, about 270 MB with its masks. A drawn-ground patch is 8,001 x 8,001 float32, 256 MB on disk; it is opened as a memory map and read only where a stone lands. The apron's settle in hython held 0.8 GB.

## What went wrong in the running, and how it showed

- **A step that ended with no output.** The first apron run on the real tile wrote nothing and printed nothing: it had been killed. Run again in the foreground it took 22 s.
- **Starved.** A settle started at below-normal priority while other lanes ran whole test suites got 2.4 s of processor in 15 minutes. The queue tool now starts heavy jobs only when the processor has room.
- **Stones in the air.** Stones laid on the bare land stood above the drawn ground the material adds. Fixed by `--ground`: inside a patch every height comes from it, at full resolution.

## Integrated planet tiles

The integrated tile producer pairs `tile_layer.py` and `tile_usd.py` from the same source tree as the planet caller. `source_lock.py` verifies their local Python dependencies and the Tatooine placement recipe by SHA-256, checking exact LF Git blob or CRLF checkout bytes. Record the lock Git blob and returned aggregate in the integration receipt. Validate the lock before placement or USD writes. The prototypes and resolved asset layers have separate input pins.

When changing a locked source or recipe, update both digests from the reviewed LF and CRLF bytes. Rerun the placement suite and the planet integration controls with the revised lock.

## On another planet

What changes is the recipe and the reasons, not the tools. None of these has been made yet; this is what would change.

- **Snow.** No pavement and no plants. Snow buries the small stones and caps the big ones: `embed` sinks by snow depth, not substrate, and the lee tail becomes a drift that can be taller than the stone. Rockfall onto snow runs farther (a lower `phiDeg`), and blocks that fell before the last snow are buried while fresh ones sit on top.
- **An ocean's shore.** The wind's lee tail is replaced by the swash: stones sort by size up a beach, shingle above sand, in bands along the tide lines; the long axis lies along the shore. Below water, current replaces wind in every formula that takes a direction.
- **A city.** Built things are placed by the plot, the street and the door, which `siting.py` already reasons with (flat, reachable, seen); rubble falls from buildings, not walls of rock, and gathers in corners and along kerbs, where the wind drops its dust as it does in the lee of a stone.
