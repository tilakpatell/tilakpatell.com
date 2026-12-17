# The saber fight’s opponents, measured, 17 December 2026

Seeded fights of the saber rules (`src/lib/combat/sevenForms*.js`), each a scripted player with one habit (`sevenFormsBots.js`) against an opponent with a mind that reads it and one that does not (`sevenFormsMind.js`, `read: false`), at every level of the living cast, and a party of three. They are the evidence for [the design](../../specs/2026-12-16-saber-combat-system-design.md)’s section 9 and the figures `scripts/ai-e2e/saber-bench.test.mjs` holds the minds to.

## How to run them again

From the repository’s root, after `npm ci`; it runs at below-normal priority on at most four threads and rewrites the two files below:

```
node scripts/saber-bench.mjs --seeds 100 --threads 4
```

- [`bench.md`](bench.md): the tables, a row per level, habit and mind.
- [`bench.json`](bench.json): the same figures, raw.

## What they show, on this day

- Reading pays where there is a habit to read. Against the early parrier the player parries a third less (13.6 to 9.6 a minute at normal) and is hurt more; against the dodger the opponent wins 54 % against 39 %; against the heavy hitter 53 % against 33 %. Against the mixed player there is nothing to read and the two minds are level.
- A harder level hurts more: 28, 54, 58 and 62 % of the player’s health, easy to outlaw, over every habit and both minds.
- Turns hold: with four opponents at most one strikes at once at normal and two at hard (`sevenFormsMind.test.js`).
- The turtle, who only holds its guard, loses every fight at every level: a held guard wears, breaks and is finished.

## What is open

- Two seeds of a hundred at hard against the mixed player kept someone out of control past the 1.6 s cap (2.42 s and 1.62 s, seeds 27 and 65). The cause: a stagger of exactly 0.8 s, summed a step at a time, came to 0.79999 s and missed the grace it earns, so the next blow took control again at once. Fixed in the fight (`sevenFormsFight.js`, the grace's threshold with a rounding's room) the same day; all hundred seeds of that row now stay under the cap. The tables above predate the fix.
- Against the heavy hitter, hard hurts less than normal (23 % against 58 %).
- The manager’s order of 17 December (three meters, strikes decided by the blade’s path, a foe taking the same hits at every level) changes the rules these figures were taken on; the bench is run again after it.
