# The map’s hits on the flown Destroyer wait for their wiring

2026-12-17. `src/components/universe/ships/flownHits.js` (tested) turns a hit on the Star Destroyer flown on the map into the one ship’s damage by the tour’s own rule. Left:

- **The wiring.** `scene.js` calls `strikeHer` with the map’s helm’s holder (`ships/flownHelm.js`, #3299) where a hit on her is taken (a hunter’s, `capitalRoam.js`’s bolts, a ram), in place of the fighter’s shield-and-hits state for her; and the map’s panel lamps read `src/lib/capital/sharedNames.js` of her systems (`left/universe/capital-shared-names-have-no-reader.md`). Branch `claude/capital-map-damage`, once #3299 has merged.
- **Her hull sections.** `strikeHer` tells back the section a hit fell in; nothing on the map keeps her sections’ health, which today lives in the tour’s `src/runtime/imperial/capital/fight.js`. The engagement’s design moves it beside the one ship (`docs/superpowers/specs/2026-12-17-capital-engagement-design.md` (owed by #3298), §1); the map hurts it there once it lands.
