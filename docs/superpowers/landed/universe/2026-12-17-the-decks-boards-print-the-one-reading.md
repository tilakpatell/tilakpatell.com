# The decks' boards print the one reading

**The decks' boards print the one reading** (2026-12-17, `claude/destroyer-inside-boards`). Ruling 7800605465 (#3001): one reading, `src/lib/capital/reading.js`, and every screen aboard prints from it. `src/runtime/imperial/shipState.js`'s `readout` is now `read()` of the decks' ship, and `deckDisplays.js`'s `boardOf` prints the ruling's table, its painting untouched.

- **What three lines and two bars now say.** A battery's heat is drawn against its own kind's `heatMax` and reads hot at the reading's 0.75 (it was heat over 100, hot at 0.7); `HULL` is her hull's sections together (it was the six systems' mean), whole on the decks' own ship; `n OF m BEARING` counts the fit guns inside their arc on a target held, and with none reads `n OF m READY`; the helm's throttle, dial and last order are the reading's `ordered` and `last`; the bay reads its `complement`.
- **The rooms.** Each room's lamps read `readout(...).ship.alarm`: one word in `bridge.js`, `control.js`, `gunnery.js`, `corridor.js`, `hangar.js` and `lift.js`. No room's shape changed.
