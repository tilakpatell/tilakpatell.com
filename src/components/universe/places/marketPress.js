// What a press in a dock's Market tab does, at the moment it's pressed (MarketTab.jsx's thin callers): the tab draws
// all it shows at one moment, its `now`, taken again as the market changes or on its 5 s tick, so a press must not
// take that moment for its own. A contract taken, one delivered, the jobs lapsed and delivered on docking, a unit
// dumped and a haggle's hour, each at the clock's reading as it's pressed. Pure: the market and the clock come in.
//
// takeOffer({ market, economy, crew, room, station, offer, now }) → contracts.js's accept, at now()
// deliverHere({ market, economy, crew, room, station, now }) → contracts.js's deliverAt, at now(): [{ job, paid }]
// onDock({ market, economy, crew, room, station, now }) → { late, done }: the late jobs let go (lapse), then those due
//   here delivered, both at now()
// dumpOne({ market, crew, room, good, n }) → the units dumped (trade.js's jettison: no time in it)
// haggleHour(now) → the hour a haggle's counter is worked in, at now()
// (now: a clock, () => ms; Date.now unless a test's)

import { accept, deliverAt, lapse } from '../market/contracts';
import { jettison } from '../market/trade';

const HOUR_MS = 3600 * 1000;
const clock = () => Date.now();

// (args may carry the tab's own `t`: never taken, the clock's reading is)
export const takeOffer = ({ now = clock, ...args }) => accept({ ...args, t: now() });
export const deliverHere = ({ now = clock, ...args }) => deliverAt({ ...args, t: now() });
export function onDock({ now = clock, ...args }) {
  const t = now();
  return { late: lapse(args.market, t), done: deliverAt({ ...args, t }) };
}
export const dumpOne = ({ market, crew, room, good, n = 1 }) => jettison({ market, crew, room, good, n });
export const haggleHour = (now = clock) => Math.floor(now() / HOUR_MS);
