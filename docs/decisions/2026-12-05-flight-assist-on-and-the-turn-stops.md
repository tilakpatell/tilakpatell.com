# The flight assist is on as it comes, and a turn let go stops

## Context

Flown on a fixed clock (`scripts/map-flight-feel.mjs`; the numbers in `docs/superpowers/evidence/map-flight/`), the universe map’s ship carried a full swing on 12° past where the stick was let go, its pitch 14° and its roll 17°, each turn’s rate easing to rest as slowly as it eased up. The chase camera trailed the nose by 26° in a full swing (it slerped after it at 4.5 a second), so the nose, and the guns, sat well off the middle of the view. Below twenty frames a second the runtime’s cap (0.05 s) slowed the ship to the frame rate while the worlds and the stations kept the wall clock: at ten, it flew 54 % of the room. And the ship could only ever fly along its nose; there was no letting it slide. The owner: “flight assist on by default, with the freedom to turn it down; nothing a new visitor finds confusing on the first screen.”

## Decision

A flight assist, `universe/handling.js`, the settings’ “Flight assist”, all of it as it comes. All of it is the ship as it flew, with each turn braked as well as eased when it comes to rest (a steady brake, so it stops in 3° to 7° and its hardest frame is still no snap). Turned down, a turn carries on, the speed it had slides on across the nose (swung back onto it at the assist’s grip, its speed kept) and it coasts further. The autopilot flies with all of it but the brake: its steering was tuned on the old easing, and braked, a trip at super speed got up to two thirds of its speed (`nav.test.js`), so it says `stop: 0`. The chase camera follows at 6.5 a second (18.6° behind in a full swing). A frame past the cap is flown as steps of it, up to 0.15 s, the scene giving the ship (and the camera after it) the wall clock’s time.

## Consequences

The first screen flies as it did, only tighter: nothing new to learn. A pilot who wants drift turns it down in the settings, on this map and the galaxy’s (which read the same settings and the same step). A tap of an arrow nudges the nose 1°, not 2.5°: finer still than the fine aim’s design asked. Self-levelling from 45° takes 0.97 s where it took 0.68 (it no longer swings through upright). On a slow device the ship keeps the wall clock but the hunters and the fights round it still run on the frame’s time.

## Revisit when

A pilot asks for drift as it comes, or a real chip’s frame times show the catch-up costing more than it gives (three steps a frame at the most), or the galaxy wants its own camera.
