// Where a station's crowd stands, and what each is doing: placed by the
// station's seed, so a visit is the same twice and two pilots at one
// address see one crowd. How many a room stands is crowdShare.js's; who,
// crowdFolk.js's. Each person is placed somewhere legal: inside its room
// and off its walls, clear of the furniture (the walker's solids), the
// doorways, the way down the middle, a pad's line from the mouth to the back
// wall, the spots a visitor reads or uses from, whoever the station's cast
// already stands, and everyone else, each body as wide as its height makes
// it. A crowd is extras (homeCast.js's rows are who a visitor talks to). Pure.
//
//   DOES: 'talk' (in twos and threes, facing in), 'sit' (on a seat given), 'queue' (two to five deep at a
//     counter or a stall), 'lean' (at a rail given), 'work' (at a bench or a console given, else facing the
//     nearest wall), 'walk' (a round of stops, at homeCast.js's walker's pace), 'stand'
//   DOORWAY: metres a person keeps from a door's middle; radiusOf(tall) → metres a body of that height takes
//   placeCrowd(plan, { counts, place, solids, spots, seats, works, rails, pads, taken, aisle }) → [person]
//     plan: the rooms library's station (homePlan.js's or interior.js's); counts: { [room id]: n }
//     (crowdShare.js's crowdOf); place: crowdFolk.js's MIX key ('home', 'own', 'sw', 'rm')
//     solids: the walker's ({ room, box | circle }); spots: [{ room, kind, x, z, px, pz }]: 'read', 'page'
//     and 'use' spots kept clear, 'stall', 'bar', 'board', 'bench', 'jobs' queued at
//     seats, works, rails: [{ room, x, z, yaw }]: a seat, where one works facing yaw, a place at a rail
//     pads: [{ room, x, r }]: a pad's line, every z of its room within r of x, kept clear (its bay's mouth
//     at +z and its back wall at −z: a ship comes in and goes out along it)
//     taken: [{ room, x, z, tall }] the cast already placed; aisle: { [room id]: half-width } kept clear about x = 0
//   person: { id, body, tall, room, x, y, z, yaw, does, group?, stops? }   y: the floor under it (a room's decks);
//     group: those talking or queueing together; stops: a walker's round, [{ room, x, z }]

import { seeded } from '../../../lib/seeded';
import { BODIES, pickBody } from './crowdFolk';
import { TRAVELLERS, classOf } from './crowdShare';

export const DOES = Object.freeze(['talk', 'sit', 'queue', 'lean', 'work', 'walk', 'stand']);
export const DOORWAY = 2.4;
export const radiusOf = (tall) => 0.2 + 0.1 * tall;
const WALL = 0.35; // and from a wall, over its radius
const READ = 2; // from a spot a visitor reads or uses
const SEAT_READ = 0.4; // and a seated one, from the spot itself
const RING = 0.62; // a talking group's ring, metres from its middle to each
const STEP = 0.08; // a queue's gap between two bodies
const TRIES = 40;
const QUEUED = new Set(['stall', 'bar', 'board', 'bench', 'jobs']);
// the share of a room's people each does, by its class (the rest stand)
const MIX = Object.freeze({
  hall: { walk: 0.25, queue: 0.2, talk: 0.4 },
  quiet: { walk: 0.2, talk: 0.45 },
  bar: { queue: 0.15, talk: 0.5 },
  machines: { work: 1 },
  work: { work: 1 },
});

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
const boxOf = (r) => ({ x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2 });
const inBox = (b, x, z, grow = 0) => x > b.x0 - grow && x < b.x1 + grow && z > b.z0 - grow && z < b.z1 + grow;
const floorOf = (r, x, z) => (r.floors ?? []).reduce((y, f) => (Math.abs(x - r.x - f.x) <= f.w / 2 && Math.abs(z - r.z - f.z) <= f.d / 2 ? Math.max(y, (r.y ?? 0) + f.y) : y), r.floors?.length ? -Infinity : (r.y ?? 0));

export function placeCrowd(plan, { counts = {}, place = 'home', solids = [], spots = [], seats = [], works = [], rails = [], pads = [], taken = [], aisle = {} } = {}) {
  if (!plan?.rooms?.length) return [];
  const rand = seeded(hash(`${plan.id}:crowd`));
  const rooms = Object.fromEntries(plan.rooms.map((r) => [r.id, r]));
  const B = Object.fromEntries(plan.rooms.map((r) => [r.id, boxOf(r)]));
  const people = [];
  const bodies = taken.map((t) => ({ room: t.room, x: t.x, z: t.z, r: radiusOf(t.tall ?? 1.8) }));
  let groups = 0;

  // whether a body of radius r may stand at x, z in a room (`seat`: on a seat, which stands in its prop)
  const clear = (room, x, z, r, { seat = false, spot = null } = {}) => {
    const b = B[room];
    if (!b || !inBox(b, x, z, -(r + (seat ? 0 : WALL)))) return false;
    if (aisle[room] && Math.abs(x) < aisle[room] + r) return false;
    for (const p of pads) if (p.room === room && Math.abs(x - p.x) < p.r + r) return false;
    for (const d of plan.doors) if ((d.a === room || d.b === room) && Math.hypot(x - d.x, z - d.z) < DOORWAY + r) return false;
    if (!seat)
      for (const s of solids) {
        if (s.room !== room) continue;
        if (s.box && inBox(s.box, x, z, r)) return false;
        if (s.circle && Math.hypot(x - s.circle.x, z - s.circle.z) < s.circle.r + r) return false;
      }
    // (a seat is where it is: only never on the spot itself)
    for (const s of spots) if (s !== spot && s.room === room && Math.hypot(x - s.x, z - s.z) < (seat ? SEAT_READ : READ) + r) return false;
    for (const o of bodies) if (o.room === room && Math.hypot(x - o.x, z - o.z) < o.r + r) return false;
    return true;
  };
  const anywhere = (room, r) => {
    const b = B[room];
    for (let i = 0; i < TRIES; i++) {
      const x = b.x0 + rand() * (b.x1 - b.x0);
      const z = b.z0 + rand() * (b.z1 - b.z0);
      if (clear(room, x, z, r)) return { x, z };
    }
    return null;
  };
  const toMiddle = (room, x, z) => Math.atan2(rooms[room].x - x, rooms[room].z - z);
  const put = (room, body, x, z, yaw, does, more = {}) => {
    const tall = BODIES[body].tall;
    const p = { id: `crowd:${room}:${people.length}`, body, tall, room, x, y: Math.max(0, floorOf(rooms[room], x, z)), z, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), does, ...more };
    people.push(p);
    bodies.push({ room, x, z, r: radiusOf(tall) });
    return p;
  };
  const next = () => pickBody(rand, place);

  for (const r of plan.rooms) {
    let left = Math.max(0, Math.floor(counts[r.id] ?? 0));
    if (!left) continue;
    const mix = MIX[classOf(r.kind)] ?? {};
    const want = (k) => Math.round(left * (mix[k] ?? 0));
    const plan0 = { walk: want('walk'), queue: want('queue'), talk: want('talk'), work: want('work') };
    // (a hangar: its ground crew at work by the pads, facing them, and a few on their way)
    const crew = classOf(r.kind) === 'hangar' ? pads.filter((p) => p.room === r.id) : null;
    if (crew) {
      plan0.walk = Math.min(left, TRAVELLERS);
      plan0.work = left - plan0.walk;
    }

    // ── seats first, then whoever works where there is a bench or a console ──
    for (const s of seats) {
      if (!left || s.room !== r.id) continue;
      const body = next();
      if (clear(r.id, s.x, s.z, radiusOf(BODIES[body].tall), { seat: true })) {
        put(r.id, body, s.x, s.z, s.yaw ?? 0, 'sit');
        left--;
      }
    }
    for (const w of works) {
      if (!left || w.room !== r.id || plan0.work <= 0) continue;
      const body = next();
      if (clear(r.id, w.x, w.z, radiusOf(BODIES[body].tall))) {
        put(r.id, body, w.x, w.z, w.yaw ?? 0, 'work');
        left--;
        plan0.work--;
      }
    }
    // ── queues: two to five deep at each counter or stall, out from where a visitor stands at it ──
    const counters = spots.filter((s) => s.room === r.id && QUEUED.has(s.kind));
    for (let i = 0; i < counters.length * 2 && plan0.queue >= 2 && left >= 2; i++) {
      const s = counters[i % counters.length];
      if (i >= counters.length && rand() < 0.5) continue;
      // (a step to the side of the visitor's own place at it, then back from it)
      const ox = s.x - s.px;
      const oz = s.z - s.pz;
      const ol = Math.hypot(ox, oz) || 1;
      const ux = ox / ol;
      const uz = oz / ol;
      const side = (i < counters.length ? 1 : -1) * (READ + 0.6);
      let x = s.x + uz * side;
      let z = s.z - ux * side;
      const deep = Math.min(plan0.queue, left, 2 + Math.floor(rand() * 4));
      const g = `q${groups++}`;
      const line = [];
      let prev = 0;
      for (let k = 0; k < deep; k++) {
        const body = next();
        const rad = radiusOf(BODIES[body].tall);
        const gap = k ? prev + rad + STEP : 0;
        x += ux * gap;
        z += uz * gap;
        if (!clear(r.id, x, z, rad, { spot: s })) break;
        line.push(put(r.id, body, x, z, Math.atan2(-ux, -uz), 'queue', { group: g }));
        prev = rad;
      }
      if (line.length === 1) {
        // (one is no queue: a stander)
        line[0].does = 'stand';
        delete line[0].group;
      }
      left -= line.length;
      plan0.queue -= line.length;
    }
    // ── talking, in twos and threes ──
    while (plan0.talk >= 2 && left >= 2) {
      const n = Math.min(left, plan0.talk, rand() < 0.55 ? 2 : 3);
      const who = Array.from({ length: n }, next);
      const ring = RING + 0.04 * n;
      let done = false;
      for (let t = 0; t < TRIES && !done; t++) {
        const b = B[r.id];
        const cx = b.x0 + rand() * (b.x1 - b.x0);
        const cz = b.z0 + rand() * (b.z1 - b.z0);
        const a0 = rand() * Math.PI * 2;
        const at = who.map((_, k) => [cx + Math.sin(a0 + (k * 2 * Math.PI) / n) * ring, cz + Math.cos(a0 + (k * 2 * Math.PI) / n) * ring]);
        // (each clear of the room and of the others, then of each other as they go in)
        const g = `t${groups}`;
        const first = people.length;
        let ok = true;
        for (let k = 0; k < n && ok; k++) {
          const [x, z] = at[k];
          if (!clear(r.id, x, z, radiusOf(BODIES[who[k]].tall))) ok = false;
          else put(r.id, who[k], x, z, Math.atan2(cx - x, cz - z), 'talk', { group: g });
        }
        if (!ok) {
          people.length = first;
          bodies.length = taken.length + first;
        } else done = true;
      }
      if (!done) break;
      groups++;
      left -= n;
      plan0.talk -= n;
    }
    // ── at a rail ──
    for (const l of rails) {
      if (!left || l.room !== r.id || rand() < 0.5) continue;
      const body = next();
      if (clear(r.id, l.x, l.z, radiusOf(BODIES[body].tall))) {
        put(r.id, body, l.x, l.z, l.yaw ?? 0, 'lean');
        left--;
      }
    }
    // ── the rest: walkers, workers and standers, anywhere clear ──
    let misses = 0;
    while (left > 0 && misses < 3) {
      const body = next();
      const at = anywhere(r.id, radiusOf(BODIES[body].tall));
      if (!at) {
        misses++;
        continue;
      }
      if (plan0.walk > 0) {
        plan0.walk--;
        put(r.id, body, at.x, at.z, rand() * Math.PI * 2, 'walk', { stops: roundOf(r.id, at) });
      } else if (plan0.work > 0) {
        plan0.work--;
        const pad = crew?.length ? crew.reduce((a, q) => (Math.abs(q.x - at.x) < Math.abs(a.x - at.x) ? q : a)) : null;
        put(r.id, body, at.x, at.z, pad ? Math.atan2(pad.x - at.x, (pad.z ?? at.z) - at.z) : wallYaw(B[r.id], at.x, at.z), 'work');
      } else put(r.id, body, at.x, at.z, toMiddle(r.id, at.x, at.z) + (rand() - 0.5) * 1.2, 'stand');
      left--;
    }
  }
  return people;

  // a walker's round: where it starts, a clear place in a room next door (or its own), and back
  function roundOf(room, from) {
    const next = plan.doors.filter((d) => d.a === room || d.b === room).map((d) => (d.a === room ? d.b : d.a));
    const stops = [{ room, x: from.x, z: from.z }];
    for (const to of [next.length ? next[Math.floor(rand() * next.length)] : room, room]) {
      const at = B[to] ? anywhere(to, 0.4) : null;
      if (at) stops.push({ room: to, ...at });
    }
    return stops;
  }
}

// facing the nearest wall: a worker at whatever is on it
function wallYaw(b, x, z) {
  const d = [
    [x - b.x0, -Math.PI / 2],
    [b.x1 - x, Math.PI / 2],
    [z - b.z0, Math.PI],
    [b.z1 - z, 0],
  ].sort((p, q) => p[0] - q[0]);
  return d[0][1];
}
