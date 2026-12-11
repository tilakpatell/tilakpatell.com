import { sightClear } from '../../middleearth/towns/walker';
import { COLLIDERS, WALLS } from './layout';
import { COLLIDERS as TOWN_SOLIDS, WALLS as TOWN_WALLS } from './mortytown';

export const LOCO_NAMES = { 'loco-a': 'The Loco with the face tattoo', 'loco-b': 'The Loco in the white T-shirt', 'loco-c': 'The Loco in the vest' };

// Each record belongs to one rendered figure for the duration of a visit.
// The position stays live as its model walks or moves between crowds.
export function resident(id, name, kind, group, line, options = {}) {
  return { id, name, kind, position: group.position, available: () => group.visible, line, ...options };
}

export function nearbyResident(groups, hero, where, { face = false, lock = null, red = false } = {}) {
  const town = where === 'mortytown';
  let candidate = null;
  let distance = 3;
  let authored = null;
  let authoredDistance = 3;
  for (const rows of groups) for (const row of rows ?? []) {
    if (!row.available() || (!town && red && row.trader)) continue;
    const { x, z } = row.position;
    const dx = x - hero.x, dz = z - hero.z;
    const d = Math.hypot(dx, dz);
    const takeAuthored = !face && row.authored && d < authoredDistance;
    if (d >= 3 || (!takeAuthored && d >= distance && row.id !== lock)) continue;
    if (face && d > 0.6 && dx * Math.cos(hero.face) - dz * Math.sin(hero.face) < d * 0.25) continue;
    if (!sightClear(hero.x, hero.z, x, z, town ? TOWN_SOLIDS : COLLIDERS, town ? TOWN_WALLS : WALLS)) continue;
    if (row.id === lock) return row;
    if (takeAuthored) { authored = row; authoredDistance = d; }
    if (d < distance) { candidate = row; distance = d; }
  }
  return authored ?? candidate;
}

export function locoLine(loco) {
  if (loco?.state === 'following') return 'I’m coming. Walk me over there.';
  if (loco?.state === 'delivered') return 'Ask Cop Morty. I already told him everything.';
  return 'You didn’t see me down here, Rick.';
}
