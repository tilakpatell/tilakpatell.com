// Where the cockpit's launch goes on to, when it isn't just anywhere on the
// map. Rick's cruiser goes through his portal into his dimension, the Curve
// (cockpit/vehicles.js's `arrive`: 'curve'), and the Curve is a page of its
// own: the launch goes straight there under the cruiser's flume, which is
// that page's loading, never through the map (components/launch). A sector
// with no page of its own is noted at the flash for the map to take, once,
// whether it was already up (it hears 'tp:arrive') or comes up after.
//
// awayPath(sector) → the page a launch goes straight on to ('/curve'), or
//   null for the map
// noteArrival(sector) → kept for a little while, for this tab
// takeArrival() → the sector, or null (gone once taken, or gone stale)
// setAwayCover(on); awayCovered() → whether the launch covers the page it
//   goes on to now (from its cruise, where it goes there, to its flash);
//   onAwayCover(fn) → off, fn on each change. The page's loading card stays
//   down under it (pages/Curve.jsx), and comes up only where the launch lets
//   go before the page has drawn.

import { safeStorage, subscribeSet, writeJson } from './storeBus';

const KEY = 'tp-arrive-sector';
const FRESH = 20000;
const PAGES = { curve: '/curve' };

export const awayPath = (sector) => (typeof sector === 'string' && Object.hasOwn(PAGES, sector) ? PAGES[sector] : null);

export function noteArrival(sector) {
  writeJson(safeStorage('session'), KEY, sector ? { sector, at: Date.now() } : undefined);
}

export function takeArrival() {
  try {
    const store = safeStorage('session');
    const raw = store?.getItem(KEY);
    if (!raw) return null;
    store.removeItem(KEY);
    const v = JSON.parse(raw);
    return v && typeof v.sector === 'string' && Date.now() - v.at < FRESH ? v.sector : null;
  } catch {
    return null;
  }
}

let covered = false;
const watching = new Set();

export const awayCovered = () => covered;

export function setAwayCover(on) {
  const next = Boolean(on);
  if (next === covered) return;
  covered = next;
  for (const fn of [...watching]) fn(covered);
}

export const onAwayCover = (fn) => subscribeSet(watching, fn);
