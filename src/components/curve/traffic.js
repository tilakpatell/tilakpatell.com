// The Central Finite Curve's traffic (piece 2 of its design): everyone else
// out here, and how they get about. A ship comes in somewhere near you,
// flies across your way and leaves ahead, by a portal at each end if it is
// one of Rick's own (`wayOf`: the Council's saucers) and by a fold of its own
// drive if it is anyone else: the green portal is Rick's alone. Who
// flies depends on where you are: out in the open, families in their saucers,
// junk haulers, Gear People, Gromflomite bugs and the Galactic Federation's
// patrols, now and then a wing of three; by the Citadel, mostly the Council of
// Ricks' saucers; by Gazorpazorp, the Gazorpians' own ships. Round the Citadel
// the Council's saucers also circle on two rings (`ringAt`). Pure numbers,
// tested in Node; fleet.js draws them.
//
// KINDS: { [kind]: its length in the Curve's units } (the cruiser you fly is about one)
// mixAt(ship, places) → [[kind, weight]]: who flies where the ship is
// createCurveTraffic({ rand }) → { live, update(dt, t, ship, nose, places, edge) → live }
//   ship { x, y, z }, nose a unit [x, y, z]; live: the trips under way, each
//   { id, kind, size, crew, from, dir, long, speed, born }
// tripAt(trip, t) → { at, shown, inK, outK, inAt, outAt, r, done }: where it is
//   and how much of it shows (0…1: it comes out of the first portal and goes
//   into the second), each portal's opening (0…1) and where it stands, its
//   radius, and whether it's over
// crewAt(trip, i) → [right, up]: the i-th ship of a wing's place across its course, in its lengths
// ringAt(i, t) → { at, dir }: the i-th of RING.count saucers circling the Citadel

const { PI, sin, cos, hypot, max } = Math;

export const KINDS = Object.freeze({ saucer: 1.6, hauler: 2.6, gearship: 2.2, gromflomite: 0.9, patrol: 1.1, councilship: 1.4, 'gazorp-ship': 1.5 });
const OPEN = Object.freeze([
  ['saucer', 3],
  ['hauler', 2],
  ['gearship', 1],
  ['gromflomite', 2],
  ['patrol', 2],
]);
// how near a place counts as being by it, for its own traffic (past its surface)
export const BY = 300;
const OWN = Object.freeze({ citadel: ['councilship', 6], gazorpazorp: ['gazorp-ship', 5] });

export const TRIP = Object.freeze({
  every: [2.2, 5.5], // seconds between one trip's start and the next's
  most: 5, // trips under way at once
  ahead: [9, 24], // how far ahead of the ship a trip's course crosses its way
  side: [10, 26], // and how far past its middle it crosses (it comes from further off to one side)
  long: [34, 70], // how long a course is
  speed: [2.6, 5.4], // how fast it's flown
  open: 0.45, // seconds a portal takes to open
  shut: 0.35, // and to shut
  lead: 1.1, // seconds before it gets there the second portal opens
  wing: 0.35, // the chance a Federation patrol comes as a wing of three
  clear: 1.5, // a course keeps this many radii (and its own length) off every place
});
// the wing's places across its course, in its lengths (right, up): the lead, and one either side behind
const WING = Object.freeze([
  [0, 0],
  [-2.1, -0.5],
  [2.1, -0.5],
]);
export const crewAt = (trip, i) => WING[i % WING.length];

// (the ring's saucers drawn bigger than the traffic's, `size`, so they read against the Citadel's sixty)
export const RING = Object.freeze({ count: 6, r: [88, 106], tilt: [0.32, -0.22], spin: [0.05, -0.038], size: 3 });

const smooth = (k) => {
  const v = k < 0 ? 0 : k > 1 ? 1 : k;
  return v * v * (3 - 2 * v);
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (rand, [a, b]) => a + rand() * (b - a);
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (v) => {
  const l = hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The way across a course (its right, then its up), from its direction.
export function frameOf(dir) {
  const right = unit(Math.abs(dir[1]) > 0.95 ? cross(dir, [1, 0, 0]) : cross([0, 1, 0], dir));
  return [right, cross(dir, right)];
}

export function mixAt(ship, places = []) {
  const mix = OPEN.map(([k, w]) => [k, w]);
  for (const p of places) {
    const own = OWN[p.id];
    if (!own) continue;
    if (hypot(ship.x - p.at[0], ship.y - p.at[1], ship.z - p.at[2]) < p.r + BY) mix.push([own[0], own[1]]);
  }
  return mix;
}
const pick = (mix, rand) => {
  const all = mix.reduce((s, [, w]) => s + w, 0);
  let r = rand() * all;
  for (const [k, w] of mix) if ((r -= w) < 0) return k;
  return mix.at(-1)[0];
};

// how near a segment comes to a point
const nearest = (a, b, p) => {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1;
  const k = clamp01(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / l2);
  return hypot(a[0] + ab[0] * k - p[0], a[1] + ab[1] * k - p[1], a[2] + ab[2] * k - p[2]);
};
// a course that keeps off every place, inside the wall
export function clearCourse(from, to, size, places = [], edge = Infinity) {
  if (hypot(...from) > edge - 40 || hypot(...to) > edge - 40) return false;
  return places.every((p) => nearest(from, to, p.at) > p.r * TRIP.clear + size * 4);
}

// A course across the ship's way: it crosses `ahead` of the ship, from one
// side to the other, a little up or down and a little toward or away.
export function courseFor(ship, nose, rand) {
  const at = [ship.x, ship.y, ship.z];
  const [right, up] = frameOf(nose);
  const side = rand() < 0.5 ? -1 : 1;
  // (a little under the ship's line, as the chase camera looks down over it)
  const meet = add(add(at, nose, span(rand, TRIP.ahead)), up, -1.5 + (rand() - 0.5) * 6);
  const long = span(rand, TRIP.long);
  // across, tipped a little up or down and along
  const dir = unit(add(add(right, up, (rand() - 0.5) * 0.5), nose, (rand() - 0.5) * 0.7).map((v) => v * -side));
  // (it crosses a little past its middle, so it's coming from further off to one side)
  const from = add(meet, dir, -(long * 0.5 + span(rand, TRIP.side) - TRIP.side[0]));
  return { from, dir, long };
}

export function createCurveTraffic({ rand = Math.random } = {}) {
  const live = [];
  let next = 0.6; // (the first soon after you come out)
  let ids = 0;
  return {
    live,
    update(dt, t, ship, nose, places = [], edge = Infinity) {
      for (let i = live.length - 1; i >= 0; i--) if (tripAt(live[i], t).done) live.splice(i, 1);
      if (t < next) return live;
      next = t + span(rand, TRIP.every);
      if (live.length >= TRIP.most) return live;
      const kind = pick(mixAt(ship, places), rand);
      const crew = kind === 'patrol' && rand() < TRIP.wing ? 3 : 1;
      const size = KINDS[kind];
      for (let tries = 0; tries < 4; tries++) {
        const c = courseFor(ship, nose, rand);
        if (!clearCourse(c.from, add(c.from, c.dir, c.long), size * (crew > 1 ? 3 : 1), places, edge)) continue;
        live.push({ id: ++ids, kind, size, crew, ...c, speed: span(rand, TRIP.speed), born: t });
        break;
      }
      return live;
    },
  };
}

// A trip on its clock. The ship starts just behind the first portal as it
// finishes opening and flies at its speed; it shows as it passes through
// the portal (over its own length), and goes the same way into the second.
export function tripAt(trip, t) {
  const age = t - trip.born;
  const go = age - TRIP.open; // (seconds it's been flying)
  const size = trip.size;
  const d = max(0, go) * trip.speed - size; // how far its middle is along the course (it starts a length behind)
  const at = add(trip.from, trip.dir, d);
  const shown = clamp01((d + size * 0.5) / size) * clamp01((trip.long - d + size * 0.5) / size);
  const r = size * (trip.crew > 1 ? 3.4 : 0.95);
  // the first portal: open as it starts, held till the ship's through, then shut
  const passed = (size * 1.5) / trip.speed + TRIP.open; // (the age it's clear of it)
  const inK = age < passed ? smooth(age / TRIP.open) : 1 - smooth((age - passed) / TRIP.shut);
  // the second: open from `lead` seconds before it gets there, shut once it's in
  const reach = TRIP.open + (trip.long + size) / trip.speed; // (the age its middle meets it)
  const gone = TRIP.open + (trip.long + size * 2.5) / trip.speed; // (the age it's in, tail and all)
  const outK = age < reach - TRIP.lead - TRIP.open ? 0 : age < gone ? smooth((age - (reach - TRIP.lead - TRIP.open)) / TRIP.open) : 1 - smooth((age - gone) / TRIP.shut);
  return { at, shown, inK, outK, inAt: trip.from, outAt: add(trip.from, trip.dir, trip.long), r, done: age > gone + TRIP.shut };
}

// The Council's saucers round the Citadel: half on one ring, half on another,
// tilted against each other and turning opposite ways, each nose along its ring.
export function ringAt(i, t) {
  const ring = i % 2;
  const n = RING.count / 2;
  const a = ((Math.floor(i / 2) + ring * 0.5) / n) * PI * 2 + t * RING.spin[ring];
  const r = RING.r[ring];
  const tilt = RING.tilt[ring];
  const flat = [cos(a) * r, 0, sin(a) * r];
  const at = [flat[0], flat[2] * sin(tilt), flat[2] * cos(tilt)];
  const way = Math.sign(RING.spin[ring]);
  const d = [-sin(a) * way, 0, cos(a) * way];
  const dir = unit([d[0], d[2] * sin(tilt), d[2] * cos(tilt)]);
  return { at, dir };
}

// How a kind gets about. The green portal is Rick's alone (the owner,
// 2026-12-14): only his own open one, so of the traffic only the Council of
// Ricks' saucers come and go by portal. Everyone else folds in and out: a
// flash of their drive, drawn by ./foldDraw.js, in their own colour.
//   wayOf(kind) → 'portal' | 'fold'; foldColour(kind) → its drive's light
export const RICKS = Object.freeze(['councilship']);
const DRIVE = Object.freeze({ saucer: '#bfe0ff', hauler: '#ffc27a', gearship: '#ffdf9a', gromflomite: '#c8a8ff', patrol: '#c8a8ff', 'gazorp-ship': '#ff9a6a' });
export const wayOf = (kind) => (RICKS.includes(kind) ? 'portal' : 'fold');
export const foldColour = (kind) => DRIVE[kind] ?? '#bfe0ff';

export const TRAFFIC_KINDS = Object.freeze(Object.keys(KINDS));
