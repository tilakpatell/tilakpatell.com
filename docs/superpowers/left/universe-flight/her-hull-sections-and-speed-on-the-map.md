# Her hull sections and her speed on the map

2026-12-17, after a hit on the Star Destroyer flown on the map became the one ship’s (`src/components/universe/ships/flownHits.js`). Left:

- **Her hull sections.** `strikeHer` tells back the section a hit fell in; nothing on the map keeps her sections’ health, which today lives in the tour’s `src/runtime/imperial/capital/fight.js`. The engagement’s design moves it beside the one ship (`docs/superpowers/specs/2026-12-17-capital-engagement-design.md` (owed by #3298), §1); the map hurts it there once it lands.
- **Her speed.** A hit on her no longer wears the fighter’s systems (`struck.js`), so her speed on the map is not slowed by damage; her turn is, through the one ship’s engines (`ships/flownHelm.js`). The map’s drive reading her `thrust` (`src/lib/capital/systems.js`’s `effectsOf`) is left.
- **The kind of a hit.** `hurt` names a turbolaser’s and a heavy bolt `'heavy'` and everything else a fighter’s; a ram, a rock and a missile on her are a fighter’s bolt to her systems until their own kinds are in the capital rules.
- **Two shields.** The map’s own shield bar (`state.shield`, the fighter’s, which ends her flight at 0) still falls with every hit, beside her one ship’s shields; in the browser, 20 heavy bolts from astern left the ship’s shields at 0 and her engines at 4, and the map’s bar at 95. Which of the two ends her on the map is the engagement’s end (design §4, owed by #3298).
