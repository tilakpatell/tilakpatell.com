# A hit told without the red

**A hit told without the red** (2026-12-17, `claude/combat-ui-hit`, stacked on `claude/combat-ui-felt`). The combat UI’s design, §5 and §8 (`docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md`), and the owner’s O3 (#3001, 7799523034): the red wash of a hit goes from both maps’ picture chains, and a hit is told by the lens, the camera and the hand.

- **The chains.** `src/components/universe/post.js` and `src/components/galaxy/nodes/post.js` lose the red mix (a text test beside each holds it gone and the rest of the grade there) and gain `vignette(k)`, drawn in over the chain’s own 0.3. The fringe a hit adds stays.
- **The film.** `src/lib/feel/film.js` (tested): a hull hit dips the exposure by the table’s step and eases back over its length (2^(EV × (1 − t/len)²)); while the fight is critical the vignette draws in over 150 ms, holds, and leaves over 400. A hit the shields take moves nothing.
- **The fight’s state for the scenes.** `src/runtime/hud/fightState.js` (tested), set by the flight HUD’s writer where it marks `data-state`.
