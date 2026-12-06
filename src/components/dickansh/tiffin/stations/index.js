// The kitchen's stations, by kind. createStation(kind, dish, opts) makes one
// for a dish (its id or its DISHES entry): the station it is cooked at, or
// the plating table for any dish. STATION_KINDS lists them in the kitchen's
// order; stationOf(dish) says where a dish is cooked. Each station's own
// file says its steps and its view(); ./kit.js and ./steps.js say what
// they share.

import { DISHES } from '../menu';
import { create as coffee } from './coffee';
import { create as fryer } from './fryer';
import { create as plating } from './plating';
import { create as steamer } from './steamer';
import { create as stove } from './stove';
import { create as tawa } from './tawa';

const MAKERS = { tawa, steamer, fryer, stove, plating, coffee };
export const STATION_KINDS = Object.keys(MAKERS);

export const stationOf = (dish) => (typeof dish === 'string' ? DISHES[dish] : dish)?.station ?? null;

export function createStation(kind, dish, opts = {}) {
  const d = typeof dish === 'string' ? DISHES[dish] : dish;
  if (!MAKERS[kind]) throw new Error(`no station ${kind}`);
  if (!d) throw new Error(`no dish ${dish}`);
  if (kind !== 'plating' && d.station !== kind) throw new Error(`${d.id} is not made at the ${kind}`);
  return MAKERS[kind](d, opts);
}

export { autoplay, tone, GOLDEN } from './kit';
