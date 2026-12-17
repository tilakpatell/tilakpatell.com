# Houdini, step by step

Part of [making a world](../README.md). How each kind of thing in a photoreal world is done in Houdini 22 on the owner’s desktop, taken from the code the builders wrote for Tatooine on 16 and 17 December 2026, so that a session making another planet does not have to find any of it out again. Each recipe names the file and the line that shows it.

Written 17 December 2026 by the guide’s workflow (`claude/world-guide`), while the work goes on. **Nothing on Tatooine passes as photoreal yet.** The canyon’s light and size are right; its ground and cliffs looked like wax until the night of the 16th to the 17th, the cause was found (a plain colour layer lay over the real materials, and the cliffs came from a height map with one point a metre), and real materials and scanned rock are going in now. So every recipe here carries one of three marks:

| mark | means |
| --- | --- |
| **proven** | a picture or a measurement shows it works; the page says which |
| **in test** | being tried now; the idea and the file are given, the result is not known |
| **planned** | not tried |

What failed is written beside what worked, with its cause.

## The pages

| page | what it holds |
| --- | --- |
| [running without a window](running.md) | `hython` and `husk`, the licence, threads, memory, the PC’s queue, what starts slowly, errors and their cures |
| [land](land.md) | a height map from real data or from a solve, large erosion, beds and ledges, tiles without seams, USD and EXR, light maps, masks |
| [cliffs and rock](rock.md) | walls near a camera as meshes, scanned rock laid on a wall at true size, one colour for all, rocks broken by rule |
| [ground up close](ground.md) | surfaces grown at true size, layers by mask with a height blend, relief as real depth, 5 mm patches, stones sunk into them, ripples |
| [placing thousands of things](placing.md) | by cause, instances, light versions, no overlap, resting on the ground with Bullet |
| [towns](towns.md) | a plan as data, houses by rule with Boolean and Remesh, their plaster |
| [wear](wear.md) | causes as maps, effects as layers over clean materials |
| [sky, suns, dust, haze, storms](sky.md) | a sky solved from its air, two suns in true units, aerial perspective, blown sand, what is planned for storms |
| [materials in MaterialX](materials.md) | which nodes Karma XPU takes, displacement in metres, roughness and colour from scans, blending layers |
| [putting it together in USD](usd.md) | the order of the layers, why nothing plain may lie on top, versions, prim paths, precision |
| [rendering with Karma XPU and husk](rendering.md) | samples, noise, the settings that worked, the camera’s response, memory, seconds a frame by size, how to find out why a picture looks like wax |
| [faster](faster.md) | what took how long and how much memory, what to change first, and the way to the website |

## Where the code is

Every builder works on its own branch, and the code reaches `main` through pull requests. Until it has, read it with `git show origin/<branch>:<path>`. A reference such as `erode.py:89` means that line of the file on the branch named here for its lane, as it stood on 17 December at about 10:20 UTC.

| lane | branch | folder | pull request |
| --- | --- | --- | --- |
| land | `claude/houdini-terrain-desktop-b741c4` | `scripts/houdini/tatooine/` | 3277 |
| surfaces | `claude/tatooine-surfaces-f20fe1` | `scripts/houdini/world/surfaces/` | 3334 |
| placement | `claude/tatooine-placement-fee6e0` | `scripts/houdini/world/placement/` | 3314 |
| weather and light | `claude/tatooine-weather-75edea` | `scripts/houdini/world/sky/` | 3329 |
| stage, cameras, renders | `claude/tatooine-stage-tools` | `scripts/houdini/world/stage/` | 3310 |
| models | `claude/tatooine-models-51c840` | `scripts/houdini/world/models/` | — |
| the planet | `claude/tatooine-planet-real-size` | `scripts/houdini/world/planet/` | 3289 |
| the town | `claude/tatooine-town` | `scripts/houdini/world/town/` | — |
| wear | `claude/tatooine-weathering` | `scripts/houdini/world/weathering/` | — |
| scanned walls | `claude/tatooine-walls` (not pushed on 17 December; files in its worktree) | `scripts/houdini/world/walls/` | — |

Each world’s numbers are its recipe, one file a part: `scripts/houdini/world/recipes/<world>/<part>.json`. The code holds none of them. A second planet copies the folder and changes the numbers.

The large files live outside git, on the desktop in `C:\Users\tilak\tatooine-master\` (called `M` on these pages): one folder a part, each published as described in [putting it together](usd.md).

## Three Pythons, and which does what

Most of the work is not done in Houdini’s node graph at all. Fields, solves and maps are plain numpy and numba; Houdini is used for what only it does well (erosion on the card, volumes to meshes, Boolean, PolyReduce, Bullet, Karma), and USD is written with `pxr` directly. That split is the first thing to copy.

| program | has | does not have | used for |
| --- | --- | --- | --- |
| `hython` (Houdini 22.0.508’s own Python 3.13) | `hou`, `pxr`, OpenImageIO | numba (`pack.py` in placement falls back to plain loops when it is missing) | anything that cooks nodes, writes USD with `pxr`, or reads EXR with OpenImageIO |
| the terrain venv, `C:\Users\tilak\houdini-terrain\venv\Scripts\python.exe` | numpy, scipy, numba, Pillow | `pxr` (three lanes hit `No module named 'pxr'` on 17 December) | layouts, walls, masks, surfaces, the sky’s solve, placement’s laying |
| Blender 5.2 (`blender -b --python`) | `bpy`, Cycles | Karma | scanned stones and plants, baking maps, turntables (the models lane) |

Run a numba step in the venv, hand its arrays over as `.npy` or `.npz`, and run the Houdini step in `hython`. Each script’s first lines say which it needs.

## The traps that cost the most

Each of these cost a lane hours on 16 and 17 December. Each is explained on its page.

1. **A plain colour above the real materials** hid them in every frame until 17 December ([USD](usd.md)).
2. **Heightfield Erode reads its masks only from its second input.** A mask on the first is ignored without a word ([land](land.md)).
3. **A height field cannot draw a cliff.** At 0.5 m an 85° face is a staircase of risers; faces near a camera are meshes from a volume ([cliffs and rock](rock.md)).
4. **`husk` renders every stored frame** unless told `--frame 1 --frame-count 1` ([rendering](rendering.md)).
5. **A full card hands Karma XPU’s frame to the processor** unless `KARMA_XPU_DISABLE_EMBREE_DEVICE=1` is set ([rendering](rendering.md)).
6. **Karma 22 renders in linear Rec.709, not ACEScg**; reading its output as ACEScg made every frame redder ([rendering](rendering.md)).
7. **A light in absolute units hits Karma’s colour limit**; the sky’s lights carry an exposure of −13 ([sky](sky.md)).
8. **The displacement bound has one name Karma reads: `primvars:karma:object:displacebound`.** Three files use `displacementbound`, which no file of the Houdini install names (found on 17 December by reading, not yet shown in a frame: [materials](materials.md)).
9. **`hextiledimage` exists for colour only**, and its blend softens relief unless `falloffcontrast` is over 1 ([materials](materials.md)).
10. **A denoiser smooths exactly what the eye judges**: grains and crack edges. No judged frame is denoised ([rendering](rendering.md)).
11. **The PC is shared.** Every heavy job goes through `C:\houdini-space\tools\take_place.py` ([running](running.md)).
