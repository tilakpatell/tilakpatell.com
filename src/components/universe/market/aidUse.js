// A fight's aids used in the fight, not from a menu: a key, a controller's
// button or a chip on the touch HUD for each (aids.js says what an aid does).
// Which key and button is which, edge-triggered so a held one uses one aid a
// press; which aids a HUD shows (only while one's aboard and a fight is on,
// never on foot, in a seat, frozen or in a menu); an aid spent only where it
// works, a refusal spending nothing; and what's said after. Pure: the hold,
// the ship and the presses come in.
//
// AID_KEYS { key: good }, AID_PAD { button: good } (the stick clicks: L3 a cell, R3 a pack), AID_FIGHT (seconds a hit keeps a fight on)
// aidKey(key, repeat) → good | null: a key's aid, none for a key held down (repeat)
// aidPads(now, before) → [good]: the aids whose buttons went down since `before`
// fightOn({ hunting, hitAt, clock }) → whether a fight is on (hunters after you, or hit lately)
// aidsShown({ count, fight, onFoot, seated, frozen, menu }) → [{ good, n }]: the HUD's chips
// spendAid({ hold, good, ship }) → aids.js's applyAid, the aid taken from the hold only where it
//   works ({ ok: false, why: 'none' } with none aboard)
// aidSaid(result, good) → the line said: words.js's AIDS.done or AIDS.why

import { applyAid } from './aids';
import { AIDS as SAID } from '../words';

export const AID_KEYS = Object.freeze({ 4: 'cells', 5: 'ammo' });
export const AID_PAD = Object.freeze({ l3: 'cells', r3: 'ammo' });
export const AID_FIGHT = 10;
const ORDER = ['cells', 'ammo'];

export const aidKey = (key, repeat = false) => (repeat ? null : (AID_KEYS[key] ?? null));

export function aidPads(now, before) {
  if (!now) return [];
  return Object.entries(AID_PAD)
    .filter(([b]) => now[b] && !before?.[b])
    .map(([, good]) => good);
}

export const fightOn = ({ hunting = false, hitAt = -Infinity, clock = 0 } = {}) => Boolean(hunting) || clock - hitAt < AID_FIGHT;

export function aidsShown({ count = () => 0, fight = false, onFoot = false, seated = false, frozen = false, menu = false } = {}) {
  if (!fight || onFoot || seated || frozen || menu) return [];
  return ORDER.map((good) => ({ good, n: Math.max(0, Math.floor(Number(count(good)) || 0)) })).filter((a) => a.n > 0);
}

export function spendAid({ hold, good, ship }) {
  if (!hold || !(hold.count(good) > 0)) return { ok: false, why: 'none' };
  const r = applyAid(good, ship);
  if (!r.ok) return r;
  if (!hold.remove(good, 1).length) return { ok: false, why: 'none' };
  return r;
}

export function aidSaid(r, good) {
  if (!r) return '';
  if (!r.ok) return SAID.why[r.why] ?? SAID.why.unknown;
  return good === 'cells' ? SAID.done.cells(Math.round(r.shield)) : SAID.done.ammo(r.ammo);
}
