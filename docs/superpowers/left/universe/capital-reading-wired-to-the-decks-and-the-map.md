# The capital fight's reading, wired to the decks and the map

`src/lib/capital/reading.js` gathers what the decks and the map work out for themselves today. The UX lane draws from it. Not yet moved onto it:

- **`src/runtime/imperial/shipState.js`’s `readout` and `alarmOf`** (the inside builder’s): could be read from `read(...).ship`, so the decks’ consoles and the screen read one rule. `reading.js`’s `systemsAlarm` keeps the decks’ thresholds until then.
- **`attackRules.js`’s rows and `damageRules.js`’s `outWords`**: the refusals now come back as codes in `read(...).attacks` and `orders`. The words for them are the UX lane’s.
- **The fighters a capital launches**: `bay.rows` lists the visitor’s own fighter alone. Each launched fighter gets its row with piece 6 (squadrons out and home).
- **The map’s flown capital** (`src/components/universe/capitalRoam.js`, the map builder’s): reads the same `read(...)` once the one battle is held in `src/lib/capital/` (piece 4).
