# A ship that comes into sight drops in out of hyperspace, and everything else fades in

## Context

The owner, 2026-12-09: “The random spawining in of the jellyfish and NPC and events”. The rule is theirs: nothing pops in. A look through the map found what broke it: the named characters (`npcs.js`) put 70 to 110 units ahead at full size and gone the frame their brain ended; a hunter pack’s ambush put 38 or more ahead; a bloom’s jellies all lit at once; a migration or a bloom drawn at full size the frame its model came in; and an event’s ship (a convoy, a distress call, an escort) starting in sight, since someone’s script keeps its time and place and can’t start further back out of sight as everyday traffic does. The purrgil already came in well: out of hyperspace stretched and flashing, easing to its size (`leviathans.js`’s `ARRIVE`).

## Decision

A ship that has to come in where you can see it drops out of hyperspace as the purrgil does, and one that leaves jumps away: `arrive.js` (pure, tested) is the shape (`hyperIn`, 1.4 s, stretched four times along its way and thin, from three of its lengths back; `hyperOut`, 0.9 s, ahead six), `arriveFx.js` the flash. A named character comes and goes so (one shot down is gone at once); an ambush or a pack put ahead jumps in (`hunterRules.js`’s `jump`); a pack from behind flies in as it did. What isn’t a ship fades in: each jelly of a bloom lights at its own moment over four seconds (`events/herds.js`’s `lightOf`), a migration grows in from nothing over 2.5 (`playHerds.js`’s `HERD_IN`), both keep their clock only while their model is in, and an event’s ship that would start in sight fades in where it starts, over `traffic.js`’s `FADE_OVER`.

## Consequences

- The jump’s flash is one draw a ship while it shows, from pools of 4 and 6.
- A character that leaves flies on for 0.9 s before it is gone, and an escort or a distress ship can’t be hit as a dot in its first few units: neither reads as a change of rules.
- Still to come in gently: the storm front (shown in one frame), the mines, the DEA chopper, the eclipse’s moon, a beacon, the cromulon, the far fights’ stand-ins, and the hunters’, the derelict’s and the lattice herds’ swaps from a stand-in to the model.
- Proved in Lean (`proofs/Proofs/Arrive.lean`): the fades and the jumps stay in their bounds, only ever go one way, start and end where they should (a ship lands as itself and leaves from itself) and a frame moves a drop no more than `3 dt / time` of it.

## Revisit when

- The owner wants a ship’s arrival heard as well as seen.
- A real chip shows the flashes too bright under the bloom.
