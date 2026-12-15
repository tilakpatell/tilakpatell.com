// What a ship flies with: its paint job, and its own fixed performance. A
// ship flies as it came from its yard: there are no parts to bolt on and no
// garage builds (the owner's ruling, 2026-12-15: the mods were taken out
// whole). What changes how it flies is the crew's, not the hull's: the
// skill tree's effects (`fx`, hangar/skills) and the ship's own core systems
// bought in the Systems tab (`core`, ships/profiles.js's coreStats).
//
// A loadout is { paint }: the paint is the one thing a visitor picks for a
// ship (paint.js), kept per ship in this browser and sent to the other
// pilots. A loadout kept from before the mods went holds the old slots
// (booster, guns, fins and the rest): read back, they're dropped.
//
// Pure data and numbers, so it's tested in Node: the scenes fly on statsOf
// (ship.js's `tune`), the Shipyard shows readout.

import { PAINTS, STOCK, isOpen as paintOpen, parsePaint } from './paint';
import { tuned } from './ship';
import { WEAPONS, rackOf } from './weaponTable';

export { STOCK };
export const LOADOUT_KEY = 'tp-universe-loadout';
export const SLOTS = ['paint'];
export const SLOT_LABEL = { paint: 'Paint' };
export const FASTEST = 0.12; // seconds between shots, at the quickest any gun may fire (protocol.js lets in ten a second)

const BY_ID = new Map(PAINTS.map((p) => [p.id, { ...p, slot: 'paint' }]));
// a paint by id, as the Shipyard's rows want it (the factory's for anything else)
export const partById = (slot, id) => (slot === 'paint' ? (BY_ID.get(id) ?? BY_ID.get(STOCK)) : null);
export const partsFor = (slot) => (slot === 'paint' ? [...BY_ID.values()] : []);
export const isOpen = (p, unlocked = []) => Boolean(p) && paintOpen(p, unlocked);

export const STOCK_LOADOUT = Object.freeze({ paint: STOCK });

// What's kept, as a loadout: its paint, if it's one there is (anything else,
// the factory's). Whatever else an old save holds is left behind.
export function readLoadout(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...STOCK_LOADOUT };
  return { paint: parsePaint(raw.paint) ?? STOCK };
}

// Whatever was kept (or nothing), as { ship id: loadout } for the ships
// given (crews.js's).
export function readLoadouts(raw, ships) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const ship of ships) if (raw[ship] && typeof raw[ship] === 'object') out[ship] = readLoadout(raw[ship]);
  return out;
}

// The loadout a ship flies with: its paint while it's still open to this
// visitor, else the factory's.
export function loadoutOf(saved, ship, unlocked = []) {
  if (!ship) return { ...STOCK_LOADOUT };
  const l = readLoadout(saved?.[ship]);
  if (!isOpen(partById('paint', l.paint), unlocked)) l.paint = STOCK;
  return l;
}

// The weapon on each of the ship's lines beyond the guns: the stock scatter
// and torpedo rack, or the unique weapon the skill tree has opened on that
// line (fx.arms: its four are one pick, so at most one is open).
export const LINE_STOCK = { primary: 'blaster', secondary: 'spread', ordnance: 'heavy' };
export function lineWeapon(line, fx = NO_FX) {
  for (const id of fx?.arms ?? []) if (WEAPONS[id]?.unique && WEAPONS[id].line === line) return id;
  return LINE_STOCK[line];
}

// What the ship does, as multipliers on how it flies as it comes (1 each):
// { boost, accel, cruise, agility, level } for ship.js's tune, { cadence,
// punch, bolt } for the guns, { armor, regen, delay } for the shields.
// The skill tree's effects added and multiplied on (neutral when there are
// none); their plating only against the game's own ships (armorGame: the
// scenes' hurt() takes it for a hit with no pilot behind it), and the
// hyperdrive's recharge (jump). The ship's tiers (`core`) on top of it all:
// its engines and agility for ship.js's step, its shields dividing what a
// hit takes, its hyperdrive's recharge. With none (the galaxy's ships), it's
// the ship as it comes.
const NO_FX = {};
export function statsOf(kind, fx = NO_FX, core = null) {
  const f = fx ?? NO_FX;
  const s = { boost: 1, accel: 1, cruise: 1, agility: 1, level: 1, cadence: 1, punch: 1, bolt: 1, armor: 1, regen: 1, delay: 5 };
  for (const k of ['boost', 'accel', 'cruise', 'agility', 'level']) s[k] += Number.isFinite(f[k]) ? f[k] : 0;
  for (const k of ['cadence', 'regen']) s[k] *= Number.isFinite(f[k]) ? f[k] : 1;
  s.armorGame = Number.isFinite(f.armor) ? f.armor : 1;
  s.jump = Number.isFinite(f.jump) ? f.jump : 1;
  // the ordnance rack's worth, against the stock torpedoes'
  s.ordnance = rackOf(WEAPONS[lineWeapon('ordnance', f)]) / rackOf(WEAPONS.heavy);
  if (core) {
    s.core = { engines: core.engines, agility: core.agility };
    s.armor /= core.shields;
    s.jump *= core.recharge;
  }
  return s;
}

// The Shipyard's read-out: how the ship does against itself as it came, as
// { id, value (1 as it comes), bar (0…1, half at 1: twice as it came fills
// it), change (%) }.
const measures = (s) => {
  const t = tuned(s);
  return {
    speed: t.boost * (s.core?.engines ?? 1),
    accel: t.accel * (s.core?.engines ?? 1),
    agility: t.agility * (s.core?.agility ?? 1),
    firepower: s.punch / s.cadence,
    shields: 1 / s.armor,
    recharge: s.regen * (5 / s.delay),
    ordnance: s.ordnance,
  };
};
export function readout(kind, core = null, fx = NO_FX) {
  return Object.entries(measures(statsOf(kind, fx, core))).map(([id, value]) => ({ id, value, bar: Math.min(1, value / 2), change: Math.round((value - 1) * 100) }));
}

export const READOUT_LABEL = { speed: 'Boost speed', accel: 'Acceleration', agility: 'Agility', firepower: 'Firepower', shields: 'Shield strength', recharge: 'Shield recharge', ordnance: 'Ordnance' };
