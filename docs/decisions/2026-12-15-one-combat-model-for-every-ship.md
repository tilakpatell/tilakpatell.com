# Every ship fights by one model: a class, a sight that is never empty, a fight kept in the picture

## Context

The owner, 2026-12-15: “The current space combat is lackluster and targetting sucks its like one of the odler games.” A bot flew 216 seeded fights on `main` ([the evidence](../superpowers/evidence/space-combat/README.md)): no foe is on the screen for a third to a half of a fight, the sight is empty 15% to 36% of it, a kill takes up to two and a half head-on passes, the pilot is never downed, and the mouse takes three times as long to land a first hit as a thumb. Every ship, from an X-wing to a Star Destroyer, aims by one table. Nine games of the genre were studied as mechanics ([the research note](../research/2026-12-15-space-combat-genre.md)). The long version is [the design](../superpowers/specs/2026-12-15-space-combat-design.md).

The ways considered: tune the numbers of what is there (the lock’s cones, the hunters’ plating); add the genre’s standard kit (a power triangle, countermeasures, an auto-pursue, a match resource); or one model of our own in which a ship’s class decides how it fights.

## Decision

One combat model in `src/lib/combat/flight/`, pure and tested, for every ship and every place a fight happens. A ship has a class (interceptor, fighter, bomber, gunship, freighter, support, corvette, capital) that sets what its sight picks, how its guns are helped, how it turns and what it is for. The sight takes what is on you when nothing is ahead, leads a turning target, and helps by the target’s apparent size and the hand that aims. The camera leans to keep the pick in the picture. The enemy is a pilot whose skill is a repertoire of moves, flown in pairs. Every ship is hit on a hull made from its own model, with its own parts, and every kind of shot is a row that says what it does to shields, hull and a part. A capital ship is taken apart by the systems `src/lib/capital/` already models, and is flown through that lane’s orders and batteries. A fight is an engagement with a stake and an end.

We do not build a power triangle, a consumable countermeasure, a held auto-pursue, a match resource or bought hero ships: each is either one game’s signature or solves by taking the stick what we solve by showing the fight. The guided weapons’ counter is the hard break and the boost, which closes the lane 2 design’s open ninth slice. The marking is the reticle, one mark on the one picked target and one lead pip, and nothing on any other ship.

## Consequences

- A new hull fails a test until it has a class.
- The fight is tuned against the bot’s table, run before and after each piece; the bot is a model pilot, so a sheet and frame times from real hardware still judge the feel.
- The hunters’ plating by a flat multiple goes; how long a ship lasts is its class’s.
- The hit budget (`src/lib/npc/pressure.js`) stays the fairness under the enemy’s fire, with tokens earned by position.
- The capital-ship lane is asked for four things (a part in the `target` order, each battery’s bearing and heat, a bolt event from `fire`, point-defence fed from the sight’s threats).
- The trench, the planet’s air and the galaxy’s battles keep their own rules until their slice moves them onto the model.

## Revisit when

The bot’s table stops matching what a person feels on real hardware; the owner asks for power management or countermeasures by name; or the capital-ship lane’s orders change shape.
