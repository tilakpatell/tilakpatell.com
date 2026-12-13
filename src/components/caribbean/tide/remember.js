// Dead Man's Tide on the living cast (lane F): the sea's three great foes
// remember the Pearl between voyages. The game keeps its rules and saves
// (`tp-tide-best`, `tp-tide-prefs`); this is its adapter onto src/lib/npc/,
// which the screen (./DeadMansTide.jsx) hands a world cast (lib/npc/world.js).
// Pure.
//
// Who gets a record: the fort (`caribbean:fort`, its gunners as one), the
// Flying Dutchman (`caribbean:dutchman`) and the kraken (`caribbean:kraken`),
// each authored, so a boss sent down rises for the next voyage as the game
// has it. The navy's sloops and men-of-war are the crowd.
//
// What moves to the matcher (lib/npc/lines.js): Jack's line as a boss goes
// down (../lines.js's SUNK_BOSS) through `sunkRules`, the same to a stranger.
// Beside it, rules with criteria, once a voyage: Jack's line when one goes
// down again, and a callout as a boss you have met arrives (sent down before,
// or the one that sank you).
//
//   WORLD, FOES: { kind: id }, ARRIVALS, SUNK_CALLBACKS, VOICED
//   sunkRules(lines)                                   SUNK_BOSS as rules, no criteria
//   sunkLine(kind, facts, memory) → text | null        Jack's line for a boss gone down
//   arrivalLine(kind, facts, memory) → text | null      a callout as a boss you have met arrives
//   newVoyage() → the voyage's own state     notesOf(voyage, event) → [[id, ledger event]]

import { createLines } from '../../../lib/npc/lines';
import { SUNK_BOSS } from '../lines';

export const WORLD = 'caribbean';
export const FOES = Object.freeze({ fort: `${WORLD}:fort`, ghost: `${WORLD}:dutchman`, kraken: `${WORLD}:kraken` });
// the chapters a foe is met in, as rules.js's CHAPTERS number them
const CHAPTER_FOE = Object.freeze({ 2: 'fort', 3: 'ghost', 4: 'kraken' });

export const sunkRules = (lines) => Object.entries(lines).map(([kind, text]) => ({ concept: 'sunk', who: kind, say: [['jack', text]] }));

const SOME = [1, 999];
const rule = (concept, who, when, text, speaker = '') => ({ concept, who, when, say: [[speaker, text]], once: true });

export const ARRIVALS = Object.freeze([
  rule('arrive', 'fort', { downed: SOME }, 'The fort again. They have built the walls back up where you knocked them down.'),
  rule('arrive', 'fort', { downedYou: SOME }, 'The fort again, and its gunners remember putting the Pearl on the bottom.'),
  rule('arrive', 'ghost', { downed: SOME }, 'The Dutchman rises again. You sent her down once; her crew have not forgotten.'),
  rule('arrive', 'ghost', { downedYou: SOME }, 'The Dutchman again. Last time she took the Pearl down with her.'),
  rule('arrive', 'kraken', { downed: SOME }, 'The beast is back, scarred where your guns found it.'),
  rule('arrive', 'kraken', { downedYou: SOME }, 'The kraken again. It knows the taste of the Pearl now.'),
]);

export const SUNK_CALLBACKS = Object.freeze([
  rule('sunk', 'fort', { downed: SOME }, 'Silenced again. They never learn', 'jack'),
  rule('sunk', 'ghost', { downed: SOME }, 'Back to the locker with her, again', 'jack'),
  rule('sunk', 'kraken', { downed: SOME }, 'Twice dead. Somebody tell the beast', 'jack'),
]);

// Jack's new lines, for the desktop's voices job (../voicelines.js); the arrivals are read
export const VOICED = Object.freeze(SUNK_CALLBACKS.map((r) => ({ who: 'jack', text: r.say[0][1] })));

const LINES = createLines([...sunkRules(SUNK_BOSS), ...SUNK_CALLBACKS, ...ARRIVALS]);
const said = (concept, who, facts, memory) => LINES.ask({ ...facts, concept, who }, { memory })?.say[0][1] ?? null;

export const sunkLine = (kind, facts, memory) => said('sunk', kind, facts, memory);
export const arrivalLine = (kind, facts, memory) => said('arrive', kind, facts, memory);

export const newVoyage = () => ({ foe: null, hurt: false });

export function notesOf(v, e) {
  if (e.type === 'chapter') {
    v.foe = CHAPTER_FOE[e.i] ?? null;
    v.hurt = false;
    return v.foe ? [[FOES[v.foe], { type: 'met' }]] : [];
  }
  if (!v.foe) return [];
  if (e.type === 'hurt') v.hurt = true;
  else if (e.type === 'sunk' && e.kind === v.foe) {
    const foe = v.foe;
    v.foe = null;
    // sent down without a scratch on the Pearl is the fight's humiliation (story.js)
    return [[FOES[foe], { type: 'downed', data: { clean: !v.hurt } }]];
  } else if (e.type === 'sunk' && e.kind === 'pearl') {
    const foe = v.foe;
    v.foe = null;
    return [[FOES[foe], { type: 'downedYou' }]];
  }
  return [];
}
