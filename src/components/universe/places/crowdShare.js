// How many people a station's room stands: a share of what its floor holds
// (src/data/stationSizes.js's holds, the stations' one figure a person), by
// what the room is, and a quality level's share of that. The lane's rule
// (comment 7799185835 on #3001, piece 6; its manager's brief for the crowd):
// a station is a place for a crowd, and a hall stands one. Pure.
//
//   KIND: { [class]: [room kind …] }   which kinds of room are a hall, a quiet hall, a bar, a hangar, a room of
//     machines or a room of work (homePlan.js's and interior.js's kinds, and the home stations' own)
//   SHARE: { hall, quiet, work }   the share of what a floor holds each stands (work: at least WORK_LEAST)
//   classOf(kind) → its class, or null (a room nobody has said: it stands no one rather than a guess)
//   PAD_CREW: { large, small }: a hangar's ground crew a pad (large: a pad of LARGE_PAD metres' radius or more,
//     a freighter's); TRAVELLERS: and a few on their way between a ship and the door, never a crowd
//   MACHINES: those who work in a room of machines (a server hall, a cooling plant, a vault)
//   SEATED: a bar's seats, and half as many again standing; COUNTER: metres of a counter a person, where it
//     has no stools
//   roomCount(room, { seats, counter, pads, works }) → how many it stands on Ultra
//     room: the rooms library's ({ kind, w, d, floors? }: a room of several decks counts its decks)
//     seats: its seats; counter: metres of counter; pads: [{ r }] in a hangar; works: its benches or consoles
//   WALK: { hall, quiet, bar: shares; hangar: a number }   who of a room's crowd walks a round
//   LEVEL: { low, mid, high, ultra } → the share of the crowd a quality level draws (all of it on Ultra, never
//     under a third on Low: a level cuts the count, never a kind of person)
//   atLevel(n, level) → n at that level: rounded up, so never none where Ultra stands somebody
//     (proved: proofs/Proofs/HomeCast.lean, crowd_level_*)
//   crowdOf(plan, { level, seats, counters, pads, works }) → { [room id]: count }
//     each option a map by room id; a hangar told no pads has one small one (a generated station's 18 m)

import { holds } from '../../../data/stationSizes';

export const KIND = Object.freeze({
  hall: Object.freeze(['concourse', 'atrium', 'promenade', 'market', 'exchange', 'embassy']),
  quiet: Object.freeze(['garden', 'gallery', 'observation', 'lobby', 'screen', 'archive', 'stacks', 'rotunda', 'projectbay']),
  bar: Object.freeze(['bar', 'cantina', 'lounge']),
  hangar: Object.freeze(['bay']),
  machines: Object.freeze(['servers', 'plant', 'vault', 'core']),
  work: Object.freeze(['workshop', 'comms', 'post', 'print', 'listening', 'den', 'study', 'orehall', 'foundry', 'greenhouse', 'lab', 'briefing', 'salvage']),
});
const CLASS = Object.freeze(Object.fromEntries(Object.entries(KIND).flatMap(([c, kinds]) => kinds.map((k) => [k, c]))));
export const classOf = (kind) => (Object.hasOwn(CLASS, kind) ? CLASS[kind] : null);

export const SHARE = Object.freeze({ hall: 1 / 6, quiet: 1 / 10, work: 1 / 40 });
export const WORK_LEAST = 2;
export const PAD_CREW = Object.freeze({ large: 4, small: 2 });
export const LARGE_PAD = 15; // metres: a pad that takes a freighter (stationSizes.js's HANGAR: 21 m, a fighter's 9)
export const TRAVELLERS = 3;
export const MACHINES = 3;
export const SEATED = 1.5;
export const COUNTER = 0.6;

// who of a room's crowd walks a round, by its class: a share of its count, or (a hangar) how many (its travellers);
// a bar's only walkers are those going to and from its counter, its queue's (the lane's manager, 7799984072)
export const WALK = Object.freeze({ hall: 1 / 5, quiet: 1 / 10, bar: 0, hangar: TRAVELLERS });

export const LEVEL = Object.freeze({ low: 0.4, mid: 0.6, high: 0.8, ultra: 1 });

const floorOf = (r) => (r.floors?.length ? r.floors.reduce((n, f) => n + f.w * f.d, 0) : r.w * r.d);
const share = (r, k) => Math.ceil(holds(floorOf(r)) * k);

export function roomCount(room, { seats = 0, counter = 0, pads = null, works = 0 } = {}) {
  switch (classOf(room?.kind)) {
    case 'hall':
      return share(room, SHARE.hall);
    case 'quiet':
      return share(room, SHARE.quiet);
    case 'bar': {
      const sat = seats + Math.floor(counter / COUNTER);
      // (a bar nobody has counted the seats of stands as a hall does)
      return sat > 0 ? Math.ceil(sat * SEATED) : share(room, SHARE.hall);
    }
    case 'hangar':
      return (pads ?? [{ r: 9 }]).reduce((n, p) => n + (p.r >= LARGE_PAD ? PAD_CREW.large : PAD_CREW.small), 0) + TRAVELLERS;
    case 'machines':
      return MACHINES;
    case 'work':
      return works > 0 ? works : Math.max(WORK_LEAST, share(room, SHARE.work));
    default:
      return 0;
  }
}

export const atLevel = (n, level) => (n > 0 ? Math.min(n, Math.ceil(n * (LEVEL[level] ?? 1))) : 0);

export function crowdOf(plan, { level = 'ultra', seats = {}, counters = {}, pads = {}, works = {} } = {}) {
  const out = {};
  for (const r of plan?.rooms ?? []) out[r.id] = atLevel(roomCount(r, { seats: seats[r.id] ?? 0, counter: counters[r.id] ?? 0, pads: pads[r.id] ?? null, works: works[r.id] ?? 0 }), level);
  return out;
}
