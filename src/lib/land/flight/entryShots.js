// The entry filmed while the world loads behind it: the arrival's loading shot. The owner,
// 2026-12-15: “a cool camera angle is when it loads the world … it would show you like the building
// and freeze”. As the ship meets the air the camera cuts to slow, drifting shots of our own making,
// and holds the last, the landing site, still, until the world is ready; only the loading gate gives
// control back, never these shots or a timer. Pure: no three.js. Tested beside.
//
//   SHOTS → [{ name, min: s, lens: mm, aperture: f-number, move }] in order:
//     wide: the ship small against the planet's curve, a long lens drifting across
//     cloud: low under the ship, looking up as it passes through the cloud deck
//     site: the landing site, a slow push in that settles and holds still
//   createEntryShots({ gate, hull (m), air (m) }) → { step(dt, { skip }) → { shot, k 0…1 (eased), still, control }, state() }
//     gate: { passed() → bool, progress() → 0…1 } (the loading lane's reveal gate)
//     control: true only once the gate has passed and the site shot has played its least time
//     skip: jumps to the site shot (it still waits on the gate)
//   easeShot(k) → the shots' easing: no step at either end (a smootherstep)
//   lensFov(mm, frame) → vertical field of view, degrees, for a lens on a 24 mm-high frame

import { ENTRY, entryAt } from './entry.js';

export const SHOTS = Object.freeze([
  Object.freeze({ name: 'wide', min: 5, lens: 135, aperture: 8, move: 'drift' }),
  Object.freeze({ name: 'cloud', min: 4.5, lens: 24, aperture: 4, move: 'rise' }),
  Object.freeze({ name: 'site', min: 4, lens: 50, aperture: 2.8, move: 'push-hold' }),
]);

export const easeShot = (k) => {
  const t = k < 0 ? 0 : k > 1 ? 1 : k;
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export const lensFov = (mm, frame = 24) => (2 * Math.atan(frame / (2 * mm)) * 180) / Math.PI;

const span = SHOTS.reduce((sum, shot) => sum + shot.min, 0);

export function createEntryShots({ gate, hull = 10, air = ENTRY.air }) {
  let i = 0;
  let t = 0;
  let elapsed = 0;
  let done = false;
  // The glide loses height as the cube of the time left (universe/entry.js).
  // Its last metres are flown on the ground scene. The cloud deck scales with
  // the world's own air, and a vacuum never enters the atmosphere calculation.
  const profile = air > 0 ? { hull, air, cloud: ENTRY.cloud.map((height) => height * air / ENTRY.air) } : null;
  return {
    step(dt, { skip = false } = {}) {
      if (skip && elapsed < span) {
        i = SHOTS.length - 1;
        t = SHOTS[i].min;
        elapsed = span;
      }
      elapsed += Math.max(0, dt);
      t += Math.max(0, dt);
      while (i < SHOTS.length - 1 && t >= SHOTS[i].min) t -= SHOTS[i++].min;
      const now = SHOTS[i];
      const travel = Math.min(1, elapsed / span);
      const entry = profile ? entryAt(air * (1 - travel) ** 3, profile) : null;
      const k = easeShot(t / now.min);
      const still = travel === 1;
      if (still && gate.passed()) done = true;
      return { shot: now.name, k, still, control: done, progress: gate.progress?.() ?? 0, lens: now.lens, aperture: now.aperture, travel, entry };
    },
    state: () => ({ shot: SHOTS[i].name, t, control: done }),
  };
}
