// Aboard the Death Star, on the living cast (lane F): who of the people
// aboard is remembered between visits, what of what happens is written down,
// and what a return visit says because of it. The station keeps its own
// brains, talks and save (rules/save.js); this is its adapter onto
// src/lib/npc/, which the module hands a world cast (lib/npc/world.js) and the
// game reads through `g.cast`. Pure.
//
// Who gets a record: the named (Tarkin, Motti, Tagge, Jerjerrod, the archive
// keeper, the Emperor, and Vader, who is the map's `vader` too), whatever
// happens between you; the garrison's people (troopers, officers, gunners,
// pilots, technicians, guards) when they down you, when you talk to them, or
// when you shoot down one you had met before. A stranger shot dead is the
// crowd, and the droids always are. A nameless one is named once met, in the
// station's own designations (`nameFor`), seeded by the universe so every
// pilot reads the same.
//
// What moves to the matcher (lib/npc/lines.js): the garrison's barks
// (brains.js's BARKS), through `barkRules`, unchanged and picked as before;
// beside them CALLBACKS, said once a visit and only when what they refer to
// happened, and GREETS, said before a talk's first line to someone met on an
// earlier visit. A talk's own tree (talks/) stays as it is.
//
// What a return visit shows: the trooper who downed you says so on sight and
// carries a designation; an officer you talked to remembers the questions;
// Tarkin and the rest remember your face, and being shot; and in free roam a
// nameless one you shot down for good is not at their post. The story keeps
// its people as it writes them.
//
//   WORLD, AUTHORED: { kind: id }, BARK_RULES, CALLBACKS, GREETS, VOICED: [{ who, text }]
//   castIdOf(g, person) → id | null       whoOf(g, person) → ledger.notice's `who`
//   barkFor(g, person, when, rand) → text  the garrison's line for `when`, a callback where one fits
//   greetFor(g, person, rand) → text | null  said before the talk, to someone met before
//   nameFor(g, person) → 'Stormtrooper TK-417' | 'Lieutenant Vasric' | null (a stranger, or a named one)
//   notesOf(g, event, { hitBy: Set, known(id) }) → [[id, who, event]]  what the ledger is told

import { createLines } from '../../../../lib/npc/lines';
import { nameFrom, worldId } from '../../../../lib/npc/world';
import { BARKS } from './brains';

export const WORLD = 'deathstar';

export const AUTHORED = Object.freeze({
  vader: 'vader',
  tarkin: `${WORLD}:tarkin`,
  motti: `${WORLD}:motti`,
  tagge: `${WORLD}:tagge`,
  jerjerrod: `${WORLD}:jerjerrod`,
  emperor: `${WORLD}:emperor`,
  librarian: `${WORLD}:librarian`,
});

// the garrison's people who may be remembered, the role their persona takes
const NAMELESS = Object.freeze({ stormtrooper: 'fodder', dstrooper: 'fodder', royalguard: 'heavy', officer: 'caller', gunner: 'watcher', technician: 'watcher', tiepilot: 'harasser' });

// the station's own designations: a number for the armoured, a surname for the rest
// (no number ends in 21, so no trooper is the one the film names)
const NUMBER = { middles: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], ends: ['04', '08', '13', '17', '30', '38', '42', '56', '63', '79', '85', '96'] };
const SURNAME = { starts: ['Vel', 'Dor', 'Kres', 'Mal', 'Tor', 'Hes', 'Brin', 'Ost', 'Rav', 'Sel'], middles: ['', 'a', 'e', 'o'], ends: ['ric', 'dane', 'ley', 'mark', 'ven', 'well', 'dt', 'sk'] };
const DESIGNATION = {
  stormtrooper: { parts: { starts: ['TK-'], ...NUMBER }, as: (n) => `Stormtrooper ${n}` },
  dstrooper: { parts: { starts: ['DS-'], ...NUMBER }, as: (n) => `Death Star trooper ${n}` },
  gunner: { parts: { starts: ['GN-'], ...NUMBER }, as: (n) => `Gunner ${n}` },
  tiepilot: { parts: { starts: ['DS-6'], ...NUMBER }, as: (n) => `TIE pilot ${n}` },
  royalguard: { parts: { starts: ['RG-'], ...NUMBER }, as: (n) => `Royal Guard ${n}` },
  officer: { parts: SURNAME, as: (n) => `Lieutenant ${n}` },
  technician: { parts: SURNAME, as: (n) => `Technician ${n}` },
};

// ── who ──

export function castIdOf(g, person) {
  if (!person) return null;
  if (AUTHORED[person.kind]) return AUTHORED[person.kind];
  if (!NAMELESS[person.kind] || !g.garrison?.has(person.id)) return null;
  return worldId(WORLD, `${g.station}:${g.side}:${person.id}`);
}

export function whoOf(g, person) {
  if (AUTHORED[person?.kind]) return { seed: AUTHORED[person.kind], authored: true };
  return { seed: person.id, role: NAMELESS[person.kind] ?? 'fodder' };
}

const recall = (g, person) => {
  const id = castIdOf(g, person);
  return id && g.cast ? g.cast.recall(id) : {};
};

export function nameFor(g, person) {
  const id = castIdOf(g, person);
  const d = DESIGNATION[person?.kind];
  if (!id || !d || !g.cast?.recall(id).known) return null;
  return d.as(nameFrom(id, { world: WORLD, parts: d.parts }));
}

// ── what they say ──

// brains.js's BARKS as rules with no criteria: every line as before, a tie
// broken by the same one draw the old pick made
export const barkRules = (barks) => Object.entries(barks).flatMap(([concept, lines]) => lines.map((text) => ({ concept, say: [['', text]] })));
export const BARK_RULES = barkRules(BARKS);

const line = (concept, when, text, extra = {}) => ({ concept, when, say: [['', text]], once: true, ...extra });
const SOME = [1, 999];

export const CALLBACKS = Object.freeze([
  line('seen', { downedYou: SOME }, 'You again. You went down easier last time.'),
  line('seen', { spoke: SOME }, 'That voice. You talked your way past me last time.'),
  line('seen', { last: 'maimed' }, 'Back for another go? I’ve been patched up since.'),
  line('lost', { downedYou: SOME }, 'Gone again. Last time he didn’t get this far.'),
  line('clear', { downedYou: SOME }, 'He’ll be back. He came back last time.'),
]);

export const GREETS = Object.freeze([
  line('greet', { again: true }, 'Back on this deck? I remember the walk, if not the face.'),
  line('greet', { again: true, spoke: SOME }, 'You again. Last time you asked a lot of questions for a trooper.'),
  line('greet', { again: true, downedYou: SOME }, 'Didn’t I put you on the deck last time? Must have been someone else.'),
  line('greet', { again: true }, 'We have met before. I don’t forget a face, and I have seen yours on this station more than once.', { who: 'tarkin', voice: 'tarkin' }),
  line('greet', { again: true, last: 'maimed' }, 'The last time you stood near me, I was shot. I have had the locks changed.', { who: 'tarkin', voice: 'tarkin' }),
  line('greet', { again: true }, 'You again. The conference hasn’t improved since.', { who: 'motti', voice: 'imperialofficer' }),
  line('greet', { again: true }, 'Back on my station. I hope you bring better news than last time.', { who: 'jerjerrod', voice: 'jerjerrod' }),
  line('greet', { again: true }, 'You again. Every file you read last time is where you left it. Mostly.', { who: 'librarian', voice: 'imperialofficer' }),
  line('greet', { again: true }, 'I remember you.', { who: 'vader', voice: 'vader' }),
]);

// the fixed new lines, for the desktop's voices job (../voicelines.js): a line
// anyone of the garrison may say, in both the garrison's voices (cast.js's)
export const GARRISON_VOICES = Object.freeze(['stormtrooper', 'imperialofficer']);
export const VOICED = Object.freeze([...CALLBACKS, ...GREETS].flatMap((r) => (r.voice ? [r.voice] : GARRISON_VOICES).map((who) => ({ who, text: r.say[0][1] }))));

const LINES = createLines([...BARK_RULES, ...CALLBACKS, ...GREETS]);

// a person's memory of what it has said this visit: a `once` line once
const memoryOf = (g, person) => {
  g.said ??= new Map();
  if (!g.said.has(person.id)) g.said.set(person.id, { facts: {}, said: {} });
  return g.said.get(person.id);
};

export function barkFor(g, person, when, rand) {
  const hit = LINES.ask({ ...recall(g, person), concept: when, who: person.kind }, { rand, memory: memoryOf(g, person), now: g.time ?? 0 });
  return hit ? hit.say[0][1] : null;
}

// one greeting a person a visit, whichever of the rules says it
export function greetFor(g, person, rand) {
  const facts = recall(g, person);
  const memory = memoryOf(g, person);
  if (!facts.known || memory.greeted) return null;
  const hit = LINES.ask({ ...facts, concept: 'greet', who: person.kind }, { rand, memory, now: g.time ?? 0 });
  if (hit) memory.greeted = true;
  return hit ? hit.say[0][1] : null;
}

// ── what the ledger is told ──

export function notesOf(g, e, state) {
  const one = (person, event) => {
    const id = castIdOf(g, person);
    return id ? [[id, whoOf(g, person), event]] : [];
  };
  if (e.type === 'hurt') {
    if (e.by) state.hitBy.add(e.by);
    return [];
  }
  if (e.type === 'down' && e.by) return one(g.crew.byId.get(e.by), { type: 'downedYou' });
  if (e.type === 'talked' && e.npc) return one(g.crew.byId.get(e.npc), { type: 'spoke', data: { talk: e.talk } });
  if (e.type === 'died') {
    const p = g.crew.byId.get(e.id);
    const id = castIdOf(g, p);
    if (!id || p.hurtBy !== 'you') return [];
    // a stranger shot dead is the crowd: only one you knew is remembered gone
    if (!AUTHORED[p.kind] && !state.known(id)) return [];
    return [[id, whoOf(g, p), { type: 'downed', data: { clean: !state.hitBy.has(p.id) } }]];
  }
  return [];
}
