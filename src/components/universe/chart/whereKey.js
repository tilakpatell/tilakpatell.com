// Whether a where() says anything the nav map shows that the last one didn't
// (NavMap.jsx reads it four times a second). Two the same are one key, and
// the map doesn't draw itself again for the second: in the flight menu the
// scene is held, and the chart, its names and the list were laid out and
// painted again four times a second for nothing.
// The shared clock (`t`) isn't on the map, so it's left out; a number is
// kept to a tenth of a unit, finer than the chart draws anything; and the
// hyperdrive's wait by the whole second the panel says it in (words.js's
// jumpState, NavMap.jsx's note).
//
// whereKey(where) → a string, the same for two where()s the map would draw
//   the same; '' for none

const NUMBER = 10; // (kept to a tenth)
const keep = (k, v) => {
  if (k === 't') return undefined;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * NUMBER) / NUMBER : String(v);
  return v;
};

export function whereKey(where) {
  if (!where) return '';
  const hyper = where.hyper ? { ...where.hyper, wait: Math.ceil(where.hyper.wait ?? 0) } : where.hyper;
  return JSON.stringify({ ...where, hyper }, keep);
}
