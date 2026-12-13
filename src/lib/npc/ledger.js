// What happened: the saved record of everyone you have met, one universe at a
// time (the home one, or a pocket universe's word). Promote on notice: an
// anonymous person costs nothing (persona.js derives it when asked) and gets a
// record only when something happens between you. A meeting writes only to
// the people who were in it (decisions/2026-12-13-the-cast-changes-only-who-
// was-there.md): `notice` takes one id and touches one record.
//
// Saved at CAST_KEY: { v: 1, universes: { [word]: { seen, clock, people:
// [[id, record]…], news: […] } } }, within CAST_LIMITS. Every number is
// checked finite on read; a record that is not one is skipped, and a save that
// is not JSON, not version 1 or over the byte cap is read as empty. Writes are
// batched: nothing reaches storage until `flush` (on leave, never from a
// frame's step), and storage that refuses is survived in memory.
//
// A record: { id, seed, people, role, status: 'alive' | 'dead' | 'gone', power,
//   tally: { met, shot, grudge, downed, downedYou, fled }, events: [{ type, t,
//   place, weight, data, by }], marks, home, due: null | { why, t }, epithet, seen }
//   (people and role so the persona can be derived again; seen for eviction)
//
// createLedger({ storage?, universe, now? }) → {
//   universe, get(id), has(id), people(), notice(id, who, event), update(id, patch), forget(id),
//   news(), tell(item), clock(), setClock(t), flush() → boolean }

import { weightOf } from './story';

export const CAST_KEY = 'tp-cast-v1';
export const CAST_LIMITS = Object.freeze({ people: 64, universes: 8, bytes: 200000, events: 12, news: 24, marks: 8 });
export const STATUSES = Object.freeze(['alive', 'dead', 'gone']);
const TALLY = Object.freeze(['met', 'shot', 'grudge', 'downed', 'downedYou', 'fled']);
// what an event adds to the tally (npcRules.js's `remember` keeps the same fields)
const COUNTS = Object.freeze({
  met: ['met'], shot: ['shot'], grudge: ['grudge'], downed: ['downed'], downedYou: ['downedYou'],
  fled: ['fled', 'grudge'], maimed: ['grudge'],
});

const local = () => {
  try { return globalThis.localStorage ?? null; } catch { return null; }
};
const finite = (x) => typeof x === 'number' && Number.isFinite(x);
const word = (w) => typeof w === 'string' && w.length > 0 && w.length <= 64;
const short = (s, n = 64) => typeof s === 'string' && s.length <= n;
const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);

function readEvent(e) {
  if (!plain(e) || !word(e.type) || !finite(e.t) || !finite(e.weight)) return null;
  if (e.place != null && !short(e.place)) return null;
  const data = plain(e.data) ? e.data : null;
  // data is the caller's: kept only when small and made of plain values
  if (data && JSON.stringify(data).length > 256) return null;
  return { type: e.type, t: e.t, place: e.place ?? null, weight: e.weight, data, by: e.by === 'world' ? 'world' : 'you' };
}

// a piece of news: what happened, when, to whom (at most four), where
export function readNews(n) {
  if (!plain(n) || !word(n.type) || !finite(n.t)) return null;
  const data = plain(n.data) && JSON.stringify(n.data).length <= 256 ? n.data : null;
  return { type: n.type, t: n.t, who: Array.isArray(n.who) ? n.who.filter(word).slice(0, 4) : [], place: short(n.place) ? n.place ?? null : null, data };
}

export function readRecord(id, r) {
  if (!word(id) || !plain(r) || r.id !== id) return null;
  if (!short(String(r.seed ?? ''), 128) || !STATUSES.includes(r.status) || !finite(r.power) || !finite(r.seen)) return null;
  if (r.people != null && !word(r.people)) return null;
  if (r.role != null && !word(r.role)) return null;
  if (!plain(r.tally)) return null;
  const tally = {};
  for (const k of TALLY) {
    const n = r.tally[k] ?? 0;
    if (!finite(n) || n < 0) return null;
    tally[k] = Math.floor(n);
  }
  if (!Array.isArray(r.events) || r.events.length > CAST_LIMITS.events) return null;
  const events = r.events.map(readEvent);
  if (events.some((e) => !e)) return null;
  if (!Array.isArray(r.marks) || r.marks.length > CAST_LIMITS.marks || !r.marks.every((m) => word(m))) return null;
  if (r.home != null && !short(r.home)) return null;
  let due = null;
  if (r.due != null) {
    if (!plain(r.due) || !word(r.due.why) || !finite(r.due.t)) return null;
    due = { why: r.due.why, t: r.due.t };
  }
  if (r.epithet != null && !short(r.epithet)) return null;
  return {
    id, seed: String(r.seed ?? ''), people: r.people ?? null, role: r.role ?? null, status: r.status,
    power: Math.min(10, Math.max(0, r.power)), tally, events, marks: [...r.marks], home: r.home ?? null,
    due, epithet: r.epithet ?? null, seen: r.seen, ...(r.authored ? { authored: true } : {}),
  };
}

function readUniverse(u) {
  if (!plain(u) || !finite(u.seen) || !finite(u.clock) || !Array.isArray(u.people) || !Array.isArray(u.news)) return null;
  const people = new Map();
  for (const row of u.people.slice(-CAST_LIMITS.people)) {
    if (!Array.isArray(row)) continue;
    const r = readRecord(row[0], row[1]);
    if (r) people.set(r.id, r);
  }
  const news = u.news.slice(-CAST_LIMITS.news).map(readNews).filter(Boolean);
  return { seen: u.seen, clock: u.clock, people, news };
}

// the whole save, as maps; a bad save is empty, never a throw
export function readSave(text) {
  const out = new Map();
  if (typeof text !== 'string' || text.length > CAST_LIMITS.bytes) return out;
  let saved;
  try { saved = JSON.parse(text); } catch { return out; }
  if (!plain(saved) || saved.v !== 1 || !plain(saved.universes)) return out;
  for (const [w, u] of Object.entries(saved.universes)) {
    if (!word(w)) continue;
    const read = readUniverse(u);
    if (read) out.set(w, read);
  }
  return out;
}

// who goes first when a universe is full: never someone with cause against
// you or who downed you while anyone without either is left; then the least
// recently seen
const keeps = (r) => (r.due || r.tally.downedYou > 0 ? 1 : 0);
export function evictee(people) {
  let worst = null;
  for (const r of people.values()) {
    if (!worst || keeps(r) < keeps(worst) || (keeps(r) === keeps(worst) && r.seen < worst.seen)) worst = r;
  }
  return worst?.id ?? null;
}

// a record's events within the cap: the least weighty goes first, the oldest of equals
export function capEvents(events, cap = CAST_LIMITS.events) {
  const out = [...events];
  while (out.length > cap) {
    let k = 0;
    for (let i = 1; i < out.length; i++) if (out[i].weight < out[k].weight) k = i;
    out.splice(k, 1);
  }
  return out;
}

const copy = (r) => (r ? structuredClone(r) : null);

export function createLedger({ storage = local(), universe, now = () => Date.now() } = {}) {
  const here = word(universe) ? universe : 'tilakverse';
  let all = new Map();
  try { all = readSave(storage?.getItem(CAST_KEY)); } catch { /* storage that refuses reads as empty */ }
  const mine = all.get(here) ?? { seen: now(), clock: 0, people: new Map(), news: [] };
  mine.seen = now();
  all.set(here, mine);
  let dirty = false;

  const fresh = (id, who = {}) => ({
    id, seed: String(who.seed ?? id), people: word(who.people) ? who.people : null, role: word(who.role) ? who.role : null,
    status: 'alive', power: finite(who.power) ? Math.min(10, Math.max(0, who.power)) : 1,
    tally: Object.fromEntries(TALLY.map((k) => [k, 0])), events: [], marks: [], home: short(who.home) ? who.home ?? null : null,
    due: null, epithet: null, seen: now(), ...(who.authored ? { authored: true } : {}),
  });

  const place = (r) => {
    mine.people.delete(r.id);
    mine.people.set(r.id, r);
    while (mine.people.size > CAST_LIMITS.people) mine.people.delete(evictee(mine.people));
    dirty = true;
  };

  return {
    universe: here,
    get: (id) => copy(mine.people.get(id)),
    has: (id) => mine.people.has(id),
    // people in the order they were last touched, the most recent last
    people: () => [...mine.people.values()].map(copy),
    // let one record go, as the caps do (a world trimming its own share)
    forget(id) {
      if (!mine.people.delete(id)) return false;
      dirty = true;
      return true;
    },

    // something happened between you and this one person: promote it, count it
    notice(id, who, event) {
      if (!word(id) || !plain(event) || !word(event.type)) return null;
      const r = mine.people.get(id) ?? fresh(id, who ?? {});
      const t = finite(event.t) ? event.t : now();
      const e = readEvent({ type: event.type, t, place: event.place ?? null, data: event.data ?? null, by: event.by, weight: weightOf(event) });
      if (!e) return null;
      r.events = capEvents([...r.events, e]);
      for (const k of COUNTS[e.type] ?? []) r.tally[k] += 1;
      if (e.type === 'downed') r.status = 'dead';
      r.seen = Math.max(r.seen, t);
      place(r);
      return copy(r);
    },

    // set what a rule decided (status, power, home, due, a mark, an epithet);
    // a field that is not valid is left as it was
    update(id, patch = {}) {
      const r = mine.people.get(id);
      if (!r || !plain(patch)) return null;
      if (STATUSES.includes(patch.status)) r.status = patch.status;
      if (finite(patch.power)) r.power = Math.min(10, Math.max(0, patch.power));
      if (patch.home === null || short(patch.home)) r.home = patch.home;
      if (patch.due === null) r.due = null;
      else if (plain(patch.due) && word(patch.due.why)) r.due = { why: patch.due.why, t: finite(patch.due.t) ? patch.due.t : now() };
      if (word(patch.mark) && !r.marks.includes(patch.mark) && r.marks.length < CAST_LIMITS.marks) r.marks.push(patch.mark);
      if (short(patch.epithet) && r.epithet == null) r.epithet = patch.epithet;
      if (plain(patch.event) && word(patch.event.type)) {
        const e = readEvent({ ...patch.event, t: finite(patch.event.t) ? patch.event.t : now(), weight: weightOf(patch.event), by: 'world' });
        if (e) r.events = capEvents([...r.events, e]);
      }
      dirty = true;
      return copy(r);
    },

    news: () => mine.news.map(copy),
    tell(item) {
      const n = plain(item) ? readNews({ ...item, t: finite(item.t) ? item.t : now() }) : null;
      if (!n) return;
      mine.news = [...mine.news, n].slice(-CAST_LIMITS.news);
      dirty = true;
    },
    clock: () => mine.clock,
    setClock(t) {
      if (finite(t)) { mine.clock = t; dirty = true; }
    },

    flush() {
      if (!dirty) return true;
      // the least recently visited universe goes when there are too many
      const order = () => [...all.entries()].sort((a, b) => b[1].seen - a[1].seen);
      while (all.size > CAST_LIMITS.universes) all.delete(order()[order().length - 1][0]);
      const write = () => JSON.stringify({
        v: 1,
        universes: Object.fromEntries([...all.entries()].map(([w, u]) => [w, { seen: u.seen, clock: u.clock, people: [...u.people], news: u.news }])),
      });
      let text = write();
      // too big: other universes go first, least recently visited, then this one's people
      while (text.length > CAST_LIMITS.bytes) {
        const others = order().filter(([w]) => w !== here);
        if (others.length) all.delete(others[others.length - 1][0]);
        else if (mine.people.size) mine.people.delete(evictee(mine.people));
        else { mine.news = []; text = write(); break; }
        text = write();
      }
      try {
        if (!storage?.setItem) return false;
        storage.setItem(CAST_KEY, text);
        dirty = false;
        return true;
      } catch { return false; }
    },
  };
}
