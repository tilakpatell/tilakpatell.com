# A controller flies the whole ship: its buttons, and the help that names them

## Context

Since [#1644](2026-12-05-flight-assist-on-and-the-turn-stops.md) a controller flew the universe map’s ship (the sticks, A or the left bumper the boost, the triggers the guns and the brakes) and C1 gave X what E does (`cargo/padAct.js`). It could not target, change weapon, use a power, jump, scan, change seat, open the nav map or the menu, and its sticks did not take a trip off the autopilot; the HUD and the help named only the keys. The coordinator asked for the rest, without a pad left untouched ever keeping the map drawing (#1644’s rule).

## Decision

Each of a standard pad’s other buttons is one key’s press (`universe/controls.js`’s `PAD_PRESSES`): LB and RB the previous and next target (Q and T), Y the next weapon (R), B the crew’s power (G), the cross’s up the jump (J), down the scan (Z), left the other seat (V) and right the nav map (M), Start the flight menu (Esc’s), opened and shut. The left bumper stops boosting (A alone does) to be the target before. They are heard on every flying frame, a trip’s and a jump’s too (↑ stops a route’s hops, → opens the nav map over a trip), as the keys are. Either stick off its rest takes a trip, or a jump still coming round, off the autopilot, as a key does. The menu holds the map, so no frame reads the pad then: the timer that already watched an untouched pad (now every 100 ms, a press being longer) hears Start, and B with the menu up shuts it. While a pad is what’s flying (the scene’s `padSeen`, a key putting it back), the HUD’s target card and jump, the menu’s chip (Start, not Esc), the panel’s keymap and the menu’s Help tab say its buttons (`lib/padInUse.js`’s `PAD_CAPS`).

## Consequences

A player with a controller can fly a whole visit without the keyboard, but not yet move about inside the menu: its tabs and buttons want a pointer or the keys. The galaxy has no controller still (its own `scene.js`). The timer reads the pad ten times a second while one’s plugged in, and draws nothing.

## Revisit when

The menu is made to move about by the pad’s cross, or the galaxy takes a controller, or players ask for the left bumper back as a boost.
