// A spot on the chart's open plane as somewhere to go. The Expanse names
// only its major areas on the nav map (it goes on for ever: areaMarks.js),
// so the plane itself is what's picked: a click that lands on no place picks
// the star system of the sector under the hand, a major area's name the one
// at its middle, and the map times it and sends the ship there like any
// other generated place. Pure:
// the projection, the address and lane 3's ids, never the generator (the
// scene finds the place: NavMap.jsx's fetchPlace).
//
// Which system: the one on the chart nearest the hand, of those in that
// sector (close in, where its systems are lit); else the sector's first,
// on the disc's own layer, which every sector past the Core's has (the
// generator's legacy systems: 8 to 24 a sector on sy 0, expanse/gen/sector.js).
// The Core's own sector has none to stand for it: its places are hand-made,
// each with a button of its own.
//
// spotAt(view, frame, [x, y]) → [x, y, z] on the focus's level under the
//   stage's point, or null over the horizon (no plane under the hand) or
//   for a point that isn't two finite numbers
// spotPick(at, marks) → the id of the place a click there picks, or null
//   (the Core's sector, a sector past what an id can name, no point)
// spotNear(at, ship) → whether the spot is in the ship's own sector of the
//   plane: near enough to drive to (NavMap.jsx sends the ship there by the
//   helm, chart/useHelm.js, and picks a system only for a sector further off)
// spotRow(id) → the light row of a system the scene hasn't found yet: its
//   sector for a name, at its sector's middle, so the card and the sight
//   have something to show while its course is plotted; null for an id
//   that's no system's

import { parseSpaceId, sectorAt, sectorCentre, spaceId } from '../../../lib/space/address';
import { canonicalPlace } from '../places/ids';
import { CHART_WORDS } from '../words';
import { horizonOf } from './camera';
import { unproject } from './projection';

const HORIZON = 0.02; // (this far under the horizon, in ranges on the stage, the plane is a sliver: no spot there)

export function spotAt(view, frame, point) {
  const [x, y] = Array.isArray(point) ? point : [];
  if (!view || !frame || !Number.isFinite(x) || !Number.isFinite(y) || !(frame.r > 0)) return null;
  const u = (x - frame.cx) / frame.r;
  const v = (y - frame.cy) / frame.r;
  if (view.lens === 'camera') {
    const h = horizonOf(view);
    if (h !== null && v <= h + HORIZON) return null;
  }
  const at = unproject(view, [u, v]);
  return at.every(Number.isFinite) ? at : null;
}

const isSystem = (p) => p.system !== undefined && p.planet === undefined;

export function spotPick(at, marks = []) {
  if (!Array.isArray(at) || !Number.isFinite(at[0]) || !Number.isFinite(at[2])) return null;
  const [sx, , sz] = sectorAt(at[0], 0, at[2]);
  if (!sx && !sz) return null;
  let best = null;
  for (const m of Array.isArray(marks) ? marks : []) {
    const p = m?.generated === true && Array.isArray(m.at) ? parseSpaceId(m.id) : null;
    if (!p || !isSystem(p) || p.sx !== sx || p.sz !== sz) continue;
    const d = Math.hypot(m.at[0] - at[0], m.at[2] - at[2]);
    if (!best || d < best.d) best = { id: m.id, d };
  }
  return best ? canonicalPlace(best.id) : canonicalPlace(spaceId([sx, 0, sz], 0));
}

export function spotNear(at, ship) {
  if (!Array.isArray(at) || !Number.isFinite(at[0]) || !Number.isFinite(at[2]) || !ship || !Number.isFinite(ship.x) || !Number.isFinite(ship.z)) return false;
  const [ax, , az] = sectorAt(at[0], 0, at[2]);
  const [sx, , sz] = sectorAt(ship.x, 0, ship.z);
  return ax === sx && az === sz;
}

export function spotRow(id) {
  const canon = canonicalPlace(id);
  const p = canon ? parseSpaceId(canon) : null;
  if (!p || !isSystem(p)) return null;
  const cube = [p.sx, p.sy, p.sz];
  return { id: canon, place: 'system', kind: 'star', name: CHART_WORDS.sector(cube), type: CHART_WORDS.spot, at: sectorCentre(...cube), color: '#9fd8ff', reach: 0, cube, sector: 'main', generated: true, big: false, how: null, chart: { shape: 'star', priority: 55 } };
}
