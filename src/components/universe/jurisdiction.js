// Whose sector it is, for the law (wanted.js): the chase and the bounty are
// a sector's, the chart's own squares (lib/space/address.js), and the
// Curve, a pocket reached by portal, is one of its own that neighbours
// nothing. A pirate haven (lib/space/regions.js's `haven`) is lawless:
// nothing counts there, and nobody comes. A sector of the Core or a
// neighbourhood goes by that place's name; one out in the Expanse, where only
// a major area has one, by its own number as the chart reads it. Pure, tested in Node.
//
// jurisdictionAt(x, y, z) → { key, cube: [sx, sy, sz] | null, name, lawless }
// jurisdictionOf(key) → the same for a key kept in storage, or null
// inThe(name) → the name inside a sentence ('the Core', 'Hero Reach', 'sector 4, 0, −2')

import { parseSectorKey, sectorAt, sectorKey } from '../../lib/space/address';
import { SECTORS, mapSectorOf } from './layout';
import { areaOf } from './regionOf';
import { CHART_WORDS } from './words';

export const CURVE = Object.freeze({ key: 'curve', cube: null, name: SECTORS.rickmorty.name, lawless: false });

const of = (cube) => {
  const area = areaOf(cube);
  return { key: sectorKey(...cube), cube, name: area.kind === 'region' ? CHART_WORDS.sector(cube) : area.name, lawless: area.id === 'haven' };
};

export function jurisdictionAt(x, y, z) {
  if (mapSectorOf(x, y, z) === 'rickmorty') return CURVE;
  return of(sectorAt(x, y, z));
}

export function jurisdictionOf(key) {
  if (key === CURVE.key) return CURVE;
  const cube = parseSectorKey(key);
  return cube ? of(cube) : null;
}

export const inThe = (name) => String(name ?? '').replace(/^The /, 'the ').replace(/^Sector /, 'sector ');
