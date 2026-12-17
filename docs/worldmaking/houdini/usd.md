# Putting it together in USD

Part of [Houdini, step by step](README.md). How the parts made by ten sessions become one scene Karma renders: one stage file of sublayers, in an order that decides what wins; prim paths everybody agrees on; publishing by versions so nobody reads a half-written file; and the precision rule. The stage lane’s own page is [assembly](../assembly.md) (fuller on `claude/tatooine-stage-tools`); references are to `scripts/houdini/world/stage/` on that branch and to `M/PLAN.md`.

USD (Universal Scene Description) is the file format the whole scene is in. A **layer** is one USD file. A **sublayer** is a layer listed inside another; the listing layer sees everything in it. When two layers say something about the same thing, the one listed **first is stronger** and wins. An **over** is a statement about a thing defined elsewhere (“this mesh’s material is X”) that adds or changes without defining it.

## The frame (proven)

Metres, Y up, (x, y, z) = (east, up, −north), `metersPerUnit` 1, `upAxis` Y, on every layer (`M/PLAN.md`, “The frame”). A model made Z-up is turned when it is referenced, not edited ([placing](placing.md)).

## One stage, sublayers only (proven)

`assemble.py` writes `M/stage/tatooine.usda`, which holds nothing but its list of sublayers and a note saying for each part whether it is the part’s own file or a stand-in (`assemble.py:17`, `PARTS`). As written at 05:42 on 17 December, strongest first:

| order | part | file | why here |
| --- | --- | --- | --- |
| 1 | cameras | `stage/cameras.usda` | nothing may move a camera |
| 2 | sky | `sky/sky.usd` | the lights |
| 3 | placement | `placement/mouth.usd` | instances on the land |
| 4 | scale | `life/scale/stand_mouth.usda` | a 1.8 m person by every camera, so size can be judged |
| 5 | weathering | `weathering/out/*.usd*` (when present) | overs on every real material, so above all of them |
| 6 | the ground’s binding | `stage/ground_mouth.usda` | binds the land to its blended material ([materials](materials.md)) |
| 7 | close ground patches | `surfaces/ground/<shot>/ground_<shot>.usdc` | the 40 m patches |
| 8 | surfaces | `surfaces/surfaces.usda` | the materials themselves |
| 9 | walls | `walls/mouth/walls.usd` (when present) | scanned rock over the cliffs |
| 10 | town | `town/street.usda` (when present) | the first street |
| 11 | land | `land/mouth/land.usd` | the 2 km tile |
| 12 | region stand-in | `stage/standin/land_region.usdc` | the land round it, with a hole where the tile is |

Weathering’s pattern finds only files straight in `weathering/out/`; the test outputs are in folders below it, so they are not in the stage. That is right for tests; a real weathering layer must be published at that level.

## Why nothing plain may lie on top (proven, the largest single cause of wax)

Until 17 December, a stand-in layer that bound the land to a **plain colour** sat above `surfaces.usda` in the list. Being stronger, its binding won, and every real material the surfaces lane published was hidden in every frame. The ground was a flat colour on a 1 m mesh with a 1 m cliff: wax. The scene lane found it on 17 December; since then:

- a stand-in that sets a material is listed **below** every real material, never above;
- the ground’s binding is the real blended material (`stage/ground.py`), never a flat colour (`assemble.py:25`, comment);
- the stand-in land’s look is only used when the land lane’s own tile is missing.

**How to check a stage for it**: open it in `hython`, and for a mesh in each camera’s view print `UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()[0].GetPath()` and the layer that set it, from `prim.GetPrimStack()`. If the material is not the one you expect, the layer that set it is the culprit.

## Prim paths (proven)

`/World/Land/<tile>`, `/World/Looks/<surface>`, `/World/Placed/<tile>/<model>`, `/World/Life/<name>`, `/World/Ships/<name>`, `/World/Sky`, `/World/Cameras/<shot>`, `/World/Ground/<shot>`, `/World/Town` (`M/PLAN.md`). Two parts never define the same path; one may add an over on another’s path, and the order then decides. Names go through `Tf.MakeValidIdentifier`: USD refuses a hyphen.

## Publishing by versions (planned as a rule; not yet followed)

The rule (`M/PLAN.md`, “To publish”): write a new folder `<part>/<name>/v012/`, complete with its textures, never change it again; the name others read (`land/mouth/land.usd`) is a small text USD pointing at the newest version, and `current.json` beside it names it for maps; change those two by writing a new file and `os.replace`; keep the last three versions and every version a judged frame used; nobody writes in another part’s folder. Add a line to `M/NEWS.md`.

**As found at 10:20 UTC on 17 December, no part does this yet.** `land/mouth/land.usd` is the 370 MB mesh itself, `placement/mouth.usd` (48 MB), `sky/sky.usd` and `surfaces/surfaces.usda` are written in place, and the old copies moved to `old/`. Each is written beside and renamed over (`os.replace`), so a render never reads half a file; but a frame cannot be made again from the same inputs, and a texture rewritten under the same name meets a stale cache:

**Karma’s texture caches.** Karma writes a `<texture>.rat` beside a texture the first time it reads it (25 were found in `M`). Two were older than their texture: `stage/standin/mouth_albedo.png.rat` and `surfaces/ground/ground/data.exr.rat` (cache at 05:24, texture rewritten at 05:28). Whether Karma notices is not known; if it does not, a new texture never reaches the picture. A new version folder avoids the question. Until then, delete the `.rat` beside any texture you rewrite.

## A frame records what it was made of (proven)

`render.py` copies the stage into the frame’s folder as `render.usda` with each part’s path written out (`render.py:163`, `frame_stage`), and lists them in `settings.json`. Every frame in `M/renders/<date>-<shot>-<name>/` holds `render.usda`, `settings.json`, `frame.exr`, `frame.png`, `husk.log`. With versions, any frame could be made again; without them, only while nobody republishes.

## Precision (in test)

Between 4 and 8 km from the coordinates’ origin a float32 can only take steps of 2^−11 m, about 0.5 mm; one pixel of the `ground` shot is 0.23 mm. So the rule (`M/PLAN.md`): region coordinates are for maps; every thing keeps its points near its own origin and is put in place by a double-precision translate (`xformOp:translate` of type `double3`). The town (`make_houses.py`) and the wear tool keep it. The land tile (`land/usd_tile.py`) and placement’s instancers (`placement/usd.py`) write region coordinates in float32; the mouth tile’s centre is at about (5,000, 1,800) in region coordinates, so its points are already on 0.5 mm steps. Change them to write from the tile’s centre with a double translate before anything finer than a millimetre depends on them.

## Big files and how they load

`husk` spends 7 to 25 s of a 960 × 540 frame loading the stage, most of it the 370 MB land and the 48 MB placement. Crate (`.usdc`) loads faster than text (`.usda`); keep text only for small files people read (the stage, cameras, bindings). A layer can be loaded without the rest by a **payload**, which the stage does not use yet; a city or a whole planet will need them ([faster](faster.md)).

## For another world

Copy `assemble.py` and its `PARTS` table, change the place names, keep the order rule: cameras, lights, instances, overs that change looks, real materials, geometry, stand-ins last. Use versions from the first day.
