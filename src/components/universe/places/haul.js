// What you trade at a stall, carried (docks lane 4e): a good bought goes to
// your ship as crates on a loader, a sled that hovers out from beside the
// ship to the stall, takes them on and brings them back to the hold; a good
// sold comes out of the hold on one and is left at the stall. The trade
// itself is done the moment it's pressed (market/trade.js: the hold and the
// purse right at once); this is only what you see of it, so nothing waits on
// it and nothing is lost if you leave before a sled is home. The way is the
// rooms library's (src/lib/rooms/nav.js's route, from beside the ship to
// where you stood at the stall), the sled stopping short of a door till it's
// open. A few at once, each a moment after the last; the rest wait their
// turn, a second sale of the same good to the same stall riding on a sled
// that's waiting. Pure.
//
//   HAUL: { speed (m/s), dwell (s stopped at each end, the crates on or off half way through), most (sleds at once),
//     gap (s between two setting out), crates (the most a sled carries), wait (m short of a shut door), corner (m of a
//     turn's ease either side of a corner) }
//   cratesFor(n) → the crates n units are carried as: a crate a unit, at most HAUL.crates; none for nothing
//   createHaul() → { run: [trip], wait: [trip], since, next }
//   haulTrade(haul, { good, n, way: 'load' | 'unload', colour, path }) → whether it's taken
//     way: 'load' bought (out empty, back with it), 'unload' sold (out with it, back empty)
//     path: route's points from beside the ship to the stall, [{ x, z, room, door? }], two at least
//   stepHaul(haul, dt, { open? }) → [{ type: 'loaded' | 'dropped' | 'done', trip }]
//     open(doorId) → whether a door is open enough to go through (every door, when not given)
//   sledsOf(haul) → [{ id, good, way, crates, colour, x, z, room, yaw }]   crates: carried now; yaw: facing
//     (−sin yaw, −cos yaw), as dockScene.js's walker does

export const HAUL = Object.freeze({ speed: 3.4, dwell: 1.6, most: 3, gap: 1.2, crates: 6, wait: 1.2, corner: 1 });

export const cratesFor = (n) => (Number.isFinite(n) && n >= 1 ? Math.min(HAUL.crates, Math.floor(n)) : 0);

export const createHaul = () => ({ run: [], wait: [], since: Infinity, next: 1 });

const WAYS = new Set(['load', 'unload']);

// a trip's stages in order: moving along its path (from s0 to s1) or stopped at an end, the crates going on or off
// half way through a stop
function stagesOf(way, length) {
  const out = { kind: 'move', from: 0, to: length };
  const back = { kind: 'move', from: length, to: 0 };
  const stall = { kind: 'stop', at: length };
  const home = { kind: 'stop', at: 0 };
  return way === 'load' ? [out, { ...stall, on: true }, back, { ...home, off: true }] : [{ ...home, on: true }, out, { ...stall, off: true }, back];
}

const lengthOf = (path) => path.reduce((t, p, i) => (i ? t + Math.hypot(p.x - path[i - 1].x, p.z - path[i - 1].z) : 0), 0);

// (the distance along the path of each point)
const marksOf = (path) => {
  const marks = [0];
  for (let i = 1; i < path.length; i++) marks.push(marks[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
  return marks;
};

function startTrip(haul, trip) {
  trip.stage = 0;
  trip.t = 0;
  trip.s = trip.stages[0].kind === 'move' ? trip.stages[0].from : trip.stages[0].at;
  trip.carry = 0;
  haul.run.push(trip);
  haul.since = 0;
}

export function haulTrade(haul, { good, n, way, colour, path }) {
  const crates = cratesFor(n);
  if (!haul || !crates || !WAYS.has(way) || !Array.isArray(path) || path.length < 2) return false;
  const length = lengthOf(path);
  if (!(length > 0.5)) return false;
  const end = path[path.length - 1];
  // (a waiting sled for the same good, the same way, to the same stall takes it on, as far as it holds)
  const same = haul.wait.find((t) => t.good === good && t.way === way && t.crates < HAUL.crates && Math.hypot(t.end.x - end.x, t.end.z - end.z) < 0.01);
  if (same) {
    same.crates = Math.min(HAUL.crates, same.crates + crates);
    return true;
  }
  const trip = { id: haul.next++, good, way, colour, crates, path, marks: marksOf(path), length, end, stages: stagesOf(way, length) };
  if (haul.run.length < HAUL.most && haul.since >= HAUL.gap) startTrip(haul, trip);
  else haul.wait.push(trip);
  return true;
}

// how far a sled may go toward `to` before a shut door stops it
function capped(trip, s, to, open) {
  const forward = to > s;
  let lim = to;
  trip.path.forEach((p, i) => {
    if (!p.door || open(p.door, p)) return;
    const at = trip.marks[i];
    if (forward && at >= s - 1e-9) lim = Math.min(lim, Math.max(s, at - HAUL.wait));
    if (!forward && at <= s + 1e-9) lim = Math.max(lim, Math.min(s, at + HAUL.wait));
  });
  return lim;
}

export function stepHaul(haul, dt, { open = () => true } = {}) {
  const events = [];
  if (!haul || !(dt > 0)) return events;
  haul.since += dt;
  for (const trip of [...haul.run]) {
    let left = dt;
    while (left > 1e-12 && trip.stage < trip.stages.length) {
      const st = trip.stages[trip.stage];
      if (st.kind === 'move') {
        const dir = Math.sign(st.to - trip.s) || 1;
        const lim = capped(trip, trip.s, st.to, open);
        const room = Math.abs(lim - trip.s);
        const go = Math.min(room, HAUL.speed * left);
        trip.s += dir * go;
        left -= go / HAUL.speed;
        if (Math.abs(st.to - trip.s) < 1e-9) {
          trip.s = st.to;
          trip.stage++;
          trip.t = 0;
        } else if (go < HAUL.speed * left || room < 1e-9) break; // (held at a door: the rest of this frame waits)
      } else {
        const half = HAUL.dwell / 2;
        const was = trip.t;
        const take = Math.min(left, HAUL.dwell - trip.t);
        trip.t += take;
        left -= take;
        if (was < half && trip.t >= half) {
          if (st.on) {
            trip.carry = trip.crates;
            events.push({ type: 'loaded', trip });
          }
          if (st.off) {
            trip.carry = 0;
            events.push({ type: 'dropped', trip });
          }
        }
        if (trip.t >= HAUL.dwell - 1e-9) {
          trip.stage++;
          trip.t = 0;
        }
      }
    }
    if (trip.stage >= trip.stages.length) {
      haul.run.splice(haul.run.indexOf(trip), 1);
      events.push({ type: 'done', trip });
    }
  }
  // (the next out, a moment after the last, while there's room)
  while (haul.wait.length && haul.run.length < HAUL.most && haul.since >= HAUL.gap) startTrip(haul, haul.wait.shift());
  return events;
}

// where along its path a distance is: the point, the leg it's on, and that leg's direction
function along(trip, s) {
  const { path, marks } = trip;
  let i = 1;
  while (i < path.length - 1 && marks[i] < s) i++;
  const a = path[i - 1];
  const b = path[i];
  const l = marks[i] - marks[i - 1] || 1;
  const k = Math.min(1, Math.max(0, (s - marks[i - 1]) / l));
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, leg: i, dir: [(b.x - a.x) / l, (b.z - a.z) / l], room: s <= 0 ? path[0].room : b.room };
}

// the way a sled faces at s going forward: its leg's, eased round a corner over HAUL.corner either side of it
function heading(trip, s) {
  const { path, marks } = trip;
  const here = along(trip, s);
  let [fx, fz] = here.dir;
  for (let i = 1; i < path.length - 1; i++) {
    const off = s - marks[i];
    if (Math.abs(off) >= HAUL.corner) continue;
    const before = along(trip, marks[i] - 1e-6).dir;
    const after = along(trip, marks[i] + 1e-6).dir;
    const k = (off + HAUL.corner) / (2 * HAUL.corner);
    const e = k * k * (3 - 2 * k);
    fx = before[0] + (after[0] - before[0]) * e;
    fz = before[1] + (after[1] - before[1]) * e;
    const l = Math.hypot(fx, fz) || 1;
    fx /= l;
    fz /= l;
    break;
  }
  return [fx, fz];
}

const yawOf = ([fx, fz]) => Math.atan2(-fx, -fz);

export function sledsOf(haul) {
  return (haul?.run ?? []).map((trip) => {
    const st = trip.stages[Math.min(trip.stage, trip.stages.length - 1)];
    const at = along(trip, trip.s);
    let face;
    if (st.kind === 'move') {
      const [fx, fz] = heading(trip, trip.s);
      face = st.to >= st.from ? [fx, fz] : [-fx, -fz];
    } else {
      // (stopped: turned round from the way it came to the way it goes, over the stop)
      const next = trip.stages[trip.stage + 1];
      const prev = trip.stages[trip.stage - 1];
      const arrive = prev ? (prev.to >= prev.from ? 1 : -1) : -1;
      const leave = next ? (next.to >= next.from ? 1 : -1) : -arrive;
      const [fx, fz] = heading(trip, trip.s);
      const k = Math.min(1, trip.t / HAUL.dwell);
      const a = Math.atan2(-fx * arrive, -fz * arrive);
      const b = Math.atan2(-fx * leave, -fz * leave);
      let d = b - a;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      const e = k * k * (3 - 2 * k);
      return { id: trip.id, good: trip.good, way: trip.way, crates: trip.carry, colour: trip.colour, x: at.x, z: at.z, room: at.room, yaw: a + d * e };
    }
    return { id: trip.id, good: trip.good, way: trip.way, crates: trip.carry, colour: trip.colour, x: at.x, z: at.z, room: at.room, yaw: yawOf(face) };
  });
}
