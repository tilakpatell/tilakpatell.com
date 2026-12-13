// His trail: what joins the world's places up. Nine stops, one in each
// place, in the order of a visit (the gate, the museum, the terraces under
// its rim, the party, his house, the Tiffin House on the court, and the
// wall over the island where his photos are, last). Each says what the place
// has to do with him and points at the next; a stop is stamped as you get
// there, and the world says so (stampNews). Every stop stamped is the
// `trail` achievement (./achievements.js), toasted as it comes.
//
// The stamps are kept with the achievements (EARNED, `trail:<id>`), so the
// save keeps its key and a stamp is never lost.
//
// TRAIL: [{ id, place, line, to, by }] — `to` is ./ways.js's wayTo target,
//   `by` the world's events that stamp it (what ./achievements.js's earn
//   hears: a place's name, an exhibit's index as 'exhibit', 'at:<place>' for a
//   place at the party)
// lineOf(stop) → its words: the sealed `trail.<id>` (./names.js) if the owner
//   set one, else the neutral line here
// stampsFor(what) → the stamp ids that event gives (none, one or more)
// progress(have) → { got, of, next, done, stamped }: next is the first stop not
//   stamped, stamped the ids of those that are
// stampNews(have, next) → the line the world says for a stamp just given, or null

import { nameOf } from './names';

export const TRAIL = [
  { id: 'gate', place: 'The gateway', line: 'Where his story starts: a temple gate at dusk, lit for his day, his fans’ cutouts either side.', to: 'island', by: ['universe'] },
  { id: 'museum', place: 'The museum', line: 'His life, a case at a time: every exhibit a thing of his, with its story on the plaque.', to: 0, by: ['exhibit'] },
  { id: 'talkies', place: 'The picture hall', line: 'First day, first show: the films of his museum, up on a picture hall’s screen.', to: 'talkies', by: ['talkies'] },
  { id: 'net', place: 'The net centre', line: '₹20 an hour: one computer, and every Telugu film worth the hour.', to: 'net', by: ['net'] },
  { id: 'towels', place: 'The towel area', line: 'A hero’s towel for the shoulder, the kind that is never dropped.', to: 'towels', by: ['towels'] },
  { id: 'party', place: 'The party at Granby Ct', line: 'His birthday, as big as he’d want it: the carpet, the throne, the whole street come out.', to: 'party', by: ['granby'] },
  { id: 'house', place: 'His house', line: 'The house the party is round: his photos up the stairs and round the rooms.', to: 'party:house', by: ['at:house'] },
  { id: 'tiffin', place: 'The Tiffin House', line: 'The tiffin centre across the court: sit down and eat, or work a day in its kitchen.', to: 'tiffin', by: ['tiffin', 'cook'] },
  { id: 'wall', place: 'Why you’re here', line: 'The end of the trail: the wall over the island, his photos round a whole heart.', to: 'friends', by: ['friends'] },
];

const STAMP = 'trail:';
export const stampId = (id) => `${STAMP}${id}`;
export const isStamp = (id) => typeof id === 'string' && id.startsWith(STAMP);

export const lineOf = (stop) => nameOf(`trail.${stop.id}`, stop.line);

export function stampsFor(what) {
  const ev = typeof what === 'number' ? (what >= 0 ? 'exhibit' : null) : what;
  if (!ev) return [];
  return TRAIL.filter((s) => s.by.includes(ev)).map((s) => stampId(s.id));
}

export function progress(have = []) {
  const got = new Set(have.filter(isStamp));
  const stamped = TRAIL.filter((s) => got.has(stampId(s.id)));
  const next = TRAIL.find((s) => !got.has(stampId(s.id))) ?? null;
  return { got: stamped.length, of: TRAIL.length, next, done: !next, stamped: stamped.map((t) => t.id) };
}

export function stampNews(have, next) {
  const was = new Set(have);
  const fresh = TRAIL.find((s) => next.includes(stampId(s.id)) && !was.has(stampId(s.id)));
  if (!fresh) return null;
  const p = progress(next);
  if (p.done) return `His trail, every stop · ${fresh.place}`;
  return `His trail ${p.got}/${p.of} · ${fresh.place}. Next: ${p.next.place}`;
}
