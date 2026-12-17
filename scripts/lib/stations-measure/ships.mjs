// The stations' measure: every flyable ship at its true size against every mouth and pad a station has. Pure.
//
//   trueBox(modelSize [x, y, z], metres) → { length, width, height }: the model's bounds scaled so its length (its
//     longer side across the ground) is its row of src/data/hulls.js
//   against(ships [{ id, box }], openings [{ station, what, width, height } | { station, what, diameter }])
//     → [{ ship, station, what, side, over, goes, opening }]: table.mjs's fits for each pair
//   shipsMd(rows) → the table of what does not go, then what goes with under TIGHT metres a side, tightest first

import { fits } from './table.mjs';

export function trueBox([x, y, z], metres) {
  const long = Math.max(x, z);
  const k = metres / long;
  return { length: metres, width: Math.min(x, z) * k, height: y * k };
}

export function against(ships, openings) {
  return ships.flatMap((s) => openings.map((o) => ({ ship: s.id, station: o.station, what: o.what, where: o.where, opening: o, ...fits(s.box, o) })));
}

const m = (n) => (n == null ? '—' : `${n >= 0 ? '' : '−'}${Math.abs(n).toFixed(1)} m`);
const size = (o) => (o.diameter != null ? `⌀ ${o.diameter.toFixed(1)} m` : `${o.width.toFixed(1)} × ${o.height.toFixed(1)} m`);
// a ship with less than this to spare a side is tight: FAA AC 150/5300-13B, Table 4-1, taxilane wingtip clearance
// for the smallest group of aircraft, 15 ft (4.6 m)
export const TIGHT = 4.6;
const spare = (r) => Math.min(r.side, r.over ?? Infinity);
export function shipsMd(all) {
  const rows = all.filter((r) => !r.goes || spare(r) < TIGHT);
  const rest = all.length - rows.length;
  const sorted = [...rows].sort((a, b) => Number(a.goes) - Number(b.goes) || Math.min(a.side, a.over ?? Infinity) - Math.min(b.side, b.over ?? Infinity));
  return [
    '| ship | station | opening | its size | to spare a side | to spare over | verdict |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...sorted.map((r) => `| ${r.ship} | ${r.station} | ${r.what}${r.where ? ` (\`${r.where}\`)` : ''} | ${size(r.opening)} | ${m(r.side)} | ${m(r.over)} | ${r.goes ? `goes, tight (under ${TIGHT} m)` : 'does not go'} |`),
    '',
    `${rest} other pairs go with ${TIGHT} m or more to spare.`,
  ].join('\n');
}
