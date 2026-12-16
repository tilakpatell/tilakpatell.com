// The star a generated planet goes round, for its sky (./skyLook.js): read
// from the generator by the planet's own id, so a row kept from the
// universe's page and one made here name the same star. A moon's is its
// planet's; a rogue world, alone between the stars, has none, and neither
// has anything the authored roster flies, unless Astra draws it (a named world: its base's star; a planet
// opened by its Astra address: its own system's star in Astra).
//
// A binary's or trinary's companions (../gen/companions.js) come with it: each
// where it stands off its star as seen from the planet, at the shared clock's
// start (they keep their places off the sun as the day turns it, ./skyLook.js).
//
//   starOf(spec) → { color: '#rrggbb', size (map units), class, companions } | null
//   companions: [{ color, class, angle (radians off its star in the planet's sky), side (±1: which
//     way along the planet's year, seen from its north), k (its disc's size against its star's) }]

import { companionAt, companionsOf } from '../gen/companions.js';
import { orbitAt } from '../gen/orbits.js';
import { placeOf } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import { parseSpaceId } from '../../../lib/space/address.js';
import { systemAtNumber } from '../../../lib/space/families';
import { canonicalId } from '../../../lib/land/flight/expanse';
import { namedRow } from '../../../lib/land/flight/namedAstra.js';
import { NAMED } from '../../../lib/land/flight/namedSpec.js';
import { starOf as astraStarOf } from '../gen/astraSystems.js';

export function starPlace(spec) {
  const canon = canonicalId(spec?.id);
  const a = canon && parseSpaceId(canon);
  if (!a || (a.system === undefined && a.wonder === undefined)) return null;
  // (a moon's id is its planet's and one part more)
  const planet = a.moon === undefined ? canon : canon.slice(0, canon.lastIndexOf(':'));
  const place = placeOf(UNIVERSE, planet);
  if (!place) return null;
  const system = a.system === undefined ? null : systemAtNumber(place.sector, a.system);
  return { system, row: place.row };
}

// (a named world Astra draws, lib/land/flight/namedSpec.js: its id is the site's, not a space id, and it goes
// round its base's star, the one Astra lights its ground by)
// A planet Astra hosts that no map system names (opened by its Astra address, u1:mw:<system>:<planet>) goes
// round its own system's star in Astra, the one Astra lights its ground by: without it the sky's look had no
// sun, and the flight's frame failed on it each time Astra's light arrived
function namedStar(spec) {
  if (!spec?.hosted) return null;
  const address = String(spec.address ?? '');
  const base = address.startsWith(NAMED) ? namedRow(spec.id)?.base : address;
  const star = base && astraStarOf(base.split(':').slice(0, 3).join(':'));
  return star ? { color: star.color, size: star.size, class: star.class, companions: [] } : null;
}

export function starOf(spec, source = starPlace(spec)) {
  const star = source?.system?.star;
  if (!star) return namedStar(spec);
  return { color: star.color, size: star.size, class: star.class, companions: companionsSeen(source.system, source.row) };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);

// each companion as the planet sees it at the clock's start: how far off its star, which way, how big
function companionsSeen(system, planet) {
  const cs = companionsOf(system);
  if (!cs.length || !planet) return [];
  const at = planet.centre ? orbitAt(planet, 0) : planet.at;
  const toStar = sub(system.at, at);
  const dStar = len(toStar);
  return cs.map((c) => {
    const toC = sub(companionAt(c, system, 0), at);
    const dC = len(toC);
    const angle = Math.acos(Math.max(-1, Math.min(1, (toStar[0] * toC[0] + toStar[1] * toC[1] + toStar[2] * toC[2]) / (dStar * dC))));
    // (the turn from its star to it about the map's up: the way the planets go round, anticlockwise from above)
    const side = toStar[2] * toC[0] - toStar[0] * toC[2] >= 0 ? 1 : -1;
    return { color: c.color, class: c.class, angle, side, k: (c.size / dC) / (system.star.size / dStar) };
  });
}
