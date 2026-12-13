// The traders' errands (the R6 design's "the day has events"): the three
// couriers the other worlds know (../world/town/errands.js's COURIERS: Pim,
// Odalie and Unit Forty, models of the site's own) visit the Citadel, two
// up on the concourse and Odalie down in Mortytown. Ask one and it hands
// Rick a parcel for a drop on the other level, so it's a ride in the lift
// either way, on a clock. At the drop, on its level, in time, and it's
// delivered; out of time, it goes back. The clock runs only while he's on
// his feet (the caller steps it then: not in the lift, nor at a door's
// game), and always allows the walk at a run with time over (proved in
// proofs/Proofs/Traders.lean). Pure, tested.
//
//   TRADERS                    { id, name, where, x, z, face, give(to) }, as COURIERS has them
//   DROPS                      { id, name, where, x, z }, the parcels' addresses
//   TRADE                      the clock's numbers
//   timeFor(trader, drop)      → seconds on the clock
//   newTrade(seed) → trade;  stepTrade(trade, { ask, where, at }, dt) → { trade, events }
//     ask: a trader's index, asked this frame; where: the level Rick's on; at: his { x, z }
//     events: start { trader, drop, s } | busy | delivered { trader, drop, t, spare } | late { trader, drop }

import { COURIERS } from '../world/town/errands';
import { spot } from './layout';
import { EXIT, START, FRONT } from './mortytown';

// where each stands, and what each says handing a parcel over (the site's own lines)
const STANDS = {
  'courier-wheel': { where: 'concourse', x: -9, z: 30, face: -Math.PI / 2, give: (to) => `Pim: “Down to ${to}, in Mortytown. The lift’s quicker than my wheel, and I’ve a crate of spokes to see to.”` },
  'courier-moth': { where: 'mortytown', x: 15, z: 8.2, face: Math.PI / 2, give: (to) => `Odalie: “This one’s for ${to}, up on the concourse. Mind the lift doors. They bite.”` },
  'courier-crate': { where: 'concourse', x: 20, z: -24, face: (Math.PI * 3) / 4, give: (to) => `Unit Forty: “Parcel for ${to}, Mortytown. Stamped, sealed, timed. The stamp does not wait.”` },
};
export const TRADERS = COURIERS.map((c) => ({ id: c.id, name: c.name, model: c.model, clip: c.clip ?? null, height: c.height, ...STANDS[c.id] }));

// the addresses: up on the concourse, and down Mortytown's shopfronts
export const DROPS = [
  { id: 'customs', name: 'the Customs desk', where: 'concourse', x: 3.4, z: 25.4 },
  { id: 'kiosk-n', name: 'the kiosk by the Council steps', where: 'concourse', x: 10.5, z: -10.5 },
  { id: 'kiosk-s', name: 'the kiosk by the day care', where: 'concourse', x: -8.8, z: 12.3 },
  { id: 'noodles', name: 'the noodle bar', where: 'mortytown', x: -12, z: FRONT - 1.4 },
  { id: 'laundry', name: 'the laundromat', where: 'mortytown', x: 21, z: FRONT - 1.4 },
  { id: 'pawn', name: 'the pawnshop', where: 'mortytown', x: -45, z: FRONT - 1.4 },
  { id: 'news', name: 'the news stand', where: 'mortytown', x: 40, z: -(FRONT - 1.4) },
];

// seconds every clock starts with; the pace it allows (m/s: Rick runs at
// 6.2, so there's time over); how near the drop is near enough
export const TRADE = Object.freeze({ base: 15, pace: 4.5, reach: 2 });

// the way there: to the lift on this level, out of it on the other, and on to the drop
const LIFT_UP = spot('mortytown');
const leg = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const liftOn = (where) => (where === 'concourse' ? LIFT_UP : EXIT);
const outOn = (where) => (where === 'concourse' ? LIFT_UP : START);
export const timeFor = (trader, drop) => Math.ceil(TRADE.base + (leg(trader, liftOn(trader.where)) + leg(outOn(drop.where), drop)) / TRADE.pace);

function rand(state) {
  const s = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s >>> 0];
}

export const newTrade = (seed = 1) => ({ phase: 'idle', rng: seed >>> 0 || 1, trader: null, drop: null, last: null, t: 0, s: 0, n: 0 });

export function stepTrade(prev, { ask = null, where = null, at = null } = {}, dt = 1 / 60) {
  const trade = { ...prev };
  const events = [];
  const step = Math.max(0, dt);
  if (trade.phase === 'idle') {
    const tr = TRADERS[ask];
    if (!tr) return { trade, events };
    const pool = DROPS.filter((d) => d.where !== tr.where && d.id !== trade.last);
    const [v, rng] = rand(trade.rng);
    const d = pool[Math.floor(v * pool.length)];
    Object.assign(trade, { phase: 'run', rng, trader: ask, drop: d.id, t: 0, s: timeFor(tr, d) });
    events.push({ type: 'start', trader: ask, drop: d.id, s: trade.s });
    return { trade, events };
  }
  if (ask != null) events.push({ type: 'busy' });
  trade.t += step;
  const d = DROPS.find((x) => x.id === trade.drop);
  if (at && where === d.where && leg(at, d) <= TRADE.reach && trade.t <= trade.s) {
    trade.n += 1;
    events.push({ type: 'delivered', trader: trade.trader, drop: d.id, t: trade.t, spare: Math.floor(trade.s - trade.t) });
    Object.assign(trade, { phase: 'idle', last: d.id, trader: null, drop: null });
  } else if (trade.t >= trade.s) {
    events.push({ type: 'late', trader: trade.trader, drop: d.id });
    Object.assign(trade, { phase: 'idle', last: d.id, trader: null, drop: null });
  }
  return { trade, events };
}

// where Rick asks one (E within reach), what the prompt says, and the solid
// each stands as, for his walker, by level
export const traderSpots = (where) => TRADERS.filter((t) => t.where === where).map((t) => ({ id: t.id, x: t.x, z: t.z, r: 2.4 }));
export const TRADER_PROMPTS = Object.fromEntries(TRADERS.map((t) => [t.id, { name: t.name, act: 'Ask for an errand' }]));
export const traderSolids = (where) => TRADERS.filter((t) => t.where === where).map((t) => ({ id: t.id, kind: 'circle', x: t.x, z: t.z, r: 0.55 }));
export const isTrader = (id) => TRADERS.some((t) => t.id === id);

// what's said (the narrator's, but each trader's own as it hands one over)
export const TRADE_WORDS = Object.freeze({
  busy: (to) => `One parcel at a time: ${to} is still waiting.`,
  delivered: (to, spare) => `Delivered to ${to}, with ${spare} ${spare === 1 ? 'second' : 'seconds'} to spare.`,
  late: (to, who) => `Too late for ${to}. The parcel goes back to ${who}.`,
});
const dropOf = (id) => DROPS.find((d) => d.id === id);

// the HUD's chip while a parcel's on: where to, and the seconds left
export const tradeChip = (trade) => (trade?.phase === 'run' ? { to: dropOf(trade.drop).name, left: Math.max(0, Math.ceil(trade.s - trade.t)) } : null);

// A frame of it, on the World's sim `s` ({ trade, tradeAsk, mode, where, h }):
// the ask E made, the clock on while he's on his feet, what's said, and a
// delivery paid and timed as a shift (./shifts.js's `errand`, through
// `worked(id, seconds, again)`)
export function runTrade(s, dt, { say, worked }) {
  const ask = s.tradeAsk ?? null;
  s.tradeAsk = null;
  const onFoot = s.mode === 'walk';
  if (!onFoot && ask == null) return;
  const { trade, events } = stepTrade(s.trade, { ask, where: s.where, at: s.h }, onFoot ? dt : 0);
  s.trade = trade;
  for (const e of events) {
    if (e.type === 'start') say(TRADERS[e.trader].give(dropOf(e.drop).name));
    else if (e.type === 'busy') say(TRADE_WORDS.busy(dropOf(trade.drop).name), true);
    else if (e.type === 'delivered') {
      worked('errand', e.t, true);
      say(TRADE_WORDS.delivered(dropOf(e.drop).name, e.spare));
    } else if (e.type === 'late') say(TRADE_WORDS.late(dropOf(e.drop).name, TRADERS[e.trader].name), true);
  }
}
