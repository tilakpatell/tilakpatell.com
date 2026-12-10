// Where the galaxy opens when its address names no system: the one you were
// last in (pages/Galaxy.jsx keeps it here), else Tatooine, its first. The
// gate’s crossing flies over the galaxy to it on the way in
// (hyperspace3d/crossingFlyover.js, by shared/gateway.js), so it reads the
// systems’ lit marks only, not the systems themselves.
//
// LAST_KEY: the stored system’s key
// openingMark(read) → the id of the lit mark the galaxy opens by (one with
//   none of its own, a wild system, is Tatooine’s: out on the Outer Rim)

import { local } from '../../lib/hooks';
import { SYSTEM_MARKS } from './names';

export const LAST_KEY = 'tp-galaxy-system';

export function openingMark(read = () => local.get(LAST_KEY)) {
  const id = read();
  return typeof id === 'string' && Object.hasOwn(SYSTEM_MARKS, id) ? id : 'tatooine';
}
