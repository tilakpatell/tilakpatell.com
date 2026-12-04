// What a spell does in a duel, one place for the duelling club (rules/
// duel.js) and a duel between players (the second half of docs/superpowers/
// specs/2026-12-03-hogwarts-spellbook-and-duels-design.md): whether a
// duellist may cast it now, what casting it does to them, what it does when
// it reaches the other one. The wheel’s three (Expelliarmus, Stupefy,
// Protego) and the found ones (rules/grimoire.js’s `duel` and `price`). Pure.
//
// A side: { ready: { id: t }, shield, wall, ward (the t each went up, or
// null), bound, hushed, quick (the t each lasts until), used: { id: n } }.
// A bolt: { spell, x, dir, owner, back, seen }.
//
//   side() → a side at the start of a round
//   artOf(id) → { id, colour, cooldown, bolt?: { speed, radius }, duel, price } or null
//   BASE: the wheel’s three
//   why(side, id, t, { carry }) → null (it may) or why not: 'unknown',
//     'cooling', 'bound', 'still' (a ward of your own is up), 'hushed', 'once'
//   cast(side, id, t, { night, mods }) → { side, bolt: boolean, fizzle: boolean, price }
//     (fizzle: Nocticula by day: the cooldown spent and nothing else; a price
//     in points scaled by the caster’s mods.darkCost)
//   NEUTRAL, modsOf(house) → a duellist’s modifiers: { recover (× the time
//     a stun keeps you down), darkCost (× what a dark spell costs in points) }.
//     Read from the houses’ traits (rules/houses.js); a house the table
//     doesn’t have, or none, is neutral. A
//     player duel reads a duellist’s house from their word and their mods
//     from this table, never a number off the wire.
//   backfires(seed, who, i, id) → whether this cast goes off in the hand
//   guard(side, t) → what stands round a duellist now: 'mirror', 'wall', 'beat', 'up' or null
//   reach(side, bolt, t) → { how: 'back' | 'blocked' | 'broken' | 'hit', side, bolt }
//     how a bolt arriving is met; `side` the target after it (a shield
//     broken), `bolt` the bolt going back (its new owner, Larvaris made real)
//   lands(side, spell, t) → { round: true } | { side } (bound or hushed) | {} (a decoy)

import { SHIELD, spellById } from './spells';
import { foundById } from './grimoire';
import { traitOf } from './houses';

export const BASE = ['expelliarmus', 'stupefy', 'protego'];
export const BROKEN = 4; // s a broken shield takes to come back

export const NEUTRAL = Object.freeze({ recover: 1, darkCost: 1 });
const HOUSES = ['gryffindor', 'hufflepuff', 'ravenclaw', 'slytherin'];
// (one row a house, from the houses' own table, rules/houses.js: Gryffindor up sooner, Slytherin's dark spells cheaper)
const MODS = Object.fromEntries(HOUSES.map((h) => [h, Object.freeze({ recover: traitOf(h).recover, darkCost: traitOf(h).darkCost })]));
export const modsOf = (house) => MODS[house] ?? NEUTRAL;

export const side = () => ({ ready: {}, shield: null, wall: null, ward: null, bound: 0, hushed: 0, quick: 0, used: {} });

export function artOf(id) {
  const f = foundById(id);
  if (f) return { id, colour: f.colour, cooldown: f.cooldown, bolt: f.bolt ?? null, duel: f.duel, price: f.price ?? {} };
  if (!BASE.includes(id)) return null;
  const s = spellById(id);
  const duel = id === 'protego' ? { kind: 'shield' } : { kind: 'bolt', lands: 'round' };
  return { id, colour: s.colour, cooldown: s.cooldown, bolt: s.bolt ?? null, duel, price: {} };
}

const left = (s, id, t) => Math.max(0, (s.ready[id] ?? 0) - t);
const upAt = (from, t, len) => from != null && t >= from && t < from + len;
const wardLen = (id) => foundById(id)?.duel?.up ?? 2;

export function why(s, id, t, { carry = [] } = {}) {
  const art = artOf(id);
  if (!art || (!BASE.includes(id) && !carry.includes(id))) return 'unknown';
  if (left(s, id, t) > 0) return 'cooling';
  if (upAt(s.ward, t, wardLen('contraria'))) return 'still';
  // (a bind stops everything but the spell that ends it)
  if (t < s.bound && id !== 'finite') return 'bound';
  if (t < s.hushed && art.duel.kind === 'bolt') return 'hushed';
  if (art.price.once && (s.used[id] ?? 0) > 0) return 'once';
  return null;
}

export function cast(s, id, t, { night = false, mods = NEUTRAL } = {}) {
  const art = artOf(id);
  const price = art.price.points ? { ...art.price, points: Math.round(art.price.points * (mods.darkCost ?? 1)) } : art.price;
  const quick = t < s.quick ? 0.5 : 1;
  const next = { ...s, ready: { ...s.ready, [id]: t + art.cooldown * quick }, used: { ...s.used, [id]: (s.used[id] ?? 0) + 1 } };
  if (art.price.night && !night) return { side: next, bolt: false, fizzle: true, price };
  if (art.price.open) next.ready.protego = Math.max(next.ready.protego ?? 0, t + art.price.open);
  const d = art.duel;
  if (d.kind === 'shield') next.shield = t;
  else if (d.ward === 'wall') next.wall = t;
  else if (d.ward === 'mirror') next.ward = t;
  else if (d.self === 'free') {
    next.bound = 0;
    next.hushed = 0;
  } else if (d.self === 'quick') next.quick = t + (d.up ?? 3);
  return { side: next, bolt: d.kind === 'bolt', fizzle: false, price };
}

// one cast in `backfire`, by the duel’s seed, the side and the cast’s count:
// the same answer in both browsers
export function backfires(seed, who, i, id) {
  const n = artOf(id)?.price?.backfire;
  if (!n) return false;
  let h = (Math.imul(seed | 0, 2654435761) ^ Math.imul((who === 'you' || who === 0 ? 1 : 2) + i * 7919, 40503)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h ^= h >>> 13;
  return h % n === 0;
}

export function guard(s, t) {
  if (upAt(s.ward, t, wardLen('contraria'))) return 'mirror';
  if (upAt(s.wall, t, wardLen('murus'))) return 'wall';
  if (s.shield == null || t < s.shield || t >= s.shield + SHIELD.up) return null;
  return t - s.shield < SHIELD.beat ? 'beat' : 'up';
}

// a bolt sent home along its line: the thrower’s now; a false Stupefy made real on the beat
const home = (bolt, by, real) => ({ ...bolt, dir: -bolt.dir, owner: by, back: true, seen: false, ...(real && bolt.spell === 'larvaris' ? { spell: 'stupefy' } : {}) });

export function reach(s, bolt, t, by) {
  const g = guard(s, t);
  if (g === 'mirror') return { how: 'back', side: s, bolt: home(bolt, by, false) };
  if (g === 'wall') return { how: 'blocked', side: s, bolt: null };
  if (g && artOf(bolt.spell)?.duel?.breaks) return { how: 'broken', side: { ...s, shield: null, ready: { ...s.ready, protego: Math.max(s.ready.protego ?? 0, t + BROKEN) } }, bolt: null };
  if (g === 'beat') return { how: 'back', side: s, bolt: home(bolt, by, true) };
  if (g === 'up') return { how: 'blocked', side: s, bolt: null };
  return { how: 'hit', side: s, bolt: null };
}

export function lands(s, spell, t) {
  const d = artOf(spell)?.duel ?? { lands: 'round' };
  if (d.lands === 'bind') return { side: { ...s, bound: Math.max(s.bound, t + d.bind), shield: null } };
  if (d.lands === 'hush') {
    const ready = { ...s.ready };
    for (const id of [...BASE, ...Object.keys(s.ready)]) if (artOf(id)?.duel?.kind === 'bolt') ready[id] = Math.max(ready[id] ?? 0, t + d.hush);
    return { side: { ...s, ready, hushed: Math.max(s.hushed, t + d.hush) } };
  }
  if (d.lands === 'none') return {};
  return { round: true };
}
