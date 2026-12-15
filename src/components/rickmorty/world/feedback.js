// What a thing done in C-137 feels like, besides being seen (./RmWorld.jsx's):
// a sound of gameAudio's (Rick's designed ones over its own), a shake, a hitstop and an
// FOV punch through the world's feel (lib/three/feel.js), a pad's rumble
// and a tablet's buzz. And the footsteps' cadence. Pure but for what it's
// handed (rmFeedback and footsteps reach for the page's own); the cadence and windows are proved in proofs/Proofs/RmFeel.lean.
//
//   feedback(kind, { sound, api, pads, vibrate, touch })
//   stepsOver(carried, dist, stride) → { n, carried }
//   rmFeedback(kind, api, touch), footsteps(s, dist): the same, in the page
import { sound } from './sound';

// rumble: [strong, weak, ms]; vibrate: ms, or a pattern
export const FEEDBACK = {
  step: { sound: 'footstep' }, // (Rick's designed step, hard or soft by the ground, over gameAudio's scuff)
  use: { rumble: [0, 0.2, 40], vibrate: 10 },
  door: { sound: 'thud', rumble: [0.25, 0.1, 90], vibrate: 20 },
  ring: { sound: 'seed', rumble: [0, 0.35, 70], vibrate: 15 },
  hit: { sound: 'ouch', shake: 0.35, rumble: [0.7, 0.4, 180], vibrate: 60 },
  down: { sound: 'thud', shake: 0.5, hitstop: 90, punch: 4, rumble: [1, 0.6, 260], vibrate: [40, 30, 80] },
};
// the places whose ground is earth, sand, grass or snow: a step there is grit underfoot, not a heel on a floor
export const SOFT_GROUND = new Set(['gazorpazorp', 'squanch', 'birdworld', 'pluto', 'snakeplanet', 'nuptia', 'cronenberg', 'purge', 'froopyland', 'fantasy', 'meeseeksgolf', 'nimbus', 'dim35c', 'frundles']);
// metres a footstep, walking and running
export const STRIDE = { walk: 1.15, run: 1.7 };

export function stepsOver(carried, dist, stride) {
  const total = carried + Math.max(0, dist);
  const n = Math.floor(total / stride);
  return { n, carried: total - n * stride };
}

export function feedback(kind, { sound = null, api = null, pads = null, vibrate = null, touch = false } = {}) {
  const f = FEEDBACK[kind];
  if (!f) return;
  if (f.sound) sound?.(f.sound);
  if (f.shake) api?.shake?.(f.shake);
  if (f.hitstop) api?.hitstop?.(f.hitstop);
  if (f.punch) api?.punch?.(f.punch);
  if (f.rumble) {
    const [strongMagnitude, weakMagnitude, duration] = f.rumble;
    for (const p of pads ?? []) if (p?.connected) p.vibrationActuator?.playEffect?.('dual-rumble', { duration, strongMagnitude, weakMagnitude })?.catch?.(() => {});
  }
  if (f.vibrate && touch) vibrate?.(f.vibrate);
}

// in the page: the world's api, the pads plugged in, the tablet's buzz,
// and the footsteps owed walking `dist` (a tick each)
export const rmFeedback = (kind, api, touch) =>
  feedback(kind, { sound, api, pads: navigator.getGamepads?.() ?? [], vibrate: (p) => navigator.vibrate?.(p), touch });
export function footsteps(s, dist) {
  const r = stepsOver(s.stepCarry ?? 0, dist, s.m.running ? STRIDE.run : STRIDE.walk);
  s.stepCarry = r.carried;
  if (r.n) sound(FEEDBACK.step.sound, SOFT_GROUND.has(s.area));
}
