# A space station's size is declared from who it holds, and its parts are true

## Context

The owner, 2026-12-17, of the stations: “The big thing I saw was scale these are not in scale at all they are so small”, “Especially if space stations are supposed to be with a bunch of aliens and atuff”; asked whether they should grow before the planets' true size is built, “Grow stations now”. Of everything made: “make sure … that things are to scale … that things all go through proper scaling and so it makes snese”.

Measured on the one ruler (the stations lane's measure, `scripts/stations-measure.mjs` on #3326): Home and Projects as `main` draws them are 146 m and 154 m long; the other four home stations' bodies 753 to 1,347 m; a generated station 1,133 or 2,267 m, its hangar mouth 184 to 490 m wide for a ship 35 m long, its window rows 5.7 to 20.5 m apart. A Star Destroyer is 1,600 m. `universes.js` drew the home stations at “117 to 142 ship lengths” across a ship of 0.26 units (9.6 m today); on 2026-12-15 the ships became their true size ([every hull at its true length](2026-12-15-every-hull-at-its-true-length.md)) and the stations did not move with them. The lane's design is comment 7799185835 on #3001.

Considered:

- **Leave the sizes.** A station stays smaller than the ships that dock at it and the crowds it is meant to hold; the owner has said that is the fault.
- **Shrink the bodies to their rooms.** True to what is walked today (one hangar and a few rooms), but a station then holds a few dozen people, not “a bunch of aliens”, and stands smaller than a Star Destroyer.
- **Declare each station's size from who it holds**, and build its parts at their true size, so a bigger station has more parts, never bigger ones.

## Decision

The third. `src/data/stationSizes.js` is the one table: three classes by who they hold (an outpost 0.8 to 1.5 km, hundreds to a few thousand; a station 2.5 to 4 km, tens of thousands; a hub 6 to 10 km, hundreds of thousands and more); the six home stations at the proportion to the Falcon they were drawn at to the old ship (4,281 to 4,940 m, each keeping its share); each generated kind's class; and the parts that never scale (a storey 3.5 m, a door 2.1 m, a plate 2 to 3 m, a hangar mouth by the class of ship it takes on `hulls.js`'s `BAY`: a fighter's 24 by 8 m, a freighter's 50 by 16 m, and the freighter's room 72 by 104 m under 24); and the floor a person takes in a busy concourse (1.4 m² busy and 3.3 m² free, Fruin's walkway Levels of Service C/D and A, the measure's figures), so a hall's floor says how many it holds. Its test holds the code's hangars to it.

## Consequences

- The map, the dock, the inside and the measure read one number for a station's size and one for each part; a plan is written in metres.
- The table changes nothing drawn. The home stations grow to it in a pull request of their own (the design's piece 2), which moves their ring round Earth and everything that reads their size; the generated stations are rebuilt in metres in another (piece 4). Until the planets' true size is built, a home station stands about two thirds as wide as Earth is drawn: the owner chose that.
- A bigger station is more work to draw: more decks, bays and windows, not one model scaled up.
- The test found `hulls.js`'s `BAY.freighter` (44 m, the Ghost) longer than pad 01 takes (38.2 m): stated in the table, reported to the lane, not mended here.

## Revisit when

The owner sees the true-size sheet and moves a class; the planets are built at their true size (the home ring is restated again); or a capital ship is to berth, which needs a class of mouth or an open arm this table does not state.
