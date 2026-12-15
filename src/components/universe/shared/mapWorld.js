// The map's world for a page that is not the map, to hand the canvas over to: a ship coming back
// up off a generated planet's ground. The map is made with the few props it needs to start: the
// ship flown, fitted as the yard keeps it (../heroShip.js's heroFit), and where it starts, over the
// planet just left and climbing on (`risen`: ../arrival/rise.js). The universe's page adopts the
// world as it comes up and gives it the rest of its props then (runtime/useWorld.js), as the
// galaxy's surface hands its system over (pages/GalaxySurface.jsx's flyOut).
//
// No ship picked yet is no world: the universe's page asks for one first (StartChoice), so the
// page going goes by the route as before. Nor is a link to anything but a generated place.
//
//   mapWorld(path, { reduced, store }) → Promise<{ module, props } | null>
//     path: the universe's link to go back to ('/universe/E:…', lib/view.js's universePathFor)

import { local } from '../../../lib/hooks';
import { SHIP_KEY, parseShip } from '../crews';
import { canonicalPlace } from '../places/ids';
import { readSaves } from '../shipyard/yardPage';
import { heroFit } from '../heroShip';

const PREFIX = '/universe/';

export async function mapWorld(path, { reduced = false, store = local } = {}) {
  const ship = parseShip(store.get(SHIP_KEY));
  const place = typeof path === 'string' && path.startsWith(PREFIX) ? canonicalPlace(decodeURIComponent(path.slice(PREFIX.length))) : null;
  if (!ship || !place) return null;
  const { build, loadout } = heroFit(ship, readSaves());
  const { default: module } = await import('../module');
  return { module, props: { reduced, selected: null, ship, loadout, build, startAt: place, risen: true, frozen: false, charting: false } };
}
