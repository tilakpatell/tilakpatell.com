// Dimension C-137 on the living cast (lane F): the portal dial's places
// remember Morty between visits. The world keeps its brains (./npc.js), its
// places (./dimensions/) and its saves; this is its adapter onto src/lib/npc/,
// which RmWorld.jsx hands a world cast (lib/npc/world.js). Pure.
//
// Who gets a record: the two who duel you, Evil Rick and Hemorrhage
// (`c137:evilrick`, `c137:hemorrhage`), and every place's hunters, the ones
// who chase and catch Morty (`c137:<place>:<their id>`), when they spot him,
// catch him or are beaten by him. All are the places' own, authored, so the
// one you beat is back at their post next visit. The crowds who only stand
// and talk are not.
//
// What moves to the matcher (lib/npc/lines.js): each place's own `caught` and
// `spotted` lines (./dimensions/'s rows), through `placeRules`, the same to a
// stranger; a hunter's line of its own (its `line`, its `spotted`) still
// stands before the place's. Beside them, rules with criteria, once a visit:
// a hunter who caught Morty before says so as it spots him and catches him
// again; the duellists' barks remember how the last duel went.
//
//   WORLD, DUELLISTS, idOf(area, who), PLACE_RULES, CALLBACKS, VOICED
//   placeRules(destinations)                             the places' caught and spotted lines, no criteria
//   caughtLine(e, facts, memory) → text                   what is said as Morty is caught
//   spottedLine(e, facts, memory) → text                  as he is spotted
//   barkLine(e, facts, memory) → text | null              a duellist's bark remembering the last duel, or none
//   newVisit() → the visit's own state     notesOf(visit, name, e) → [[id, ledger event]]
//     name: RmWorld's npc event ('spotted', 'caught', 'duel', 'strike', 'won')

import { createLines } from '../../../lib/npc/lines';
import { DESTINATIONS } from './dimensions/destinations';

export const WORLD = 'c137';
export const DUELLISTS = Object.freeze(['evilrick', 'hemorrhage']);
export const idOf = (area, who) => (DUELLISTS.includes(who) ? `${WORLD}:${who}` : `${WORLD}:${area}:${who}`);

export const placeRules = (destinations) =>
  destinations.flatMap((d) => [
    ...(d.caught ? [{ concept: 'caught', who: d.id, say: [['', d.caught]] }] : []),
    ...(d.spotted ? [{ concept: 'spotted', who: d.id, say: [['', d.spotted]] }] : []),
  ]);
export const PLACE_RULES = placeRules(DESTINATIONS);

const SOME = [1, 999];
const any = (concept, when, text) => ({ concept, when, say: [['', text]], once: true });
const duellist = (who, when, text) => ({ concept: 'bark', who, when, say: [[who, text]], once: true });

export const CALLBACKS = Object.freeze([
  any('spotted', { downedYou: SOME }, 'The one who caught you last time knows your walk. They’ve seen you. Move.'),
  any('caught', { downedYou: SOME }, 'Caught again, by the same one as last time, and this time they don’t even look surprised. You come round by the way in.'),
  duellist('evilrick', { downed: SOME }, 'Back again, Morty? You got lucky with the receiver last time. I’ve had it looked at.'),
  duellist('evilrick', { downedYou: SOME }, 'Another Morty. Oh, wait. Same Morty. I remember the jaw.'),
  duellist('hemorrhage', { downed: SOME }, 'The one who put me on one knee. The ring remembers. So do I.'),
  duellist('hemorrhage', { downedYou: SOME }, 'Back for the sand again? Last time it was your face in it.'),
]);

// the duellists' new lines in their voices, for the desktop's voices job (./voicelines.js);
// the caught and spotted lines are what Morty sees, and are read
const VOICE = { evilrick: 'rick', hemorrhage: 'hemorrhage' };
export const VOICED = Object.freeze(CALLBACKS.filter((r) => r.concept === 'bark').map((r) => ({ who: VOICE[r.who], text: r.say[0][1] })));

// (two matchers: a callback is asked first, so a place's line never ties with one)
const BACK = createLines(CALLBACKS);
const PLACES = createLines(PLACE_RULES);
const back = (query, memory) => BACK.ask(query, { memory })?.say[0][1] ?? null;
const place = (concept, area) => PLACES.ask({ concept, who: area })?.say[0][1] ?? null;

// a callback first; then the hunter's own line, as the brains sent it; then the place's
export const caughtLine = (e, facts, memory) => back({ ...facts, concept: 'caught' }, memory) ?? e.text ?? place('caught', e.area);
export const spottedLine = (e, facts, memory) => back({ ...facts, concept: 'spotted' }, memory) ?? e.text ?? place('spotted', e.area);
export const barkLine = (e, facts, memory) => (DUELLISTS.includes(e.who) && facts?.known ? back({ ...facts, concept: 'bark', who: e.who }, memory) : null);

export const newVisit = () => ({ met: new Set(), duel: null });

export function notesOf(v, name, e) {
  if (!e?.area || !e.who) return [];
  const id = idOf(e.area, e.who);
  if (name === 'spotted') return [[id, { type: 'met' }]];
  if (name === 'caught') return [[id, { type: 'downedYou' }]];
  if (name === 'duel') {
    v.duel = { id, mortyHp: e.mortyHp, mortyMax: e.mortyMax };
    return [[id, { type: 'met' }]];
  }
  if (name === 'strike') {
    if (v.duel?.id === id) v.duel.mortyHp = e.mortyHp;
    return e.beaten ? [[id, { type: 'downedYou' }]] : [];
  }
  if (name === 'won') {
    // beaten without landing a blow on Morty is the duel's humiliation (story.js)
    const clean = v.duel?.id === id ? v.duel.mortyHp >= v.duel.mortyMax : false;
    v.duel = null;
    return [[id, { type: 'downed', data: { clean } }]];
  }
  return [];
}
