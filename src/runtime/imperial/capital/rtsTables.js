// The tables the bridge hologram’s tactical plot commands by (./rtsRules.js): the reactor’s routings,
// the helm’s manoeuvres, the parts of a foe the guns can be laid on, the wings, the abilities, the hands’
// actions, and the plot’s own distances and points. Pure data, frozen.
//
//   POWER_MODES[mode] → { label, fireRate, heavyRecharge, shieldRegen, speed, turn }   multipliers; the plot
//     keeps the routing chosen, and Wave 2 hands it to the rules that fire, recharge and steer
//   MANEUVERS[mode] → { label, accuracy, throttle, … }   accuracy: the enemy’s against her (evasive 0.75)
//   SUBSYSTEMS[id] → { label, lays }   what battle.js lays a bolt on for it: 'ship' (the whole hull), 'guns'
//     (her guns one by one) or null (no part of hers battle.js knows yet: an order on it is refused)
//   WING_IDS, DEFAULT_WINGS   the launch table’s wings; the kinds only, where none is handed in
//   ABILITIES[id] → 'attack' | 'launch'   which rule owns it (attackRules.js’s heavy attacks, the bay’s launch)
//   RTS_ACTIONS: [{ id, name, kind }]   the plot’s actions; their keys are the hands’ table’s (src/lib/input/)
//   SCORE, SCREEN, WAYPOINT, FLANK: the books’ points and the wings’ distances, metres and seconds

const deep = (o) => {
  for (const v of Object.values(o)) if (v && typeof v === 'object') deep(v);
  return Object.freeze(o);
};

export const POWER_MODES = deep({
  balanced: { label: 'Balanced', fireRate: 1, heavyRecharge: 1, shieldRegen: 1, speed: 1, turn: 1 },
  weapons: { label: 'Weapons', fireRate: 1.35, heavyRecharge: 1.2, shieldRegen: 0.8, speed: 1, turn: 1 },
  shields: { label: 'Shields', fireRate: 1, heavyRecharge: 1, shieldRegen: 1.5, speed: 0.85, turn: 1 },
  engines: { label: 'Engines', fireRate: 0.85, heavyRecharge: 1, shieldRegen: 1, speed: 1.45, turn: 1.45 },
});
export const POWER_ORDER = Object.freeze(Object.keys(POWER_MODES));

// broadside: a beam onto her at a third ahead; advance: the bow onto her at full ahead, all stop once `close`;
// hold: all stop and level; evasive: the helm over and back, `weave` seconds a tack
export const MANEUVERS = deep({
  broadside: { label: 'Broadside', accuracy: 1, throttle: 0.3 },
  advance: { label: 'Advance', accuracy: 1, throttle: 1, close: 2500 },
  hold: { label: 'Hold', accuracy: 1, throttle: 0 },
  evasive: { label: 'Evasive', accuracy: 0.75, throttle: 0.6, weave: 6 },
});
export const MANEUVER_ORDER = Object.freeze(Object.keys(MANEUVERS));

export const SUBSYSTEMS = deep({
  hull: { label: 'Hull', lays: 'ship' },
  shields: { label: 'Shield generator', lays: null },
  turrets: { label: 'Turrets', lays: 'guns' },
  engines: { label: 'Engines', lays: null },
});

export const WING_IDS = Object.freeze(['fighters', 'interceptors', 'bombers']);
// (the kinds #3477’s launch writes on its craft; its whole table is handed in by Wave 2)
export const DEFAULT_WINGS = deep({
  fighters: { id: 'fighters', kind: 'tie' },
  interceptors: { id: 'interceptors', kind: 'interceptor' },
  bombers: { id: 'bombers', kind: 'tiebomber' },
});

export const ABILITIES = Object.freeze({ broadside: 'attack', ionBarrage: 'attack', tractor: 'attack', fighters: 'launch', interceptors: 'launch', bombers: 'launch' });

export const RTS_ACTIONS = deep([
  { id: 'unitNext', name: 'Next unit', kind: 'press' },
  { id: 'unitLast', name: 'Last unit', kind: 'press' },
  { id: 'order', name: 'Order on target', kind: 'press' },
  { id: 'recall', name: 'Recall wing', kind: 'press' },
  { id: 'flank', name: 'Flank target', kind: 'press' },
  { id: 'maneuver', name: 'Manoeuvre', kind: 'press' },
  { id: 'subsystem', name: 'Subsystem', kind: 'press' },
]);

// a fighter’s points, a capital’s a metre of her length, a capital flat score for sortie tallies, and a wave won
export const SCORE = Object.freeze({ fighter: 25, metre: 1, wave: 500, capital: 1000 });
// the screen round the ship: its ring (ship’s frame), how fast the wing goes round it, and how near a fighter must come to be met
export const SCREEN = Object.freeze({ r: 900, lift: 150, rate: 0.12, guard: 2000 });
// a waypoint: the plot’s widest ring, the gap in the vic, how near a foe must come to be fought there, the wing’s speed
export const WAYPOINT = Object.freeze({ far: 12000, gap: 120, guard: 1500, speed: 320 });
// a flank: how far off the target the wing is put, and how far round each press steps it
export const FLANK = Object.freeze({ off: 1500, step: Math.PI / 2 });
