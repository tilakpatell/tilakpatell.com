# Space combat: the one model, designed and measured, not yet built

Start with [the design](../../specs/2026-12-15-space-combat-design.md) (its §10 is the order), [the evidence](../../evidence/space-combat/README.md) and [the research note](../../../research/2026-12-15-space-combat-genre.md). Run `node scripts/dogfight-bot.mjs --json` before and after each piece and put the table in the evidence folder as a dated file. Run the living cast’s fight bench too, which the `AI` check runs and which holds the fight to forty seeded fights a row (`npx vitest run --config vitest.ai.config.js scripts/ai-e2e/fight-bench.test.mjs`): it failed the lead’s piece by one fight in two lines before this lane knew it was there. A pull request a piece, rules first with their tests:

1. (Landed: the sight never empty, keeping, the pick by a candidate’s edge.)
2. (Landed: the lead round a turn, its quality, the help by the target’s apparent size. Its proofs are [a left note](space-combat-rules-proved-in-lean.md). Still open from it: a mouse’s first hit in a duel within a second of a pad’s.)
3. The class table and its every-ship test (§2).
4. (Landed: the pilot refuses the joust, pairs by a packmate holding your nose, earned hits from the tail. Still open from it: wings that call their cover on the comms; a tier’s delay and error rate; passes a kill under 1 and on its tail over 65% are not met.)
5. How long a fight lasts and what is at stake (§4.4): a pad’s and a thumb’s pilot is never downed, because four fighters are cleared in under eight seconds. Tried with the bot: every hunter’s plating doubled makes a duel 8 to 14 s from 5 to 9 and raises the time on its tail by 4 to 21 points; it wants the class table’s `lasts`.
6. Every ship hit on its own hull with its own parts, and the ray-fit script the design names (§4.5): the owner’s “rn its just a box but it needs to be tangible and really go into each ship”.
7. What a shot is made of and each ship’s mounts (§4.6): the owner’s “how different bullets and bolts and ships shoot and affect differently”.
8. What a hit tells, with real light (§4.3, §9): a sheet and frame times from the owner’s desktop (`scripts/desktop/proof.mjs` (owed by #2720)).
9. The camera’s lean and the glance; the corner band and the slide (§4.1, 4.2). Read [the framing decision](../../../decisions/2026-12-15-the-ship-keeps-its-framing-at-speed.md) first.
10. The marking drawn in the picture (§3.7).
11. A fighter against a capital ship’s systems, then the four points asked of the capital-ship lane (§6).
12. Engagements (§7).
13. The trench, the planet’s air and the galaxy’s battles onto the same sight and classes.
