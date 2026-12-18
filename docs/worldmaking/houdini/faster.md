# Faster

Part of [Houdini, step by step](README.md). What each step took on the owner’s desktop on 16 and 17 December, how much memory and disk, what to change first to make the next world faster, and what is known of the way from these frames to the website. Every number is measured unless marked; where it came from is given.

## Times and memory

Times are wall-clock on the shared PC with four threads below normal priority, unless said. A busy PC can double them.

| step | lane | size | time | memory or disk | source |
| --- | --- | --- | --- | --- | --- |
| stream-power layout | land | 1,025² at 24 m | about 20 min (cached as `net.npz`) | | land page |
| region bake (old route, Mac M3 Pro) | land | 4,097², 15 iterations | 25 min | | `scripts/houdini/tatooine/README.md` |
| walls by joints | land | 600 m at 0.5 m | 75 to 125 s | | land page |
| walls as a volume | land | 120 m at 0.2 m, 314 M voxels | 25 s, plus about 2 min to mesh | | land page |
| light maps | land | 2,049² | about 20 s | | pull request 3294 |
| tile as USD | land | 2,049², 14 primvars | | 370 MB `land.usd` | `M/land/mouth/` |
| rippled sand | surfaces | 4 m at 0.5 mm | about 10 min (was 12 min a 2 m patch on one core) | | surfaces page |
| desert pavement | surfaces | 4 m | about 6 min | | surfaces page |
| limestone cap | surfaces | 4 m | about 3 min | | surfaces page |
| surface library | surfaces | all | under 1 min | 1 to 1.3 GB a surface with caches | surfaces page; `M/surfaces/` |
| a ground patch | surfaces | 40 m at 5 mm, 8,001² | | about 1.2 GB a shot (`height.npy` 256 MB, `data.exr` 231 MB, `albedo.png` 167 MB, `.usdc` 80 MB) | `M/surfaces/ground/` |
| fetching scans | models | 13 Poly Haven scans | about 20 min | 100 to 175 MB each; 3.7 GB for the lane | models page |
| scan recolour | models | an 8K map | about 1 min | | models page |
| rocks broken by rule | models | a 2 m block | 1 to 6 min; four rocks 50 min | | `models/rocks.py`; paused |
| blocks laid | placement | 400,000 | 13 s | | placement page |
| Bullet settle | placement | 584 blocks | 6 min | | placement page |
| a wash | placement | 93,517 laid, 152 settled | 2 s, then 3 s | | placement page |
| the mouth’s placement | placement | 1,212,306 instances | under 5 min | 48 MB `mouth.usd`; 2 GB the lane | `M/placement/` |
| sky solve | weather | a setting, 2,048 × 1,024, 19 wavelengths | 100 s + 23 s | | `M/sky/build/noon/suns.json` |
| sky as USD | weather | | 10 s | 7.7 KB `sky.usd` | weather page |
| aerial table | weather | a setting and height | 25 s | | weather page |
| causes of wear | wear | 52,872 samples (a boulder) / 157,792 (a house) | 16.7 s / 29.3 s | | `M/weathering/out/*/causes.json` |
| planet height | planet | 1,024 / 2,048 a face | 2 min / 16 to 18 min | | planet page |
| renders | stage | see [rendering](rendering.md) | 11 to 40 s at 960 × 540 and 64 samples | 2.2 GiB; once 81 GB | `husk.log` |

## What to change first

In order of what it would have saved on Tatooine:

1. **Settle the frame of reference, the folder layout, the prim paths, the order of the stage and versioned publishing before any lane starts.** The largest losses were not slow code: a plain colour above the real materials hid every material for a day, and frames could not be made again because files were rewritten in place ([putting it together](usd.md)).
2. **Make the camera’s ground first and share it.** The 40 m patch made once and read by the material, the stones and the dust ended a day of floating stones ([ground up close](ground.md)).
3. **Look at a 960 × 540 frame and the calibration balls before any 4K frame.** A 4K frame at 512 samples costs minutes and gigabytes; most faults show at 960 × 540 in 30 s.
4. **Use scans for anything a camera sees close, from the start.** Growing rocks by rule took the models lane a day and read as made; growing a cliff from a height field took the land lane a night ([cliffs and rock](rock.md)).
5. **One process, many cooks.** Starting a program is slow on this PC; build one Houdini network and swap inputs with Stash ([running](running.md)).
6. **numba in parallel for anything that loops over cells** (a 2 m ripple patch took 12 min on one core; with row blocks of 64 a whole 4 m tile, four times the area, takes about 10 min), and plain numpy over whole arrays for the rest. Houdini only for what it does best.
7. **Cache causes and solves by a key** of their inputs, as the wear tool and the layout do, so a change to a later step does not re-run an earlier one.
8. **Write numbers once, in the recipe.** A number in code is changed in one place and not the other.

Measures to add (nobody has them yet): the time and memory of one full-stage 4K frame at 512 samples; the load time of the stage alone; the memory of a Bullet settle of 10,000 stones; how long Heightfield Erode takes per round on the card at 4,097².

## The way to the website

The website draws Tatooine with three.js in a browser. Nothing from Karma goes there as it is. What is known on 17 December:

**The land.** The game draws its own height, `public/tatooine/land/height.bin`, 2,049² 16-bit samples over 24,576 m (12 m a sample), 8.4 MB, with `classes.bin` (8.4 MB) and `crests.bin` (8.4 MB) beside it (`public/tatooine/land/land.json`, `main`). The Houdini region is 4,097² at 6 m and is taken every second sample (`land.json`, `houdini.stride` 2). A 1 m tile at the canyon mouth would be 2,049² more for 2 km: 8.4 MB at 16 bits for one tile, so a web route needs tiles streamed by distance, not one file. Planned, not tried.

**Light maps** (in test, pull request 3294, open): `light_data.py --game public/tatooine/land` bakes sky visibility, occlusion at 2 m and 50 m and the eight horizon angles from the game’s own height (about 20 s), and `scripts/tatooine/light.mjs` packs them as `light.bin` and `horizon.bin` on the class grid and sets `land.json`’s `light` and `horizon` to true. Before it, those were false and the ground’s sky occlusion and its suns’ horizon shadows were never on. Baked from the height the game draws, so a shadow falls where the drawn ground stands. On the hero tile the same maps are `horizon.exr` 39 MB and `height.exr` 15.7 MB at 2,049²; on the region `horizon.exr` 168 MB, `bentNormal.exr` 54 MB, `height.exr` 60 MB at 4,097² (bucket, `astra/houdini/`). The game’s packing is far smaller; its byte count is in the pull request’s files.

**The air.** The game’s aerial perspective (`src/tatooine/air/aerial.js`) is a closed form of single scattering over the same air numbers the sky solve starts from (`src/tatooine/sky/air.js`), so the two agree in colour without sharing code ([sky](sky.md)).

**Instances.** `placement/merge.py` writes `instances.bin` and `instances.json` beside the USD: per instance its model, place, turn and size. 1.2 million instances are 48 MB as USD; how many a browser can draw is not measured. The distance rule (stones under 0.2 m only within 40 m) is the first cut; a second is to draw only what is near the player.

**Textures.** The surfaces are 4 m tiles at 8,000² (0.5 mm), 167 MB as PNG for a patch’s albedo alone. A browser wants KTX2 with Basis compression at 1K to 2K and a few megabytes a surface. Planned: one 2K tile a surface for the game, its height as a normal map there (a browser cannot displace at the grain), and the 8K kept for frames.

**Load size.** Not measured as a whole. The guide’s [port to the web](../port-to-web.md) holds the plan.

**The planet.** The cube-sphere the planet lane uses is the site’s own (`src/astra/planet/cubeface.js`), so the planet’s faces in Houdini and in the browser are the same faces.

## For another world

Start with the table above as a budget, and keep a copy of it with your own numbers: time, memory and disk for each step, and where each number came from. A step without a measured time cannot be made faster.
