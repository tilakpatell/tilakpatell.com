// What a station's props are for, walking its inside (docks lane 4b): each
// stall in its concourse, its exchange and a market hall sells one family of
// the goods the station trades (market/stations.js's tradesOf, by goods.js's
// family), and the exchange's terminals are its whole board. The stalls go
// to the families it sells the most of first, round again where it has more
// stalls than families, so every family it sells has a stall where it has
// stalls enough; the station's seed says which stall is whose. Found as you
// walk (spotNear: within REACH of where you'd stand at it, and it in front of
// you), opened with E, a controller's X or a tap (scene.js, StallDialog.jsx).
// The station's services stand among them too (lane 4d): the workshop's
// terminal is its bench (the works, the repairs and the cover), the
// concourse's its job board (the deliveries and the station's orders), the
// bar's counter its bartender (a tip and where a good is wanted: barTalk.js),
// and the lobby's, by the lift, the outfitter (the Hangar's Shipyard). Pure.
//
//   REACH: metres from where you'd stand at a spot you can use it from; FACE: the cosine of the
//     most you can be turned from it; SIGNS: { [goods family]: a stall's sign }; BOARD_SIGN;
//   SERVICES: { [kind]: { piece, rooms, sign } }, the services' kinds and where they stand, `sign` a
//     string or { [station family]: string }
//   spotsOf(items, { sells, seed, family, layout, solids }) → [{ id, kind: 'stall' | 'board' | 'bench'
//     | 'jobs' | 'bar' | 'yard', room, x, z, px, pz, yaw, w, d, y, family, sign, goods }]
//     items: insideKit.js's (kitOf's: a room's id is its kind); sells: the station's good ids;
//     family: the station's ('own', 'rm', 'sw': the bar's sign by it); layout, solids: the rooms
//     library's layout and the kit's solids, where a service finds somewhere clear to stand (its
//     front, a front corner, further out, or further along: a workshop's crates can stand before its
//     terminal), one of each kind, in its rooms' order (`rooms`: the lobby's terminal, else the bay's);
//     x, z: where you stand to use it (its front's middle, a little out); px, pz, yaw, w, d, y: the
//     prop's middle, its turn, its box and its floor; family: a stall's goods' family, null for the
//     board and the services; goods: the ids it sells (the board's, all; a service's, none). A
//     station with nothing to trade has no stall and no board, its services still there
//   cratesOf(spots, solids) → [{ room, x, y, z, size, colour }]: each stall's goods stacked before it,
//     three crates at its front corners in its goods' colours (market/looks.js), drawn by
//     stallGoods.js; none where it would stand in one of `solids` (the kit's: a stall by a corner)
//   crateSolids(crates) → the walker's boxes for them (src/lib/rooms/walker.js's { room, box })
//   spotNear(spots, { x, z, yaw }) → the nearest spot within REACH whose prop is in front of you, or
//     null. yaw: dockScene.js's, facing (−sin yaw, −cos yaw)

import { FAMILIES, GOODS } from '../market/goods';
import { lookOf } from '../market/looks';
import { seeded } from '../../../lib/seeded';

export const REACH = 2; // metres
export const FACE = 0.45; // (about 63° either side of straight at it)
const FRONT = 0.8; // metres out from a prop's front, where you stand to use it

export const SIGNS = Object.freeze({
  raw: 'Ore and ice',
  salvage: 'Salvage',
  trade: 'Trade goods',
  refined: 'Refined goods',
  made: 'Parts and patches',
  specialty: 'Local goods',
  rare: 'Rare finds',
});
export const BOARD_SIGN = 'The exchange';
export const SERVICES = Object.freeze({
  bench: { piece: 'terminal', rooms: ['workshop'], sign: 'The workshop' },
  jobs: { piece: 'terminal', rooms: ['concourse'], sign: 'The job board' },
  bar: { piece: 'bar', rooms: ['bar', 'den'], sign: { own: 'The bar', rm: 'The bar', sw: 'The cantina' } },
  yard: { piece: 'terminal', rooms: ['lobby', 'bay'], sign: 'The outfitter' },
});
const signOf = (sign, family) => (typeof sign === 'string' ? sign : (sign[family] ?? sign.own));
// where a service's user might stand, tried in turn: [across, out] in metres from its front's middle
// (across: past its side, half its width and SIDE more; out: past its front)
const TRIES = Object.freeze([
  [0, FRONT],
  [-1, FRONT],
  [1, FRONT],
  [0, FRONT + 0.7],
  [-2, FRONT],
  [2, FRONT],
]);
const SIDE = 0.6;
const ROOM_FOR = 0.45; // (the walker's radius, rooms/walker.js's BODY.r, and a little: clear of walls and props)

// the rooms whose stalls trade, and the room whose terminals are the board
const STALL_ROOMS = new Set(['concourse', 'exchange', 'market']);
const BOARD_ROOM = 'exchange';

export function spotsOf(items, { sells = [], seed = 0, family: station = 'own', layout = null, solids = [] } = {}) {
  const mine = (items ?? []).filter((it) => (it.piece === 'stall' && STALL_ROOMS.has(it.room)) || (it.piece === 'terminal' && it.room === BOARD_ROOM));
  // the families the station sells, most goods first (goods.js's order between equals)
  const by = new Map();
  for (const id of new Set(sells)) {
    const g = GOODS[id];
    if (!g) continue;
    if (!by.has(g.family)) by.set(g.family, []);
    by.get(g.family).push(id);
  }
  const families = [...by.keys()].sort((a, b) => by.get(b).length - by.get(a).length || FAMILIES.indexOf(a) - FAMILIES.indexOf(b));
  // the stalls in the seed's order, each the next family
  const stalls = mine.filter((it) => it.piece === 'stall');
  const rand = seeded((seed ^ 0x5bd1e995) >>> 0);
  for (let i = stalls.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [stalls[i], stalls[j]] = [stalls[j], stalls[i]];
  }
  const whose = new Map(stalls.map((it, i) => [it, families.length ? families[i % families.length] : null]));
  const all = [...by.values()].flat();
  const out = [];
  mine.forEach((it, i) => {
    // (where you stand: out from its front, a prop facing (sin yaw, cos yaw))
    const reach = it.d / 2 + FRONT;
    const at = { room: it.room, x: it.x + Math.sin(it.yaw) * reach, z: it.z + Math.cos(it.yaw) * reach, px: it.x, pz: it.z, yaw: it.yaw, w: it.w, d: it.d, y: it.y };
    if (it.piece === 'terminal') {
      if (all.length) out.push({ id: `board:${i}`, kind: 'board', ...at, family: null, sign: BOARD_SIGN, goods: all });
      return;
    }
    const family = whose.get(it);
    if (family) out.push({ id: `stall:${i}`, kind: 'stall', ...at, family, sign: SIGNS[family] ?? family, goods: by.get(family) });
  });
  // the services, one of each kind, where there's somewhere clear to stand at it (the stalls' crates too)
  const blocks = [...solids, ...crateSolids(cratesOf(out, solids))];
  for (const [kind, { rooms, piece, sign }] of Object.entries(SERVICES)) {
    const its = (items ?? []).map((it, i) => [it, i]).filter(([it]) => it.piece === piece && rooms.includes(it.room));
    its.sort(([a, i], [b, j]) => rooms.indexOf(a.room) - rooms.indexOf(b.room) || i - j);
    for (const [it, i] of its) {
      const at = standAt(it, layout, blocks);
      if (!at) continue;
      out.push({ id: `${kind}:${i}`, kind, room: it.room, ...at, px: it.x, pz: it.z, yaw: it.yaw, w: it.w, d: it.d, y: it.y, family: null, sign: signOf(sign, station), goods: [] });
      break;
    }
  }
  return out;
}

// somewhere to stand at a prop: the first of TRIES in its room and clear of every block there, or null
function standAt(it, layout, blocks) {
  const nx = Math.sin(it.yaw);
  const nz = Math.cos(it.yaw);
  const box = layout?.rooms?.get(it.room)?.box ?? null;
  for (const [side, out] of TRIES) {
    const across = side * (it.w / 2 + SIDE);
    const reach = it.d / 2 + out;
    const x = it.x + nx * reach + nz * across;
    const z = it.z + nz * reach - nx * across;
    if (box && (x < box.x0 + ROOM_FOR || x > box.x1 - ROOM_FOR || z < box.z0 + ROOM_FOR || z > box.z1 - ROOM_FOR)) continue;
    const hit = blocks.some(({ room, box: b }) => b && (!room || room === it.room) && x > b.x0 - ROOM_FOR && x < b.x1 + ROOM_FOR && z > b.z0 - ROOM_FOR && z < b.z1 + ROOM_FOR);
    if (!hit) return { x, z };
  }
  return null;
}

export function spotNear(spots, { x, z, yaw }) {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  let best = null;
  let bestD = REACH;
  for (const s of spots ?? []) {
    const d = Math.hypot(s.x - x, s.z - z);
    if (d > bestD) continue;
    // (the prop in front of you: toward its middle, from where you are)
    const px = s.px - x;
    const pz = s.pz - z;
    const l = Math.hypot(px, pz) || 1;
    if ((px * fx + pz * fz) / l < FACE) continue;
    best = s;
    bestD = d;
  }
  return best;
}

// three crates a stall, at its front's corners: a big one with a small one on it at its left, one at its right
const CRATES = Object.freeze([
  { side: -1, size: 0.6, up: 0 },
  { side: -1, size: 0.42, up: 0.6 },
  { side: 1, size: 0.52, up: 0 },
]);
export function cratesOf(spots, solids = []) {
  const out = [];
  const clear = (c) => {
    const h = c.size / 2;
    return solids.every(({ box: b }) => !b || c.x + h <= b.x0 + 1e-6 || c.x - h >= b.x1 - 1e-6 || c.z + h <= b.z0 + 1e-6 || c.z - h >= b.z1 - 1e-6);
  };
  for (const s of spots ?? []) {
    if (s.kind !== 'stall' || !s.goods?.length) continue;
    const nx = Math.sin(s.yaw);
    const nz = Math.cos(s.yaw);
    let base = null; // (the last crate on the floor stood: a stacked one goes on it, or not at all)
    CRATES.forEach((c, k) => {
      const big = CRATES[c.up ? k - 1 : k].size; // (a stacked one sits on its base's middle)
      const out0 = s.d / 2 + big / 2 + 0.05;
      const across = c.side * (s.w / 2 - big / 2 - 0.1);
      const crate = { room: s.room, x: s.px + nx * out0 + nz * across, y: s.y + c.up, z: s.pz + nz * out0 - nx * across, size: c.size, colour: lookOf(s.goods[k % s.goods.length]).colour };
      // (none where it would stand in a wall's or another prop's way: a stall by a corner)
      const ok = c.up ? base !== null : clear(crate);
      if (!c.up) base = ok ? crate : null;
      if (ok) out.push(crate);
    });
  }
  return out;
}

export const crateSolids = (crates) => crates.map((c) => ({ room: c.room, box: { x0: c.x - c.size / 2, x1: c.x + c.size / 2, z0: c.z - c.size / 2, z1: c.z + c.size / 2, y0: c.y, y1: c.y + c.size } }));
