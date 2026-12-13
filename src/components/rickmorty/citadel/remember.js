// The Citadel of Ricks on the living cast (lane F): its people remember Rick
// C-137 between visits. The Citadel keeps its people (./layout.js on the
// concourse, ./mortytown.js below), its Cop Ricks (./story.js) and its saves;
// this is its adapter onto src/lib/npc/, which CitadelWorld.jsx hands a
// world cast (lib/npc/world.js). Pure.
//
// Who gets a record: everyone on both levels with lines of their own, when
// you talk to them (`citadel:<id>`); Evil Rick, who walks Mortytown's road,
// is the one C-137's Evil Citadel duels (`c137:evilrick`, the same person);
// and the Cop Ricks of the red alert (`citadel:cop<n>`) when they see or grab
// you. All authored. The crowd and the Mortys on their loops are not.
//
// What moves to the matcher (lib/npc/lines.js): each person's `lines`,
// through `residentRules`, a rule for each turn of their round, so the round
// goes as before; and the cops' three shouts as one sees you (./shouts.js),
// through `copRules`, by the same pick (their id, three ways round). Beside
// them, rules with criteria, once a visit: someone met before greets you
// first, a beat of its own that leaves the round where it was (Evil Rick by
// how the duel in his citadel went); a cop who grabbed you before says so as
// he sees you again.
//
//   WORLD, idOf(id), copId(n), residentRules(people), copRules(shouts), GREETS, COP_CALLBACKS,
//   SAID: [{ person, text }] the new fixed lines and who says them (./voicelines.js voices them)
//   talkLine(person, turn) → text                         the person's line for this turn
//   greetLine(person, facts, memory) → text | null        first, to someone met before
//   copLine(n, facts, memory) → { who, say }              what a cop shouts as he sees you
//   notesOf(event) → [[id, ledger event]]   event: { type: 'talk', id } | { type: 'seen' | 'caught', cop }

import { createLines } from '../../../lib/npc/lines';
import { CAST as CONCOURSE } from './layout';
import { CAST as TOWN, WALKS } from './mortytown';
import { SHOUTS } from './shouts';

export const WORLD = 'citadel';
// Evil Rick is C-137's, met in his own citadel through the portal (../world/remember.js)
export const idOf = (id) => (id === 'evilrick' ? 'c137:evilrick' : `${WORLD}:${id}`);
export const copId = (n) => `${WORLD}:cop${n}`;

const PEOPLE = [...CONCOURSE, ...TOWN, ...WALKS].filter((p) => p.lines?.length);

// (a round is keyed by where its person stands: Cop Morty keeps a post on each level, with lines for each)
const roundOf = (p) => `${p.id}@${p.x},${p.z}`;
export const residentRules = (people) => people.flatMap((p) => p.lines.map((text, i) => ({ concept: 'talk', who: roundOf(p), when: { turn: i }, say: [[p.id, text]] })));
const COPS_SAY = ['copSeen', 'copFreeze', 'copGot'];
export const copRules = (shouts) => COPS_SAY.map((key, i) => ({ concept: 'seen', who: 'cop', when: { pick: i }, say: [[shouts[key].who, shouts[key].say]] }));

const SOME = [1, 999];
const greet = (who, when, text) => ({ concept: 'greet', ...(who ? { who } : {}), when: { again: true, ...when }, say: [[who ?? '', text]], once: true });

export const GREETS = Object.freeze([
  // anyone met before, as a Citadel resident takes a Rick who keeps coming back
  greet(null, {}, 'You again. Most Ricks come through once and never look back.'),
  greet('bigmorty', {}, 'Back on my street, Rick? I remember you. That’s not a compliment.'),
  greet('slickmorty', {}, 'Rick. Still can’t get you out of here. Still can get you anything else.'),
  greet('copmorty', {}, 'You again. Find any Locos since last time, or just looking?'),
  greet('evilrick', {}, '(He slows as he passes. He remembers you. He keeps walking.)'),
  greet('evilrick', { downed: SOME }, '(He slows as he passes. There is a new scar behind his ear, where the receiver was. He keeps walking, faster.)'),
  greet('evilrick', { downedYou: SOME }, '(He smiles, very slightly, and keeps walking.)'),
]);

export const COP_CALLBACKS = Object.freeze([
  { concept: 'seen', who: 'cop', when: { again: true, downedYou: SOME }, say: [['cop', '“C-137 again! I had your collar last time!” Run, and get out of his sight!']], once: true },
]);

const LINES = createLines([...residentRules(PEOPLE), ...copRules(SHOUTS), ...GREETS, ...COP_CALLBACKS]);
const ask = (query, memory) => LINES.ask(query, { memory });

export function talkLine(person, turn) {
  const n = person.lines.length;
  // (someone a test makes up on the spot has no rules here: its own lines, in turn)
  return ask({ concept: 'talk', who: roundOf(person), turn: turn % n }, null)?.say[0][1] ?? person.lines[turn % n];
}

// one greeting a person a visit, whichever of the rules says it
export function greetLine(person, facts, memory) {
  if (!facts?.known || memory?.greeted?.includes(person.id)) return null;
  const line = ask({ ...facts, concept: 'greet', who: person.id }, memory)?.say[0][1] ?? null;
  if (line && memory) memory.greeted = [...(memory.greeted ?? []), person.id];
  return line;
}

export function copLine(n, facts, memory) {
  const hit = ask({ ...facts, concept: 'seen', who: 'cop', pick: n % 3 }, memory);
  return hit ? { who: hit.say[0][0], say: hit.say[0][1] } : SHOUTS[COPS_SAY[n % 3]];
}

// the fixed new lines and who may say each (a greeting for anyone, by everyone with no greeting of
// their own), for ./voicelines.js to put in their voices
const OWN = new Set(GREETS.filter((r) => r.who).map((r) => r.who));
export const SAID = Object.freeze([
  ...GREETS.flatMap((r) => (r.who ? PEOPLE.filter((p) => p.id === r.who) : PEOPLE.filter((p) => !OWN.has(p.id))).map((person) => ({ person, text: r.say[0][1] }))),
  ...COP_CALLBACKS.map((r) => ({ person: { kind: 'cop' }, text: r.say[0][1] })),
]);

export function notesOf(e) {
  if (e.type === 'talk' && e.id) return [[idOf(e.id), { type: 'spoke' }]];
  if (e.type === 'seen' && e.cop != null) return [[copId(e.cop), { type: 'met' }]];
  if (e.type === 'caught' && e.cop != null) return [[copId(e.cop), { type: 'downedYou' }]];
  return [];
}
