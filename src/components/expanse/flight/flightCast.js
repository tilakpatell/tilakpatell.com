// The planet flight's predators, patrols and hostiles on the living cast
// (docs/superpowers/specs/2026-12-13-the-living-cast-design.md; lane E): the
// adapter the flight takes the cast through. The brains stay brains.js's;
// this says who each one is, what a meeting writes and what is said when it
// meets you again. Pure, so it's tested in Node.
//
// Who: a life actor's roster id is the same on every visit (lib/land/
// flight/roster.js), so its person is the cast's persona from the planet and
// that id, in the universe it was flown from: the home one, or a pocket's
// word (`?seed=` in the flight's hash, as /universe takes it), which gives a
// pocket its own people and its own ledger. A planet's patrols and hostiles
// are its people (one of src/lib/npc/peoples.js's, by the planet's seed);
// its predators are hunters (the Rime raiders, the four-legged people).
// A herd, a flock, a settler, a wanderer and a ship are as they were.
//
// Memory is the ledger's, promoted on notice: its hit on your ship, a word
// with you, a challenge that sends it off, a close pass on foot or low in
// the ship, and your flying off from a fight. A meeting writes only to the
// one in it (the decision: the cast changes only who was there).
//
//   flightMatters(actor), peopleOfPlanet(spec, universe?), universeOfHash(hash)
//   flightCastOf(actor, spec, { ledger, universe }) → { id, role, persona, who, record }
//   noticeOf(what) → the ledger's event for a meeting ('hit', 'greet', 'talk',
//     'challenge', 'near', 'leave'), or null
//   labelOf(cast) → its name, and its epithet once earned
//   FLIGHT_RULES, flightLines(), againSaid(lines, cast, opts) → [speaker | null, text] | null

import { hash64, fold } from '../../../lib/space/hash64';
import { personaOf } from '../../../lib/npc/persona';
import { PEOPLES } from '../../../lib/npc/peoples';
import { epithetOf, salient } from '../../../lib/npc/story';
import { createLines, fill } from '../../../lib/npc/lines';
import { pocketOf } from '../pocket';

const ROLES = Object.freeze({ predator: 'harasser', patrol: 'caller', hostile: 'harasser' });
export const flightMatters = (a) => Boolean(a) && !a.air && Object.hasOwn(ROLES, a.role);

// (and in a pocket universe, by its word too: a pocket's planet may be home to another people)
export const peopleOfPlanet = (spec, universe = 'tilakverse') => PEOPLES[(fold(hash64('people', universe === 'tilakverse' ? '' : String(universe), String(spec?.id ?? ''), String(spec?.seed ?? 0))) >>> 0) % PEOPLES.length].id;

// the flight's hash is `#/fly/<id>?…`; a pocket's word is its `seed`
export function universeOfHash(hash = '') {
  const q = String(hash).indexOf('?');
  const p = pocketOf(q >= 0 ? String(hash).slice(q) : '');
  return p.pocket ? p.word : 'tilakverse';
}

export function flightCastOf(actor, spec, { ledger = null, universe = ledger?.universe ?? 'tilakverse' } = {}) {
  const people = actor.role === 'predator' ? 'rime' : peopleOfPlanet(spec, universe);
  const seed = `flight:${spec?.id ?? ''}:${actor.id}`;
  const persona = personaOf(seed, { people, role: ROLES[actor.role] ?? 'fodder', universe });
  let record = ledger?.get(persona.id) ?? null;
  // (an epithet once earned is the record's for good)
  const ep = record && record.epithet == null ? epithetOf(record) : null;
  if (ep) record = ledger.update(persona.id, { epithet: ep });
  return { id: persona.id, role: actor.role, persona, who: { seed, people: persona.people, role: persona.role }, record };
}

const NOTICES = Object.freeze({ hit: 'hitYou', greet: 'spoke', talk: 'spoke', challenge: 'fled', near: 'met', leave: 'youFled' });
export const noticeOf = (what) => NOTICES[what] ?? null;

export function labelOf(c) {
  const ep = c?.record ? epithetOf(c.record) : null;
  return ep ? `${c.persona.name} ${ep}` : c?.persona?.name ?? '';
}

// The flight's rules: `again` when one that remembers you meets you. Facts:
// as (a person, a beast, a hostile: the matcher's `who` is the speaker), last (story.js's salient kind), met. A
// beast's line is told of it ({name} filled), a person's and a hostile's said.
const R = (when, ...texts) => texts.map((text) => ({ concept: 'again', when, say: [['', text]] }));
export const FLIGHT_RULES = Object.freeze([
  ...R({ as: 'person' }, 'You came back. Most don’t.', 'I remember you from the last pass.'),
  ...R({ as: 'person', last: 'fled' }, 'You pushed me off once. Not twice.'),
  ...R({ as: 'person', last: 'youFled' }, 'You left in a hurry last time.'),
  ...R({ as: 'person', met: [3, 99] }, 'You again. We should stop meeting like this.'),
  ...R({ as: 'beast' }, '{name} lifts its head. It knows you.', '{name} stops and watches. It has seen you before.'),
  ...R({ as: 'beast', last: 'youFled' }, '{name} remembers you running. It follows.'),
  ...R({ as: 'hostile' }, 'That ship again. Bring it down.', 'Same hull as last time. Open up.'),
  ...R({ as: 'hostile', last: 'youFled' }, 'It ran from us once. Not this time.'),
  ...R({ as: 'hostile', last: 'maimed' }, 'You marked me. I marked your hull.'),
]);
export const flightLines = () => createLines(FLIGHT_RULES);

const whoOf = (role) => (role === 'predator' ? 'beast' : role === 'hostile' ? 'hostile' : 'person');
export function againSaid(lines, c, opts = {}) {
  if (!c?.record) return null;
  const s = salient(c.record);
  const hit = lines.ask({ concept: 'again', as: whoOf(c.role), met: c.record.tally?.met ?? 0, ...(s ? { last: s.kind } : {}) }, opts);
  if (!hit) return null;
  const name = labelOf(c);
  return whoOf(c.role) === 'beast' ? [null, fill(hit.say[0][1], { name })] : [name, hit.say[0][1]];
}
