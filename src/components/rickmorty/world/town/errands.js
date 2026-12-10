// The town's errands: three couriers of the site's own (Pim, a parcel
// creature on one wheel; Odalie, a moth who carries the post; Unit Forty, a
// crate on treads, their models scripts/meshy-couriers.mjs's) stand on the
// main road's pavements. Talk to one (the street's `courier1` to `courier3`
// actions) and it hands Morty a parcel for one of the town's houses, on a
// clock: the escape clock on the HUD's meter, the house's doorstep the map's
// goal ring. At the doorstep in time it's delivered; out of time the parcel
// goes back. Three delivered in a visit is the `errands` thing done. The
// clock always leaves time to run it (proofs/Proofs/Errands.lean). Pure,
// stepped every frame by ../street.js; tested in Node.
//
//   newErrands(seed) → errands
//   stepErrands(errands, { ask, at }, dt) → errands   ask: a courier's index, asked this frame; at: Morty's { x, z } on foot
//     events: start { courier, house, s } | busy | delivered { spare, n } | done | late
//   errandReadout(errands) → { on, kind, vitals, line }   for the HUD's meter
//   errandGoal(errands) → { x, z } of the doorstep, for the map's goal ring
//   doorOf(house) → { x, z } just in front of its door;  addressOf(house) → its address
//   timeFor(from, to) → the clock, seconds, for a parcel from a courier's stop to a doorstep

import { COURIER_STOPS, TOWN_HOUSES } from './plan';

export const ERRANDS = Object.freeze({
  base: 12, // seconds every clock starts with, for a breath and a turn or two
  pace: 5, // m/s the clock allows along the streets (Morty runs at 7)
  reach: 2.2, // how near the doorstep Morty comes to deliver
  step: 1.4, // metres in front of the door the doorstep is
  need: 3, // delivered in a visit for the thing to be done
  low: 0.25, // the share of the clock left at which the meter warns
});

// the three, where they stand (the main road's pavements), and what each says
// handing a parcel over (`give`); `model`: the file the street loads
const stopOf = (i) => ({ spot: COURIER_STOPS[i].id, stop: { x: COURIER_STOPS[i].x, z: COURIER_STOPS[i].z }, face: COURIER_STOPS[i].face, r: COURIER_STOPS[i].r });

export const COURIERS = [
  { id: 'courier-wheel', name: 'Pim', model: '/models/gen3d/courier-wheel.glb', height: 1.5, ...stopOf(0), give: (to) => `Pim: “Parcel for ${to}. I’d take it myself, but I’ve one wheel and four more stops.”` },
  { id: 'courier-moth', name: 'Odalie', model: '/games/meshy/courier-moth.glb', clip: '/games/meshy/courier-moth-idle.glb', height: 1.9, ...stopOf(1), give: (to) => `Odalie: “Signed, sealed and only a little dusty. ${to}, please, before the clock runs down.”` },
  { id: 'courier-crate', name: 'Unit Forty', model: '/models/gen3d/courier-crate.glb', height: 1.6, ...stopOf(2), give: (to) => `Unit Forty: “Parcel logged for ${to}. Your hand is stamped. The ink fades, so do hurry.”` },
];

export const WORDS = Object.freeze({
  delivered: (to, spare) => `Delivered to ${to} with ${spare} seconds to spare.`,
  late: (to, who) => `Too late for ${to}. The parcel goes back to ${who}.`,
  busy: (to) => `One parcel at a time: ${to} is still waiting.`,
  done: `Three parcels delivered. The town’s post is running on you now.`,
  line: (to) => `Parcel for ${to}`,
});

// the roads' names, the site's own: the two cross roads, west then east, and the back roads, north then south
const CROSS_ROADS = ['Larkspur Lane', 'Copperleaf Lane'];
const BACK_ROADS = ['Thistle Row', 'Quarry Row'];

export function doorOf(h) {
  // (its depth along the way it faces: turned a quarter, the footprint's w and d swap)
  const depth = Math.abs(Math.sin(h.turn)) > 0.5 ? h.w : h.d;
  const k = depth / 2 + ERRANDS.step;
  return { x: h.x + Math.sin(h.turn) * k, z: h.z + Math.cos(h.turn) * k };
}

export function addressOf(h) {
  const cross = /^town-c(\d)([we])([ns])(\d+)$/.exec(h.id);
  if (cross) {
    const [, i, side, ns, along] = cross;
    return `No. ${Number(along) + (side === 'e' ? 1 : 0) + (ns === 'n' ? 100 : 0)}, ${CROSS_ROADS[Number(i)] ?? 'the cross road'}`;
  }
  const back = /^town-b(\d)x(-?\d+)$/.exec(h.id);
  if (back) return `No. ${Math.round((Number(back[2]) + 200) / 2)}, ${BACK_ROADS[Number(back[1])] ?? 'the back road'}`;
  return h.id;
}

// the streets run north–south and east–west, so the way there is about the
// two legs' sum (never shorter than the straight line Morty could run)
export const timeFor = (from, to) => Math.ceil(ERRANDS.base + (Math.abs(to.x - from.x) + Math.abs(to.z - from.z)) / ERRANDS.pace);

const HOUSES = new Map(TOWN_HOUSES.map((h) => [h.id, h]));

function rand(state) {
  const s = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s >>> 0];
}

export function newErrands(seed = 1) {
  return { phase: 'idle', rng: seed >>> 0 || 1, courier: null, house: null, last: null, t: 0, s: 0, n: 0, events: [] };
}

export function stepErrands(prev, { ask = null, at = null } = {}, dt = 1 / 60) {
  const e = { ...prev, events: [] };
  const step = Math.min(Math.max(dt, 0), 0.1);
  if (e.phase === 'idle') {
    if (ask == null || !COURIERS[ask]) return e;
    // a house, not the one just delivered to
    const pool = TOWN_HOUSES.filter((h) => h.id !== e.last);
    const [v, rng] = rand(e.rng);
    const h = pool[Math.floor(v * pool.length)];
    const s = timeFor(COURIERS[ask].stop, doorOf(h));
    Object.assign(e, { phase: 'run', rng, courier: ask, house: h.id, t: 0, s });
    e.events.push({ type: 'start', courier: ask, house: h.id, s });
    return e;
  }
  // a run
  const h = HOUSES.get(e.house);
  if (ask != null) e.events.push({ type: 'busy' });
  e.t += step;
  const door = doorOf(h);
  if (at && Math.hypot(at.x - door.x, at.z - door.z) <= ERRANDS.reach) {
    e.n += 1;
    e.events.push({ type: 'delivered', spare: Math.max(0, Math.floor(e.s - e.t)), n: e.n });
    if (e.n === ERRANDS.need) e.events.push({ type: 'done' });
    Object.assign(e, { phase: 'idle', last: e.house, courier: null, house: null });
    return e;
  }
  if (e.t >= e.s) {
    e.events.push({ type: 'late', courier: e.courier, house: e.house });
    Object.assign(e, { phase: 'idle', last: e.house, courier: null, house: null });
  }
  return e;
}

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function errandReadout(e) {
  if (!e || e.phase !== 'run') return { on: false, kind: null, vitals: null, line: '' };
  const left = Math.max(0, e.s - e.t);
  const share = left / e.s;
  return { on: true, kind: 'errand', vitals: { value: Math.round(share * 100), max: 100, low: share < ERRANDS.low }, line: `${WORDS.line(addressOf(HOUSES.get(e.house)))} · ${clock(Math.ceil(left))}` };
}

export const errandGoal = (e) => (e?.phase === 'run' ? doorOf(HOUSES.get(e.house)) : null);
