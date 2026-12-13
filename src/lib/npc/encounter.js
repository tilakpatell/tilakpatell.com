// Why someone is here. The director still decides when (its intensity, its
// gentle minute); the cast decides who and why: asked for a hostile event, it
// first offers anyone with cause who could reach you, and only then a patrol
// of the people who live here. Every ending goes to the ledger through one
// function, so no world forgets to write it, and only the people who were in
// the encounter are written (decisions/2026-12-13-the-cast-changes-only-who-
// was-there.md).
//
// An encounter: { who: [ids], cast: { [id]: { seed, people, role } }, why,
//   from, to, knows, calling: null | id }
//   from, to: places (a station, a system, a gate, a region's id); knows:
//   where they think you are (a last known place, not the truth)
// WHYS, ENDINGS
// offer(ledger, { place, peoples, universe?, reach?, rand?, size?, now? }) → an encounter | null
// encounterOf({ who, cast?, why, from, to, knows }) → a checked encounter | null
// end(ledger, encounter, outcomes: { [id]: ending }, detail?) → the records written
//   (one missing from outcomes is written 'drawn'); detail: { place, how, by, clean, left, t }
// call(encounter, id, roleOf?) → the encounter with one call going, or as it was
// stopCall(encounter, id) → a call cut short because its caller went down

import { personaOf } from './persona';

export const WHYS = Object.freeze(['patrol', 'hunt', 'revenge', 'raid', 'toll', 'escort', 'flee']);
export const ENDINGS = Object.freeze(['downed', 'fled', 'drawn', 'youFled', 'youDowned']);
const word = (w) => typeof w === 'string' && w.length > 0 && w.length <= 64;
const place = (p) => (word(p) ? p : 'edge');

export function encounterOf({ who, cast = {}, why, from, to, knows = null } = {}) {
  if (!Array.isArray(who) || !who.length || who.length > 12 || !who.every(word) || !WHYS.includes(why)) return null;
  const c = {};
  for (const id of who) {
    const v = cast[id] ?? {};
    c[id] = { seed: String(v.seed ?? id), people: word(v.people) ? v.people : null, role: word(v.role) ? v.role : null };
  }
  return { who: [...who], cast: c, why, from: place(from), to: place(to), knows: word(knows) ? knows : null, calling: null };
}

export function offer(ledger, { place: here, peoples = [], universe = ledger.universe, reach = () => true, rand = Math.random, size = [2, 4], now = 0 } = {}) {
  // someone with cause comes first: the longest owed, then the lowest id
  const owed = ledger.people()
    .filter((r) => r.status !== 'dead' && r.due && reach(r))
    .sort((a, b) => a.due.t - b.due.t || (a.id < b.id ? -1 : 1));
  if (owed.length) {
    const r = owed[0];
    return encounterOf({
      who: [r.id], cast: { [r.id]: r }, why: r.due.why === 'hunt' ? 'hunt' : 'revenge',
      from: r.home, to: r.home, knows: here,
    });
  }
  if (!peoples.length) return null;
  const people = peoples[Math.floor(rand() * peoples.length) % peoples.length];
  const n = size[0] + Math.floor(rand() * (size[1] - size[0] + 1));
  // a patrol's members are people of this place: the same seeds give the same
  // people to every pilot here at this hour
  const hour = Math.floor(now / 3600000);
  const cast = {};
  const who = [];
  for (let i = 0; i < n; i++) {
    const seed = `${place(here)}:${hour}:${i}`;
    const p = personaOf(seed, { people, universe });
    who.push(p.id);
    cast[p.id] = { seed, people, role: p.role };
  }
  return encounterOf({ who, cast, why: 'patrol', from: here, to: here, knows: here });
}

// what each ending writes: the event on the record, and what follows from it
function write(ledger, id, who, ending, d) {
  const t = d.t;
  if (ending === 'downed') return ledger.notice(id, who, { type: 'downed', t, place: d.place, data: { how: d.how ?? null, by: d.by ?? null, clean: Boolean(d.clean) } });
  if (ending === 'fled') {
    ledger.notice(id, who, { type: 'fled', t, place: d.place, data: { how: d.how ?? null } });
    // it got away with what it had left, and it has cause
    return ledger.update(id, { status: 'gone', ...(Number.isFinite(d.left) ? { power: d.left } : {}), due: { why: 'revenge', t } });
  }
  if (ending === 'youFled') {
    ledger.notice(id, who, { type: 'youFled', t, place: d.place });
    // a hunt you ran from is still looking
    return ledger.update(id, { due: { why: 'hunt', t } });
  }
  if (ending === 'youDowned') {
    const r = ledger.notice(id, who, { type: 'downedYou', t, place: d.place });
    // surer of itself, and its cause settled
    return ledger.update(id, { power: (r?.power ?? 1) + 1, due: null });
  }
  return ledger.notice(id, who, { type: 'drawn', t, place: d.place });
}

export function end(ledger, encounter, outcomes = {}, detail = {}) {
  if (!encounter?.who) return [];
  const d = { ...detail, t: Number.isFinite(detail.t) ? detail.t : undefined };
  return encounter.who.map((id) => {
    const ending = ENDINGS.includes(outcomes[id]) ? outcomes[id] : 'drawn';
    return write(ledger, id, encounter.cast?.[id] ?? {}, ending, d);
  });
}

// Reinforcements come because one ship called, one call at a time; a
// caller's role is said by the caller's persona (roleOf), or its cast row.
export function call(encounter, id, roleOf = (x) => encounter.cast?.[x]?.role) {
  if (!encounter || encounter.calling || !encounter.who.includes(id) || roleOf(id) !== 'caller') return encounter;
  return { ...encounter, calling: id };
}

export const stopCall = (encounter, id) => (encounter?.calling === id ? { ...encounter, calling: null } : encounter);
