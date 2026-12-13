// The Projects station’s things to do (places/homeDo.js’s rows, home/
// projects.js’s todo): what is pure of them. A demo run at each featured
// project’s bench, the lead’s (the Game Boy emulator) being the arcade’s
// console, which the cabinet plays; and the conveyor, jammed at its chute
// until it is mended, three steps at its panel, each only after the one
// before it. What has been done is the store’s (homeDo’s `seen`), so a belt
// mended stays mended on another visit. Pure.
//
//   DEMOS: [{ id, title, slot, spot, sheet }]   a featured project each but the lead, from src/data/
//     (slot: its bench’s, homeWords.js’s `project<i>`; spot and sheet: its use spot’s id and the sheet it opens)
//   MEND: [{ id, verb, sign, say }]   the mend’s steps, in order (id: what a step counts, use:<id>)
//   mendNext(seen) → how many steps are done in order (0 … MEND.length); seen(id) → was use:<id> counted
//   mendOffer(seen) → the panel’s prompt ({ verb, sign }), or false once the belt runs
//   mendUse(seen) → { did, say } for the step pressed, or false once the belt runs

import { featuredProjects } from '../../../../data/projects';

export const DEMOS = Object.freeze(
  featuredProjects.slice(1).map((p, i) => Object.freeze({ id: p.id, title: p.title, slot: `project${i}`, spot: `demo${i}`, sheet: `demo${i}` })),
);

export const MEND = Object.freeze([
  Object.freeze({ id: 'mend-clear', verb: 'Clear', sign: 'The jam at the chute', say: 'Jam cleared: a prototype was stuck across the chute.' }),
  Object.freeze({ id: 'mend-reset', verb: 'Reset', sign: 'The belt’s drive', say: 'Drive reset: its breaker is back in.' }),
  Object.freeze({ id: 'mend-start', verb: 'Start', sign: 'The belt', say: 'The belt runs again.' }),
]);

export function mendNext(seen) {
  let i = 0;
  while (i < MEND.length && seen(MEND[i].id)) i += 1;
  return i;
}

export function mendOffer(seen) {
  const s = MEND[mendNext(seen)];
  return s ? { verb: s.verb, sign: s.sign } : false;
}

export function mendUse(seen) {
  const s = MEND[mendNext(seen)];
  return s ? { did: s.id, say: s.say } : false;
}
