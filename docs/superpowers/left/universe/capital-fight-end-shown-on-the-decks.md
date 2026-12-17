# The capital fight's end shown on the decks and on the map

The fight's end is rules and events (`src/lib/capital/outcome.js`, `fight.end`, the `fight-end` and `ship-lost` events), and the ship carries it (`ship.end`). What the visitor sees of it waits on files that are not the engagement builder's:

- **The alarm and the lamps** (`src/runtime/imperial/shipState.js`’s `alarmOf`, the inside builder’s). It reads the systems alone. Wanted:
  - with `ship.end`, the alarm `outcome.js`’s `alarmAfter(ship.end, now)` gives (the end’s alarm, standing down to none after its seconds; red for good when lost).
- **The consoles and a station’s prompt** (`deckDisplays.js`’s readout, `tour.js`’s status line). These are the combat UX lane’s. Wanted: the end and its cause shown from `ship.end` (`how`, `why`), the refusals `'lost'` and `'ended'` shown, and on a lost ship the way to the hangar while `ENGAGE.abandon` lasts.
- **The ship's end drawn** (the destruction lane): from `ship-lost` (`at`, `mass`, `metres`, `sections`, `velocity`), by her mass, the broken sections first.
- **After a loss** (the tour’s page and the map builder): a new engagement from the standing orbit, or on the map the visitor in the fighter, once the end has played.
- **The map's own fight** (`src/components/universe/capitalRoam.js`) has no end until it reads the one engagement (the design’s piece 4).
