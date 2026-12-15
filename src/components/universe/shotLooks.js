// What each shot a crew's ship fires is drawn as, on theme with the ship and
// the weapon's name (weapons.js's ARSENAL): the X-wing's red laser cannons,
// blue ion bolts and proton torpedoes; the Falcon's quad lasers a pair at a
// time, flak shells that burst and concussion missiles; Rick's green laser,
// plasma blobs and portal grenades; and out of the RV's window a pistol's
// tracers, a shotgun's pellets and a crystal of fulminated mercury. A part
// fitted in the hangar fires as itself whoever flies it (an ion burst is ion
// bolts on any ship), and the powers' shots are the crews' own weapons
// (Artoo's salvo is the proton torpedoes, Chewie's the quad lasers, Walt's
// Say my name the crystal, bigger). Pure: shotForms.js draws the bolts,
// ordnance.js the rounds; the skill tree's four unique weapons draw
// themselves (uniqueArms.js).
//
// shotLook(kind, weaponId, { guns, paint }) → { form, colour, size, bursts },
//   the same object for the same asking (fire() asks it every shot). The
//   paint job's bolt colour is the guns' (the primary line's), as it always
//   was; `guns` the guns part fitted (outfit.js: the fusion cannon fires its own)
// powerShot(powerId) → the same, or null for a power that shoots nothing
// BOLT_FORMS, ROUND_FORMS: the forms the drawing knows
// BOLT_COLOURS: each crew's guns' colour (the other pilots' shots wear it too)

import { WEAPONS } from '../../lib/arms/ship';
import { arsenalOf } from './weapons';

export const BOLT_FORMS = Object.freeze(['laser', 'quad', 'ion', 'plasma', 'tracer', 'pellet', 'flak', 'fusion']);
export const ROUND_FORMS = Object.freeze(['torpedo', 'missile', 'grenade', 'crystal']);

// (the RV's were a laser's blue: they're a pistol's bullets, so a tracer's brass)
// (and the Star Destroyer's the Empire's green)
export const BOLT_COLOURS = Object.freeze({ xwing: '#ff3b30', falcon: '#ff4a3d', cruiser: '#9df06b', rv: '#ffcf6a', destroyer: '#3dff5a' });
const PLAIN = '#ff4a3d';

// each crew's three lines as they come (the guns, the stock scatter, the stock rack)
const CREW = {
  xwing: { blaster: 'laser', spread: ['ion', '#7fd4ff'], heavy: 'torpedo' },
  falcon: { blaster: 'quad', spread: ['flak', '#ffb347'], heavy: 'missile' },
  cruiser: { blaster: 'laser', spread: ['plasma', '#8dff5a'], heavy: 'grenade' },
  rv: { blaster: 'tracer', spread: ['pellet', '#ffcf6a'], heavy: 'crystal' },
  destroyer: { blaster: 'laser', spread: ['ion', '#7fd4ff'], heavy: 'missile' },
};
// a part's weapon, whichever crew fires it (outfit.js's secondary and ordnance parts)
const PARTS = {
  ion: ['ion', '#7fd4ff'],
  flak: ['flak', '#ffb347'],
  missiles: ['missile', '#ffb347'],
  mk2: ['torpedo', '#ff7a3a', 1.3],
};
// a guns part with a shot of its own (Megatron's arm cannon)
const GUNS = { fusion: 'fusion' };
// what bursts as it runs out of flight: a flak shell, timed
const BURSTS = new Set(['flak']);

const made = new Map();
const look = (form, colour, size = 1) => {
  const key = `${form}|${colour}|${size}`;
  if (!made.has(key)) made.set(key, Object.freeze({ form, colour, size, bursts: BURSTS.has(form) }));
  return made.get(key);
};

export function shotLook(kind, weaponId, { guns = null, paint = null } = {}) {
  const crew = CREW[kind];
  const w = WEAPONS[weaponId] ?? WEAPONS.blaster;
  if (w.line === 'primary') return look(GUNS[guns] ?? crew?.blaster ?? 'laser', paint?.bolt ?? BOLT_COLOURS[kind] ?? PLAIN);
  const part = PARTS[weaponId];
  if (part) return look(part[0], part[1], part[2]);
  if (w.heavy) return look(crew?.heavy ?? 'torpedo', arsenalOf(kind).heavy);
  return crew ? look(crew.spread[0], crew.spread[1]) : look('laser', BOLT_COLOURS[kind] ?? PLAIN);
}

// the powers that shoot, as the crew's own weapon
export const POWER_SHOTS = Object.freeze({
  salvo: shotLook('xwing', 'heavy'),
  quad: shotLook('falcon', 'blaster'),
  heisenberg: look('crystal', arsenalOf('rv').heavy, 4.5),
});
export const powerShot = (id) => POWER_SHOTS[id] ?? null;
