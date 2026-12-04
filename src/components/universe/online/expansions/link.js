// The expansions, on the link: client.js's side of them, as partyLink.js is
// its side of the party. For every pack in the list (./registry.js) it makes
// the room's action `x-<id>` and does once what each shared thing used to do
// for itself: lets a pilot's word in or not, hands it to the pack's rules,
// and carries out what they answer. A pack is rules and nothing else
// (./define.js says its shape); everything that touches the room, the clock
// or the other pilots is here.
//
// A word is let in only if, in this order: client.js's admit takes it (the
// pilot's known, not blocked, and within RATES.x, the whole of what one may
// send of every pack together); they've said who they are; it's within the
// pack's own `rate`; the pack's `read` makes a message of it; and they're in
// the pack's scope (a `party` word from a mate of your party who's here, a
// `mates` word from one of those or an ally, a `place` word from someone
// whose hello names where you are). Anything else never reaches the rules.
// What the rules send goes out within your own allowance of the same rate,
// so a pack can't say more than the others would take from it.
//
// Nothing is kept: a pack's state is made with the link and goes with it, as
// everything else in the room does. One who comes late is caught up by the
// pack's own beacon.
//
// createExpansionLink({ self (client.js's: id, name, where), peers (its map),
// party() → partyLink.js's snapshot's party or null, feed(text, tone), emit,
// now, rand, list }) → {
//   wire({ action, admit }) (the room's there), tick() (a second on: the
//   client's timer), poke(id) (one pack stepped now, for a world that wants it
//   looking more often), peer(id) (a hello read), gone(id), self() (your own
//   place or party changed), sense({ near(id) }) → the way to take it out (a
//   world saying how far off the others stand: the last in is the one asked),
//   labelOf(id) → the line a pack has over a pilot now, or null, snapshot() →
//   [{ id, name, blurb, scope, view }], act(id, name, …args) → whether it was
//   taken, dispose() }
// Events, to emit: { type: 'x', id } (a pack's state changed: read snapshot()).

import { createLimiter } from '../protocol';
import { isMate } from '../mates';

export const actionOf = (id) => `x-${id}`;
const IDLE = Object.freeze({ active: false, chip: null, call: null, labels: null });

export function createExpansionLink({ self, peers, party = () => null, feed = () => {}, emit = () => {}, now = () => performance.now(), rand = Math.random, list = [] }) {
  const rates = Object.fromEntries(list.map((pack) => [pack.id, pack.rate]));
  const slots = list.map((pack) => ({ pack, state: pack.init(), action: null }));
  const byId = new Map(slots.map((s) => [s.pack.id, s]));
  const own = createLimiter(rates);
  const limits = new Map(); // each pilot's allowance of each pack
  const sensors = [];
  let admit = () => null;
  let wired = false;
  let done = false;
  let labels = new Map();

  const near = (id) => {
    const d = sensors.at(-1)?.near(id);
    return typeof d === 'number' && !Number.isNaN(d) ? Math.max(0, d) : null;
  };
  const row = (p) => ({ id: p.id, name: p.name, where: p.where ?? null, mate: p.mate === true, ally: p.ally === 'ally' });
  const ctx = () => {
    const here = [];
    for (const p of peers.values()) if (p.name && !p.blocked) here.push(row(p));
    return { now: now(), me: { id: self.id, name: self.name, where: self.where ?? null }, peers: here, party: party(), rand, near, sensed: sensors.length > 0 };
  };
  const inScope = (scope, p) => {
    if (scope === 'party') return p.mate === true && Boolean(party());
    if (scope === 'mates') return isMate(p);
    if (scope === 'place') return Boolean(self.where) && p.where === self.where;
    return scope === 'room';
  };
  // (a pack that throws on something it was sent, or on its own state, stops
  // there: the room's other words, and the other packs, go on)
  const safely = (fn, otherwise) => {
    try {
      return fn();
    } catch (err) {
      if (import.meta.env?.DEV && import.meta.env?.MODE !== 'test') console.error('[expansion]', err);
      return otherwise;
    }
  };
  const viewOf = (slot, c) => safely(() => slot.pack.view(slot.state, c), null) ?? IDLE;
  const relabel = (c) => {
    labels = new Map();
    for (const slot of slots) for (const [id, line] of Object.entries(viewOf(slot, c).labels ?? {})) if (typeof line === 'string' && line) labels.set(id, line);
  };
  const post = (slot, item) => {
    if (!slot.action || !item || item.data === undefined || !own.allow(slot.pack.id, now())) return false;
    slot.action.send(item.data, item.to ? { target: item.to } : undefined).catch(() => {});
    return true;
  };
  // one event through a pack's rules, and what they answered carried out: → whether anything came of it
  const run = (slot, event, c = ctx()) => {
    if (done) return false;
    const out = safely(() => slot.pack.step(slot.state, event, c), null);
    if (!out || typeof out !== 'object') return false;
    const changed = out.state !== undefined && out.state !== slot.state;
    if (changed) slot.state = out.state;
    let said = false;
    for (const item of out.send ?? []) said = post(slot, item) || said;
    for (const line of out.feed ?? []) if (line?.text) feed(line.text, line.tone ?? 'info');
    if (changed) {
      relabel(ctx());
      emit({ type: 'x', id: slot.pack.id });
    }
    return changed || said;
  };
  const each = (event) => {
    if (done) return;
    const c = ctx();
    for (const slot of slots) run(slot, event, c);
  };

  const heard = (slot, data, peerId) => {
    if (done) return;
    const p = admit('x', peerId);
    if (!p || !p.name || !self.id || p.id === self.id) return;
    let limit = limits.get(p.id);
    if (!limit) limits.set(p.id, (limit = createLimiter(rates)));
    if (!limit.allow(slot.pack.id, now())) return;
    const msg = safely(() => slot.pack.read(data), null);
    if (!msg || !inScope(slot.pack.scope, p)) return;
    const c = ctx();
    const from = c.peers.find((r) => r.id === p.id);
    if (from) run(slot, { type: 'msg', msg, from }, c);
  };

  return {
    wire({ action, admit: let_ }) {
      admit = let_;
      wired = true;
      for (const slot of slots) {
        slot.action = action(actionOf(slot.pack.id));
        slot.action.onMessage = (data, { peerId }) => heard(slot, data, peerId);
      }
    },
    tick: () => each({ type: 'tick' }),
    poke(id) {
      const slot = byId.get(id);
      if (slot) run(slot, { type: 'tick' });
    },
    peer: (id) => each({ type: 'peer', id }),
    gone(id) {
      limits.delete(id);
      each({ type: 'gone', id });
    },
    self: () => each({ type: 'self' }),
    sense(sensor) {
      if (!sensor || typeof sensor.near !== 'function') return () => {};
      sensors.push(sensor);
      return () => {
        const i = sensors.indexOf(sensor);
        if (i >= 0) sensors.splice(i, 1);
      };
    },
    labelOf: (id) => labels.get(id) ?? null,
    snapshot() {
      const c = ctx();
      return slots.map((slot) => ({ id: slot.pack.id, name: slot.pack.name, blurb: slot.pack.blurb, scope: slot.pack.scope, view: viewOf(slot, c) }));
    },
    act(id, name, ...args) {
      const slot = byId.get(id);
      if (!slot || !wired || !self.id || !slot.pack.actions.includes(name)) return false;
      return run(slot, { type: 'act', name, args });
    },
    dispose() {
      done = true;
      sensors.length = 0;
      limits.clear();
      labels = new Map();
      for (const slot of slots) if (slot.action) slot.action.onMessage = null;
    },
  };
}
