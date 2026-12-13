// Cybertron on the living cast (lane F): its bots and its bosses remember
// you between visits. The world keeps its rules, missions and saves
// (`tp-cybertron-world`, `tp-cybertron-step`); this is its adapter onto
// src/lib/npc/, which GameWorld.jsx hands a world cast (lib/npc/world.js) and
// the sim reads through `sim.cast`. Pure.
//
// Who gets a record: everyone you talk to in the four places (Ratchet,
// Grimlock, Starscream and the rest, `cybertron:<id>`), and the bosses
// (Megatron, Shockwave, Zeta Prime: `cybertron:megatron` and so on; Shockwave
// and Zeta Prime are one person whether met as a boss or across a talk).
// All authored: a boss thrown down is back for the next visit. The Vehicons
// and Insecticons are the crowd.
//
// What moves to the matcher (lib/npc/lines.js): every person's `lines`
// (areas/), through `peopleRules`, each a rule for its turn in the person's
// round, so the round goes as before. Beside them, rules with criteria, once a
// visit: someone met on an earlier visit greets you first, a beat of its own
// that leaves the round where it was, in the side's own words (Optimus to the
// Autobots, Lord Megatron in Kaon); and a boss you have met before says how
// the last fight went as it arrives.
//
//   WORLD, idOf(personOrKind), BOSSES, GREETS, ARRIVALS, VOICED
//   peopleRules(people)                                  each person's lines as rules by turn
//   talkLine(person, turn, facts?, memory?) → text        the person's line for this turn of their round
//   greetLine(person, area, facts, memory) → text | null  first, to someone met before
//   bossLine(kind, facts, memory) → text | null           as a boss met before arrives
//   newVisit() → the visit's own state      notesOf(visit, event, kindOf) → [[id, ledger event]]
//     kindOf(enemyId) → the boss kind of an enemy, or null

import { createLines } from '../../../lib/npc/lines';
import { AREAS } from './areas';

export const WORLD = 'cybertron';
export const BOSSES = Object.freeze(['megatron', 'shockwave', 'zeta']);
export const idOf = (who) => `${WORLD}:${typeof who === 'string' ? who : who.id}`;

// whose side the people of a place are on, and so whom they take you for
const SIDE = { kaon: 'decepticon' };
const sideOf = (area) => SIDE[area] ?? 'autobot';

export const peopleRules = (people) => people.flatMap((p) => (p.lines ?? []).map((text, i) => ({ concept: 'talk', who: p.id, when: { turn: i }, say: [[p.id, text]] })));

const SOME = [1, 999];
const greet = (who, side, text, voice = who) => ({ concept: 'greet', ...(who ? { who } : {}), when: { again: true, side }, say: [[who ?? '', text]], once: true, voice });
const arrive = (who, when, text) => ({ concept: 'arrive', who, when, say: [[who, text]], once: true, voice: who });

export const GREETS = Object.freeze([
  greet(null, 'autobot', 'Good to have you back, Optimus.', null),
  greet(null, 'decepticon', 'Lord Megatron returns. Kaon remembers.', null),
  greet('grimlock', 'autobot', 'Me Grimlock remember you, Optimus. Last time, good smashing.'),
  greet('starscream', 'decepticon', 'Back already, Lord Megatron? I kept your throne warm. Barely.'),
  // (Bumblebee speaks in beeps, here and at the base)
  greet('bee', 'autobot', '(Happy whirs: he remembers you, and the drive.)'),
  greet('bumblebee', 'autobot', '(Happy whirs: he remembers you, and the drive.)'),
]);

export const ARRIVALS = Object.freeze([
  arrive('megatron', { downed: SOME }, 'Prime. You threw me down last time. I have not forgotten the ground.'),
  arrive('megatron', { downedYou: SOME }, 'Still standing, Prime? Last time you did not get up so quickly.'),
  arrive('shockwave', { downed: SOME }, 'You defeated me once. I have corrected the error.'),
  arrive('shockwave', { downedYou: SOME }, 'Our last encounter ended as I calculated. This one will too.'),
  arrive('zeta', { downed: SOME }, 'You broke my line once, Megatron. Not again.'),
  arrive('zeta', { downedYou: SOME }, 'You fell before me once, Megatron. Kneel again.'),
]);

// the people with lines anywhere, and who of them may say a greeting for anyone of their side
const PEOPLE = Object.values(AREAS).flatMap((a) => (a.people ?? []).map((p) => ({ ...p, side: sideOf(a.id) })));
const OWN = new Set(GREETS.filter((r) => r.who).map((r) => r.who));

// the fixed new lines in their speakers' voices, for the desktop's voices job (./voicelines.js):
// a greeting for a side in the voice of each of that side who has no greeting of their own
export const VOICED = Object.freeze([
  ...GREETS.flatMap((r) => (r.who ? [{ who: r.who, text: r.say[0][1] }] : PEOPLE.filter((p) => p.side === r.when.side && !OWN.has(p.id)).map((p) => ({ who: p.id, text: r.say[0][1] })))),
  ...ARRIVALS.map((r) => ({ who: r.who, text: r.say[0][1] })),
]);

const LINES = createLines([...peopleRules(PEOPLE), ...GREETS, ...ARRIVALS]);
const say = (query, memory) => LINES.ask(query, { memory })?.say[0][1] ?? null;

export function talkLine(person, turn, facts = {}, memory = null) {
  const n = person.lines?.length ?? 0;
  if (!n) return null;
  // (a person a test or a place makes up on the spot has no rules here: its own lines, in turn)
  return say({ ...facts, concept: 'talk', who: person.id, turn: turn % n }, memory) ?? person.lines[turn % n];
}

// one greeting a person a visit, whichever rule says it (a side's greeting is shared by everyone on
// that side: its `once` alone would greet only the first of them met)
export function greetLine(person, area, facts, memory) {
  if (!facts?.known || memory?.greeted?.includes(person.id)) return null;
  const line = LINES.ask({ ...facts, concept: 'greet', who: person.id, side: sideOf(area) })?.say[0][1] ?? null;
  if (line && memory) memory.greeted = [...(memory.greeted ?? []), person.id];
  return line;
}

export const bossLine = (kind, facts, memory) => say({ ...facts, concept: 'arrive', who: kind }, memory);

export const newVisit = () => ({ hitBy: new Set() });

export function notesOf(v, e, kindOf) {
  if (e.type === 'talk' && e.id) return [[idOf(e.id), { type: 'spoke' }]];
  if (e.type === 'boss' && BOSSES.includes(e.kind)) return [[idOf(e.kind), { type: 'met' }]];
  if (e.type === 'hitMe' && e.by) v.hitBy.add(e.by);
  if (e.type === 'kill' && e.boss && BOSSES.includes(e.kind)) return [[idOf(e.kind), { type: 'downed', data: { clean: !v.hitBy.has(e.id) } }]];
  if (e.type === 'dead' && e.by) {
    const kind = kindOf(e.by);
    if (kind && BOSSES.includes(kind)) return [[idOf(kind), { type: 'downedYou' }]];
  }
  return [];
}
