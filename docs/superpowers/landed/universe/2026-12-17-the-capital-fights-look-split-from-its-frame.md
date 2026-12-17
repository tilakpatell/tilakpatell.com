# The capital fight's look split from its frame

**The capital fight's look split from its frame** (2026-12-17, `claude/capital-fight-fx-split`; the boundary between the capital lane and the ships’ detail and destruction lane, #3001 7797225944, standing by default in 7800096614). This is a plain move with no pixel changed.

- **`src/runtime/imperial/capital/fightFx.js`** (new) holds the look:
  - the bolts’ sizes and colours by side (`BOLT_LOOK`, `SIDE_COLOUR`, `ION_COLOUR`, `colourOf`, `sideOf`), each kind and side drawn in one instanced draw;
  - the light pool (`POOL`, `boltLights`);
  - the fireballs;
  - the shield shell (`shieldSize`);
  - the scars on the plating and the fires;
  - a section’s chain of blasts (`SECTION_BLAST`).

  Each event reaches it through one table keyed by the event’s type, `EFFECTS`. From its merge this file is the destruction lane’s.
- **`fightDraw.js`** keeps the frame: the foes’ models, their turrets, the hull’s own turrets. It lends the look’s names as they were, so no caller changes, and a test holds them.

**The proof: 0 pixels changed.**
- A whole page can’t give the same frame twice: the fight steps while it loads, by real time.
- So `createFightDraw` was imported from `main` (`6421bae13`) and from the branch, in software GL. Each was driven with the same fixed fight: two foes, 40 bolts of four kinds, one of each event the look draws, `Math.random` seeded, the same camera, 30 steps of 1/60 s.
- The two 960 × 540 frames differ in 0 pixels, with 4,959 lit.
