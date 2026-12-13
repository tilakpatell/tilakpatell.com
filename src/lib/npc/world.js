// A hand-made world's door to the cast (lane F): the Death Star, Hogwarts,
// Middle-earth and the rest each keep their own brains, tables and saves, and
// take only memory from here. A world says who was in a meeting and what
// happened (`note`), asks what a person remembers of earlier visits
// (`recall`, the matcher's facts), asks who is gone for good (`gone`), and
// writes the visit when it is left (`flush`).
//
// The worlds are the home universe's, so they share its ledger (one id for a
// person met on the map and in a world: Vader is `vader` in both); a world's
// nameless people are `<world>:<its own word for them>`, and a world keeps at
// most NAMELESS_CAP of them, the least recently met going first, so one world's
// fights never crowd another's people out of the universe's 64.
//
// What a visit recalls is the ledger as it was when the world opened: a line
// said during the visit is about earlier visits, never about a minute ago.
// Writes go to a journal and are laid over a fresh read of the save at flush,
// so a meeting the map (or another tab) saved meanwhile is kept, not
// overwritten. A meeting writes only to the person in it
// (decisions/2026-12-13-the-cast-changes-only-who-was-there.md).
//
// worldId(world, local) → '<world>:<local>' | null
// nameFrom(seed, { world, parts: { starts, middles, ends }, universe? }) → a name in the world's own parts
// factsOf(record) → { met, again, known, shot?, grudge?, downed?, downedYou?, fled?, spoke?, last?, status?, marked? }
// createWorldCast({ world, storage?, universe?, now? }) → {
//   recall(id) → facts, record(id) → the record as the visit opened | null, gone(id) → boolean,
//   known(id) → met on an earlier visit or already in this one,
//   note(id, who, event) → void, mark(id, patch) → void, flush() → boolean }
//   who: { seed?, people?, role?, authored? } as ledger.notice takes it

import { hash64, fold } from '../space/hash64';
import { seeded } from '../seeded';
import { createLedger } from './ledger';
import { salient } from './story';

export const NAMELESS_CAP = 6;
// the home universe's word (expanse/gen/seed.js's UNIVERSE_SEED, and the ledger's default)
export const HOME = 'tilakverse';

const word = (w) => typeof w === 'string' && w.length > 0 && w.length <= 48;

export const worldId = (world, local) => (word(world) && word(local) ? `${world}:${local}` : null);

const pick = (rand, list) => list[Math.floor(rand() * list.length) % list.length];

export function nameFrom(seed, { world, parts, universe = HOME } = {}) {
  const rand = seeded(fold(hash64(String(universe), 'name', String(world), String(seed))));
  return pick(rand, parts.starts) + pick(rand, parts.middles) + pick(rand, parts.ends);
}

const STRANGER = Object.freeze({ met: 0, again: false, known: false });

export function factsOf(record) {
  if (!record) return { ...STRANGER };
  const t = record.tally ?? {};
  const s = salient(record);
  return {
    met: t.met ?? 0,
    again: (t.met ?? 0) > 0,
    known: true,
    shot: t.shot ?? 0,
    grudge: t.grudge ?? 0,
    downed: t.downed ?? 0,
    downedYou: t.downedYou ?? 0,
    fled: t.fled ?? 0,
    spoke: (record.events ?? []).filter((e) => e.type === 'spoke').length,
    ...(s ? { last: s.kind } : {}),
    status: record.status,
    marked: (record.marks ?? []).length,
  };
}

export function createWorldCast({ world, storage, universe = HOME, now = () => Date.now() } = {}) {
  const prefix = `${world}:`;
  const open = () => createLedger({ ...(storage !== undefined ? { storage } : {}), universe, now });
  const then = new Map(open().people().map((r) => [r.id, r]));
  const journal = [];
  const metThisVisit = new Set();

  return {
    record: (id) => (then.has(id) ? structuredClone(then.get(id)) : null),
    recall: (id) => factsOf(then.get(id)),
    gone: (id) => {
      const r = then.get(id);
      return Boolean(r && r.status === 'dead' && !r.authored);
    },

    known: (id) => then.has(id) || metThisVisit.has(id),

    note(id, who = {}, event) {
      if (!word(id) || !event || !word(event.type)) return;
      const t = Number.isFinite(event.t) ? event.t : now();
      // one meeting a visit, however often your paths cross in it
      if (!metThisVisit.has(id)) {
        metThisVisit.add(id);
        journal.push(['notice', id, who, { type: 'met', t }]);
      }
      if (event.type !== 'met') journal.push(['notice', id, who, { ...event, t }]);
      // an authored character is never dead for good: its own world's rules bring it back
      if (event.type === 'downed' && who.authored) journal.push(['update', id, { status: 'alive' }]);
    },
    mark(id, patch) {
      if (word(id) && patch && typeof patch === 'object') journal.push(['update', id, patch]);
    },

    flush() {
      if (!journal.length) return true;
      const ledger = open();
      for (const [op, id, a, b] of journal) {
        if (op === 'notice') ledger.notice(id, a, b);
        else ledger.update(id, a);
      }
      // this world's own share of nameless, the least recently touched going first
      const mine = ledger.people().filter((r) => r.id.startsWith(prefix) && !r.authored);
      for (const r of mine.slice(0, Math.max(0, mine.length - NAMELESS_CAP))) ledger.forget(r.id);
      const ok = ledger.flush();
      if (ok) journal.length = 0;
      return ok;
    },
  };
}
