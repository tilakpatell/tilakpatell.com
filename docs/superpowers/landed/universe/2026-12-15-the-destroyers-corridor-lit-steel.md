# The Destroyer’s corridor, lit steel in place of a painted shader

**The Destroyer’s corridor** (2026-12-15, `claude/destroyer-decks-corridor`, on the hangar’s branch). `src/runtime/imperial/corridor.js` on `deckSurface.js`, `deckLamps.js` and `shipState.js` (`CORRIDOR_FIXTURES`, held by `deckLamps.test.js`).

- **Looked at first.** `main`’s corridor was the flattest room: its walls were one hand-written shader that painted its own light, with no material, no relief (detail 2.3 to 6.5), a blue tint and a blue distance fade.
- **Material.** The walls are a standard material, each panel its own grey, dressed with the passage’s scan (its green channel) as relief, roughness and wear.
- **Light.** 27 fittings (the two hatches’ lit signs light their recesses, added after the measured pass). Of them 25 were measured:, each drawn and each lighting: six recessed roof lamps as area lights with their beams, twelve slit diffusers in the walls, five frame strips, the red lamp over each lift. The roof lamps drop on the ship’s alarm.
- **Measured** (Low, software GL, before the last tune of the diffusers and the deck’s paint): blue cast 0.28 to 0.57 down to 0.06 to 0.19; detail in the main passage 6.5 to 9.5 and at the lifts 3.0 to 3.7 up to 4.1 to 5.7; no light without a fitting, no bare metal. The hatch views stay dark (crushed 8.7 to 9.1%). A software frame 1.2 to 2.4 s, from 0.2 to 0.45 s.
