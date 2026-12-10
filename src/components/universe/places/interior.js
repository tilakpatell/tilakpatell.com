// A generated station's inside, as rooms joined by doors: what you walk out
// of your ship into (docks lane 3, the design's part D). The graph is made
// from the station's seed, its type and its size, on a 4 m grid, in the
// rooms library's station format (src/lib/rooms/layout.js), so its layout,
// walker, doors and paths serve it as they serve the Death Star. The family
// (own, rm, sw) dresses it and varies its proportions, never its rooms.
// Pure.
//
//   SIZES                                   the three skeletons, smallest first
//   TYPE_ROOM: { [type]: kind }             the room a station's type has (an ore hall for mining…)
//   sizeOfStation(size) → SIZES[i]          a station's skeleton from its size on the map
//   interiorOf({ seed, type, family, size }) → station
//     rooms: the hangar bay (always; your ship's pad in it, its open side at +z, out to space),
//       the lift lobby north of it, the concourse north of that, and the rest on the concourse:
//       small: a bar corner and a workshop; middle: and the exchange and the type's room;
//       big: and the observation deck, at one end of the concourse.
//     starts: both sides at your ship's pad (the library's two starts; a station has one)
//     spots: { pad, lobby, concourse, …one a room } where each room is stood in
//     family, type, size, seed: what it was made from; kinds: KINDS, for the library's validator
//
// The bay's open side is drawn by the scene (the field and the system
// beyond); here it is a wall like the rest. Every room is on the grid, so
// the kit's pieces (4 m walls, floors, doors) tile it.

import { seeded } from '../../../lib/seeded';

export const GRID = 4;
export const SIZES = Object.freeze(['small', 'middle', 'big']);
export const TYPE_ROOM = Object.freeze({
  mining: 'orehall',
  industry: 'foundry',
  farming: 'greenhouse',
  research: 'lab',
  military: 'briefing',
  frontier: 'market',
  haven: 'den',
  grave: 'salvage',
});
// every kind of room a station has, handed to the rooms library as the station's own `kinds`
export const KINDS = Object.freeze(['bay', 'lobby', 'concourse', 'exchange', 'bar', 'workshop', 'observation', ...Object.values(TYPE_ROOM)]);
const NAMES = Object.freeze({
  bay: 'Hangar bay',
  lobby: 'Lift lobby',
  concourse: 'Concourse',
  exchange: 'Exchange',
  bar: 'Bar',
  workshop: 'Workshop',
  observation: 'Observation deck',
  orehall: 'Ore hall',
  foundry: 'Foundry floor',
  greenhouse: 'Greenhouse',
  lab: 'Lab',
  briefing: 'Briefing room',
  market: 'Patched market',
  den: 'Den',
  salvage: 'Salvage yard',
});
// each room's floor plan in grid steps, [widest, deepest] chosen between, and its height in metres
const PLAN = Object.freeze({
  bay: { w: [8, 12], d: [6, 9], h: 14 },
  lobby: { w: [2, 4], d: [2, 3], h: 4 },
  concourse: { d: [3, 4], h: 6 },
  exchange: { w: [3, 5], d: [3, 4], h: 5 },
  bar: { w: [3, 4], d: [2, 4], h: 4 },
  workshop: { w: [3, 5], d: [3, 4], h: 6 },
  observation: { w: [3, 4], d: [4, 6], h: 6 },
  type: { w: [4, 6], d: [3, 5], h: 6 },
});
// a family's proportions: its rooms a step wider or deeper, its halls higher
const BIAS = Object.freeze({ own: { w: 0, d: 0, h: 1 }, rm: { w: 1, d: 0, h: 1.25 }, sw: { w: 0, d: 1, h: 0.9 } });
const DOOR = Object.freeze({ w: 2, h: 3, wide: 4 });

// a station's size on the map (its `size`, in units) to a skeleton: the cut-offs are its thirds
export function sizeOfStation(size) {
  if (!(size > 24)) return 'small';
  return size > 36 ? 'big' : 'middle';
}

const pick = (rand, [lo, hi]) => lo + Math.floor(rand() * (hi - lo + 1));

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function interiorOf({ seed = 0, type = 'frontier', family = 'own', size = 'middle' } = {}) {
  const skeleton = SIZES.includes(size) ? size : 'middle';
  const bias = BIAS[family] ?? BIAS.own;
  const rand = seeded((seed ^ hash(`${family}:${type}:${skeleton}`)) >>> 0);
  const steps = (plan, key) => pick(rand, plan[key]) + (key === 'w' ? bias.w : key === 'd' ? bias.d : 0);
  const tall = (plan) => Math.round(plan.h * bias.h);
  const rooms = [];
  const doors = [];
  const room = (id, kind, x0, z0, w, d, h) => {
    const r = { id, kind, name: NAMES[kind], section: 'deck', x: x0 + w / 2, z: z0 + d / 2, w, d, y: 0, h };
    rooms.push(r);
    return r;
  };
  const door = (id, a, b, x, z, axis, w = DOOR.w) => doors.push({ id, a, b, x, z, axis, w, h: DOOR.h, kind: 'slide' });

  // the bay, centred on x = 0, its north wall on z = 0 and its open side at +z
  const bayW = 2 * Math.ceil(steps(PLAN.bay, 'w') / 2) * GRID;
  const bay = room('bay', 'bay', -bayW / 2, 0, bayW, steps(PLAN.bay, 'd') * GRID, tall(PLAN.bay));
  // the lift lobby north of it, through a wide door
  const lobbyW = 2 * Math.ceil(steps(PLAN.lobby, 'w') / 2) * GRID;
  const lobbyD = steps(PLAN.lobby, 'd') * GRID;
  room('lobby', 'lobby', -lobbyW / 2, -lobbyD, lobbyW, lobbyD, tall(PLAN.lobby));
  door('bay-lobby', 'bay', 'lobby', 0, 0, 'x', DOOR.wide);

  // the rooms on the concourse's north side, in an order of the seed's
  const typeRoom = TYPE_ROOM[type] ?? 'market';
  const north = skeleton === 'small' ? ['bar', 'workshop'] : ['exchange', 'bar', 'workshop', typeRoom];
  for (let i = north.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [north[i], north[j]] = [north[j], north[i]];
  }
  const plans = north.map((kind) => {
    const plan = PLAN[kind] ?? PLAN.type;
    return { kind, w: steps(plan, 'w') * GRID, d: steps(plan, 'd') * GRID, h: tall(plan) };
  });
  // the concourse as long as they are side by side, at least the lobby's width, on the grid round x = 0
  const length = Math.max(lobbyW, plans.reduce((m, p) => m + p.w, 0));
  const cx0 = -Math.ceil(length / 2 / GRID) * GRID;
  const concD = steps(PLAN.concourse, 'd') * GRID;
  const cz0 = -lobbyD - concD;
  const concourse = room('concourse', 'concourse', cx0, cz0, length, concD, tall(PLAN.concourse));
  door('lobby-concourse', 'lobby', 'concourse', 0, -lobbyD, 'x', DOOR.wide);

  let x = cx0 + Math.floor((length - plans.reduce((m, p) => m + p.w, 0)) / 2 / GRID) * GRID;
  for (const p of plans) {
    const r = room(p.kind, p.kind, x, cz0 - p.d, p.w, p.d, p.h);
    door(`concourse-${p.kind}`, 'concourse', r.id, r.x, cz0, 'x');
    x += p.w;
  }
  // the big station's observation deck, at an end of the concourse, its door in the end wall
  if (skeleton === 'big') {
    const plan = PLAN.observation;
    const w = steps(plan, 'w') * GRID;
    const d = Math.max(concD, steps(plan, 'd') * GRID);
    const east = rand() < 0.5;
    const ox0 = east ? cx0 + length : cx0 - w;
    const r = room('observation', 'observation', ox0, cz0 + concD - d, w, d, tall(plan));
    door('concourse-observation', 'concourse', r.id, east ? cx0 + length : cx0, concourse.z, 'z');
  }

  const pad = { room: 'bay', x: 0, z: bay.z + bay.d / 4, yaw: Math.PI };
  const spots = { pad: { room: 'bay', x: pad.x, z: pad.z } };
  for (const r of rooms) if (r.id !== 'bay') spots[r.id] = { room: r.id, x: r.x, z: r.z };
  return {
    id: `interior:${seed}`,
    name: 'Station',
    era: 'own',
    family,
    type,
    size: skeleton,
    seed,
    kinds: KINDS,
    sections: { deck: 'Main deck' },
    rooms,
    doors,
    lifts: [],
    starts: { rebel: pad, imperial: pad },
    spots,
  };
}
