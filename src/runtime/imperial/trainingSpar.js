// The training room's spar, as rules: what the emitter's console chooses (the
// hologram's level and form), the form of the day, the drill a form is fenced
// through, and the rounds and score kept from a fight's events. Pure, no
// three.js: the room (training.js) draws it, sevenFormsFight.js steps the
// fight, sevenFormsAi.js is the hologram's brain. The site's own design.
//
//   SPAR                         { rounds: best of, points: what each event scores }
//   cycle(settings, key, dir)    settings { level 0…2, form 0…6 }: one step round, a new object
//   brainFor(settings, rng)      the hologram's brain at the console's level, fencing only its form
//   formOfDay(date)              0…6, the same all day (UTC), every form once a week
//   drill(formIndex) → [move id] the form's light chain, its heavy and its special, in order (the moves with a clip: the push is a power)
//   createScore() → score        { round, rounds, won [a, b], hits [a, b], points [a, b], over }
//   scoreEvents(score, events)   counts sevenFormsFight's events into it; a 'dead' ends the round

import { FORMS, MOVES } from '../../lib/combat/sevenForms.js';
import { LEVELS, createBrain } from '../../lib/combat/sevenFormsAi.js';

export const SPAR = Object.freeze({
  rounds: 3,
  points: Object.freeze({ hit: 10, parry: 15, block: 2, guardBroken: 20, crushed: 25, push: 5, dead: 50 }),
});

const SIZE = { level: LEVELS.length, form: FORMS.length };

export function cycle(settings, key, dir) {
  if (!(key in SIZE)) return settings;
  const n = SIZE[key];
  return { ...settings, [key]: (((settings[key] + Math.sign(dir)) % n) + n) % n };
}

export const brainFor = ({ level, form }, rng) => createBrain({ level, forms: [form], rng });

export function formOfDay(date = new Date()) {
  const day = Math.floor(date.getTime() / 86400000);
  return ((day % FORMS.length) + FORMS.length) % FORMS.length;
}

export function drill(formIndex) {
  const f = FORMS[formIndex];
  const out = [];
  for (const id of [...f.light, ...f.heavy, ...f.special]) if (MOVES[id]?.clip && !out.includes(id)) out.push(id);
  return out;
}

export const createScore = () => ({ round: 1, rounds: SPAR.rounds, won: [0, 0], hits: [0, 0], points: [0, 0], over: false });

export function scoreEvents(score, events) {
  for (const e of events) {
    if (score.over) break;
    const p = SPAR.points[e.type];
    if (p != null && e.by != null) score.points[e.by] += p;
    if (e.type === 'hit') score.hits[e.by]++;
    if (e.type === 'dead') {
      score.won[e.by]++;
      if (score.won[e.by] > score.rounds / 2) score.over = true;
      else score.round++;
    }
  }
  return score;
}
