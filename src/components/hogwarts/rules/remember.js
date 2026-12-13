// Hogwarts on the living cast (lane F): who at the castle remembers you
// between visits, and what they say because of it. The world keeps its own
// rules, saves and tables (rules/duel.js, rules/dementors.js); this is its
// adapter onto src/lib/npc/, which the module hands a world cast
// (lib/npc/world.js). Pure.
//
// Who gets a record: Malfoy, whom you duel at the club (authored: the cast
// gives him memory, not a new face, and a duel lost never puts him out of
// the next), and the dementors at the shore, the same three every night, kept
// as one (`hogwarts:dementors`): nameless, faceless, and one thing to you.
// Nobody else at the castle is fought or met twice as a person yet; the
// staff's lines (rules/lines.js) stay as they are.
//
// What moves to the matcher (lib/npc/lines.js): Malfoy's duel lines
// (duel.js's FOE_LINES) through `foeRules`, and the dementors' three toasts
// (dementors.js's COME, FAINT, DRIVEN) through `toastRules`, every one said
// as before to someone met for the first time. Beside them, rules with
// criteria, each once a visit: Malfoy opens a rematch on how the last duel
// went and takes a second loss or a win back as such; the three come back
// remembering the Patronus that ran them off or the night you fainted.
//
//   WORLD, MALFOY, DEMENTORS_ID, DUEL_CALLBACKS, TOAST_CALLBACKS, VOICED
//   foeRules(lines), toastRules(toasts)          the world's tables as rules, no criteria
//   duelLine(key, facts, memory, rand?) → text   FOE_LINES' line for key, or a callback
//   dementorToast(type, facts, memory, rand?) → text
//   duelNote(result) → the ledger's event for Malfoy, or null    (duel.js's result)
//   dementorNote(event) → the ledger's event for the three, or null   (dementors.js's)

import { createLines } from '../../../lib/npc/lines';
import { FOE_LINES } from './duel';
import { COME, DRIVEN, FAINT } from './dementors';

export const WORLD = 'hogwarts';
export const MALFOY = `${WORLD}:malfoy`;
export const DEMENTORS_ID = `${WORLD}:dementors`;

export const foeRules = (lines) => Object.entries(lines).map(([concept, text]) => ({ concept, who: 'malfoy', say: [['malfoy', text]] }));
export const toastRules = (toasts) => Object.entries(toasts).map(([concept, text]) => ({ concept, who: 'dementors', say: [['', text]] }));

const SOME = [1, 999];
const malfoy = (concept, when, text) => ({ concept, who: 'malfoy', when, say: [['malfoy', text]], once: true });
const three = (concept, when, text) => ({ concept, who: 'dementors', when, say: [['', text]], once: true });

export const DUEL_CALLBACKS = Object.freeze([
  malfoy('start', { downed: SOME }, 'You again. I let you win last time. Not today.'),
  malfoy('start', { downed: SOME, last: 'humiliated' }, 'Two nil, last time. I’ve practised since. Wand up.'),
  malfoy('start', { downedYou: SOME }, 'Back for another lesson? You remember how the last one went.'),
  malfoy('youRound', { downedYou: SOME }, 'Lucky. You weren’t this lucky last time.'),
  malfoy('youWin', { downed: SOME }, 'Again? Don’t tell anyone. I mean it.'),
  malfoy('foeWins', { downed: SOME }, 'That makes us even. Mind the step on the way out.'),
]);

export const TOAST_CALLBACKS = Object.freeze([
  three('come', { fled: SOME }, 'The lake goes still again, the same cold coming off it. They have not forgotten your Patronus.'),
  three('come', { downedYou: SOME }, 'The lake goes still. The cold that put you down last time is coming back for you.'),
  three('driven', { fled: SOME }, 'They flee faster this time: they have met your Patronus before.'),
  three('faint', { downedYou: SOME }, 'You woke in your own bed again. Madam Pomfrey left two bars of chocolate this time, and no note.'),
]);

// Malfoy's new lines, for the desktop's voices job (../voicelines.js); the toasts are read
export const VOICED = Object.freeze(DUEL_CALLBACKS.map((r) => ({ who: 'malfoy', text: r.say[0][1] })));

const LINES = createLines([...foeRules(FOE_LINES), ...toastRules({ come: COME, faint: FAINT, driven: DRIVEN }), ...DUEL_CALLBACKS, ...TOAST_CALLBACKS]);

const said = (concept, who, facts, memory, rand) => LINES.ask({ ...facts, concept, who }, { rand, memory })?.say[0][1] ?? null;

export const duelLine = (key, facts, memory, rand = Math.random) => said(key, 'malfoy', facts, memory, rand) ?? FOE_LINES[key];
export const dementorToast = (type, facts, memory, rand = Math.random) => said(type, 'dementors', facts, memory, rand);

export function duelNote(r) {
  if (!r || r.type !== 'duel') return null;
  // beaten without taking a round off you is the duel's humiliation (story.js)
  return r.won ? { type: 'downed', data: { clean: (r.wins?.foe ?? 0) === 0 } } : { type: 'downedYou' };
}

const NIGHT = Object.freeze({ come: 'met', faint: 'downedYou', driven: 'fled' });
export const dementorNote = (e) => (NIGHT[e?.type] ? { type: NIGHT[e.type] } : null);
