# Capital ships come for a flown capital ship

**Capital ships come for a flown capital ship** (2026-12-16, `claude/combat-capital-foes`). The owner: "make it so capital ships attack vader not small squardans too". When you fly a capital ship on the universe map (`scene.js`'s `outsized()`), the director now picks the enemy's capital ship (the `destroyer` event: `capitalRules.js`'s fight through `setpieces.js`, which launches its fighters and fires its turbolasers at you) four times as often (`director.js`'s `CAPITAL_TILT`). Fighter hunts still come.

Tested in `director.test.js`: over the same seeded run, the capital ship comes more than twice as often with `capital`, and hunts still come. In the browser, flying the Star Destroyer, a forced capital ship arrives 92 units off, clear of the hull. The fight itself was not watched there: software GL ran 0.6 game seconds in 12.

The roaming capital foes outside the director's event (the capital lane's `src/lib/capital/attackFlown.js`, #3072) are not wired yet.
