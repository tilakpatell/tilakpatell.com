// Bob-omb Ridge on the living cast (lane F): the king on the summit
// remembers you between visits. The tribute keeps its own rules and save
// (`tp-m64`); this is its adapter onto src/lib/npc/, which the module hands a
// world cast (lib/npc/world.js) and the king's step asks through `g.lineFor`.
// Pure.
//
// Who gets a record: King Bob-omb (`mario64:kingbobomb`), authored, so a fight
// lost never keeps him off his summit. The Bob-ombs, the Goombas and the
// Chain Chomp are the crowd; the castle's Toads give hints, not meetings.
//
// What moves to the matcher (lib/npc/lines.js): his taunt (foes.js's
// KING_TAUNT, or a course's own) through `kingRules`, said as before to a
// stranger; beside it, rules with criteria, once a visit: he taunts by how
// the last fight went (thrown off, thrown off without landing a blow, or the
// one who put you down).
//
//   WORLD, KING, KING_CALLBACKS, VOICED
//   kingRules(taunt)                              the taunt as a rule, no criteria
//   kingLine(facts, memory, taunt) → text          the taunt, or a callback
//   newFight() → the summit fight's own state    notesOf(fight, event, areaId) → [ledger event]

import { createLines } from '../../../lib/npc/lines';
import { KING_TAUNT } from './actors/foes';

export const WORLD = 'mario64';
export const KING = `${WORLD}:kingbobomb`;
const TITLE = 'King Bob-omb';
// the area his summit is in (courses/bobomb.js)
const SUMMIT = 'bobomb';

export const kingRules = (taunt) => [{ concept: 'taunt', who: 'king', say: [[TITLE, taunt]] }];

const SOME = [1, 999];
const king = (when, text) => ({ concept: 'taunt', who: 'king', when, say: [[TITLE, text]], once: true });

export const KING_CALLBACKS = Object.freeze([
  king({ downed: SOME }, 'You again! Last time I went over the edge. This time it is your turn.'),
  king({ downed: SOME, last: 'humiliated' }, 'Not a scratch on you last time. That will not happen twice on MY mountain!'),
  king({ downedYou: SOME }, 'Back for more? You went down hard last time, and my summit has not got any softer.'),
]);

// his new lines, for the desktop's voices job (../voicelines.js)
export const VOICED = Object.freeze(KING_CALLBACKS.map((r) => ({ who: 'kingbobomb', text: r.say[0][1] })));

const CALLBACKS = createLines(KING_CALLBACKS);

export function kingLine(facts, memory, taunt = KING_TAUNT) {
  const hit = CALLBACKS.ask({ ...facts, concept: 'taunt', who: 'king' }, { memory });
  // the taunt itself is the rule with no criteria (kingRules): what a stranger hears
  return hit ? hit.say[0][1] : createLines(kingRules(taunt)).ask({ concept: 'taunt', who: 'king' }).say[0][1];
}

export const newFight = () => ({ on: false, hurt: false });

export function notesOf(f, e, areaId) {
  if (e.type === 'dialog' && e.title === TITLE) {
    Object.assign(f, { on: true, hurt: false });
    return [{ type: 'met' }];
  }
  if (!f.on) return [];
  if (e.type === 'hurt') f.hurt = true;
  else if (e.type === 'hit' && e.boss && e.hp <= 0) {
    f.on = false;
    // thrown down without a blow landed on you is the fight's humiliation (story.js)
    return [{ type: 'downed', data: { clean: !f.hurt } }];
  } else if (e.type === 'dead') {
    f.on = false;
    return areaId === SUMMIT ? [{ type: 'downedYou' }] : [];
  }
  return [];
}
