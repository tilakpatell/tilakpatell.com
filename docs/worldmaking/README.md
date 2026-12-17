# Making a world

How a planet of the universe is made photoreal: first as a 4K master world in Houdini, then on the website. Tatooine is the first, and these pages are written as it is made, so that a second planet can be made from them alone ([the design](../superpowers/specs/2026-12-17-tatooine-master-world-design.md)).

The owner’s words, 17 December 2026: “No soft and smoothness the textures need depth and everything needs to work together and houdini needs to make it possible and how we can make a 4k realistic world first then we can see how to port to web. Do step by step and document the process so if we ever make another planet we know how to make the most detailed planet.”

## The steps, in order

Each step is judged before the next is called done. Work for a later step may start early when it holds nothing up.

| step | what | done when |
| --- | --- | --- |
| 1 | **One place, perfect.** Tatooine’s canyon mouth, a 2,048 m square about (3750, 3300) in the region | the five shots at 3840 x 2160, in three lights, each hold up beside photographs of the same kind of place at 100% |
| 2 | **The region**, 24,576 m a side: the homestead and the salt flat, Mos Eisley, the dune edge, the badlands, the gravel plain | the same tools, no hand work a recipe cannot repeat |
| 3 | **The planet at its real size** (radius 5,232 km unless the research says otherwise) | a global map with causes, the named places where the sources put them, the region set in without a seam |
| 4 | **The website**: each part as the browser loads it, joined to Astra’s planet engine, orbit to ground | the same cameras as the Houdini frames, at Ultra and at Low, with load size and frame time |
| 5 | **A second planet, from a recipe alone** | it comes out, and it comes out different |

## Who holds what

Seven sessions, one part each. A part’s page is written by its holder as it works: what goes in, the tool, the settings that matter, what comes out, how it is checked, how long it took, what failed and why, with a before and after.

| part | its page | its tools (Houdini and Python) |
| --- | --- | --- |
| the stage, the cameras, the renders, the judge, this guide | [assembly](assembly.md), [port to web](port-to-web.md) | `scripts/houdini/world/stage/` |
| the form of the land, its masks, its light maps | [land](land.md) | `scripts/houdini/tatooine/` |
| what the ground and the rock are made of | [surfaces](surfaces.md) | `scripts/houdini/world/surfaces/` |
| rocks, plants, buildings, machines, creatures | [models](models.md) | `scripts/houdini/world/models/` |
| where everything stands, and why | [placement](placement.md) | `scripts/houdini/world/placement/` |
| suns, sky, dust, sand in the air, storms, night | [weather and light](weather-and-light.md) | `scripts/houdini/world/sky/` |
| the research, the planet at its real size | [planet](planet.md), [making planets different](making-planets-different.md) | `scripts/houdini/world/planet/` |

Code holds no world’s numbers. A world’s numbers are its recipe, one file a part: `scripts/houdini/world/recipes/<world>/<part>.json`. That is what makes a second planet possible.

## The frame every part shares

- **Units and axes.** Metres. Land data is x east, z north, from the region’s centre. Houdini and USD are Y-up: (x, y, z) = (east, up, −north), `metersPerUnit = 1`, `upAxis = "Y"`. Things are put in region coordinates, never a tile’s.
- **Rasters** keep the row order, centres and cell size of the land’s README, and every folder of them carries a `meta.json` with size, step, centre, row order and units.
- **Prim paths.** `/World/Land/<tile>`, `/World/Looks/<surface>`, `/World/Placed/<tile>/<model>`, `/World/Sky`, `/World/Cameras/<shot>`.
- **The stage.** `stage/tatooine.usda` holds sublayers only, one a part, so each part is seen in place as soon as it is published ([assembly](assembly.md)).
- **The masks the land gives everyone** (float32, 0 to 1 unless said): `rock`, `talus`, `gravel`, `sand`, `silt`, `pavement`, `salt`, `ledge`, `flow` (log drainage area), `deposit`, `varnish`, `fresh`, `shelter`, `bed` (an index), `block` (metres), `wind` (x and z, metres a second).
- **Large files** live outside git: in the shared working folder on the desktop while they are made, and on the bucket under a new prefix once kept. Nothing on the bucket is overwritten.
- **To publish a file** in the shared folder: write it beside the old one under a new name, then rename it over; keep the last two in `old/`. Nobody writes in another part’s folder.

## The five shots

The same five cameras from the first day, so that this guide can show how the picture improved and which change did it.

| shot | camera | what it tests |
| --- | --- | --- |
| `walk` | 1.7 m over the wash floor, looking up the canyon, 28 mm | everything at once |
| `ground` | 0.3 m over the ground, 50 mm, low sun from the side | depth of the surfaces |
| `wall` | 20 m from the rock wall, 35 mm | joints, beds, ledges, rubble |
| `over` | 120 m over the mouth and its fan, 28 mm | the shape of the land, the size of things |
| `far` | 2,000 m over the escarpment, 35 mm | pattern, repeats, haze |

Lights: `morning` (suns about 18° up), `noon` (about 60°), `sunset` (about 4°). Lens lengths are for a full-frame (36 mm) sensor.

## What passes

A frame passes when, at 100% size and 3840 x 2160, it holds up beside a photograph of the same kind of place, and beside the best desert in a released game. “Better than before” does not pass. It fails for any one of: soft or smooth form; blurry or woven texture; round, evenly spaced or evenly sized things; a repeat the eye finds; a blend that fades where real sand would fill the gaps; a stone that floats, or sits on the ground like a ball on a table; a clean edge on an old wall; one size of crack or ripple everywhere; colour more saturated than a photograph; a flat band of sky at the horizon; anything at the wrong size beside a 1.8 m person.

The judge’s sheet ([assembly](assembly.md)) sets each frame beside its photographs with four crops at 100% and the numbers that help the eye. The numbers help; the eye decides.

## The graphics card

One card is shared by every lane on the desktop. A job of more than two minutes, or more than 8 GB of the card, takes the lock first (a folder that only one process can create), writes who holds it, and lets it go when the job ends, also when it fails. No job holds the card for more than 45 minutes. Work is done at 960 x 540 and on small crops until the form is right; 3840 x 2160 is for frames ready to be judged.
