// A jump comes out in sight of the whole planet. The ordinary parking spot
// supplies the day side and the closest safe approach. Try the neighbouring
// bearings if another body occupies the wider orbit.
import { planetDistance, planetHeight } from '../../lib/flight/planetArrival';
import { bodiesAt } from '../expanse/shared/gen';
import { WONDERS } from './deep';
import { atTime } from './places/ids';
import { SOLIDS, clearOf, goalAt, headingTo } from './ship';
import { byId } from './universes';

const planetWonders = new Set();
for (const w of WONDERS) {
  if (['gas-giant', 'ice-giant', 'rogue'].includes(w.kind)) planetWonders.add(w.id);
  w.planets?.forEach((_, i) => planetWonders.add(`${w.id}-${i + 1}`));
}

export function jumpOrbit(id, park, dest, t, aspect = 1) {
  const u = byId(id);
  const planet = dest ? dest.place === 'planet' || dest.place === 'moon' || dest.sub === 'rogue' : (u && u.kind !== 'core' && !u.portal) || planetWonders.has(id);
  if (!planet) return null;
  const body = dest ?? goalAt(id);
  const at = dest ? atTime(dest, t) : body.at;
  const moons = dest?.place === 'planet' ? dest.src.row.moonList ?? [] : [];
  const d = Math.max(planetDistance(body.r, aspect), Math.hypot(park.x - at[0], park.z - at[2]), ...moons.map((m) => m.orbit + clearOf(m.radius)));
  const y = at[1] + planetHeight(d);
  const bearing = Math.atan2(park.z - at[2], park.x - at[0]);
  const solids = dest ? [...(dest.solids ?? []), ...(dest.src?.system ? bodiesAt(dest.src.system, t) : [])] : SOLIDS;
  for (let i = 0; i < 32; i++) {
    const angle = bearing + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 16;
    const x = at[0] + d * Math.cos(angle);
    const z = at[2] + d * Math.sin(angle);
    if (solids.some((s) => s.id !== id && Math.hypot(x - s.at[0], y - s.at[1], z - s.at[2]) < clearOf(Math.max(s.r, s.reach ?? 0)))) continue;
    return { x, y, z, heading: headingTo(at[0] - x, at[2] - z), orbit: Math.hypot(d, y - at[1]) };
  }
  return null;
}
