# How long a ship lasts, by class: the gunship landed, the bomber and the fighters wait on the hunters' budget

The space combat design’s §4.4 gives every kind at least its class’s hull. `universe/sides.js`’s `classHull` is `lib/combat/flight/classes.js`’s `lasts` × `ON_TARGET` (7 hits a second on target), never more than a second of that for each hit the row was tuned at. It came in #2883, held then by the fight bench. The orchestrator ruled way (b) (#3001, 7797934434): keep the bench’s lines, and pay for longer fights with a slower hit budget for the hunters on Normal.

**Landed:** the gunship at its class’s hull alone (`HEAVY`). The rest of the bench and the dogfight bot’s table are unchanged by it.

**Left, in one pull request:**
- **What it adds:** the bomber and the fighters at their class’s hulls.
- **What it costs:** the fight bench’s packs fly TIE bombers. The bomber alone takes a pad’s jinking pilot to 27 of 40 against the line’s 28 (30 on `main`). With the fighters too, the pad wins 25 and the thumb 27.
- **What pays for it:** the hunters’ hit budget on Normal (`src/lib/npc/pressure.js`’s `base`, the living cast’s), slowed in proportion, so a longer fight costs the pilot no more than today.
- **What holds it:**
  - the fight bench before and after (`npx vitest run --config vitest.ai.config.js scripts/ai-e2e/fight-bench.test.mjs`);
  - the dogfight bot’s table (`node scripts/dogfight-bot.mjs --json`);
  - the Lean proof of the budget, restated in the same pull request (`proofs/Proofs/`). If the toolchain cannot be fetched, `pressure.js` is not touched.
