# The galaxy takes a controller, its buttons the galaxy’s keys

## Context

Since [a controller flies the whole ship](2026-12-06-a-controller-flies-the-whole-ship.md), a pad flew the universe map’s ship, each button a key’s press, with the HUD and the help naming its buttons. The galaxy (`/galaxy`) flies the same ship on the same flight core but read no pad at all. Its keys are not quite the universe map’s: no scan (Z), a gate home on U in every system, E to land, to board the Death Star or to go through the gate beside you, M its own galaxy map.

## Decision

The galaxy reads a pad the universe map’s way (the sticks, A, the triggers: `universe/controls.js`’s `padAxes`; the presses on their edge: `padPresses`, given a table), with a table of its own, `galaxy/pad.js`’s `GALAXY_PRESSES`, each a galaxy key: LB and RB the targets, Y the next weapon, B the crew’s power, X what E does, the cross’s up the jump (J), down the gate home (U: where the scan sits on the universe map; the galaxy has none), left the seat (V) and right the galaxy map (M), Start the menu. Each map keeps its own table; `lib/padInUse.js`’s `PAD_CAPS` stays the shared names (a test holds every press in either table to a cap). It is read once a flying frame, so a trip and a jump hear it; its sticks take a trip off the autopilot; a timer hears Start while the menu holds the scene, and draws nothing. Where the gate home can’t be gone to (a jump, a crash), the cross’s down says so on the page’s note, not silently. The HUD (the Home mark’s ↓, the jump’s ↑), the menu’s chip and Help name the pad’s buttons while it flies.

## Consequences

A pilot with a controller flies a visit to the galaxy without the keyboard, as on the universe map. Nothing drawn changes: the scene reads one more input and the HUD one more name. The galaxy’s ground, its missions and the trench run keep their own controls (the ground has `runtime/input.js`’s pad already). Moving about inside the menu with the pad is still not done, on either map.

## Revisit when

The galaxy takes a scan, or the menu is made to move about by the pad’s cross.
