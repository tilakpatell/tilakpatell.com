// A visitor's own keys, buttons and toggles, laid over the table's defaults
// (actions.js): the bindings in force in a fight, the clashes in them, the
// way back to the defaults, and the form they are kept in between visits.
// Pure: what is changed comes in and a new value goes out; nothing given is
// changed. The settings and the scenes read it (the hands' second pull
// request); the store's key is theirs.
//
// Changes: { [fight]: { [action id]: { keys?, pad?, toggle? } } }
// Bindings: { [action id]: { keys, pad, toggle } }, every action of the fight
//
//   defaults(fight) → the table's bindings
//   bindingsOf(fight, changes) → the bindings in force
//   rebind(changes, fight, id, hand, value) → new changes: hand 'keys' or
//     'pad' with a list, or 'toggle' with a boolean; what the table forbids
//     (the way out, a toggle on a press, a key or a button it cannot name)
//     is left out
//   reset(changes, fight, id?) → new changes, the one action or the whole fight back to its defaults
//   clash(bindings, fight) → [{ hand, input, actions: [id, id…] }]: two actions or more of one fight
//     on one key or button (a chord, 'lb+b', apart from its button alone; a hold apart from a tap;
//     a row live on another screen, `when`, apart from play), where they can both be in force (on a map they share)
//   writeStore(changes) → { v, fights }; readStore(raw) → changes, or {} for anything it cannot read

import { FIGHTS, PAD_INPUTS, actionOf, actionsOf, isKeyCode } from './actions';

export const STORE_VERSION = 1;
const HANDS = ['keys', 'pad', 'toggle'];
const MAPS = ['universe', 'galaxy'];

const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (o) => Boolean(o) && typeof o === 'object' && !Array.isArray(o);

// a hand's value as the table allows it for this action, or undefined
function allowed(action, hand, value) {
  if (!action || !action.change) return undefined;
  if (hand === 'toggle') return action.toggle && typeof value === 'boolean' ? value : undefined;
  if (!Array.isArray(value)) return undefined;
  const ok = hand === 'keys' ? (v) => isKeyCode(v) && v !== 'Escape' : (v) => PAD_INPUTS.includes(v);
  return [...new Set(value.filter(ok))];
}

export function defaults(fight) {
  const out = {};
  for (const a of actionsOf(fight)) out[a.id] = { keys: [...a.keys], pad: [...a.pad], toggle: false };
  return out;
}

export function bindingsOf(fight, changes) {
  const out = defaults(fight);
  const mine = plain(changes) && plain(changes[fight]) ? changes[fight] : {};
  for (const [id, change] of Object.entries(mine)) {
    const a = actionOf(fight, id);
    if (!a || !plain(change)) continue;
    for (const hand of HANDS) {
      if (!own(change, hand)) continue;
      const v = allowed(a, hand, change[hand]);
      if (v !== undefined) out[id][hand] = v;
    }
  }
  return out;
}

export function rebind(changes, fight, id, hand, value) {
  const a = actionOf(fight, id);
  const v = HANDS.includes(hand) ? allowed(a, hand, value) : undefined;
  if (v === undefined) return changes;
  const fights = { ...changes };
  fights[fight] = { ...(fights[fight] ?? {}), [id]: { ...(fights[fight]?.[id] ?? {}), [hand]: v } };
  return fights;
}

export function reset(changes, fight, id) {
  if (!changes?.[fight]) return changes;
  const fights = { ...changes };
  if (id === undefined) delete fights[fight];
  else {
    const mine = { ...fights[fight] };
    delete mine[id];
    if (Object.keys(mine).length) fights[fight] = mine;
    else delete fights[fight];
  }
  return fights;
}

// (two flight actions are in force together only on a map they share; every other fight has one place)
const share = (a, b) => (a.maps ?? MAPS).some((m) => (b.maps ?? MAPS).includes(m));

export function conflictsFor(bindings, fight, id, hand) {
  if (!id || (hand !== 'keys' && hand !== 'pad')) return [];
  const mine = new Set(bindings?.[id]?.[hand] ?? []);
  if (!mine.size) return [];
  return clash(bindings, fight)
    .filter((c) => c.hand === hand && c.actions.includes(id))
    .map((c) => ({ input: c.input, actions: c.actions.filter((a) => a !== id) }))
    .filter((c) => c.actions.length > 0);
}

// Rebind `id` to `input` on `hand`, moving any conflicting changeable actions
// in the same slot and overlapping map onto `previous` (default: `id`'s prior
// bindings). Refuses cleanly if the target or a conflicting action is fixed.
export function swapBinding(changes, fight, id, hand, input, previous) {
  const target = actionOf(fight, id);
  if (!target || !target.change || (hand !== 'keys' && hand !== 'pad')) return { changes, swapped: [] };
  const valid = allowed(target, hand, [input]);
  if (!valid || !valid.length) return { changes, swapped: [] };
  const bound = valid[0];
  const current = bindingsOf(fight, changes);
  const slotOf = (a) => `${a.when ?? ''}|${a.held?.[hand] ? 'held|' : ''}${hand === 'pad' && a.with ? `${a.with}+${bound}` : bound}`;
  const targetSlot = slotOf(target);
  const others = actionsOf(fight).filter((a) => a.id !== id && share(target, a) && slotOf(a) === targetSlot && (current[a.id]?.[hand] ?? []).includes(bound));
  if (others.some((a) => !a.change)) return { changes, swapped: [] };
  const fallback = (allowed(target, hand, Array.isArray(previous) ? previous : current[id]?.[hand] ?? []) ?? []).filter((v) => v !== bound);
  let next = rebind(changes, fight, id, hand, [bound]);
  const swapped = [];
  for (const other of others) {
    const kept = (current[other.id]?.[hand] ?? []).filter((v) => v !== bound);
    const replacement = [...new Set([...kept, ...fallback])];
    next = rebind(next, fight, other.id, hand, replacement);
    swapped.push(other.id);
  }
  return { changes: next, swapped };
}

export function clash(bindings, fight) {
  const found = [];
  for (const hand of ['keys', 'pad']) {
    const on = new Map();
    // (a chord is its own input: B with LB held is not B)
    for (const a of actionsOf(fight)) for (const b of bindings[a.id]?.[hand] ?? []) {
      const input = hand === 'pad' && a.with ? `${a.with}+${b}` : b;
      // (a tap and a hold of one input are two inputs, and a row live on another screen shares nothing: actions.js's `held`, `when`)
      const slot = `${a.when ?? ''}|${a.held?.[hand] ? 'held|' : ''}${input}`;
      on.set(slot, [...(on.get(slot) ?? []), { a, input }]);
    }
    for (const list of on.values()) {
      if (list.length < 2) continue;
      const together = list.filter((x) => list.some((y) => y !== x && share(x.a, y.a)));
      if (together.length > 1) found.push({ hand, input: together[0].input, actions: together.map((x) => x.a.id) });
    }
  }
  return found;
}

export const writeStore = (changes) => ({ v: STORE_VERSION, fights: readStore({ v: STORE_VERSION, fights: changes }) });

export function readStore(raw) {
  if (!plain(raw) || raw.v !== STORE_VERSION || !plain(raw.fights)) return {};
  let out = {};
  for (const fight of FIGHTS) {
    const mine = raw.fights[fight];
    if (!plain(mine)) continue;
    for (const [id, change] of Object.entries(mine)) {
      if (!plain(change)) continue;
      for (const hand of HANDS) {
        if (!own(change, hand)) continue;
        // (a list with something it cannot name in it is kept for what it can name; an empty one only if it was meant)
        const v = allowed(actionOf(fight, id), hand, change[hand]);
        if (v === undefined || (Array.isArray(v) && !v.length && change[hand].length)) continue;
        out = rebind(out, fight, id, hand, v);
      }
    }
  }
  return out;
}
