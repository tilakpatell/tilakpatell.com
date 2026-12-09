// What the planet HUD's rows say (./JobRows.jsx, ./MissionRow.jsx). Pure, tested.

import { EARN, SIDE_RATES } from '../../universe/economy';
import { clockOf } from '../../galaxy/surface/missions/chase';

// What one of a planet's odd jobs pays, in the wallet's credits (its
// Schmeckles here): the job's units of the wallet's jobDone, at the sector's rate.
export const payOf = (job) => Math.max(1, job?.pay ?? 1) * EARN.jobDone.credits * SIDE_RATES.rickmorty;

// A best run's stars as they're drawn and said: three marks, the earned ones
// filled (`best`: tp-rm-missions' { t, stars } for the planet, or null).
export const starsOf = (best) => Math.max(0, Math.min(3, best?.stars ?? 0));
export const bestText = (best) => (best ? `${starsOf(best)} of 3 stars, best ${clockOf(best.t)}` : 'Not run yet');
