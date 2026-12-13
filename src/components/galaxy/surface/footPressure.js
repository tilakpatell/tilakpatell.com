// How hard the ground's fight is, on foot: the living cast's hit budget
// (src/lib/npc/pressure.js; Game AI Pro 3, ch. 33) in place of the scatter
// deciding whether a bolt at you lands. Everyone may fire; a shot is true
// only from a shooter holding a token, once aim has settled on you and the
// budget's wait is up, and the wait is longer the harder you are to read:
// standing still or keeping one way for a second and a half halves it, a
// turn back (a jink) or a sprint doubles it, close in halves it. A shot that
// isn't true is aimed past you, where you see it go by. Lane E (the living
// cast's hand-off). Pure, so it's tested in Node; boltPlay.js takes it.
//
//   FOOT.scale: the ground's base wait is the level's times this (a person
//     on foot meets 2 to 3 bolts a second, a ship many more; set from the
//     bench, docs/superpowers/evidence/living-cast/bench/foot.mjs, so a
//     person standing still is hit about as often as under the scatter)
//   createFootPressure(level, over?) → pressure.js's, with `base` the ground's
//   createTrack() → { step(you: { vx, vz, sprinting }, now) → { straightFor,
//     jinking, boosting } }: what you are doing, from how you move
//   shotFor(pressure, who, now, you) → 'hit' | 'miss': it asks for a token
//     and spends the shot

import { LEVELS, createPressure } from '../../../lib/npc/pressure';

export const FOOT = Object.freeze({
  scale: 4.4,
  turn: Math.PI / 3, // a change of way past this is a jink
  jinkFor: 1, // seconds a jink counts after the turn
  moving: 0.5, // m/s: under this it stands still (which is straight: easy to read)
});

export function createFootPressure(level = 'normal', over = {}) {
  const row = LEVELS[level] ?? LEVELS.normal;
  const base = row.base * FOOT.scale;
  const p = createPressure({ level: LEVELS[level] ? level : 'normal', base, ...over });
  return { ...p, base, level: LEVELS[level] ? level : 'normal' };
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createTrack() {
  let heading = null;
  let since = null;
  let jinkAt = -Infinity;
  return {
    step(you = {}, now = 0) {
      if (since === null) since = now;
      const vx = you.vx ?? 0;
      const vz = you.vz ?? 0;
      if (Math.hypot(vx, vz) >= FOOT.moving) {
        const h = Math.atan2(vx, vz);
        if (heading !== null && Math.abs(wrap(h - heading)) > FOOT.turn) {
          jinkAt = now;
          since = now;
        }
        heading = h;
      }
      return { straightFor: Math.max(0, now - since), jinking: now - jinkAt < FOOT.jinkFor, boosting: Boolean(you.sprinting) };
    },
  };
}

export function shotFor(pressure, who, now, you) {
  pressure.want(who, now);
  return pressure.shot(who, now, you);
}
