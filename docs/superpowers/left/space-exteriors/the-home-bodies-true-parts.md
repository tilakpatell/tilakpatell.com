# The home bodies' true parts

The six home stations grew to their true size on 2026-12-17 (`universes.js`'s `HOME_GROWTH`, 3.6; 4,281 to 4,940 m across). A part is true and never scales (`src/data/stationSizes.js`'s `PARTS` and `MOUTH`: a storey 3.5 m, a door 2.1 m, a plate 2 to 3 m, a freighter's mouth 50 × 16 m, a fighter's 24 × 8 m). These parts are built as shares of a station's size, so the growth stretched them. Not mended in that piece: each is the next piece's, on `claude/home-bodies-true-parts` (the stations manager's ruling, 7800787589 §6). Sizes on the ruler, `MAP_METRE`.

| part | file | stretched to | true |
| --- | --- | --- | --- |
| Home's habitat-ring windows (512 × `DETAIL` round the ring) | `src/components/universe/stations.js` (`home`, the windows' paint) | a cell 5.9 m wide (1.6 m before), the tube 494 m across | a window row a storey apart, 3.5 m |
| the hung bay of Experience, Résumé, Contact and Terminal (`BAY.w`, `BAY.r` of the size) | `src/components/universe/places/homeBays.js`, `homeBay.js` | 1,327 to 1,480 m wide, the mouth 728 to 812 m across (4.5 times too big before, 16 now) | a freighter's mouth 50 × 16 m (`MOUTH.freighter`), a room behind it 72 × 104 × 24 m (`HANGAR`) |
| the mast the bay or the hull hangs on (`BAY.drop` of the size) | `homeBays.js` (`bayAt`, `ownDoorAt`) | 3,318 to 3,828 m long; Home's and Projects' own hull (true, in metres) hang 3.8 km under the body | hung at the body's foot (the ruling, 7799935884 §4) |
| the little lights (windows, nav lights, beacons: the `beads`, each `r` a share of the size) | `stations.js` | 3.6 times what they were | a lamp at its true size |
| the plates (`TILE`, 10 map units; the plating's `repeat`) | `stations.js`, `stationFinish.js`'s `boxUV` | not stretched by the growth, but 370 m a plate before and after | 2 to 3 m |
| the solar blankets' cells | `stations.js` (`blanket`) | held: the repeat grew with the station (`DETAIL × HOME_GROWTH`) | as they were |

The sign over each (`2.9 × size`, 6.2 to 7.2 km) grows on purpose: it is a name read from the first view, not a part (7799935884 §4).
