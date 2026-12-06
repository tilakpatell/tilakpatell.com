// The party's mass meter: everything set off from the rail fills it a
// little (more on a drop, when the floor is already going), it drains on its
// own when nothing is, and when it's full the party goes full mass: every
// set-off at once, in a finale spread over a few seconds, and the meter
// starts again from empty. Pure, tested; ./PartyHud.jsx draws the meter and
// ./HeroEntry.jsx sets off the finale.
//
// massAfter(level, dt) → the level after dt seconds of nothing set off
// massFire(level, what, { drop }) → { level, full }: the level after `what`
//   is set off (on a drop, DROP times as much), and whether that filled it
//   (then `level` is 0 again)
// FINALE: [[what, after]] what the finale sets off, `after` seconds in

export const GAIN = { confetti: 0.16, glitter: 0.12, boom: 0.2, poppers: 0.14, flashmob: 0.22, hype: 0.1, rockets: 0.2 };
export const DRAIN = 0.035; // a second: a full meter left alone empties in about half a minute
export const DROP = 1.6;

export const FINALE = [
  ['boom', 0],
  ['confetti', 0.2],
  ['rockets', 0.5],
  ['poppers', 0.9],
  ['flashmob', 1.2],
  ['glitter', 1.6],
  ['rockets', 2.4],
  ['boom', 3],
];

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export const massAfter = (level, dt) => clamp01(level - DRAIN * Math.max(0, dt));

export function massFire(level, what, { drop = false } = {}) {
  const next = clamp01(level) + (GAIN[what] ?? 0) * (drop ? DROP : 1);
  return next >= 1 ? { level: 0, full: true } : { level: next, full: false };
}
