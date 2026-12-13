// The Avengers’ compound on the living cast (lane F): the heroes on the lawn
// remember Spider-Man between visits. The compound keeps its own rules, games
// and saves (./rules/plan.js’s CAST, `tp-hq-*`); this is its adapter onto
// src/lib/npc/, which CompoundWorld.jsx hands a world cast (lib/npc/world.js).
// Pure.
//
// Who gets a record: the four on the lawn you walk up to (Thor by the crater,
// Natasha, the Hulk, the training bot: `avengers:<id>`), authored, when you
// talk to them. Nobody here is fought; the games’ foes are the games’.
//
// What moves to the matcher (lib/npc/lines.js): each hero’s `lines` and their
// `after` lines (said once their game is won), through `castRules`, a rule for
// each turn of each round, so the round goes as before. Beside them, once a
// visit a person: someone met before greets Spider-Man first, a beat of its
// own that leaves the round where it was.
//
//   WORLD, idOf(id), castRules(cast), GREETS, VOICED
//   talkLine(person, done, turn) → text         the round’s line (linesFor’s pool, by turn)
//   greetLine(person, facts, memory) → text | null
//   notesOf(id) → [[id, ledger event]]          a talk to one of them

import { createLines } from '../../../lib/npc/lines';
import { CAST, linesFor } from './rules/plan';

export const WORLD = 'avengers';
export const idOf = (id) => `${WORLD}:${id}`;

// a round each: the lines before the hero’s game is won, and after
export const castRules = (cast) =>
  cast.flatMap((c) => [
    ...c.lines.map((text, i) => ({ concept: 'talk', who: c.id, when: { after: false, turn: i }, say: [[c.id, text]] })),
    ...(c.after?.lines ?? []).map((text, i) => ({ concept: 'talk', who: c.id, when: { after: true, turn: i }, say: [[c.id, text]] })),
  ]);

const greet = (who, text, voice = who) => ({ concept: 'greet', who, when: { again: true }, say: [[who, text]], voice });

export const GREETS = Object.freeze([
  greet('thor', 'Spider-Man! You return. The hammer has not moved since you left. Nor have I.'),
  greet('natasha', 'You came back. Most people only see the compound once.', 'natasha'),
  greet('hulk', 'Spider-kid back. Hulk remember spider-kid.'),
  greet('bot', 'Welcome back, Spider-Man. Your last visit is on file.', null),
]);

// the new lines in their voices, for the desktop’s voices job (../voicelines.js); the bot has none
export const VOICED = Object.freeze(GREETS.filter((r) => r.voice).map((r) => ({ who: r.voice, text: r.say[0][1] })));

const LINES = createLines([...castRules(CAST), ...GREETS]);

export function talkLine(person, done, turn) {
  const after = Boolean(person.after && done.includes(person.after.place));
  const pool = linesFor(person, done);
  return LINES.ask({ concept: 'talk', who: person.id, after, turn: turn % pool.length })?.say[0][1] ?? pool[turn % pool.length];
}

// one greeting a person a visit
export function greetLine(person, facts, memory) {
  if (!facts?.known || memory?.greeted?.includes(person.id)) return null;
  const line = LINES.ask({ ...facts, concept: 'greet', who: person.id })?.say[0][1] ?? null;
  if (line && memory) memory.greeted = [...(memory.greeted ?? []), person.id];
  return line;
}

export const notesOf = (id) => (id ? [[idOf(id), { type: 'spoke' }]] : []);
