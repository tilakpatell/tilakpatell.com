# The Destroyer’s hangar, grey under its strip banks

**The Destroyer’s hangar** (2026-12-15, `claude/destroyer-decks-hangar`, on the bridge’s branch). `src/runtime/imperial/hangar.js` on `deckLamps.js` and `shipState.js` (`HANGAR_FIXTURES`, held by `deckLamps.test.js` with the bridge’s).

- **Looked at first.** `main`’s hangar was veiled blue: the 5th percentile of the frame 19 to 26, blue cast 0.40 to 0.56, from a blue `scene.fog`, a blue haze, a hemisphere light and four point lights hung in mid-air at 9 m with no fitting, and a fill light from nowhere.
- **Light.** The fog, the hemisphere, the fill and the four loose lights are gone. The two banks of strip lamps 20 m up are fittings: an area light each the bank’s size, with its beam in the air, and marker glows let into the flight lines. The banks drop on the ship’s alarm.
- **Colour.** The paints and the deck are greys, the haze near grey (held by a test: no channel a fifth over another).
- **Measured** (Low, software GL, before the deck’s paint was greyed): cast 0.17 to 0.24 in the views without the planet (0.45 looking out of the aperture at a blue world), floor 8 to 22, detail 13.8 to 19.6 from 11.5 to 15.8; 8 lights, all by their fittings. A software frame 0.45 to 1.4 s, from 0.3 to 0.8 s.
