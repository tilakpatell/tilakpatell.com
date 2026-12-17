# A generated station’s `size` is not its body

Since #3340, a planned station is drawn at its plan’s metres: 1,235 to 2,201 m long, whatever its row’s `size` (18 to 36 map units, `src/components/expanse/gen/stations.js`). Several readers still take `size` for the body’s reach:

- `src/components/universe/events/sceneEvents.js:296`, a sphere of radius `size` round each station, and `:318`;
- `src/components/universe/events/zones.js`, `STATION_REACH × size`;
- `src/components/universe/events/fights.js:127`;
- `src/components/expanse/gen/extras/anchored.js:32`, 3 sizes off;
- `src/components/expanse/gen/stations.js`’s `poleHeight`, 4 sizes past the star and 3 past each planet.

The fault predates #3340. A body’s half-diagonal was 1.47 × `size` before, so a sphere of radius `size` already lay inside the body it stands for. Since #3340, a size-18 station drawn from a 2.2 km plan reaches 2 to 2.9 × its `size`. `poleHeight`’s clearances still hold, because no body is longer than the largest drawn before (2,201 m against 2,267).

Owed (step 3 of the generated stations in metres, with the lane’s manager’s word, 7799544756 on #3001): every reader takes one pure reach beside the stations’ table, the declared size of the station’s class (`src/data/stationSizes.js`’s `CLASSES`, `KIND_CLASS`). Each change is posted as `SHARED LINES ·` first; `src/components/universe/events/` is not the stations lane’s.
