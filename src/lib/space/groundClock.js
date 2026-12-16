// The ground's wetness and snow at the place under the camera, from the forecast of the hours before:
// Astra's ground budget (src/astra/groundstate.js) folded through the site's forecast
// (./forecast.js's forecastAt), hour by hour. Pure; the host hands what it returns to Astra's frame.
//
// The same for every visitor: a place's budget starts at a fixed hour (anchorOf, a whole block of
// BLOCK hours back at least), so one who has watched the rain for an hour and one who has just come
// see the same puddles. Folding a block costs one forecast an hour (about 0.15 ms), so a clock does at
// most perStep of them a call and answers with the ground it had (dry, the first time) until it is done.
//
//   hourOf(forecast, dir, sun) → an hour of the budget's weather
//   anchorOf(t) → the hour (since J2000) a budget for second t starts from
//   groundAt({ world, climate, dir, sunAt }, t) → groundLook at second t, folded whole
//   createGroundClock({ world, climate, dir, sunAt, perStep }) → { at(t, dir?), ready }
//
// t is seconds from J2000, as the forecast's; dir a unit direction in the world's body frame;
// sunAt(t) the sun's direction in the same frame.

// (first: Astra's switches are set before any of its modules is evaluated)
import './astraSwitches.js';
import { forecastAt } from './forecast.js';
import { groundLook, groundStart, groundStep } from '../../astra/groundstate.js';

// Hours a block: a budget starts one to two blocks back, enough for a rain to dry and a fall of snow to
// lie or melt (ten days to twenty).
export const BLOCK = 240;
// Past this angle (about 20 km on an Earth) the place is another and its budget starts again.
const MOVE = 20 / 6371;
const DRY = Object.freeze({ wet: 0, puddle: 0, snow: 0, fresh: 0 });

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => { const n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };

export function hourOf(f, dir, sun) {
  const p = f.precip ?? {}, rate = p.rate || 0;
  return {
    rain: rate * ((p.rain || 0) + (p.freezing || 0) + (p.hail || 0) + 0.5 * (p.sleet || 0)),
    snow: rate * ((p.snow || 0) + 0.5 * (p.sleet || 0)),
    temp: f.temperature ?? 0,
    wind: f.wind?.speed ?? 0,
    sun: Math.max(0, dot(dir, unit(sun))),
    cloud: f.cover ?? 0,
    humid: Math.min(1, Math.max(0, (f.rh ?? 60) / 100)),
  };
}

export const anchorOf = (t) => (Math.floor(Math.floor(t / 3600) / BLOCK) - 1) * BLOCK;

function weatherAt(o, dir, hour) {
  const t = hour * 3600 + 1800;
  const sun = o.sunAt(t);
  return hourOf(forecastAt(o.world, dir, t, o.climate, { sun }), dir, sun);
}

// The state at second t, from the state at the start of its hour: the hour so far, in this hour's weather.
const within = (o, dir, s, hour, t) => groundStep(s, weatherAt(o, dir, hour), t / 3600 - hour);

export function groundAt(o, t) {
  const dir = unit(o.dir), hour = Math.floor(t / 3600);
  let s = groundStart();
  for (let h = anchorOf(t); h < hour; h += 1) s = groundStep(s, weatherAt(o, dir, h), 1);
  return groundLook(within(o, dir, s, hour, t));
}

export function createGroundClock(o) {
  const perStep = o.perStep ?? 24;
  let dir = unit(o.dir), anchor = null, hour = 0, state = null, look = DRY;
  const clock = {
    ready: false,
    at(t, to) {
      if (to) {
        const next = unit(to);
        if (Math.acos(Math.min(1, dot(next, dir))) > MOVE) { dir = next; anchor = null; }
      }
      const now = Math.floor(t / 3600);
      // another place, a clock gone back or into the next block: the budget starts again from its anchor
      if (anchor === null || anchor !== anchorOf(t) || now < hour) { anchor = anchorOf(t); hour = anchor; state = groundStart(); clock.ready = false; }
      for (let n = 0; hour < now && n < perStep; n += 1, hour += 1) state = groundStep(state, weatherAt(o, dir, hour), 1);
      clock.ready = hour === now;
      if (clock.ready) look = groundLook(within(o, dir, state, hour, t));
      return look;
    },
  };
  return clock;
}
