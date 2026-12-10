// The hold (../games/hold.js) at the places where Morty reaches one spot past
// hunters: a ring to stand in while it fills and they close in, an extra
// beside the place's own task (the story's steps untouched). Each place's
// ring is in metres from its middle (dx east, dz south), clear of its solids,
// its spots, its people and its way in and out (./holds.test.js). withHold(d)
// gives a place its ring: a spot ('<id>-ring') whose press starts it, and the
// place's `hold` ({ spot, x, z, r, s }), which ./stage.js runs.
import { TUNING } from '../games/hold';

export const HOLDS = Object.freeze({
  fortress: { dx: 0, dz: 2 },
  froopyland: { dx: 0, dz: 2 },
  nimbus: { dx: 0, dz: 2 },
  gromflomites: { dx: 0, dz: 2 },
  snakeplanet: { dx: 0, dz: 2 },
});

export const HOLD_LABEL = 'A ring on the ground';
export const HOLD_VERB = 'Hold the ring';

export function withHold(d) {
  const h = HOLDS[d.id];
  if (!h) return d;
  const spot = `${d.id}-ring`;
  const x = d.centre.x + h.dx;
  const z = d.centre.z + h.dz;
  return {
    ...d,
    hotspots: [...d.hotspots, { r: 1.4, id: spot, dx: h.dx, dz: h.dz, label: HOLD_LABEL, verb: HOLD_VERB, x, z, area: d.id }],
    acts: { ...d.acts, [spot]: 'hold-start' },
    // (its meter titled for its place, as every place’s game is its own: ../games/meter.js)
    hold: { spot, x, z, r: TUNING.r, s: TUNING.s, meter: { title: `The ring at ${d.name}` } },
  };
}
