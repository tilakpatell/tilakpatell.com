# Making a world

How a planet of the universe is made photoreal, to the standard of a released AAA game: first as a 4K master world in Houdini, then on the website. Tatooine is the first. These pages are written as it is made, so that a session that knows nothing of Tatooine can make a different planet from them alone ([the design](../superpowers/specs/2026-12-17-tatooine-master-world-design.md)).

The owner, 17 December 2026, as written: “Once everything is done and you checked to make sure all aspects of tattoine are photorealistic accurate to source and tested with ship and the photorealistic of crew walking wnd NPCs and perfected then take pictures and make sure to outline detailed steps for future planets to see how and what photo realism is and how to make a AAA quality world”. His other words are in the design.

**To make another planet, start at [make another world](make-another-world.md):** fifteen steps from choosing the world to its last picture, with what to take from Tatooine and when each step is good enough. Behind it: [how every number was worked out](numbers-and-decisions.md), [where textures, rocks and models come from](assets/README.md), [how it is done in Houdini](houdini/README.md), [what worlds share](shared-between-worlds.md), the plans for [Hoth](planets/hoth.md), [Kamino](planets/kamino.md) and [Coruscant](planets/coruscant.md), and [how a manager runs its builder sessions](running-the-sessions.md).

What photoreal is, the ten things that decide it, and how each is told: [what photoreal is](what-photoreal-is.md). What has to pass before the pictures are taken: [the last test](the-last-test.md).

## An AAA world, step by step

Sixteen steps, in order. Each says what goes in, the tool and its command, the settings that matter, what comes out, how long it took, its test, and how it usually fails. The details are on the page of the part that does it, written when the step has been done once.

| # | step | what comes out | its page |
| --- | --- | --- | --- |
| 1 | **Learn the place**: the sources (the films first), real places like it, photographs, the table of true sizes | a research page, `refs/` with credits, `planet/sizes.json` | [planet](planet.md), [assembly](assembly.md) |
| 2 | **Write the recipe**: rock, water, wind, age, light. This is where planets become different | `scripts/houdini/world/recipes/<world>/<part>.json`, a file a part | [making planets different](making-planets-different.md) |
| 3 | **Fix the shots, the lights and the ruler** before anything is made | `stage.json`, `stage/cameras.usda`, a 1.8 m person in every shot | [assembly](assembly.md) |
| 4 | **The form of the land** | `land/<tile>/land.usd`, the heights, the masks | [land](land.md) |
| 5 | **What it is made of** | `surfaces/surfaces.usd`, one material a surface, and how they are laid on the land | [surfaces](surfaces.md) |
| 6 | **Stones and plants** | `models/<name>/`, each with its measured size | [models](models.md) |
| 7 | **Built things** | `models/<name>/` for buildings, machines and props | [built things](built-things.md) |
| 8 | **Where everything stands, and why** | `placement/<tile>.usd` | [placement](placement.md) |
| 9 | **Light, air and weather** | `sky/sky.usd`, one camera response for every lane | [weather and light](weather-and-light.md) |
| 10 | **People, creatures, droids and the ship** | `life/` | [people and creatures](people-and-creatures.md) |
| 11 | **One place passes, whole** | the seven shots at 3840 x 2160 in three lights, each beside its photographs | [assembly](assembly.md), [what photoreal is](what-photoreal-is.md) |
| 12 | **The region from the same recipe** | every kind of land the region holds, with no hand work a recipe cannot repeat | [land](land.md) |
| 13 | **The planet** | a global map with causes, the named places where the sources put them, the region set in without a seam | [planet](planet.md); the order, inputs, checks and times for any planet: [the planet method](planet-method.md) |
| 14 | **The website** | each part as the browser loads it, on the same cameras, at Ultra and at Low | [port to web](port-to-web.md) |
| 15 | **The last test** | two yeses for every row: the manager’s at 100%, and a blind one | [the last test](the-last-test.md) |
| 16 | **The pictures** | the seven shots in three lights, each named place, the planet from orbit, the ship, the crew and the people, from Houdini and from the site, beside their photographs | [the last test](the-last-test.md) |

For Tatooine, steps 3 to 11 are worked on together in one place, the canyon mouth: a 2,048 m square centred on (5000, 1800) in the region, the mouth itself at about (5280, 1540). A step is judged by the manager before it is called done. The proof is a session that has not worked on Tatooine making one 2 km place on a different planet from these pages.

## Who holds what

One session a part. A part’s page is written by its holder as it works: what goes in, the tool, the settings that matter, what comes out, how it is checked, how long it took, what failed and why, with a before and after. Frames that failed are kept: the guide needs them.

| part | its page | its tools |
| --- | --- | --- |
| the stage, the cameras, the renders, the judge, this guide; later the website’s world view | this page, [what photoreal is](what-photoreal-is.md), [the last test](the-last-test.md), [assembly](assembly.md), [port to web](port-to-web.md) | `scripts/houdini/world/stage/` |
| the form of the land, its masks, its light maps | [land](land.md) | `scripts/houdini/tatooine/` |
| what the ground and the rock are made of | [surfaces](surfaces.md) | `scripts/houdini/world/surfaces/` |
| rocks and plants | [models](models.md) | `scripts/houdini/world/models/` |
| buildings, machines, props | [built things](built-things.md) | `scripts/houdini/world/built/` |
| where everything stands, and why | [placement](placement.md) | `scripts/houdini/world/placement/` |
| erosion and weathering below 1 m: traces on the ground (prints, tracks, worn paths, stains, dried mud, crust, salt, rills), then wear on rock, walls and models | [traces](traces.md) | `scripts/houdini/world/weathering/` |
| people, droids, animals, the crew on foot, the ship on the ground | [people and creatures](people-and-creatures.md) | `scripts/houdini/world/life/` |
| suns, sky, dust, sand in the air, storms, night | [weather and light](weather-and-light.md) | `scripts/houdini/world/sky/` |
| the research, the true sizes, the planet | [planet](planet.md), [making planets different](making-planets-different.md) | `scripts/houdini/world/planet/` |

Each shared thing has one owner, and everyone else takes it. The camera’s response (exposure, white balance, tone) is weather’s; where the cameras stand is the stage’s; the colour of each rock bed is surfaces’; true sizes are the planet’s; steep rock is the land’s; loose stones over about 15 mm are placement’s; the sand and small stuff between them is surfaces’ displacement. Where two parts each made their own, the two did not match.

Code holds no world’s numbers. A world’s numbers are its recipe, one file a part: `scripts/houdini/world/recipes/<world>/<part>.json`. That is what makes a second planet possible.

## The frame every part shares

- **Units and axes.** Metres. Land data is x east, z north, from the region’s centre. Houdini and USD are Y-up: (x, y, z) = (east, up, −north), `metersPerUnit = 1`, `upAxis = "Y"`. Things are put in region coordinates, never a tile’s.
- **Scale.** One ruler, the metre, from a grain of sand to the planet. A thing has its true size, with its source, before it is made, and its file’s measured bounds match it before it is published. The rule for every lane of the site is [`docs/health/SCALE.md`](../health/SCALE.md); here it is also held by a 1.8 m person in every judged frame ([assembly](assembly.md)).
- **Rasters** keep the row order, centres and cell size of the land’s README, and every folder of them carries a `meta.json` with size, step, centre, row order and units.
- **Prim paths.** `/World/Land/<tile>`, `/World/Looks/<surface>`, `/World/Placed/<tile>/<model>`, `/World/Life/<name>`, `/World/Ships/<name>`, `/World/Sky`, `/World/Cameras/<shot>`, `/World/Scale/<shot>`.
- **The stage.** `stage/tatooine.usda` holds sublayers only, one a part, so each part is seen in place as soon as it is published. Until a part exists, a stand-in takes its place.
- **The masks the land gives everyone** (float32, 0 to 1 unless said): `rock`, `talus`, `gravel`, `sand`, `silt`, `pavement`, `salt`, `ledge`, `flow` (log drainage area), `deposit`, `varnish`, `fresh`, `shelter`, `bed` (an index), `block` (metres), `wind` (x and z, metres a second).
- **Large files** live outside git: in the shared working folder on the desktop while they are made, and on the bucket under a new prefix once kept. Nothing on the bucket is overwritten.
- **To publish a file** in the shared folder: write it beside the old one under a new name, then rename it over; keep the last two in `old/`. Nobody writes in another part’s folder.

## The seven shots

The same cameras from the first day to the last, so that this guide can show how the picture improved and which change did it.

| shot | camera | what it tests |
| --- | --- | --- |
| `walk` | 1.7 m over the wash floor, looking up the canyon, 28 mm | everything at once |
| `ground` | 0.3 m over the ground, 50 mm, low sun from the side | depth of the surfaces |
| `wall` | 20 m from the rock wall, 35 mm | joints, beds, ledges, rubble |
| `over` | 120 m over the mouth and its fan, 28 mm | the shape of the land, the size of things |
| `far` | 2,000 m over the escarpment, 35 mm | pattern, repeats, haze |
| `people` | 1.7 m, 50 mm, two or three people crossing the wash floor 5 to 12 m away | feet on the ground, weight, cloth, prints, skin in this light |
| `ship` | 1.7 m, 28 mm, a ship on the gravel at the mouth, framed whole, its crew beside it | weight, marks in the ground, true size |

`people` and `ship` are also clips of 8 seconds, judged once the first five pass. Lights: `morning` (suns about 18° up), `noon` (about 60°), `sunset` (about 4°). Lens lengths are for a full-frame (36 mm) sensor.

## The graphics card

One card is shared by every lane on the desktop, and the owner’s own use of the PC comes first. How many jobs may use the card at once, what each checks before it starts, and what it writes, is one page kept by the desktop’s keeper: `C:\houdini-space\QUEUE.md`. Read it before each heavy job; its numbers changed twice on the first day, so they are not copied here. Work is done at 960 x 540 and on small crops until the form is right; 3840 x 2160 is for frames ready to be judged.
