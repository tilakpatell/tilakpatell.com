// The generated places on the nav map: a destination made into a light row,
// a row into a mark, each kind's levels and rank, and when the chart asks the
// scene again. Pure: the projection's levels and lane 3's ids (places/ids.js),
// no generator. The scene imports this too, and the page takes nothing from
// the scene's side.
//
// A row is light because it is kept. A known place's row is held for the
// whole visit, and a Destination's `src` holds the generator's rows, which
// share their whole sector: kept, a row with one would keep that sector
// alive. So a ChartRow has no `src` and no `about`:
//   { id, place, kind, sub, name, type, at: [x, y, z], color, reach, cube,
//     sector: 'main', generated: true, big, how: 'named' | 'visited' | null,
//     chart: { shape, priority } }
// It is a destination row as findDestinations' `more` takes it, and enough
// for distanceTo and legOf.
//
// A row's chart.priority is the place's own rank, on lane 4a's scale (a system
// 55, a station 38, a planet 36, a moon 34, anything else 20, or its card's).
// Its mark's priority is that less CHARTED.below, so every generated mark
// ranks under every hand-made pickable one (a portal's 30, the lowest): the
// portfolio's places are named first and never buried.
//
// CHARTED: { max (generated rows in the scene's whole answer, and ids a chunk
//   of its work resolves), systems (the systems' share at the neighbourhood
//   level), list (generated rows in the side panel's list), every (seconds
//   between asks for one view), near (the ask's grid, a share of the range),
//   retry (seconds before a failed sector is asked for again), giants (the
//   gargantuans past the loaded sectors at the universe level), keep (light
//   rows the scene keeps for the view), queue (the pool's priority for the
//   chart's sector asks: after every other job), below (the lowest hand-made
//   pickable mark's priority), rim (the places you know past the range,
//   pinned to the rim), widest (the widest view the scene's pool is asked
//   for, the one this lane timed: pulled out past it, the chart asks the
//   pool as it does there) }
// chartRow(dest, { chart, how }) → ChartRow | null: its id lane 3's
//   canonicalPlace's, and null for an id that names no place
// levelsOf(row) → the chart levels it shows at
// markPriority(row) → its mark's priority: its rank less CHARTED.below, 2
//   more for a place visited and 1 for one seen named, under CHARTED.below
// generatedMarks(rows, { pinned }) → marks, one a canonical id, the first
//   kept; a row whose id names no place is left out
// mergeMarks(...lists) → marks, the first of each id kept
// chartQuery(view, { search, preview }) → { focus, range, level, search, key, pool, preview? } | null:
//   range is how far across it reaches round focus, as the chart's circle
//   (a height never takes a place off it), and by the straight line at the
//   system level (the scene's side reads it so: charted/pick.js's offFocus):
//   what is drawn. pool: { focus, range }, what the scene may ask its pool
//   for (charted/sceneChart.js's plan): the same under CHARTED.widest, and
//   past it the ask made at it, round the focus on the widest's grid (so a
//   view wider than 3,000,000 fetches the places within 3,750,000 of its
//   focus, and draws every one it has found that it shows)
//   preview: the in-range sector the visitor explicitly opened for browsing
// nextAsk(last: { key, at }, view, now, options) → a query, or null
// capGenerated(list, n) → every hand-made row and the first n generated
// groupOf(d) → the side panel's group: a generated system's is 'system'

import { parseSectorKey, sectorCentre, sectorKey } from '../../../lib/space/address';
import { FURTHEST, canonicalPlace } from '../places/ids';
import { CHART, levelOf } from './projection';

export const CHARTED = { max: 120, systems: 0.6, list: 60, every: 1, near: 0.25, retry: 30, giants: 6, keep: 480, queue: Infinity, below: 30, rim: 3, widest: 3000000 };

const ALL = CHART.levels.map((l) => l.id);
const NEAR = ['system', 'neighbourhood'];
const CLOSE = ['system'];
const CHARTS = { system: { shape: 'star', priority: 55 }, station: { shape: 'dot', priority: 38 }, planet: { shape: 'dot', priority: 36 }, moon: { shape: 'dot', priority: 34 } };
const OTHER = { shape: 'dot', priority: 20 };
const BONUS = { visited: 2, named: 1 };
// (a planet, moon, station or lattice thing is the system's own detail; a list
// row or a legacy wonder stands out between the systems)
const LEVELS = { planet: CLOSE, moon: CLOSE, station: CLOSE, thing: CLOSE };

const finite3 = (a) => Array.isArray(a) && a.length >= 3 && Number.isFinite(a[0]) && Number.isFinite(a[1]) && Number.isFinite(a[2]);

export function chartRow(dest, { chart = dest?.chart ?? null, how = dest?.how ?? null } = {}) {
  const id = canonicalPlace(dest?.id);
  if (id === null || !finite3(dest.at)) return null;
  const own = Object.hasOwn(CHARTS, dest.place) ? CHARTS[dest.place] : OTHER;
  return {
    id,
    place: dest.place,
    kind: dest.kind,
    sub: dest.sub,
    name: dest.name,
    type: dest.type,
    at: [dest.at[0], dest.at[1], dest.at[2]],
    color: dest.color,
    reach: dest.reach,
    cube: Array.isArray(dest.cube) ? [...dest.cube] : dest.cube,
    sector: 'main',
    generated: true,
    big: dest.big ?? dest.src?.row?.gargantuan === true,
    how: how === 'visited' || how === 'named' ? how : null,
    chart: { shape: chart?.shape ?? own.shape, priority: Number.isFinite(chart?.priority) ? chart.priority : own.priority },
  };
}

export function levelsOf(row) {
  if (row.big) return ALL;
  if (row.place === 'system') return row.how ? ALL : NEAR;
  return Object.hasOwn(LEVELS, row.place) ? LEVELS[row.place] : NEAR;
}

export const markPriority = (row) => Math.min(CHARTED.below - 1, row.chart.priority - CHARTED.below + (Object.hasOwn(BONUS, row.how) ? BONUS[row.how] : 0));

export function generatedMarks(rows, { pinned = false } = {}) {
  const out = [];
  const seen = new Set();
  for (const row of rows ?? []) {
    if (!row) continue;
    const id = canonicalPlace(row.id);
    if (id === null || seen.has(id)) continue;
    seen.add(id);
    const mark = { id, kind: row.kind, name: row.name, type: row.type, at: row.at, color: row.color, reach: row.reach, shape: row.chart.shape, priority: markPriority(row), levels: levelsOf(row), pickable: true, generated: true };
    if (pinned) mark.pinned = true;
    out.push(mark);
  }
  return out;
}

export function mergeMarks(...lists) {
  const out = [];
  const seen = new Set();
  for (const list of lists) {
    for (const m of list ?? []) {
      if (!m || seen.has(m.id)) continue;
      seen.add(m.id);
      out.push(m);
    }
  }
  return out;
}

export function previewSector(key) {
  const cube = parseSectorKey(key);
  if (!cube || cube[1] !== 0 || (!cube[0] && !cube[2])) return null;
  return cube.every((n) => Number.isSafeInteger(n) && Math.abs(n) <= FURTHEST) ? cube : null;
}

export function chartQuery(view, { search = false, preview = null } = {}) {
  if (!view || !finite3(view.focus) || !Number.isFinite(view.range) || !(view.range > 0)) return null;
  const level = levelOf(view.range);
  const at = round(view.focus, view.range);
  const on = search === true;
  const cube = preview && !view.follow && level !== 'universe' ? previewSector(preview) : null;
  let local = null;
  if (cube) {
    const [x, , z] = sectorCentre(...cube);
    if (Math.hypot(x - view.focus[0], z - view.focus[2]) <= view.range) local = sectorKey(...cube);
  }
  const key = `${level}|${at.focus.join(',')}|${at.q}${on ? '|search' : ''}${local ? `|preview:${local}` : ''}`;
  // (past CHARTED.widest the pool is asked as it is there: the chart pulls out to camera.js's reach, four
  // hundred sectors a range, and an ask that went with it would hand the pool every sector holding a place
  // you know. What the scene has found is still drawn by the view's own range, which costs it nothing)
  const wide = view.range > CHARTED.widest ? round(view.focus, CHARTED.widest) : at;
  return { focus: at.focus, range: at.range, level, search: on, key, pool: { focus: wide.focus, range: wide.range }, ...(local ? { preview: local } : {}) };
}

// (the grid is the rounded range's, a quarter of a doubling a step, so a zoom a little either way moves
// neither the focus nor the key, and a drag asks again as often a pixel at every range)
function round(focus, range) {
  const q = Math.round(Math.log2(range) * 4);
  const rounded = 2 ** (q / 4);
  const step = rounded * CHARTED.near;
  // (+ 0 turns -0 into 0, so a key never spells one place two ways)
  return { q, focus: [0, 1, 2].map((i) => Math.round(focus[i] / step) * step + 0), range: Math.max(range, rounded) * (1 + CHARTED.near) };
}

export function nextAsk(last, view, now, options) {
  const q = chartQuery(view, options);
  if (!q) return null;
  return !last || last.key !== q.key || now - last.at >= CHARTED.every ? q : null;
}

export function capGenerated(list, n) {
  let left = n;
  return list.filter((d) => !d.generated || left-- > 0);
}

export const groupOf = (d) => (d.kind === 'star' ? 'system' : d.kind);
