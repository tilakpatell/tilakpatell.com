// Middle-earth’s towns on the living cast (lane F): the people you walk up to
// remember you between visits, from town to town. Each town keeps its layout,
// its story and its talks; this is their one adapter onto src/lib/npc/, which
// a town’s world asks through ./useTownCast.js. Pure.
//
// Who gets a record: everyone with walk-up lines of their own in the six
// towns that have them (Bree, Weathertop, Rivendell, Moria, Lórien, Amon
// Hen), by who they are, not where they stand: `middleearth:<person>`, the id
// without the scene it is for, so Sam at the Pony and Sam in the wood are one
// person, and Strider is Aragorn. A record when you walk up to them. All
// authored. Nobody here is fought on the cast: a town’s watchers (the Nazgûl,
// the troll, Shelob) are its story’s, and its conversations (./talk.js) stay
// as written.
//
// What moves to the matcher (lib/npc/lines.js): each walk-up’s `lines`,
// through `walkUpRules`, a rule for each turn of their round, the round as
// before. Beside them, once a visit a person: someone met before greets you
// first, in their own words where they have them.
//
//   WORLD, personOf(id), idOf(id), walkUpRules(cast), GREETS, voicedFrom(casts) → [{ who, text }]
//   townLines(cast) → { line(c, turn) → text, greet(c, facts, memory) → text | null }   c: a CAST row
//   notesOf(c) → [[id, ledger event]]

import { createLines } from '../../../lib/npc/lines';
import { personVoice } from './talk';

export const WORLD = 'middleearth';
// who someone is, whatever scene they stand in (Strider is Aragorn)
const SAME = { strider: 'aragorn' };
export const personOf = (id) => {
  const who = String(id).split('-')[0];
  return SAME[who] ?? who;
};
export const idOf = (id) => `${WORLD}:${personOf(id)}`;

export const walkUpRules = (cast) => cast.filter((c) => c.lines?.length).flatMap((c) => c.lines.map((text, i) => ({ concept: 'walkup', who: c.id, when: { turn: i }, say: [[c.id, text]] })));

const greet = (who, text) => ({ concept: 'greet', ...(who ? { who } : {}), when: { again: true }, say: [[who ?? '', text]] });

export const GREETS = Object.freeze([
  greet(null, 'You again. I remember your face from the road.'),
  greet('sam', 'There you are again! I was hoping we’d cross paths.'),
  greet('merry', 'Back again? Pippin owes me a pint for saying you wouldn’t be.'),
  greet('pippin', 'It’s you again! Then Merry owes me a pint.'),
  greet('aragorn', 'We have met before, on another road. I do not forget those I travel with.'),
  greet('gimli', 'You again! Good. A face I know is worth more than a stranger’s gold.'),
  greet('legolas', 'I remember you. Elves forget little, and you are not easily forgotten.'),
  greet('boromir', 'You again. Good. I would rather walk with someone I have met.'),
  greet('galadriel', 'You have come to me before. I remember every one who does.'),
  greet('ferny', 'You again. I’ve a long memory for faces, and a short temper.'),
  greet('carrot', '(He looks at you, then at his carrot, and nods as if you’d met before.)'),
]);

// the greetings in the voices of those who say them, for the desktop’s voices job (./voicelines.js):
// a person’s own, and the one for anyone in the voice of each walk-up who has none of their own
export function voicedFrom(casts) {
  const own = new Set(GREETS.filter((r) => r.who).map((r) => r.who));
  const people = [...new Set(casts.flatMap((cast) => cast.filter((c) => c.lines?.length).map((c) => personOf(c.id))))];
  return [
    ...GREETS.filter((r) => r.who).map((r) => ({ who: personVoice(r.who), text: r.say[0][1] })),
    ...people.filter((p) => !own.has(p)).map((p) => ({ who: personVoice(p), text: GREETS[0].say[0][1] })),
  ].filter((l) => l.who && l.text.includes('(') === false);
}

// one matcher a town: its walk-ups’ rounds, and the greetings
// (the town’s cast comes in from its world, so this file imports no town)
export function townLines(cast) {
  const lines = createLines([...walkUpRules(cast), ...GREETS]);
  return {
    // the round’s line for this turn
    line(c, turn) {
      const n = c.lines.length;
      return lines.ask({ concept: 'walkup', who: c.id, turn: turn % n })?.say[0][1] ?? c.lines[turn % n];
    },
    // first, to someone met before: one greeting a person a visit, whichever rule says it
    greet(c, facts, memory) {
      const who = personOf(c.id);
      if (!facts?.known || memory?.greeted?.includes(who)) return null;
      const line = lines.ask({ ...facts, concept: 'greet', who })?.say[0][1] ?? null;
      if (line && memory) memory.greeted = [...(memory.greeted ?? []), who];
      return line;
    },
  };
}

export const notesOf = (c) => (c?.id ? [[idOf(c.id), { type: 'spoke' }]] : []);
