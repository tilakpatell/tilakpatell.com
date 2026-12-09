// What the planet HUD's rows say (./JobRows.jsx, ./MissionRow.jsx). Pure, tested.

import { EARN } from '../../universe/shared/wallet';

// What one of a planet's odd jobs pays, in the wallet's credits (its
// Schmeckles here): the job's units of the wallet's jobDone (the sector's
// rate is the others', even: universe/economy.js's SIDE_RATES).
export const payOf = (job) => Math.max(1, job?.pay ?? 1) * EARN.jobDone.credits;

// a run's time as m:ss.t, as the galaxy's chase card says it (missions/chase.js's
// clockOf: rounded to the tenth first, so 59.96 s is 1:00.0)
export function clockOf(t) {
  const tenths = Math.round(Math.max(0, t) * 10);
  const m = Math.floor(tenths / 600);
  return `${m}:${((tenths - m * 600) / 10).toFixed(1).padStart(4, '0')}`;
}

// A best run's stars as they're drawn and said: three marks, the earned ones
// filled (`best`: tp-rm-missions' { t, stars } for the planet, or null).
export const starsOf = (best) => Math.max(0, Math.min(3, best?.stars ?? 0));
export const bestText = (best) => (best ? `${starsOf(best)} of 3 stars, best ${clockOf(best.t)}` : 'Not run yet');
