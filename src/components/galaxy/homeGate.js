// The gate home: the way back out of a galaxy far, far away, to the universe
// it hangs in. On the universe map you fly into a hyperspace gate to come in
// (gateway.js); here the same gate is seen from its far side, one in every
// system, its hyperspace gold where everything else in this galaxy is blue or
// red (homeGateDraw.js). Fly into it and you're on your way home; U, a tap on
// its name or E beside it flies you in. Pure numbers, so it's tested in
// Node: the scene places it and asks, the page leaves.
//
// HOME_GATE: its id, names, sizes and where the page goes
// gateSpot(sys, solids, seen) → [x, y, z]: where it hangs in a system: in
//   view of `seen` ({ at: [x, y, z], aspect, fov }: where a pilot comes out of
//   hyperspace, nose on the planet, and the lens they see it through), beside
//   the planet where a wide screen has room, over it on a narrow one, out past
//   the moment round the planet and clear of everything solid there; with no
//   `seen`, or no room in view, round from the system's own bearing (the
//   same every time)
// gateBehind(ship, solids) → [x, y, z] | null: where it hangs when you came
//   out of it (the crossing in from the universe map, lib/emerge.js): straight
//   behind the ship ({ x, y, z, heading, pitch }) along its tail, GATE_BEHIND.dist
//   off, so the ship has just burst out of its mouth and the chase camera starts
//   right by its rim; null where that spot hasn't GATE_BEHIND.clear of room
//   (gateSpot's room: the gate's reach to anything solid's), so the scene hangs
//   it in view instead
// gateSolid(at) → the scene's solid for it (space.js's shape: a goal, not solid, flown `into`)
// intoGate(gate, ship) → { x, y, z, heading }: where the autopilot takes you: its middle
// throughGate(a, b, gate) → whether the step from a to b ({ x, y, z }) went into its mouth
// homeNoteDue(seen) / HOME_NOTE_KEY: the line that says where the way home is, once a visit

export const HOME_GATE = {
  id: 'homegate',
  name: 'The gate home',
  short: 'Home', // (the HUD's mark, beside the jump's)
  wide: 'Home · back to the universe', // (a touch screen's button, for the first moments of a visit)
  away: 'The gate home can’t be reached from here', // (the page's note, when a controller's ↓ asks for it in a jump or a crash: galaxy/pad.js)
  line: 'The gate home · back to the universe',
  to: '/universe/starwars', // (the gate you came in by, on the universe map)
  r: 18, // the mouth's radius (a Star Destroyer is 16 long: a fighter flies in with room, a freighter too, and it's found from where you come out)
  reach: 36, // at it within this: where its prompt comes up (and its name, under its burning edge)
  mouth: 0.82, // of its radius: nearer its middle than this and you're through
  accent: '#ffd27a', // Home's gold on the universe map (universes.js): the colour of the way back
};

// where it hangs: this far from the planet's middle at least (the moment
// round a planet is all within about 400, places.js), past the planet's own
// reach by `past`, and each try further out and round by `step`
const SPOT = { least: 520, past: 200, step: 70, rings: 5, turns: 16, height: 70, clear: 70 };
// and in view: the chase camera looks this far under the level (planetArrival.js); the
// gate this far above the planet's middle (of its radius on the screen) when it's beside
// it, where there's `room` beside it on the screen; the nearest and furthest it hangs
// from where you come out; and nothing as big as `big` or bigger (a Death Star, its
// shield, a big moon, a capital ship's hull) within `gap` of its `halo` (of its radius) on the screen
const DEG = Math.PI / 180;
const VIEW = { down: 12 * DEG, lift: 0.35, room: 2.6 * DEG, near: 300, far: 1500, big: 12, halo: 1.6, gap: 1.5 * DEG };

// a system's own number, from its id (the same every visit)
const seedOf = (id) => {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

// how much room a spot has: the least gap between the gate's reach and
// anything solid's (its reach, where it has one)
const roomAt = (x, y, z, solids) => {
  let room = Infinity;
  for (const o of solids) {
    if (o.id === HOME_GATE.id) continue;
    room = Math.min(room, Math.hypot(x - o.at[0], y - o.at[1], z - o.at[2]) - (o.reach ?? o.r) - HOME_GATE.reach);
  }
  return room;
};

// The ways from `seen` it could hang, best first: off the planet's limb
// halfway to the screen's side, a little above its middle, where the
// screen has room there (a phone's too: over the planet is under the
// crew's lines and the top row), right first (the crew's lines are on the
// left); else over it, halfway to the screen's top; then the other side,
// and the other way. Each is { yaw, pitch } from the level line to the
// planet, in radians (yaw to the right, pitch up)
function bearingsFrom(seen, planet) {
  const [x, y, z] = seen.at;
  const out = Math.hypot(x, y, z) || 1;
  const v = ((seen.fov ?? 34) * Math.PI) / 360;
  const h = Math.atan(Math.tan(v) * (seen.aspect ?? 16 / 9));
  const p0 = -Math.atan2(y, Math.hypot(x, z)); // (the planet's middle, under the level from above its equator)
  const a = Math.asin(Math.min(1, (planet?.r ?? 0) / out)); // (its radius, as seen)
  const side = { yaw: (a + h) / 2, pitch: p0 + a * VIEW.lift };
  const top = { yaw: h * 0.3, pitch: (p0 + a + v - VIEW.down) / 2 };
  const [first, second] = h - a >= VIEW.room ? [side, top] : [top, side];
  return [first, { ...first, yaw: -first.yaw }, second, { ...second, yaw: -second.yaw }];
}

// whether something big is over the gate or behind it, from `from` looking along `d` to it `go` off
// (the planet isn't asked: the bearings are off its limb)
function crowded(from, d, go, solids) {
  const g = Math.atan((HOME_GATE.r * VIEW.halo) / go);
  for (const o of solids) {
    if ((o.r ?? 0) < VIEW.big || o.id === 'planet' || o.id === HOME_GATE.id) continue;
    const [ox, oy, oz] = [o.at[0] - from[0], o.at[1] - from[1], o.at[2] - from[2]];
    const od = Math.hypot(ox, oy, oz);
    if (od <= o.r) return true;
    const apart = Math.acos(Math.max(-1, Math.min(1, (ox * d[0] + oy * d[1] + oz * d[2]) / od)));
    if (apart < Math.asin(o.r / od) + g + VIEW.gap) return true;
  }
  return false;
}

// along each bearing from `seen`, the nearest spot `from` or more off the
// planet's middle with room (short of the planet's moment, where you come
// out far off a big one, or past it), then each `step` further; one with
// nothing big over it or behind it first, else the first with room
function inView(seen, solids, from) {
  const [x, y, z] = seen.at;
  const l = Math.hypot(x, z) || 1;
  const [fx, fz] = [-x / l, -z / l]; // (the nose, on the planet)
  let fallback = null;
  for (const { yaw, pitch } of bearingsFrom(seen, solids.find((o) => o.id === 'planet'))) {
    const c = Math.cos(pitch);
    // (the right of a nose (fx, 0, fz) is (-fz, 0, fx))
    const d = [c * (Math.cos(yaw) * fx - Math.sin(yaw) * fz), Math.sin(pitch), c * (Math.cos(yaw) * fz + Math.sin(yaw) * fx)];
    // (where the line of sight leaves the ball `from` round the planet, if it goes in)
    const b = x * d[0] + y * d[1] + z * d[2];
    const q = b * b - (x * x + y * y + z * z - from * from);
    const ways = [VIEW.near];
    for (let go = VIEW.near + SPOT.step; go <= VIEW.far; go += SPOT.step) ways.push(go);
    if (q > 0 && -b + Math.sqrt(q) > VIEW.near) ways.push(-b + Math.sqrt(q));
    ways.sort((m, n) => m - n);
    for (const go of ways) {
      const at = [x + d[0] * go, y + d[1] * go, z + d[2] * go];
      if (Math.hypot(at[0], at[1], at[2]) < from - 1e-6 || roomAt(at[0], at[1], at[2], solids) < SPOT.clear) continue;
      if (!crowded(seen.at, d, go, solids)) return at;
      fallback ??= at;
    }
  }
  return fallback;
}

export function gateSpot(sys, solids = [], seen = null) {
  const planet = solids.find((o) => o.id === 'planet');
  const from = Math.max(SPOT.least, (planet ? (planet.reach ?? planet.r) : 0) + SPOT.past);
  const seenAt = seen?.at && inView(seen, solids, from);
  if (seenAt) return seenAt;
  const seed = seedOf(sys?.id ?? '');
  const a0 = seed * Math.PI * 2;
  let best = null;
  for (let ring = 0; ring < SPOT.rings; ring++) {
    const d = from + ring * SPOT.step;
    for (let i = 0; i < SPOT.turns; i++) {
      // (round from the system's own bearing, one side then the other; a little above or below the planet's plane, by the seed)
      const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((Math.PI * 2) / SPOT.turns);
      const at = [Math.cos(a) * d, (seed * 2 - 1) * SPOT.height, Math.sin(a) * d];
      const room = roomAt(at[0], at[1], at[2], solids);
      if (room >= SPOT.clear) return at;
      if (!best || room > best.room) best = { at, room };
    }
  }
  return best.at;
}

// come out of it: how far behind the ship its middle hangs (just past its
// mouth's ball, HOME_GATE.r × mouth, 14.8: flying on takes you away from it,
// not through it, and the chase camera, 1.1 to 1.5 behind the ship, starts
// right by its rim), and the least room it needs there (less than SPOT.clear:
// where you came out is fixed, and the nearest planet's moment is 57 clear of
// it at worst, Alderaan's)
export const GATE_BEHIND = Object.freeze({ dist: 16.5, clear: 20 });

export function gateBehind(ship, solids = []) {
  // (the tail: universe/ship.js's noseOf, written out so this file imports nothing, turned round)
  const p = ship.pitch || 0;
  const n = [-Math.sin(ship.heading) * Math.cos(p), Math.sin(p), -Math.cos(ship.heading) * Math.cos(p)];
  const at = [ship.x - n[0] * GATE_BEHIND.dist, ship.y - n[1] * GATE_BEHIND.dist, ship.z - n[2] * GATE_BEHIND.dist];
  return roomAt(at[0], at[1], at[2], solids) >= GATE_BEHIND.clear ? at : null;
}

// (r: not solid, flown through; `into`: the autopilot goes to its middle, not to a park beside it)
export const gateSolid = (at) => ({ id: HOME_GATE.id, name: HOME_GATE.name, at: [...at], r: 0.01, reach: HOME_GATE.reach, goal: true, into: true });

export function intoGate(gate, ship) {
  const dx = gate.at[0] - ship.x;
  const dz = gate.at[2] - ship.z;
  // (the heading that looks along it: universe/ship.js's headingTo, written out so this file imports nothing)
  return { x: gate.at[0], y: gate.at[1], z: gate.at[2], heading: Math.atan2(-dx, -dz) };
}

export function throughGate(a, b, gate, r = HOME_GATE.r) {
  if (!a || !b || !gate) return false;
  const c = gate.at;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const l2 = dx * dx + dy * dy + dz * dz;
  // (how close the step came to its middle: the gate faces whoever's looking, so its mouth is a ball)
  const k = l2 > 1e-12 ? Math.max(0, Math.min(1, ((c[0] - a.x) * dx + (c[1] - a.y) * dy + (c[2] - a.z) * dz) / l2)) : 1;
  const x = a.x + dx * k - c[0];
  const y = a.y + dy * k - c[1];
  const z = a.z + dz * k - c[2];
  const m = r * HOME_GATE.mouth;
  return x * x + y * y + z * z < m * m;
}

// the line on where the way home is, said once a visit (the session's)
export const HOME_NOTE_KEY = 'tp-galaxy-home';
export const homeNoteDue = (seen) => seen !== '1';
