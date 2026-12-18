// What a controller's buttons do in the galaxy (its own meanings for the
// universe map's shared presses: universe/controls.js's padPresses reads a
// table like this one, and lib/padInUse.js's PAD_CAPS names each). Each is a
// galaxy key's, on its press: the bumpers the targets (Q and T), Y the next
// weapon (R), B the crew's power (G), X what E does (land, board, beside the
// gate home through it), the cross's up the jump (J), down the gate home (U:
// the galaxy has no scan), left the other seat (V) and View the galaxy map
// (M: View is the map everywhere, lib/input's table), Start the flight menu, opened and shut, and the stick clicks a fight's
// aids from the hold, L3 a shield cell and R3 an ammo pack (aids.js). A, the triggers and the
// sticks fly the ship (controls.js's padAxes), as on the universe map.
// (RB is read as a tap or a hold, universe/controls.js's holdTap: a tap the next target, on its release; held, what's on you)
export const GALAXY_PRESSES = Object.freeze({ lb: 'prevTarget', y: 'weapon', b: 'power', x: 'act', up: 'jump', down: 'home', left: 'seat', back: 'map', start: 'menu', l3: 'cell', r3: 'pack' });
