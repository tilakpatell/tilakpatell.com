// The star a generated planet goes round, for its sky (./skyLook.js): read
// from the generator by the planet's own id, so a row kept from the
// universe's page and one made here name the same star. A moon's is its
// planet's; a rogue world, alone between the stars, has none, and neither
// has anything the fifty's roster flies.
//
//   starOf(spec) → { color: '#rrggbb', size (map units), class } | null

import { placeOf } from '../gen/space.js';
import { UNIVERSE } from '../gen/seed.js';
import { parseSpaceId } from '../../../lib/space/address.js';
import { canonicalId } from '../../../lib/land/flight/expanse';

export function starOf(spec) {
  const canon = canonicalId(spec?.id);
  const a = canon && parseSpaceId(canon);
  if (!a || a.system === undefined) return null;
  // (a moon's id is its planet's and one part more)
  const planet = a.moon === undefined ? canon : canon.slice(0, canon.lastIndexOf(':'));
  const star = placeOf(UNIVERSE, planet)?.sector?.systems?.[a.system]?.star;
  return star ? { color: star.color, size: star.size, class: star.class } : null;
}
