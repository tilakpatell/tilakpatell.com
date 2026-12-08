// The kitchen's stations, by kind, each free (./free.js says the shape
// they share): createStation(kind, { open, seed }) makes one, empty, for a
// day's dishes open. STATION_KINDS lists them in the kitchen's order;
// stationOf(dish) says where a dish is cooked; judgeFood(food, dishId)
// judges a food off a station against a dish (0 if it isn't made there).
// Each station's own file says what's out on it and how it's judged.

import { DISHES } from '../menu';
import { create as coffee, judge as coffeeJudge } from './coffee';
import { create as fryer, judge as fryerJudge } from './fryer';
import { create as plating } from './plating';
import { create as steamer, judge as steamerJudge } from './steamer';
import { create as stove, judge as stoveJudge } from './stove';
import { create as tawa, judge as tawaJudge } from './tawa';

const MAKERS = { tawa, steamer, fryer, stove, plating, coffee };
export const JUDGES = { tawa: tawaJudge, steamer: steamerJudge, fryer: fryerJudge, stove: stoveJudge, coffee: coffeeJudge };
export const STATION_KINDS = Object.keys(MAKERS);

export const stationOf = (dish) => (typeof dish === 'string' ? DISHES[dish] : dish)?.station ?? null;

export function createStation(kind, opts = {}) {
  if (!MAKERS[kind]) throw new Error(`no station ${kind}`);
  return MAKERS[kind](opts);
}

export function judgeFood(food, dishId) {
  const d = DISHES[dishId];
  if (!food || !d || d.station !== food.kind || !JUDGES[food.kind]) return { total: 0, parts: {}, notes: [`Not ${d?.name.toLowerCase() ?? 'that'}`] };
  return JUDGES[food.kind](food.facts, d);
}

export { tone, GOLDEN } from './kit';
