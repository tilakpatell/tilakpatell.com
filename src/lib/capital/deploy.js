// Fleets that stand at systems: the one shape of a deployment row, its checker, the group laid at its
// system by the line (./line.js), the same for every pilot, and what a fleet in view may cost a level
// (the capital engagement's design, docs/superpowers/specs/2026-12-17-capital-engagement-design.md,
// §5c). Pure, no three.js; metres on the one ruler (data/hulls.js). Each world keeps its own rows (the
// galaxy's src/components/galaxy/fleets.js, the map's src/components/universe/fleets.js).
//
//   row: { system, war?, fleet, ships: [{ kind, count }], stance: 'garrison' | 'patrol' | 'blockade', standOff? }
//     fleet: whose it is, in capitalFoes.js's FIRE names (empire, republic, separatist, rebel, …);
//     standOff: metres from the top of the world's air (default: the guide's length)
//   STANCES; FLEET_BUDGET: { [level]: { triangles, draws } } for a fleet in view (first settings)
//   checkRow(row, { costs = FLEET_TRIS, hasSystem }) → [why]   empty when the row may stand: its system
//     exists (hasSystem), a fleet named, ships of kinds on the ruler with a model that loads (costs, a
//     kind built in code or with no model refused), whole counts, a stance it knows, a stand-off ≥ 0
//   shipsOf(row) → [{ kind, metres, id }]   the group, each kind as many times as its count
//   standAt(row, world, { range }) → laid ships (./line.js's layLine rows)   world: { at: [x, y, z],
//     radius, air = 0, way? } in metres; the group's guide off the world at radius + air + stand-off, on
//     a way out seeded by the system's id (never a clock or a pilot), level with the system; facing by
//     the stance: a garrison out from the world, a blockade at the way in (`way`, the way ships come
//     from; out where none is given), a patrol along its track round the world
//   CUT_AT: { [level]: share } the least a hull's length over its distance for its near cut; a level
//     draws every ship, the near cut close and the far cut past it, never one left out
//   cutFor(metres, distance, level) → 'near' | 'far'
//   fleetCost(laid, eye, level, costs) → { triangles, draws, unmeasured: [kind] }   what the group costs
//     a level seen from `eye`; a cut not measured (kept on the bucket, not in the checkout) is named in
//     `unmeasured` and its far cut counted in its place, so the sum is a floor

import { HULLS } from '../../data/hulls';
import FLEET_TRIS from '../../data/fleetTris.json';
import { layLine } from './line';

export const STANCES = Object.freeze(['garrison', 'patrol', 'blockade']);
export const FLEET_BUDGET = Object.freeze({
  ultra: Object.freeze({ triangles: 3_500_000, draws: 400 }),
  high: Object.freeze({ triangles: 2_000_000, draws: 300 }),
  mid: Object.freeze({ triangles: 900_000, draws: 200 }),
  low: Object.freeze({ triangles: 450_000, draws: 120 }),
});
export const CUT_AT = Object.freeze({ ultra: 0.25, high: 0.35, mid: 0.5, low: 0.75 });
export const RANGE = 6000;

export function checkRow(row, { costs = FLEET_TRIS, hasSystem = () => true } = {}) {
  const why = [];
  if (!row || typeof row !== 'object') return ['not a row'];
  if (!row.system || !hasSystem(row.system)) why.push(`no system “${row.system}”`);
  if (!row.fleet || typeof row.fleet !== 'string') why.push('no fleet named');
  if (!STANCES.includes(row.stance)) why.push(`no stance “${row.stance}”`);
  if (row.standOff != null && !(row.standOff >= 0)) why.push('a stand-off under 0');
  if (!Array.isArray(row.ships) || !row.ships.length) why.push('no ships');
  for (const s of row.ships ?? []) {
    const h = HULLS[s.kind];
    if (!h) why.push(`“${s.kind}” has no row on the ruler`);
    else if (h.code) why.push(`“${s.kind}” is built in code, not a model`);
    else if (!costs[s.kind]) why.push(`“${s.kind}” has no model that loads`);
    if (!Number.isInteger(s.count) || s.count < 1) why.push(`“${s.kind}” has no whole count`);
  }
  return why;
}

export const shipsOf = (row) => row.ships.flatMap((s) => Array.from({ length: s.count }, (_, n) => ({ kind: s.kind, metres: HULLS[s.kind].metres, id: `${row.system}-${s.kind}-${n}` })));

const hash = (seed) => {
  let h = 2166136261;
  for (const c of String(seed ?? '')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

export function standAt(row, world, { range = RANGE } = {}) {
  const ships = shipsOf(row);
  const guide = Math.max(...ships.map((s) => s.metres));
  const a = (hash(row.system) / 2 ** 32) * Math.PI * 2;
  const out = [Math.cos(a), 0, Math.sin(a)];
  const dist = world.radius + (world.air ?? 0) + (row.standOff ?? guide);
  const at = [world.at[0] + out[0] * dist, world.at[1] + out[1] * dist, world.at[2] + out[2] * dist];
  const toward = row.stance === 'patrol' ? [-out[2], 0, out[0]] : row.stance === 'blockade' ? unit(world.way ?? out) : out;
  return layLine({ ships }, { at, toward, range, seed: row.system });
}

export const cutFor = (metres, distance, level) => (metres / Math.max(1, distance) >= (CUT_AT[level] ?? CUT_AT.low) ? 'near' : 'far');

export function fleetCost(laid, eye, level, costs = FLEET_TRIS) {
  let triangles = 0;
  let draws = 0;
  const unmeasured = new Set();
  for (const s of laid) {
    const c = costs[s.kind];
    if (!c) {
      unmeasured.add(s.kind);
      continue;
    }
    const d = Math.hypot(s.station[0] - eye[0], s.station[1] - eye[1], s.station[2] - eye[2]);
    let cut = cutFor(s.metres, d, level) === 'near' ? c[level] : c.far;
    if (!cut || cut.absent) {
      unmeasured.add(s.kind);
      cut = c.far && !c.far.absent ? c.far : null;
    }
    if (!cut) continue;
    triangles += cut.triangles;
    draws += cut.draws;
  }
  return { triangles, draws, unmeasured: [...unmeasured] };
}
