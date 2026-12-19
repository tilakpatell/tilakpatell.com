# Tatooine’s master world: one perfect place, then the planet, then the web

Written 17 December 2026 from the lane manager’s plan, for the seven sessions that make it. The guide that grows out of it is [`docs/worldmaking/`](../../worldmaking/README.md).

## What was asked

The owner, 17 December 2026:

- “No soft and smoothness the textures need depth and evetrything needs to work together and houdini needs ot make it possible and how we can make a 4k realsitc world first then we can see how to port to web etc. Do step by step and document the process so if we ever make another ploanet we know how to make the most detailed planet etc. How to make them differnt etc”
- “Spawn different sessionsa nd stuff about tattooine to imrpove aspects of it and make everything photorealistic and textures have depth etc and that it is in the actual world and size of the world and accurate ot the researhc of the planet. Also that the models are taken and built and placed etc”
- “So one session can work on models one on placement one on weather and other aspects etc etc and you manage all of them and make themphoto realistic nad have a plan to generate the entire planet and make it real and then see how it works on the website for the planet etc”
- “use meshy or sketchfab or blender to generate 4-8k models and stuff. we want this planet to be a example with everything (photorealistic with real terrain, weather, scaling etc).”
- “what I really want is that you make sure that whatever gets generated and stuff that things are to scale”
- “Once everything is done and you checked to make sure all aspects of tattoine are photorealistic accurate to source and tested with ship and the photorealistic of crew walking wnd NPCs and perfected then take pictures and make sure to outline detailed steps for future planets to see how and what photo realism is and how to make a AAA quality world”

Quoted as written, spelling and all.

## What is wrong today

The Houdini work of 16 December (`scripts/houdini/tatooine/`, on the branch `claude/houdini-terrain-desktop-b741c4`) baked a 24,576 m region at a 6 m cell and one 2,048 m canyon tile at 1 m, and rendered it in Karma with scanned surfaces. The owner’s verdict on it: “needs a lot of work”. Its own hand-off lists why: smooth forms from the 6 m erosion (debris cones, fluting, spiky rims), rock and ground too orange and saturated beside Tunisian sandstone, a sky too deep a blue, and nothing ever set beside a photograph. Nothing yet ties land, surfaces, rocks, placement and sky into one scene each part can be seen in.

## The design

### Order

1. **One place, perfect**: the canyon mouth, a 2,048 m square about (3750, 3300) in the region. Every part is in it.
2. **The region**, 24,576 m a side, with the same tools and no hand work a recipe cannot repeat.
3. **The planet at its real size** (radius 5,232 km unless the research says otherwise), with the region set in without a seam.
4. **The website**: each part as the browser loads it, from orbit to the ground, on Astra’s planet engine.
5. **A second planet from a recipe alone.**

Each step is judged by the lane manager before the next is called done.

### Parts and holders

| session | holds | tools | page |
| --- | --- | --- | --- |
| `tat-scene` | stage, cameras, renders, the judge, the guide; later the website’s world view | `scripts/houdini/world/stage/` | `docs/worldmaking/README.md`, `assembly.md`, `port-to-web.md` |
| `tat-land` | the form of the land, its masks, its light maps | `scripts/houdini/tatooine/` | `land.md` |
| `tat-surfaces` | the ground and the rock | `scripts/houdini/world/surfaces/` | `surfaces.md` |
| `tat-models` | rocks, plants, buildings, machines, creatures | `scripts/houdini/world/models/` | `models.md` |
| `tat-placement` | where everything stands, and why | `scripts/houdini/world/placement/` | `placement.md` |
| `tat-weather` | suns, sky, dust, storms, night | `scripts/houdini/world/sky/` | `weather-and-light.md` |
| `tat-planet` | the research, the planet at real size, Astra’s engine | `scripts/houdini/world/planet/` | `planet.md`, `making-planets-different.md` |

A world’s numbers live in its recipe, `scripts/houdini/world/recipes/<world>/<part>.json`, a file a part; code holds none.

### The shared stage

A working folder outside git on the desktop holds each part’s published files, one folder a part. `stage/tatooine.usda` is sublayers only, one a part, and `stage/cameras.usda` holds the five cameras, so any session opens the whole scene with its own part in place. Until a part exists, a stand-in takes its place: the 16 December canyon tile and its maps.

- Metres, Y-up, `metersPerUnit = 1`; (x, y, z) = (east, up, −north) from the region’s centre.
- Prim paths: `/World/Land/<tile>`, `/World/Looks/<surface>`, `/World/Placed/<tile>/<model>`, `/World/Sky`, `/World/Cameras/<shot>`.
- A file is published by writing it beside the old one and renaming it over; the last two are kept.
- The masks the land gives to all: `rock`, `talus`, `gravel`, `sand`, `silt`, `pavement`, `salt`, `ledge`, `flow`, `deposit`, `varnish`, `fresh`, `shelter`, `bed`, `block`, `wind`.

### Five shots, three lights

`walk` (1.7 m over the wash floor, 28 mm), `ground` (0.3 m, 50 mm, low side sun), `wall` (20 m from the wall, 35 mm), `over` (120 m over the mouth, 28 mm), `far` (2,000 m over the escarpment, 35 mm); under `morning` (suns about 18° up), `noon` (60°) and `sunset` (4°). The cameras stay the same from the first day, so the guide can show what each change did.

### The judge

One sheet a shot: the frame beside photographs of a real place of that kind at the same angle of view, four crops at 100%, and numbers that help the eye: the brightness histogram, saturation, detail by size (the radial power spectrum), repeats (autocorrelation) and the evenness of spacing. Photographs come first from Tunisia, where the films were shot (Tamerza, Mides, Sidi Bouhlel, Chott el Djerid, Ong Jmel, Matmata), under free licences, with credits.

### The graphics card

One RTX 5090 is shared by every lane on the desktop. How many jobs may use it at once, and what each must check and write first, is one page kept by the desktop’s keeper, `C:\houdini-space\QUEUE.md`; its numbers changed twice on the first day, so they are not copied here. Frames are worked at 960 x 540 and on crops; 3840 x 2160 only for frames ready to judge. Frames to be judged are not smoothed by a denoiser.

## What passes

At 100% and 3840 x 2160, a frame holds up beside a photograph of the same kind of place, and beside the best desert in a released game. It fails for any one of: soft or smooth form; blurry or woven texture; round, evenly spaced or evenly sized things; a repeat the eye finds; a blend that fades where sand would fill the gaps; a floating stone, or one sitting like a ball on a table; a clean edge on an old wall; one size of crack or ripple everywhere; colour more saturated than a photograph; a flat band of sky at the horizon; anything at the wrong size beside a 1.8 m person.

## How it is checked

- The pure parts of each tool (the lock, the render settings, the judge’s numbers, the camera maths) are tested beside their files.
- Each step’s frames go on the judge’s sheet and to the lane manager; the manager calls a step done.
- Every part writes its page in `docs/worldmaking/` as it works, so that step 5 can be made from the pages.

## Not in scope

- The website (`src/tatooine/`, `src/pages/Tatooine.jsx`) until step 4 opens.
- Film stills, in git or on the bucket.
- Binaries in git: frames, scans and bakes live in the working folder and on the bucket.
