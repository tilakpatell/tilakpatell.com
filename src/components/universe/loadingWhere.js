// Where the map's loading page says the ship is bound (UniverseLoading.jsx),
// so its chart is of where you will be when it lifts: the Curve's own chart
// for a ship left in the Curve, a pocket universe's for a pocket, a mark at
// the world a link names. Pure (no three.js, no React): it reads what the
// page knows before the scene does, in the order the scene's spawn takes it
// (arrival/start.js's startPlan), so the two agree:
// - the page's pick (`selected`, /universe/marvel): parked at it
// - a link (`link`, the page's startAt: /universe/aurelia, a generated
//   place's /universe/E:…): beside it
// - a pocket universe (`pocket`, its name): nothing is saved there, so it
//   starts at the home system's edge
// - where you left off (`saved`, arrival/where.js's readSaved), in the shared
//   universe
// - the arrival: the home system's edge, on the side a ship starts (regions.js's
//   home hub)
// A save the scene finds unclear (in a world's air: where.js's clearToResume)
// is parked off its place instead, which is the same spot on the chart.
//
// loadingWhere({ selected, link, pocket, saved, universe }) → Where
//   selected, link: ids, or null; pocket: a pocket universe's name, or null in
//   the shared one; saved: a save as stored (read again here: anything else is
//   none); universe: the seed a generated place's name is read in
// Where = { kind: 'bound' | 'pocket' | 'resume' | 'arrival', chart: 'universe' | 'curve',
//   at: [x, y, z] (map units), id: the place's id or null, name: its name or null }
// wordsOf(where, pocket) → { title, kicker, tag }: the page's title (what it
//   charts), the line over it (where the ship is bound) and the mark's tag
// inLine(name) → the name as it reads mid-sentence (“the Maw”, “near the Maw”)

import { LEAD, UNIVERSE, leadSystem } from '../expanse/shared/gen';
import { parseSpaceId, sectorCentre, spaceId } from '../../lib/space/address';
import { HOME_RADIUS, LAID, SECTORS, mapSectorOf } from './layout';
import { destinationById } from './nav';
import { regionAt } from './regions';
import { readWhere, shipOfWhere } from './arrival/where';
import { LOADING_WORDS } from './words';

// (the home system's edge on the side a ship starts: regions.js's home hub)
export const HOME_EDGE = Object.freeze([0, 0, HOME_RADIUS + 240]);

const chartOf = (at) => (mapSectorOf(...at) === 'rickmorty' ? 'curve' : 'universe');

// a generated place's name and where it is: a system among its sector's first
// LEAD as the sky names it (space.js's leadSystem), else its sector's middle
const generated = (universe) => (canon) => {
  const p = parseSpaceId(canon);
  if (!p) return null;
  const sys = p.system !== undefined && p.system < LEAD ? leadSystem(universe, spaceId([p.sx, p.sy, p.sz], p.system)) : null;
  return sys ? { name: sys.name, at: sys.at } : { name: null, at: sectorCentre(p.sx, p.sy, p.sz) };
};

// a place by its id, where it was laid (a world goes round its star; the chart is drawn where each was laid)
function placeOf(id, universe) {
  if (typeof id !== 'string') return null;
  let d = null;
  try {
    d = destinationById(id, { place: generated(universe) });
  } catch {
    d = null;
  }
  if (!d?.at) return null;
  return { at: [...(LAID[id] ?? d.at)], name: d.name ?? null };
}

const trusted = (value) => {
  if (value == null) return null;
  try {
    return readWhere(value);
  } catch {
    return null;
  }
};

const homeName = 'the home system';
// (where a ship left off with no place of its own: the Curve, the home system, the region it's in, or nowhere named)
function nameAt(at) {
  if (chartOf(at) === 'curve') return SECTORS.rickmorty.name;
  if (Math.hypot(at[0], at[2]) <= HOME_RADIUS * 2) return homeName;
  const region = regionAt(...at);
  return region ? (region.id === 'home' ? homeName : region.name) : null;
}

export function loadingWhere({ selected = null, link = null, pocket = null, saved = null, universe = UNIVERSE } = {}) {
  for (const id of [selected, link]) {
    if (!id) continue;
    const p = placeOf(id, universe);
    if (p) return { kind: 'bound', chart: chartOf(p.at), at: p.at, id, name: p.name };
  }
  if (pocket) return { kind: 'pocket', chart: 'universe', at: [...HOME_EDGE], id: null, name: null };
  const where = trusted(saved);
  if (where) {
    const s = shipOfWhere(where);
    const at = [s.x, s.y, s.z];
    const known = where.place ? placeOf(where.place, universe) : null;
    return { kind: 'resume', chart: chartOf(at), at, id: where.place ?? null, name: known?.name ?? nameAt(at) };
  }
  return { kind: 'arrival', chart: 'universe', at: [...HOME_EDGE], id: null, name: null };
}

export const inLine = (name) => (typeof name === 'string' && name ? name.replace(/^(The|Near) /, (m) => m.toLowerCase()) : null);

export function wordsOf(where, pocket = null) {
  const W = LOADING_WORDS;
  const title = where.chart === 'curve' ? W.curve : pocket ? W.pocket(pocket) : W.universe;
  const name = inLine(where.name);
  const line = where.kind === 'bound' ? W.bound(name) : where.kind === 'resume' ? W.back(name) : where.kind === 'arrival' ? W.arrive : null;
  const kicker = [pocket ? W.pocketKicker : null, line].filter(Boolean).join(' · ');
  const tag = where.kind === 'resume' ? W.tags.resume : where.kind === 'bound' ? (where.name ?? W.tags.bound) : W.tags.arrive;
  return { title, kicker, tag };
}
