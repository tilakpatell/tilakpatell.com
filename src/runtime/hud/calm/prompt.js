// The prompt and the talk's caps, as plain values (the game UI's design, §9.1 with A3 and A28; §10.2 with A20). A
// prompt is a cap, a verb and a thing; the act is already chosen (which act is nearest is the space stations lane's
// rule). A second act may stand beside it at the label's size. An act that cannot be done now shows its why, its cap
// an outline. A hold shows on the cap's own outline. By touch there is no cap: the prompt is its own button. Pure.
//
//   PROMPT_WORDS = 7: a prompt's words, the second's with it (§3.11);  TALK_MAX = 4 answers
//   promptOf({ act, second, hand }) → { cap, verb, thing, why, refused, hold, second: { cap, verb } | null, touch }
//     act: { legend, verb, thing?, why?, hold? }   legend: the cap's, read already from the hands' table for the hand
//   answerCap({ i, focus, hand, confirm }) → the cap an answer wears: by keys its number, by a controller the
//     confirm's on the one in focus, by touch none (A20)
import { capOf } from '../menu/cap.js';

export const PROMPT_WORDS = 7;
export const TALK_MAX = 4;

const count = (...s) => s.filter(Boolean).join(' ').split(/\s+/).filter(Boolean).length;

export function promptOf({ act, second = null, hand = 'keys' }) {
  if (!act?.verb) throw new Error('a prompt has a verb');
  const refused = Boolean(act.why);
  if (refused && act.hold != null) throw new Error('a refused act is not held');
  const n = count(act.verb, act.thing, act.why, second?.verb);
  if (n > PROMPT_WORDS) throw new Error(`a prompt over ${PROMPT_WORDS} words: ${n}`);
  return Object.freeze({
    cap: capOf(act.legend, hand),
    verb: act.verb,
    thing: act.thing ?? null,
    why: act.why ?? null,
    refused,
    hold: act.hold ?? null,
    second: second ? Object.freeze({ cap: capOf(second.legend, hand), verb: second.verb }) : null,
    touch: hand === 'touch',
  });
}

export function answerCap({ i, focus = null, hand = 'keys', confirm = null }) {
  if (hand === 'touch') return null;
  if (hand === 'keys') return capOf(String(i + 1), 'keys');
  return i === focus ? capOf(confirm, hand) : null;
}
