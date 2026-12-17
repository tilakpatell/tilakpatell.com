# The space stations, measured: every station on the one ruler

The space stations lane’s truth about scale today: every station a visitor docks at or walks in, measured in metres on the one ruler (`MAP_METRE`, 0.027 map units a metre, `src/data/hulls.js`; a walked place draws 1 unit a metre), each number with where it was read. The owner, 2026-12-17: “the UX for space stations suck and also they need more photoeslasim and better assets for the space station and need to be in scale”. Made by `scripts/stations-measure.mjs` (its entry: `docs/architecture/universe-home.md`). Text and data only.

## How each number is read

- **From the site’s own modules, never from a picture.** The script imports the module that states a size (`places/homePlan.js`’s `homeInteriorOf` and `homeThingsOf`, a station’s `places/home/station/<id>/plan.js`, `places/homeBays.js`, `places/interior.js`, `places/insideKit.js`, `src/lib/rooms/walker.js`, `universe/universes.js`, `src/data/hulls.js`) and reads the figure the scene builds from. A row says the file and line.
- **Built in Node where a size lives only in geometry.** The four old bodies of `universe/stations.js` (every part a multiple of the station’s size) are built headless as `planets.js` builds them, and measured by the box of their visible meshes, glows and haze left out (`scripts/lib/stations-measure/bodies.mjs`). A generated station’s plan is run as `stationPlans.js`’s own `frameOf` runs it (`createHull({ dry: true })`) for its bounds in its own units.
- **A generated station has no metre.** Its plan is in units of its own, fitted on the map to `SPAN × size` (`stationKit.js`, 1.7) map units across its longest side, its size 18 to 36 (`expanse/gen/stations.js`’s `STATION_SIZE`). Each plan is measured at both ends: a unit is 9.3 to 33 m by plan and size, and every part of it (its mouth, its windows, its lamps, its plates) grows with it.
- **Judged by the scale gate’s own rule.** Each size goes through `scripts/scale/rule.mjs`’s `judge` with one of its classes (a person, a door, a storey, a prop, a furnishing, a room, a station). A size no class covers is held to a range proposed in `scripts/lib/stations-measure/table.mjs` (`PROPOSED`), each with its real-world source, marked “(proposed)” in every table, and offered to the one-scale lane on #3001.
- **Ships at their true size.** Each flyable ship is its row of `HULLS` long; its width and height are its own model’s at that length (`scripts/scale/glb.mjs`’s bounds). The Star Destroyer’s box is the one `shipModelsCore.js` states.

## The runs

- [2026-12-17](2026-12-17-measure.json), over `main` at `0a6bf6d60`: 620 things at 56 stations, 179 out of range, 0 not stated anywhere, 441 in range. The tables are in the comment `SCALE · space stations` on #3001 (7798912301).
- [2026-12-17, the assets](2026-12-17-assets.json) (`--assets`): each station’s code counted, every model it loads read from its own bytes, what each level fetches, what is shipped and never drawn. The verdict is the comment `ASSETS · space stations` (7799018129).

## What is out, worst first (2026-12-17)

1. **The generated stations’ mouths and windows grow with the station.** A plan’s hangar mouth is 20 by 9 of its own units, so on the map it is 184 to 490 m wide and 83 to 295 m high (`stationParts.js`’s `bayHousing`): up to 8 times the highest real hangar door. A hab’s window rows are 0.62 units apart, 5.7 to 20.5 m: up to 4.6 storeys a row.
2. **Four home stations still fly you into a bay nine to ten times wider than the one you walk out into.** Experience, Résumé, Contact and the Terminal hang a bay 368 to 410 m across with a mouth 249 to 278 m wide and 155 to 173 m high (`homeBays.js`’s `BAY` and `TUNNEL`, times the station’s size); the bay walked is the spine’s 40 by 28 m under 14 (`homePlan.js`).
3. **A ten-metre ship’s lift under a true-sized ship.** At those four, and on every generated station’s pad, the ship is lent at its true length (`dockScene.js`, scale 1 ÷ `METRE`) onto a lift 18 m across (`insideScene.js`, radius 9; `insideKit.js`’s `PAD` 18): the Falcon, 34.75 m, overhangs it 8.4 m at each end. Proved, not estimated: the ship is not drawn at ten metres; the lift is a ten-metre ship’s.
4. **Résumé’s stairs.** 4.4 m in 12 risers is 0.37 m a step, twice the most a stair may rise (0.18 m), with a 0.6 m going (`resume.js`’s `ARCHIVE`).
5. **Doors past a door.** Projects’ arches to its project bays are 8.6 by 4.1 m, Home’s door to its screen room 5 by 4.2 m (`station/<id>/plan.js`’s `WAYS`): over the door class’s 3.5 m.

6. **The galaxy’s outposts are drawn on the one metre, sized on an older ruler.** The Star Wars galaxy has no station a visitor docks at or walks in; its outposts are flown to, 330 m across their rings and 370 m along the spar (`galaxy/nodes/placesDraw.js`). `galaxy/places.js` sizes its places by “a Star Destroyer’s 1,600 m being 16” (100 m a unit), but the galaxy draws a Star Destroyer 43.2 units long, so all it sized that way is 2.7 times smaller than it says.

The rest, a row a thing, is in the run’s data and the issue’s comment.

## What the stations are made of (2026-12-17)

Read by `--assets`: a model from its own bytes (triangles, each map’s pixel size from its header, its format and bytes, the PBR channels of each material), a station’s code by counting its source (geometry constructors, builder calls, materials by kind, unlit and not tone-mapped, lights, shadows, branches by level), and what is never drawn by the loader that would build its URL.

- **The generated stations are built in code, in their own units, with one plating set.** One repeat of the 4k set covers 26 units (`stationPlans.js`’s `TILE`), 241 to 859 m at true size: 4.8 to 17 pixels a metre on high and ultra, 1.2 to 4.2 on low.
- **The four spine stations’ bodies** (`stations.js`, 109 geometry constructors) are 3 to 7 meshes and 3,910 to 19,890 triangles for bodies 753 to 1,347 m across.
- **Models without maps.** The Terminal’s `terminal/kit.glb` has seven materials with no map at all; each family’s inside kit has two or three, and four or five without a normal map; Experience’s `boombox` and `ecg` each have a material without one.
- **Levels that draw less than Ultra** (each a breach of “every level the same picture”): the Terminal drops its housing and chiller on low (`terminalScene.js:569`); Résumé its upper bookcases (`resumeScene.js:568`); Contact its holo rings and beacon cones; Experience its haze cones; the generated insides their upper wall rows and stacked pillars (`insideKit.js:141`); the cast every second row that is not core (`homeCast.js:225`).
- **Light with no source.** The generated insides take the map’s key, fill and ambient (`insideLight.js:41-45`); the Terminal’s red strips are unlit and not tone-mapped (`terminalScene.js:458`).
- **Shipped and never drawn: 96 files, 29.00 MB**, each traced to its loader (the data’s `never`): Home’s furniture but the bronze (16.75 MB), Experience’s engine, spectrometer, headphones and desk without `m-` (2.74 MB), and others. Nothing was deleted.
- **Weight** is quoted, not measured again: [the six together, 2026-12-14](../home-six-together/README.md).
- **Real-GPU pictures** of a station: the desktop proof runs 49914406121 (`home-system-proof`, #3268’s branch), 49717714833 (`station-hangar-shots`) and 49702710868 (`home-stations-shots`, an artifact of 4.7 KB), all 2026-12-16.
