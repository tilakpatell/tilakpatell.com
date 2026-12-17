# A generated station is planned in metres, and drawn at its plan’s size

## Context

The owner, 17 December: the stations “are not in scale at all they are so small”, and of everything made, that “things all go through proper scaling”. The space stations lane’s design (comment 7799185835 on #3001) rules that a station’s parts are true and never scale: a bigger station has more decks, bays and windows, never bigger ones.

Until now a generated station’s plan was laid in units of its own (`stationPlans.js`) and fitted to `SPAN × size` of the map (`stationKit.js`, `stationLook.js`). Its row’s `size` is drawn at random between 18 and 36 (`expanse/gen/stations.js`), so one unit was anything from 9.3 to 33 m. Every part grew with the station. A hangar mouth was 185 to 661 m wide, a window row 5.7 to 20.5 m apart and a plate 30 to 149 m. A part cannot be made true while its unit changes from station to station, because one instanced cut serves every station of a model. The lane’s measure counts 145 rows out of range across the twenty plans (`scripts/stations-measure.mjs`, #3326). The step-1 plan is comment 7799503699 on #3001.

## Decision

A plan’s unit is `PLAN_UNIT` metres (18), the same for every plan and every size. A plan is run in a frame of that scale, so the hull’s space, its UVs and `buildStation`’s output are metres. A part that is true takes its sizes in metres (`1 / hull.scale` of its frame). The map draws a planned station at `MAP_METRE` a metre (`stationLook.js`, `stationKit.js`’s `mouthOf`), whatever its row’s `size`. The near cut reaches `NEAR`, 18 of the station’s own longest sides.

18 m puts every body between 1,235 and 2,201 m, inside the 1,133 to 2,267 m the map drew before. The next steps change the parts, not the lengths. The classes (outpost, station, hub) then write their plans in metres outright, and `PLAN_UNIT` goes.

## Consequences

- One cut a model still serves every station of it. The parts are made true in the later commits of the same pull request.
- A station’s row `size` no longer sizes its body. It still places the station (`poleHeight`), and events, zones and fights still read it as the body’s reach. A size-18 station drawn from a 2.2 km plan is twice what its `size` says. Those readers move to the declared size with the classes ([the lane’s design](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7799185835), piece 4, step 3).
- `stationKit.js`’s `SPAN` sizes nothing now. It is kept because the stations’ measure reads it, until that reads `lengthOf`.
- The preview page (`scripts/preview/station-kit.html`) draws a planned station at its metres and frames its views in its longest sides, as before.

## Revisit when

The size table of the lane’s design (piece 1) lands. Each kind is then drawn at its class’s size, by a plan written in metres.
