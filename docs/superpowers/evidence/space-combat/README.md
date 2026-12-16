# Space combat: the numbers

The owner, 2026-12-15: “The current space combat is lackluster and targetting sucks its like one of the odler games.” Before anything was changed, the fight on `main` was flown by a bot and read in the code, so that each change after can be held against a number. The design these numbers led to is [the space combat design](../../specs/2026-12-15-space-combat-design.md); the study of the genre beside it, [the research note](../../../research/2026-12-15-space-combat-genre.md).

## What is here

- [`2026-12-15-before.json`](2026-12-15-before.json): the bot’s playtest of `main` at `6b022649`, 24 seeded fights of each of three kinds by each of three hands.

- [`2026-12-15-the-sight-never-empty.json`](2026-12-15-the-sight-never-empty.json): the same fights after the sight takes what is after you (the design’s §3.1 to 3.3). Nothing locked: 0% in every row, from 4% to 36%. A pack’s first hit by mouse: 2.0 s, from 4.6 s. No foe in the picture: 24% to 49%, as before, so the lock is held off the screen for 24% to 48% of its time (the camera’s piece and the pilot’s brain’s, still to come).

- [`2026-12-15-the-lead-round-a-turn.json`](2026-12-15-the-lead-round-a-turn.json): after the lead goes round a turn and the help is measured in the target (§3.4, §3.5). Shots that hit: up three to ten points in every row. An ace’s kill by touch: 15.0 s, from 18.6 s. A mouse’s first hit in a duel: 7.2 s still.

- [`2026-12-15-before-the-pilot.json`](2026-12-15-before-the-pilot.json) and [`2026-12-15-the-pilot.json`](2026-12-15-the-pilot.json): the lead’s piece flown again with the bot’s shields as the map’s are on Normal (a hit costs 1.1 of its damage; mending starts five seconds after the last, where the tables above took 1 and 3), and the enemy pilot’s piece (§5) the same way. Four fighters by mouse: head-on 33% → 24%, struck a minute 15.9 → 15.9, downed 0 → 3 of 24. An ace by mouse: head-on 25% → 17%, downed 0 → 3, its kill 36 s → 67 s.

- [`proof-2026-12-15/`](proof-2026-12-15/README.md): the first pictures and frame times of the fight from the owner’s RTX 5090 (`scripts/combat-shots.mjs`), with what they show: flat bolts that light nothing, flat orange sparks, TIEs that read as wire frames, a HUD that does not grow with a 4K screen.

## How it was taken

```
node scripts/dogfight-bot.mjs --seeds 24 --seconds 90 --json
```

`scripts/dogfight-bot.mjs` runs in Node, with no browser: a pilot model flies the map’s own ship (`ship.js`’s `step`) with the map’s own sight and guns (`src/lib/combat/flight/`’s `createSight` and `createGuns`) against the hunters’ own rules (`hunterRules.js`’s `createHunt`), sixty steps a second, every fight seeded. The pilot sees the lock and its lead (or the nearest foe, as the radar shows it) a reaction late, steers at it in proportion to the angle off the nose with a hand that wanders, and fires when the mark is near the lead. A mouse’s hand is steadier and quicker than a pad’s or a thumb’s (`PILOTS` in the script). It holds the throttle open and boosts to close.

What it cannot tell: the camera’s own lag and lean (the picture is taken as the nose’s own through the map’s lens, 34° up and down at 16:9), sound, and how a hit looks. The hunters are hit on their spheres (no hull is loaded in Node), which flatters the hit rate. It is a model, so its absolute numbers are a pilot who never looks away; what counts is the same pilot before and after.

## What it found

| the fight, the hand | first hit | a kill, from its lock | cleared | shots that hit | nothing locked | the lock out of the picture | no foe in the picture | on its tail | head-on | merges a kill | struck a minute | downed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| one TIE, mouse | 7.2 s | 7.5 s | 8.9 s | 54% | 15% | 20% | 33% | 54% | 25% | 2.5 | 5.5 | 0 of 24 |
| one TIE, pad | 2.2 s | 4.2 s | 5.7 s | 29% | 24% | 23% | 41% | 43% | 35% | 1.6 | 5.3 | 0 |
| one TIE, touch | 2.1 s | 2.9 s | 4.4 s | 37% | 36% | 13% | 45% | 32% | 50% | 0.7 | 5.7 | 0 |
| four fighters, mouse | 4.6 s | 6.9 s | 14.6 s | 50% | 17% | 20% | 33% | 56% | 25% | 2.0 | 18.0 | 0 |
| four fighters, pad | 2.1 s | 3.1 s | 8.4 s | 39% | 24% | 27% | 44% | 49% | 30% | 1.2 | 14.9 | 0 |
| four fighters, touch | 2.1 s | 3.0 s | 8.0 s | 36% | 30% | 27% | 49% | 50% | 30% | 1.0 | 12.7 | 0 |
| an ace (28 hits), mouse | 5.6 s | 40.5 s | 41.9 s | 59% | 4% | 20% | 23% | 54% | 21% | 14.8 | 16.5 | 0 |
| an ace, pad | 4.1 s | 20.0 s | 21.5 s | 39% | 7% | 20% | 26% | 54% | 23% | 7.4 | 16.9 | 0 |
| an ace, touch | 3.8 s | 16.6 s | 18.0 s | 39% | 8% | 23% | 29% | 52% | 21% | 6.9 | 14.5 | 0 |

Times are the middle of the 24 fights; shares are of the fight’s seconds (the lock’s, of the seconds something was locked). A merge is the target closing inside ten map units and then opening again: a pass. The mean range to the lock was 7 to 9 map units in every row.

Read as faults:

1. **The fight is out of the picture.** For a third to a half of every fight no foe is on the screen at all, and the lock itself is off the screen for a fifth to a quarter of the time it is held. The lens is 34° and the lock holds to 60° off the nose, so the sight keeps what the picture cannot show. Nothing but an arrow at the edge tells the pilot where it went.
2. **Often nothing is locked.** 15% to 36% of a fight against fighters passes with the sight empty, because the guns pick up only what is inside 29° of the nose, and the fighter that just went past is behind.
3. **It is jousting.** A kill takes one to two and a half passes; an ace, seven to fifteen. The hunters swing out to a station ahead of the ship and come in again, so a quarter to a half of the locked time is head-on.
4. **Nothing is at stake.** In 216 fights the pilot was never downed and never near it: a pack of four lands 13 to 18 hits a minute at 12 a hit against shields that give 12 a second back.
5. **A fight is over before it is one.** A TIE is gone 3 to 7 seconds after the guns find it and a pack of four in 8 to 15; four hits kill, so a hit tells the pilot nothing but “nearly”.
6. **The mouse, the desktop’s hand, is served worst.** Its first hit comes at 7.2 s against 2.1 s by touch: its help is 0.7° wide whatever the target, against a TIE that is 2.5° across at the range the fight is flown, and a shot is “hot” for 2% of the locked time.

And read in the code (paths in the design):

7. Every ship aims, locks and is helped the same: the Star Destroyer’s turbolasers pick a fighter up exactly as an X-wing’s cannon does. A class is a row of speeds and a word on a card.
8. A hit that does not kill has no sound, and no bolt or hit lights anything near it; the hunters show no damage until they blow up.
9. The lead is first order (a straight line at the target’s speed now), so a turning fighter is led wrong by its own turn.
10. A ship is hit as a ball or a box. The ship you fly is a ball 0.2 of a unit across whatever it is, the Star Destroyer too; wings and skirmishers hit each other as balls; and where a hull is read from the model, which part was hit is a share of the hull’s box, the same shares for every kind.
11. Every shot is the same shot: one blaster row for all five ships and one laser for every hunter, so nothing a shot is made of changes what it does.
12. Outside the two maps the fight is another game each time: the trench has rules of its own, the planet’s air fires shots that never hurt, the galaxy’s capital ships never aim their turbolasers at a fighter, and the rules of flying a capital ship (`src/lib/capital/`) fire nothing yet.
