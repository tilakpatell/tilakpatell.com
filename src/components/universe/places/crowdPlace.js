// Where a station's crowd stands, and what each is doing: placed by the
// station's seed, so a visit is the same twice and two pilots at one
// address see one crowd. How many a room stands is crowdShare.js's; who,
// crowdFolk.js's. Each person is placed somewhere legal: inside its room
// and off its walls, clear of the furniture (the walker's solids), the
// doorways, the way down the middle, a pad's line from the mouth to the back
// wall, the spots a visitor reads or uses from, whoever the station's cast
// already stands, and everyone else, each body as wide as its height makes
// it. No clone army (the lane's manager, 7799984072): at most CAP of one
// body a room on Ultra (a level's share of that below, never under two),
// never two of one in a group nor within APART_SAME metres, each copy within
// TALLER of its body's height and a tone of its own; where a family's
// bodies cannot fill a room under that, the room stands what they can, and
// visitors from the other families make it up while its own keep half. A
// crowd is extras (homeCast.js's rows are who a visitor talks to). Pure.
//
//   DOES: 'talk' (in twos and threes, facing in), 'sit' (on a seat given), 'queue' (two to five deep at a
//     counter or a stall), 'lean' (at a rail given), 'work' (at a bench or a console given, else facing the
//     nearest wall, or in a hangar its pad), 'walk' (a round of stops), 'stand'
//   DOORWAY: metres a person keeps from a door's middle; radiusOf(tall) → metres a body of that height takes
//   CAP, capAt(level) → most of one body a room; APART_SAME: metres two of one body keep; TALLER: a copy's
//     height within this share of its body's either way
//   placeCrowd(plan, { counts, level, place, solids, spots, seats, works, rails, pads, taken, aisle }) → [person]
//     plan: the rooms library's station (homePlan.js's or interior.js's); counts: { [room id]: n }
//     (crowdShare.js's crowdOf, at `level`); place: crowdFolk.js's MIX key ('home', 'own', 'sw', 'rm')
//     solids: the walker's ({ room, box | circle }); spots: [{ room, kind, x, z, px, pz }]: 'read', 'page'
//     and 'use' spots kept clear, 'stall', 'bar', 'board', 'bench', 'jobs' queued at
//     seats, works, rails: [{ room, x, z, yaw }]: a seat, where one works facing yaw, a place at a rail
//     pads: [{ room, x, r }]: a pad's line, every z of its room within r of x, kept clear (its bay's mouth
//     at +z and its back wall at −z: a ship comes in and goes out along it)
//     taken: [{ room, x, z, tall }] the cast already placed; aisle: { [room id]: half-width } kept clear about x = 0
//     the array also has `ways` ({ [room id]: [[{ x, z }, { x, z }] …] }, the clear ways) and `legal(room, x, z, r)`
//     (whether a body may stand there among everyone placed), for crowdFace.js
//   person: { id, body, tall, scale, tone, room, x, y, z, yaw, does, group?, seat?, stops? }   tall: its height, its
//     body's times scale; tone: [r, g, b] near 1; y: the floor under it (a room's decks); group: those talking
//     or queueing together; stops: a walker's round, [{ room, x, z }]

import { seeded } from '../../../lib/seeded';
import { BODIES, MIX, pickBody } from './crowdFolk';
import { LEVEL, WALK, classOf } from './crowdShare';

export const DOES = Object.freeze(['talk', 'sit', 'queue', 'lean', 'work', 'walk', 'stand']);
export const DOORWAY = 2.4;
export const CAP = 4;
export const APART_SAME = 6;
export const SMALL = Object.freeze({ floor: 150, apart: 3 }); // a room under `floor` m² still short: two of a body `apart` m
export const TALLER = 0.04;
export const capAt = (level) => Math.max(2, Math.ceil(CAP * (LEVEL[level] ?? 1)));
export const radiusOf = (tall) => 0.2 + 0.1 * tall;
const WALL = 0.35; // and from a wall, over its radius
export const WAY = 0.7; // half a way's width, over a body's radius: a room's ways from the door a visitor comes in by to each other
// door, each spot a visitor uses (not one read: that keeps its circle) and each pad, kept clear so the visitor walks up to anything without weaving
const READ = 2; // from a spot a visitor reads or uses
const SEAT_READ = 0.4; // and a seated one, from the spot itself
const RING = 0.62; // a talking group's ring, metres from its middle to each
const STEP = 0.08; // a queue's gap between two bodies
const TONE = 0.06; // a copy's tone, this either way of its body's, with a little more in each channel
const TRIES = 40;
const QUEUED = new Set(['stall', 'bar', 'board', 'bench', 'jobs']);
const IDS = Object.freeze(Object.keys(BODIES));
// the share of a room's people who queue, talk or work, by its class (its walkers are crowdShare.js's WALK; the rest stand)
const DO = Object.freeze({
  hall: { queue: 0.2, talk: 0.4 },
  quiet: { talk: 0.45 },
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
// how far x, z is from the segment a → b
function toSegment(x, z, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)) : 0;
  return Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
}
const floorOf = (r, x, z) => (r.floors ?? []).reduce((y, f) => (Math.abs(x - r.x - f.x) <= f.w / 2 && Math.abs(z - r.z - f.z) <= f.d / 2 ? Math.max(y, (r.y ?? 0) + f.y) : y), r.floors?.length ? -Infinity : (r.y ?? 0));

export function placeCrowd(plan, { counts = {}, level = 'ultra', place = 'home', solids = [], spots = [], seats = [], works = [], rails = [], pads = [], taken = [], aisle = {} } = {}) {
  if (!plan?.rooms?.length) return [];
  const rand = seeded(hash(`${plan.id}:crowd`));
  const rooms = Object.fromEntries(plan.rooms.map((r) => [r.id, r]));
  const B = Object.fromEntries(plan.rooms.map((r) => [r.id, boxOf(r)]));
  const cap = capAt(level);
  // (each room's ways: from the door a visitor comes in by, out from the bay, to each other door, each thing used
  // and each pad; the bay's from its pad)
  const entry = {};
  const first = pads[0]?.room ?? (rooms.bay ? 'bay' : plan.rooms[0].id);
  const pad0 = pads.find((p) => p.room === first && Number.isFinite(p.z));
  entry[first] = pad0 ? { x: pad0.x, z: pad0.z } : null;
  for (let queue = [first]; queue.length; ) {
    const at = queue.shift();
    for (const d of plan.doors) {
      const to = d.a === at ? d.b : d.b === at ? d.a : null;
      if (!to || Object.hasOwn(entry, to)) continue;
      entry[to] = { x: d.x, z: d.z };
      queue.push(to);
    }
  }
  const ways = {};
  for (const r of plan.rooms) {
    const from = entry[r.id];
    if (!from) continue;
    // (a panel one reads keeps only its circle: the ways go to what one uses)
    const to = [
      ...plan.doors.filter((d) => (d.a === r.id || d.b === r.id) && (d.x !== from.x || d.z !== from.z)),
      ...spots.filter((s) => s.room === r.id && (QUEUED.has(s.kind) || s.kind === 'use' || s.kind === 'page')),
      ...pads.filter((p) => p.room === r.id && Number.isFinite(p.z)),
    ];
    // (a way along a room's aisle is the aisle already)
    ways[r.id] = to.filter((b) => !(aisle[r.id] && Math.abs(from.x) < aisle[r.id] + 0.5 && Math.abs(b.x) < aisle[r.id] + 0.5)).map((b) => [from, { x: b.x, z: b.z }]);
  }
  const home = !Object.hasOwn(MIX, place) || place === 'home';
  const people = [];
  const bodies = taken.map((t) => ({ room: t.room, x: t.x, z: t.z, r: radiusOf(t.tall ?? 1.8), body: null }));
  let groups = 0;
  let apart = APART_SAME;
  let inRoom = new Map(); // body → how many of it in the room being filled
  let own = 0; // of the room's, its family's own (a generated station's)
  let visitors = 0;

  // (a body that may join this room: under its cap, not one already in its group, and a visitor only while the
  // place's own family keeps half the room)
  const may = (b, group) => (inRoom.get(b) ?? 0) < cap && !group?.includes(b) && (home || BODIES[b].family === place || visitors + 1 <= Math.max(1, own));
  // (a body not yet in the room first: the mix's choice, else one of its family, else a visitor while the family
  // keeps half; a second copy of a body is the last resort, the fewest in the room first; the lane's manager)
  const next = (group = null) => {
    for (let k = 0; k < 6; k++) {
      const b = pickBody(rand, place);
      if (!inRoom.get(b) && may(b, group)) return b;
    }
    const at = Math.floor(rand() * IDS.length);
    const order = IDS.map((_, i) => IDS[(at + i) % IDS.length]);
    const mine = (b) => home || BODIES[b].family === place;
    const fresh = order.filter((b) => !inRoom.get(b) && may(b, group));
    const again = order.filter((b) => inRoom.get(b) && may(b, group)).sort((a, b) => inRoom.get(a) - inRoom.get(b));
    return fresh.find(mine) ?? fresh[0] ?? again.find(mine) ?? again[0] ?? null;
  };
  // whether a body of radius r may stand at x, z in a room (`seat`: on a seat, which stands in its prop; `body`: none of
  // it within APART_SAME)
  const clear = (room, x, z, r, { seat = false, spot = null, body = null } = {}) => {
    const b = B[room];
    if (!b || !inBox(b, x, z, -(r + (seat ? 0 : WALL)))) return false;
    if (aisle[room] && Math.abs(x) < aisle[room] + r) return false;
    if (!seat) for (const [a, b] of ways[room] ?? []) if (toSegment(x, z, a, b) < WAY + r) return false;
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
    for (const o of bodies) {
      if (o.room !== room) continue;
      const d = Math.hypot(x - o.x, z - o.z);
      if (d < o.r + r || (body && o.body === body && d < apart)) return false;
    }
    return true;
  };
  const anywhere = (room, r, body = null) => {
    const b = B[room];
    for (let i = 0; i < TRIES; i++) {
      const x = b.x0 + rand() * (b.x1 - b.x0);
      const z = b.z0 + rand() * (b.z1 - b.z0);
      if (clear(room, x, z, r, { body })) return { x, z };
    }
    return null;
  };
  // (a copy's height and tone: its own, by the seed)
  const vary = (body) => {
    const scale = 1 + (rand() * 2 - 1) * TALLER;
    const k = 1 + (rand() * 2 - 1) * TONE;
    const tone = [0, 1, 2].map(() => k * (1 + (rand() * 2 - 1) * TONE * 0.4));
    return { scale, tall: BODIES[body].tall * scale, tone };
  };
  const toMiddle = (room, x, z) => Math.atan2(rooms[room].x - x, rooms[room].z - z);
  const put = (room, body, v, x, z, yaw, does, more = {}) => {
    const p = { id: `crowd:${room}:${people.length}`, body, tall: v.tall, scale: v.scale, tone: v.tone, room, x, y: Math.max(0, floorOf(rooms[room], x, z)), z, yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), does, ...more };
    people.push(p);
    bodies.push({ room, x, z, r: radiusOf(v.tall), body });
    inRoom.set(body, (inRoom.get(body) ?? 0) + 1);
    if (!home) BODIES[body].family === place ? own++ : visitors++;
    return p;
  };
  const undo = (n) => {
    for (const p of people.splice(people.length - n)) {
      bodies.pop();
      inRoom.set(p.body, inRoom.get(p.body) - 1);
      if (!home) BODIES[p.body].family === place ? own-- : visitors--;
    }
  };
  // one somewhere given (a seat, a bench, a rail): a body that may stand there, if one may
  const onto = (room, x, z, opts) => {
    for (let k = 0; k < 4; k++) {
      const body = next();
      if (!body) return null;
      const v = vary(body);
      if (clear(room, x, z, radiusOf(v.tall), { ...opts, body })) return { body, v };
    }
    return null;
  };

  for (const r of plan.rooms) {
    const want0 = Math.max(0, Math.floor(counts[r.id] ?? 0));
    if (!want0) continue;
    // (a small room still short at 6 m between two of a body is stood again at SMALL.apart)
    const tries = r.w * r.d < SMALL.floor ? [APART_SAME, SMALL.apart] : [APART_SAME];
    for (const a of tries) {
      apart = a;
      const start = people.length;
      fill(r, want0);
      if (people.length - start >= want0 || a === tries[tries.length - 1]) break;
      undo(people.length - start);
    }
  }
  // (and, for the crowd's face, crowdFace.js: each room's clear ways and whether a body may stand somewhere)
  Object.defineProperties(people, { ways: { value: ways }, legal: { value: (room, x, z, r) => clear(room, x, z, r) } });
  return people;

  function fill(r, want0) {
    let left = want0;
    inRoom = new Map();
    own = 0;
    visitors = 0;
    const cls = classOf(r.kind);
    const share = DO[cls] ?? {};
    const want = (k) => Math.round(left * (share[k] ?? 0));
    const plan0 = { walk: cls === 'hangar' ? Math.min(left, WALK.hangar) : Math.round(left * (WALK[cls] ?? 0)), queue: want('queue'), talk: want('talk'), work: want('work') };
    // (a hangar: its ground crew at work by the pads, facing them, and its travellers on their way)
    const crew = cls === 'hangar' ? pads.filter((p) => p.room === r.id) : null;
    if (crew) plan0.work = left - plan0.walk;

    // ── seats first, then whoever works where there is a bench or a console ──
    for (const [si, s] of seats.entries()) {
      if (!left || s.room !== r.id) continue;
      const got = onto(r.id, s.x, s.z, { seat: true });
      if (got) {
        put(r.id, got.body, got.v, s.x, s.z, s.yaw ?? 0, 'sit', { seat: s.id ?? `seat:${si}` });
        left--;
      }
    }
    for (const w of works) {
      if (!left || w.room !== r.id || plan0.work <= 0) continue;
      const got = onto(r.id, w.x, w.z, {});
      if (got) {
        put(r.id, got.body, got.v, w.x, w.z, w.yaw ?? 0, 'work');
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
        const body = next(line.map((p) => p.body));
        if (!body) break;
        const v = vary(body);
        const rad = radiusOf(v.tall);
        const gap = k ? prev + rad + STEP : 0;
        x += ux * gap;
        z += uz * gap;
        if (!clear(r.id, x, z, rad, { spot: s, body })) break;
        line.push(put(r.id, body, v, x, z, Math.atan2(-ux, -uz), 'queue', { group: g }));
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
    // ── talking, in twos and threes, no two of one body ──
    while (plan0.talk >= 2 && left >= 2) {
      const n = Math.min(left, plan0.talk, rand() < 0.55 ? 2 : 3);
      const who = [];
      for (let k = 0; k < n; k++) {
        const b = next(who);
        if (b) who.push(b);
      }
      if (who.length < 2) break;
      const vs = who.map(vary);
      const ring = RING + 0.04 * who.length;
      let done = false;
      for (let t = 0; t < TRIES && !done; t++) {
        const b = B[r.id];
        const cx = b.x0 + rand() * (b.x1 - b.x0);
        const cz = b.z0 + rand() * (b.z1 - b.z0);
        const a0 = rand() * Math.PI * 2;
        const g = `t${groups}`;
        let k = 0;
        for (; k < who.length; k++) {
          const a = a0 + (k * 2 * Math.PI) / who.length;
          const x = cx + Math.sin(a) * ring;
          const z = cz + Math.cos(a) * ring;
          if (!clear(r.id, x, z, radiusOf(vs[k].tall), { body: who[k] })) break;
          put(r.id, who[k], vs[k], x, z, Math.atan2(cx - x, cz - z), 'talk', { group: g });
        }
        if (k < who.length) undo(k);
        else done = true;
      }
      if (!done) break;
      groups++;
      left -= who.length;
      plan0.talk -= who.length;
    }
    // ── at a rail ──
    for (const l of rails) {
      if (!left || l.room !== r.id || rand() < 0.5) continue;
      const got = onto(r.id, l.x, l.z, {});
      if (got) {
        put(r.id, got.body, got.v, l.x, l.z, l.yaw ?? 0, 'lean');
        left--;
      }
    }
    // ── the rest: walkers, workers and standers, anywhere clear ──
    let misses = 0;
    while (left > 0 && misses < 4) {
      const body = next();
      if (!body) break;
      const v = vary(body);
      const at = anywhere(r.id, radiusOf(v.tall), body);
      if (!at) {
        misses++;
        continue;
      }
      if (plan0.walk > 0) {
        plan0.walk--;
        put(r.id, body, v, at.x, at.z, rand() * Math.PI * 2, 'walk', { stops: roundOf(r.id, at) });
      } else if (plan0.work > 0) {
        plan0.work--;
        const pad = crew?.length ? crew.reduce((a, q) => (Math.abs(q.x - at.x) < Math.abs(a.x - at.x) ? q : a)) : null;
        put(r.id, body, v, at.x, at.z, pad ? Math.atan2(pad.x - at.x, (pad.z ?? at.z) - at.z) : wallYaw(B[r.id], at.x, at.z), 'work');
      } else put(r.id, body, v, at.x, at.z, toMiddle(r.id, at.x, at.z) + (rand() - 0.5) * 1.2, 'stand');
      left--;
    }
  }

  // a walker's round: where it starts, a clear place in a room next door (or its own), and back
  function roundOf(room, from) {
    const near = plan.doors.filter((d) => d.a === room || d.b === room).map((d) => (d.a === room ? d.b : d.a));
    const stops = [{ room, x: from.x, z: from.z }];
    for (const to of [near.length ? near[Math.floor(rand() * near.length)] : room, room]) {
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
