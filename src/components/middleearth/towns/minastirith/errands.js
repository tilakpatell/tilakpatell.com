// The things to do in the Citadel once the tale is told, pure (the court's
// pieces are ./courtLayout.js; ./MinasTirithWorld.jsx plays them).
//
// - The hour: day, dusk or night, turned on by the bell in the court (`nextHour`).
// - The lamplighter: from dusk, every lamp post in the court and on the prow
//   lit by hand, the round timed from the first lamp to the last (`light`,
//   the best kept); come the day the lamps are put out again.
// - Kingsfoil: the athelas that grows where nobody walks, each clump picked
//   once (`pick`), for the Houses of Healing.
//
//   newErrands(saved) → { hour, lit, started, best, athelas }
//   nextHour(errands) → the next hour, the lamps out if it is day
//   nearest(points, x, z, { reach, skip }) → the index of the nearest point within reach, or -1
//   light(errands, i, t) → { errands, done, time } (done: the round finished, time: its seconds)
//   pick(errands, id) → errands
//   saved(errands) → what the save keeps: { hour, best, athelas }

export const HOURS = ['day', 'dusk', 'night'];
export const REACH = 1.9; // m: near enough to light a lamp or pick a clump
export const LAMPS = 10; // ./courtLayout.js's LAMP_POSTS
export const CLUMPS = 6; // ./courtLayout.js's ATHELAS

export function newErrands(save = null) {
  const hour = HOURS.includes(save?.hour) ? save.hour : 'day';
  const best = Number.isFinite(save?.best) && save.best > 0 ? save.best : null;
  const athelas = Array.isArray(save?.athelas) ? [...new Set(save.athelas.filter((x) => typeof x === 'string'))] : [];
  return { hour, lit: [], started: null, best, athelas };
}

export function nextHour(e) {
  const hour = HOURS[(HOURS.indexOf(e.hour) + 1) % HOURS.length];
  return hour === 'day' ? { ...e, hour, lit: [], started: null } : { ...e, hour };
}

export function nearest(points, x, z, { reach = REACH, skip = () => false } = {}) {
  let best = -1;
  let d = reach;
  points.forEach((p, i) => {
    if (skip(p, i)) return;
    const k = Math.hypot(p.x - x, p.z - z);
    if (k <= d) {
      d = k;
      best = i;
    }
  });
  return best;
}

// a lamp lit (only from dusk, and each once a night); the round is timed
// from the first to the last, and the quickest is kept
export function light(e, i, t, total = LAMPS) {
  if (e.hour === 'day' || e.lit.includes(i) || i < 0 || i >= total) return { errands: e, done: false, time: null };
  const started = e.started ?? t;
  const lit = [...e.lit, i];
  if (lit.length < total) return { errands: { ...e, lit, started }, done: false, time: null };
  const time = Math.max(0, t - started);
  const best = e.best == null ? time : Math.min(e.best, time);
  return { errands: { ...e, lit, started, best }, done: true, time };
}

export const pick = (e, id) => (e.athelas.includes(id) ? e : { ...e, athelas: [...e.athelas, id] });

export const saved = (e) => ({ hour: e.hour, best: e.best, athelas: e.athelas });
