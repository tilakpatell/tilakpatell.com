// Who carries what on foot: one row a playable character, for every ground
// they walk (the universe's planets, a generated planet after landing, a
// station's inside). The weapon is a kind of ./hand.js's WEAPONS or SWUNG (armOf: its numbers),
// drawn by universe/gunplay.js's GUNS; one row is the only place a
// character's weapon is named, so a crew's own and a pair's follower fight
// with the same thing they walk with.
//
//   CARRY by character: { weapon, colour (its bolt's, or its blade's), blade? { colour, hilt } }
//   carried(id) → the weapon kind, or null where none is named
//   colourOf(id) → its colour, or null
//   BLADE_SLOT: the lightsaber's model, the owner's. A photoreal blade is
//     being made in the owner's own sessions and comes into the site when it
//     publishes; until then `model` is null and gunplay.js's hilt, the one
//     every saber on the site is, stands in. No other blade is built.
//   melee(kind) → whether the weapon is swung (a blade, an arc), not shot
//
// Pure data and two lookups.

import { armOf } from './hand';

export const BLADE_SLOT = Object.freeze({ model: null });

export const CARRY = Object.freeze({
  rick: Object.freeze({ weapon: 'portal', colour: '#8dff5a' }),
  morty: Object.freeze({ weapon: 'laser', colour: '#8dff5a' }),
  walt: Object.freeze({ weapon: 'revolver', colour: '#ffd36b' }),
  jesse: Object.freeze({ weapon: 'pistol', colour: '#ffd36b' }),
  han: Object.freeze({ weapon: 'blaster', colour: '#ff4a3d' }),
  chewie: Object.freeze({ weapon: 'bowcaster', colour: '#ff4a3d' }),
  // (Luke's is his green blade, as the galaxy's heroes carry it: galaxy/heroes.js)
  luke: Object.freeze({ weapon: 'saber', colour: '#5cff6a', blade: Object.freeze({ colour: 'green', hilt: 'luke' }) }),
  // (Artoo's arc, from the prod in his body: nothing in a hand)
  artoo: Object.freeze({ weapon: 'arc', colour: '#9fd8ff' }),
});

export const carried = (id) => CARRY[id]?.weapon ?? null;
export const colourOf = (id) => CARRY[id]?.colour ?? null;
export const melee = (kind) => Boolean(armOf(kind)?.melee);
