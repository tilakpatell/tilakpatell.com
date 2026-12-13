// What matters most of what happened: pure functions over one ledger record,
// read by the lines, the encounter and the look alike, so all three agree on
// what a meeting is about. One scorer (`salient`), one table of kinds.
//
// KINDS, most to least salient: maimed (it was badly hurt or shot down and
//   lived), downedYou, humiliated (you downed it without it touching you),
//   fled (it got away from you), youFled, met (anything else between you)
// kindOf(event) → the kind an event counts as, or null for one of the world's
//   own (offline.js's duels and raids, which no meeting opens on)
// weightOf(event) → its salience, 0 for the world's own: the ledger drops the
//   least weighty first when a record is full
// salient(record) → { kind, event } | null: the most salient event, the latest of equals
// epithetOf(record) → 'the Riveted' | null: earned from the salient event in
//   the person's people's own words, the same for the same record; once set
//   on the record (record.epithet), that one for good
// counterOf(record, persona) → a trait it brings next time because of how it
//   lost, or null; never one it has, never touching its weakness
// markOf(event) → the look's mark for it, or null
// mayReturn(record, rand) → { back, mark }: whether one shot down comes back
//   (once, likelier the more you have met), marked by how it went down

import { hash64, fold } from '../space/hash64';
import { peopleOf } from './peoples';

export const KINDS = Object.freeze(['maimed', 'downedYou', 'humiliated', 'fled', 'youFled', 'met']);
const RANK = Object.freeze({ maimed: 6, downedYou: 5, humiliated: 4, fled: 3, youFled: 2, met: 1 });
// meetings with you; the rest (the world's) are no kind
const MEETINGS = Object.freeze({ maimed: 'maimed', downedYou: 'downedYou', fled: 'fled', youFled: 'youFled', met: 'met', shot: 'met', hitYou: 'met', spoke: 'met', helped: 'met', drawn: 'met' });

export function kindOf(event) {
  if (!event || typeof event.type !== 'string') return null;
  // shot down and back: that is the worst that has happened to it
  if (event.type === 'downed') return event.data?.clean ? 'humiliated' : 'maimed';
  return MEETINGS[event.type] ?? null;
}

export const weightOf = (event) => RANK[kindOf(event)] ?? 0;

export function salient(record) {
  let best = null;
  let bestW = 0;
  for (const e of record?.events ?? []) {
    const w = weightOf(e);
    if (w > 0 && (w > bestW || (w === bestW && e.t >= best.t))) { best = e; bestW = w; }
  }
  return best ? { kind: kindOf(best), event: best } : null;
}

const pickBy = (key, list) => list[(fold(hash64(...key)) >>> 0) % list.length];

export function epithetOf(record) {
  if (typeof record?.epithet === 'string') return record.epithet;
  const s = salient(record);
  const words = peopleOf(record?.people)?.words?.[s?.kind];
  // merely meeting you earns nothing
  if (!s || s.kind === 'met' || !words?.length) return null;
  const word = pickBy([record.id, s.kind, s.event.t], words);
  return `the ${word}`;
}

// how it lost → what it brings: traits the brains already fly
// (hunterRules.js's TRAITS): sat on its tail, it keeps you at range; outrun,
// it brings the missiles that catch you; picked off from range, it comes in
// flickering; beaten close, it hangs back and snipes; rammed, it brings bombs
export const COUNTERS = Object.freeze({ tail: 'holdoff', outrun: 'missile', range: 'flicker', close: 'sniper', ram: 'bomber' });
const LOSSES = new Set(['downed', 'fled', 'maimed']);

export function counterOf(record, persona = null) {
  const lost = [...(record?.events ?? [])].reverse().find((e) => LOSSES.has(e.type) && e.data?.how);
  const trait = lost ? COUNTERS[lost.data.how] : null;
  if (!trait) return null;
  if (persona?.strengths?.includes(trait)) return null;
  return trait;
}

const MARKS = Object.freeze({ blast: 'burn', missile: 'burn', ram: 'plate', ion: 'scorch', bolt: 'scar', blade: 'scar', crash: 'patch' });
export function markOf(event) {
  if (!event) return null;
  const by = MARKS[event.data?.by];
  if (by) return by;
  return event.type === 'downed' || event.type === 'maimed' ? 'scar' : null;
}

export function mayReturn(record, rand = Math.random) {
  if (!record || record.status !== 'dead' || record.authored) return { back: false, mark: null };
  // once: one who cheated death never does again
  if (record.marks?.includes('returned')) return { back: false, mark: null };
  const met = record.tally?.met ?? 0;
  const chance = Math.min(0.6, 0.1 + 0.1 * met);
  if (rand() >= chance) return { back: false, mark: null };
  const down = [...(record.events ?? [])].reverse().find((e) => e.type === 'downed');
  return { back: true, mark: markOf(down) ?? 'scar' };
}
