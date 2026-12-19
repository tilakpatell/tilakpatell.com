# What a fight feels like, as one table

**What a fight feels like, as one table** (2026-12-17, `claude/combat-ui-feel`). The combat UI’s design, §5, §7.5 and §8 (`docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md` (owed by #3315)): a new folder, `src/lib/feel/`, pure and tested, that gives the shake, the kick, the pause, the slow, a pad’s rumble and the film’s answer to each event of a fight, so no scene holds a number of its own. No scene reads it yet.

- **The table.** `events.js`: eighteen kinds (ten of flight, five of a duel, three of a capital ship of yours); `feelOf(kind, weight, settings)`, each channel a line in the weight under `CAPS`, scaled by the visitor’s shake, flash, pause and rumble settings; no shake and no kick under reduced motion, the pause and the slow kept; a slow at nought length is no slow (its scale 1).
- **The kick.** `kick.js`: a push with a direction falling as e^(−t/τ), τ = 0.045 s, back to rest in about 0.18 s, never swinging, never growing, held at 1°.
- **The rumble.** `rumble.js`: a row’s rumble as the Gamepad API’s `dual-rumble`, a pulse an effect; a player that does nothing where no pad has a motor. `src/components/rickmorty/world/feedback.js` is left as it was; its pull request says how it would move.
- **The proof.** `proofs/Proofs/FeelTable.lean`: every channel within its cap for a weight and a setting in nought to one, reduced motion gives no shake and no kick, a kick never grows between steps and is held at its cap. `lake build` clean.
- **What is next.** The two maps’ hand-set shakes (`src/components/universe/scene.js` and `src/components/galaxy/scene.js`) move onto the table in a later piece; its pull request lists each, with the kind and weight it would become.
- **Measured.** 23 tests in the three files, green, under a second.
