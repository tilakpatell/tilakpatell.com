# One Tatooine: the galaxy's globe, the flight and the master place as one planet

Written by the planet lane (`tat-planet`), 17 December 2026, as step 4 of [making a world](../../worldmaking/README.md).

## What was asked

The owner, 17 December 2026: “have a plan to generate the entire planet and make it real and then see how it works on the website”, and “the goal of astra pipeline is to make one planet thats custom (tatooine) perfect ... we want this planet to be an example with everything (photorealistic with real terrain, weather, scaling)”.

The task: one planet, at its true size, from orbit to the ground with no jump, and a plan that makes the three Tatooines one.

## What is wrong today

The site has three Tatooines, and they do not agree.

| | where | what it is | its ground | where on the planet |
| --- | --- | --- | --- | --- |
| the globe | the galaxy (`src/components/galaxy/bodies.js`, `LOOKS.tatooine`) | a sphere with a drawn palette and knobs (`dunes`, `mesas`, `salt`) | noise, no map | nowhere in particular |
| the flight | `/fly/tatooine` (`src/lib/land/flight/named/tatooine.js`) | an Astra named world, radius 5,232 km, `on: false` | Astra's generator from the base `u1:mw:3360:6`, not this planet's map | its spot is 18 N, 32 W |
| the master place | `#/tatooine` (`src/tatooine/`) | the land lane's 24,576 m region, standalone and fenced | Houdini's region, baked to `public/tatooine/land/` | a flat square, on no sphere |

- The flight's spot (18 N, 32 W) and the recipe's region centre (33.6 N, 8.0 E) are 3,556 km apart. The recipe's comes from the research: the Chott el Djerid's latitude, so the suns climb as they did over the set ([the note](../../research/2026-12-17-tatooine-the-planet.md)).
- The master place is flat. Its edge is 12.3 km from its centre, where a sphere of 5,232 km falls d²/2R = 14.4 m below the tangent plane (28.9 m at its corners). Laid flat on the sphere it would meet the ground round it with a step of up to 29 m, so it must be bent onto the sphere.
- The globe's colours are chosen, not caused. The map's own albedo from orbit (`render_orbit.py`'s `albedo_map`) is not used anywhere.

## The design

One source: the planet's map, made by causes (`scripts/houdini/world/planet/`, [the planet](../../worldmaking/planet.md)), with the region set into it by `refine.py`. Every Tatooine reads it, at the detail its distance needs.

### 1. The map, published

- **What:** the six faces at 4096 samples (about 2 km), with Astra's faces and mapping (`src/astra/planet/cubeface.js`). The fields the site needs: `height`, `province`, `sand`, `salt`, `dune`, `wind_east`, `wind_north`. The albedo from orbit goes in as a colour field.
- **How:** tiles of 512² a face (8 × 8 a face, 384 in all), at three levels (4096, 1024, 256), so a far camera loads 256² and the ground loads only the tiles under it. Height as 16-bit integers over the planet's datum at 0.25 m a step (−8 to +8 km); kinds as bytes; colour as KTX2.
- **Where:** the R2 bucket under a new prefix, `tatooine/planet/v1/`, never overwritten (a new map is `v2`). Only the 256² level (a few MB in all) could go in git, if the site must run without the bucket.
- **Checked:** a test reads a tile back through the JavaScript reader and matches `height.npy` at fixed samples to 0.25 m.

### 2. The height function, one for all

`heightFn(dir, footprint) → metres` is the engine's one entry point ([its design](2026-12-16-astra-planet-engine-design.md), §3). Tatooine's is new, in `src/astra/planet/tatooine/`:
- **far** (footprint over 2 km): the map's height, bilinear in (s, t) on the face, at the level whose sample fits the footprint;
- **inside the region's square:** the land lane's heights (the committed bake, 2049² at 12 m, or its 6 m source), lifted by `refine.py`'s datum and laid on the sphere (each sample's region x and z, then the azimuthal equidistant map to a direction, as `geo.py`). Where the footprint is under 12 m, the bake's own detail;
- **outside it, near:** the map plus the landform library under 2 km, by province (the task's part (c): the land lane's eroded tiles, and real deserts from Copernicus GLO-30), faded in by footprint;
- **the seam** is `refine.py`'s, done once in Python and published, not done again in JavaScript. The function's only blend is by footprint, and a test walks a line across the square's edge at 1 m and asks for no step over the region's own.

The same function serves collision (`groundAt`), so the picture and collision agree.

### 3. The globe

The galaxy draws Tatooine from the map's 256² colour and height tiles, its air from `bodies.js` as today. `LOOKS.tatooine`'s `pal` and `p` stay for the planets that have no map. A planet with a map is one with `map: 'tatooine/planet/v1'` in its row.

### 4. The flight

`named/tatooine.js` gets the map: `ground: 'map'`, its spot moved to the region's centre (33.6 N, 8.0 E), and `on: true` once the engine draws it. The engine is the planet engine's flight draft (pull request 3233, `claude/astra-planet-engine-flight`, which holds the drawn draft, 3212), brought up to `main` on the planet lane's own branch, with the plants draft (3249) merged in. Its two suns are the second open need in `named/tatooine.js` (the sky lane's).

### 5. The master place

`#/tatooine` stays the 24 km master place: the land, light, air and life lanes' frames are judged there. It gains its place on the planet:
- its frame's latitude and longitude are the recipe's (`region`), so its suns' paths are the planet's;
- leaving it upward hands over to `/fly/tatooine` at the same spot and height, where the ground is the same heights by construction.

The fence (`src/tatooine/fence.test.js`) lets `src/tatooine/` import only three.js, itself and `src/astra/*.js`. Joining the two is a question for the owner (below), not something this design decides.

## The order, each a pull request

1. The map published: the tiler (`scripts/houdini/world/planet/publish.py`), the bucket prefix, the JavaScript reader and its test.
2. The height function: far, region, seam test. No landform library yet.
3. The engine: the flight draft brought up to `main` with the plants draft, given Tatooine's height function. Frames at 3840 x 2160 from orbit, 400 km, 30 km, 1 km and 2 m, Ultra and Low.
4. The globe from the map.
5. The landform library under 2 km.
6. The master place's latitude and the hand-over upward.

## What is tested, and how it is checked

- Python and JavaScript read the same samples: the reader's test against fixtures cut from `height.npy`.
- The seam: no step across the region's edge over the region's own steps (`refine.py` measures 0.4 to 57 m across, and up to 90 m inside).
- Places: every named place in `places.json` lies where the map says its kind is (the homestead on the chott's edge, Mos Eisley at the Jundland's south-east end).
- The bar: frames beside photographs of the same kind of place, at 100% and 3840 x 2160 (PLAN.md).

## Not in scope

- Weather on the whole planet (the sky lane's).
- Other planets' maps: each is a recipe of its own ([making planets different](../../worldmaking/making-planets-different.md)).

## Questions for the owner

- **The fence.** May `#/tatooine` import Astra's planet engine (`src/astra/planet/`), or must the master place and the flight stay two programs that read the same data?
- **The flight's spot.** Moving it from 18 N, 32 W to the region's 33.6 N, 8.0 E moves where every flight to Tatooine lands. Is that wanted?
