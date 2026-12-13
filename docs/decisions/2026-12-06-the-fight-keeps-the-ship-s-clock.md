# The fight keeps the ship’s clock on a slow device

## Context

Under twenty frames a second the runtime holds a frame’s time to its cap (0.05 s), and the ship is given the wall clock’s time (`handling.js`’s `catchUp`, with [the flight assist](2026-12-05-flight-assist-on-and-the-turn-stops.md)). The fight round it was not: the hunters, a wing, a skirmish, your shots and a power’s bolts ran on the frame’s time. On a slow tablet, the supported touch device, the enemies fell behind the ship. At 15 a second the hunters flew 0.79 of their pace a wall second and fired 0.67 of their shots, and a wing fired 0.72; at 10 a second, 0.61, 0.50 and 0.42 (`scripts/fight-clock.mjs`). A fight was easier there, and the pacing numbers lied. An audit of `hunterRules.js`, `wingRules.js`, `skirmish.js`, `targeting.js` and the guns’ and powers’ bolts found nothing counting frames: all of them run on `dt`, and their random draws are by the event (a flinch on a hit, a tail at a break-off) or by the second (a jink’s rate times `dt`).

## Decision

The fight takes the ship’s clock: `handling.js`’s `fightSteps(dt, k)` gives a frame’s fight as `n` steps of `each` seconds, the wall clock’s time held to STEP.most (0.15 s, at most three steps), each no longer than the ship’s own step. A frame the device kept up with is one step of its own time, the same number, so a full-speed frame is as it was, to the byte. The scene runs the hunters, the wing (`helpFrom`), your bolts and missiles and a power’s bolts that many times; `events/playFar.js` runs the skirmish, and a battle’s second fight, the same. The models are placed only on a frame’s last step (`hunters.js`’s, `wingmen.js`’s and `skirmishes.js`’s `draw`), so the steps between cost only the rules. The rest of the frame (the director, the law, the set pieces, the clock they keep) stays on the frame’s time. The galaxy, which since flies on the universe’s rig (`universe/shared/rig.js`) and keeps the ship’s catch-up through it, steps its hunters, its escort, your bolts and heavy rounds the same way, `fightSteps` lent through the rig.

## Consequences

At 15 and 10 a second the hunters fly 0.998 and 0.996 of their pace a wall second, fire 0.973 and 0.971 of their shots, and a wing fires 1.02 and 0.995 (`evidence/map-flight/fight-clock.json`); at 60 and 20 nothing changes. One step of a fight’s rules (six hunters and an ace, a wing of three, a skirmish) costs 0.043 ms at the middle and 0.092 ms at the 95th in a hundred on this container’s processor; in software GL at mid, at 6 to 10 frames a second (three steps), a hunters’ or a skirmish’s call fell from about 0.2 ms drawn to 0.1 ms undrawn, so the fight’s share of a frame went from about 0.5 to 0.6 ms in frames of 100 to 180 ms. `map-flight-feel.mjs`’s rows and the fight tests are as they were.

## Revisit when

A fight’s rules grow costly enough that three steps a frame weigh on a slow device (cap the fight at two), or the director’s own clock is to keep the wall clock too.
