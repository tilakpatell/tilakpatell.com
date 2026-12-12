// Hogwarts’ arrival films (cutscene/arrivalFilm.js plays them): the stock Falcon out of the cloud
// and down into the grounds, set down on the Quidditch pitch (`smooth`) or brought down on it hard
// and ploughed along it (`crash`). The films open on the orbit, the burn and the cloud as filmed
// before (the first FROM seconds of public/films/arrivals/<id>.mp4, kept); from there on they are
// the world itself, drawn by scripts/arrival-film.mjs, with the ship set into its scene. In the
// grounds’ own frame, as ./shots.js is: y up, the Black Lake at 0, the castle up the slope to the
// west of the pitch. Both end on the world’s own first frame for a later visit, the lawn’s opening
// pose (shared/cutscene.js’s openingPose), so the film hands over to the world without a jump.
// Pure.
//
//   ARRIVALS: { smooth, crash }, each { id, from, seconds, camera, ship, gear, glow, cloud, crashed? }
//     times are the film’s, 0 to `seconds`; the world’s frames are drawn from `from` on
//     camera, ship: lib/cutscene/shot.js’s keys (lib/cutscene/flight.js’s, through the waypoints)
//     gear, glow: [t, 0…1] tracks (filmShip.js’s); cloud: { to } the camera’s time the cloud’s
//     puffs reach to (film.js’s kind 'cloud', from the camera at `from`)
//     crashed: { at, rest, still } the times it hits, the furrow’s start, and where it stops
//   trackAt(keys, t) → the track’s value, blended straight, held at its ends
//   shakeAt(clip, t) → [x, y, z]: the camera’s shake, the crash’s impact
//   smokeAt(clip, t), dustAt(clip, t) → film.js’s puffs `list`, each puff where it was left
//   scarAt(clip, t) → { from, to, width } | null: the furrow so far (filmShip.js’s scar)
//   PITCH, REST, FROM, LIFT

import { curveAt, flown, framed } from '../../../../lib/cutscene/flight';

// lib/three/filmShip.js’s LIFT, from the ship’s origin to its gear’s feet (the test holds them equal;
// that file is three.js’s, this one is pure); its hull’s keel is HULL m over its origin
export const LIFT = 1.4;
const HULL = 0.93;

// the film’s seconds before the world’s frames: the orbit, the burn, the cloud at its whitest
export const FROM = 2.75;
const SECONDS = 12;
// the pitch (flat at 8 m, the stands to its west side), and where the ship stands on it, its nose
// to the castle
export const PITCH = { at: [296, 8, -45], ground: 8 };
export const REST = [296, PITCH.ground + LIFT, -45];
const WEST = Math.PI / 2;

// the world’s opening pose for a later visit (shared/cutscene.js’s openingPose(), pinned by
// hogwarts.test.js)
const OPENING = { at: [199.9114584, 33.4180226, -13.1630453], look: [188.1770832, 32.7180226, -15.6739093], fov: 55 };

// a camera’s glide through `points` ({ at, look, fov }), from rest at t0 to rest at t1: along a curve
// through them (Catmull–Rom), at a pace by the way’s own length that sets off gently and settles
// slowly (a cubic-bezier ease, PACE), sampled every frame into keys
const PACE = [0.42, 0, 0.2, 1];
const bezier = (a, b, k) => 3 * a * k * (1 - k) ** 2 + 3 * b * k * k * (1 - k) + k ** 3;
function paced(k) {
  let u = k;
  for (let i = 0; i < 8; i++) {
    const x = bezier(PACE[0], PACE[2], u) - k;
    const dx = 3 * PACE[0] * (1 - u) ** 2 + 6 * (PACE[2] - PACE[0]) * u * (1 - u) + 3 * (1 - PACE[2]) * u * u;
    if (Math.abs(dx) < 1e-6) break;
    u = Math.min(1, Math.max(0, u - x / dx));
  }
  return bezier(PACE[1], PACE[3], u);
}
const rom = (p0, p1, p2, p3, u) => 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u ** 3);
function along(points, u) {
  const n = points.length - 1;
  const i = Math.min(n - 1, Math.floor(u * n));
  const k = u * n - i;
  const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(n, i + 2)]];
  const v3 = (f) => [0, 1, 2].map((j) => rom(a[f][j], b[f][j], c[f][j], d[f][j], k));
  return { at: v3('at'), look: v3('look'), fov: rom(a.fov, b.fov, c.fov, d.fov, k) };
}
export function glide(t0, t1, points, step = 1 / 24) {
  const N = 400;
  const samples = Array.from({ length: N + 1 }, (_, i) => along(points, i / N));
  const lengths = [0];
  for (let i = 1; i <= N; i++) lengths.push(lengths[i - 1] + Math.hypot(...samples[i].at.map((v, j) => v - samples[i - 1].at[j])));
  const total = lengths[N];
  const keys = [];
  const count = Math.round((t1 - t0) / step);
  for (let f = 0; f <= count; f++) {
    const t = f === count ? t1 : t0 + f * step;
    const want = paced(Math.min(1, (t - t0) / (t1 - t0))) * total;
    let j = 1;
    while (j < N && lengths[j] < want) j++;
    const k = (want - lengths[j - 1]) / (lengths[j] - lengths[j - 1] || 1);
    const [a, b] = [samples[j - 1], samples[j]];
    const mix = (x, y) => x.map((v, i) => v + (y[i] - v) * k);
    keys.push({ t, at: mix(a.at, b.at), look: mix(a.look, b.look), fov: a.fov + (b.fov - a.fov) * k, ...(keys.length ? { ease: 'linear' } : {}) });
  }
  return keys;
}

// the films’ end: up from the pitch, over the stands and along the slope to the lawn, the ship left
// below and behind, onto the world’s opening pose
const crane = (t0, from) =>
  glide(t0, SECONDS - 1 / 24, [
    from,
    { at: [308, 36, -32], look: [240, 34, -28], fov: 50 },
    { at: [248, 38, -22], look: [190, 36, -18], fov: 53 },
    OPENING,
  ]);
// the flight’s camera keys up to t0, and the crane from there (its first key is the flight’s last)
const filmed = (points, t0) => {
  const from = points.at(-1);
  return [...framed(points, { step: 1 / 24 }), ...crane(t0, from).slice(1)];
};

// a chase’s waypoint at t: the camera `back` m behind the ship along its way, `up` over it and `side`
// to its right, looking `lead` m ahead of the hull’s middle and `drop` under it
const MIDDLE = 4.8; // (the hull’s middle over the model’s origin)
const unit3 = (a) => a.map((x) => x / (Math.hypot(...a) || 1));
function chase(ship, t, { back = 44, up = 12, side = 0, lead = 20, drop = 4, fov = 50 } = {}) {
  const { p, v } = curveAt(ship, t);
  const dir = unit3(v);
  const right = unit3([-dir[2], 0, dir[0]]);
  const mid = [p[0], p[1] + MIDDLE, p[2]];
  return {
    t,
    at: mid.map((x, i) => x - dir[i] * back + right[i] * side + (i === 1 ? up : 0)),
    look: mid.map((x, i) => x + dir[i] * lead + right[i] * side * 0.25 - (i === 1 ? drop : 0)),
    fov,
  };
}

// slowing from its dive at 130 m/s to a hover over the pitch, as a constant braking would; a turn to
// face the castle as it slows, begun as it flares (its nose off its way, as a ship that hovers can) and
// spread over two seconds, and down onto its gear
const smoothShip = flown(
  [
    { t: FROM, at: [255, 212, 480], v: [-6, -50, -120] },
    { t: 4, at: [266, 152, 330], v: [8, -48, -122] },
    { t: 5.5, at: [279, 80, 140], v: [10, -40, -122] },
    { t: 7, at: [293, 36, 0], v: [4, -21, -58], heading: -0.07, pitch: -0.28 },
    { t: 7.9, at: [295.5, 15.5, -40], v: [1, -3, -20], heading: 0.7, pitch: -0.05 },
    { t: 8.4, at: [REST[0], PITCH.ground + 6, REST[2]], v: [0, -1.5, 0], heading: WEST - 0.45, pitch: 0.04, bank: 0, throttle: 0.5 },
    { t: 9, at: REST, v: [0, 0, 0], heading: WEST, pitch: 0, bank: 0, throttle: 0.2 },
    { t: SECONDS, at: REST, v: [0, 0, 0], heading: WEST, pitch: 0, bank: 0, throttle: 0 },
  ],
  { step: 1 / 24, pin: 0.7 },
);
const smooth = {
  id: 'smooth',
  from: FROM,
  seconds: SECONDS,
  cloud: { to: 4.3 },
  ship: smoothShip,
  camera: filmed(
    [
      chase(smoothShip, FROM, { back: 40, up: 10 }),
      chase(smoothShip, 4, { back: 42, up: 12, side: 6 }),
      chase(smoothShip, 5, { back: 44, up: 13, side: 14 }),
      chase(smoothShip, 6, { back: 46, up: 12, side: 20, lead: 26 }),
      // (over the south stand, then down inside the oval on its east side, in front of the stands)
      { t: 7, at: [318, 44, 50], look: [293, 32, 4], fov: 50 },
      { t: 8, at: [323, 22, -4], look: [297, 17, -38], fov: 48 },
      { t: 9, at: [321, 12.5, -23], look: [296, 13, -45], fov: 48, v: [0, 0, 0], lookV: [0, 0, 0] },
    ],
    9,
  ),
  gear: [
    [7.9, 0],
    [8.6, 1],
  ],
  glow: [
    [7.4, 1],
    [8.4, 0.65],
    [9, 0.3],
    [9.7, 0],
  ],
};

// it hits at IMPACT (the film’s sound has the blow there), bounces, and ploughs north up the pitch
const IMPACT = 8.25;
const HIT = [300, PITCH.ground - HULL - 0.1, -13];
const STILL = [297, PITCH.ground - HULL - 0.35, -60];
// (in high over the south stand, clear of its spire, then down steeply onto the pitch inside the oval)
const crashShip = flown(
  [
    { t: FROM, at: [262, 260, 560], v: [-6, -70, -135], bank: 0.35 },
    { t: 4.2, at: [268, 178, 365], v: [4, -62, -130], bank: -0.25 },
    { t: 5.7, at: [284, 104, 196], v: [8, -46, -112], bank: 0.4 },
    { t: 7.1, at: [298, 70, 82], v: [1, -20, -80], bank: -0.3 },
    { t: 7.5, at: [299, 60, 46], v: [0.5, -40, -80], bank: -0.1 },
    { t: 7.8, at: [299.5, 42, 20], v: [0, -62, -72], pitch: -0.5 },
    { t: IMPACT - 0.01, at: HIT, v: [0, -58, -62], heading: 0.05, pitch: -0.45, bank: 0.28, throttle: 0.9 },
    { t: 8.5, at: [299.4, PITCH.ground + 2.5, -28], v: [-0.8, 4, -44], heading: 0.16, pitch: 0.12, bank: 0.1, throttle: 0.4 },
    { t: 8.75, at: [298.9, PITCH.ground - HULL - 0.2, -38], v: [-1.2, -3, -30], heading: 0.3, pitch: -0.06, bank: 0.2, throttle: 0.2 },
    { t: 9.2, at: [297.8, PITCH.ground - HULL - 0.3, -52], v: [-1, 0, -14], heading: 0.48, pitch: -0.04, bank: 0.16, throttle: 0 },
    { t: 9.7, at: STILL, v: [0, 0, 0], heading: 0.56, pitch: -0.05, bank: 0.13, throttle: 0 },
    { t: SECONDS, at: STILL, v: [0, 0, 0], heading: 0.56, pitch: -0.05, bank: 0.13, throttle: 0 },
  ],
  { step: 1 / 24, pin: 0.75 }, // (its rocking the pinned banks, each eased into the next)
);
const crash = {
  id: 'crash',
  from: FROM,
  seconds: SECONDS,
  cloud: { to: 4.2 },
  crashed: { at: IMPACT, still: 9.7, rest: STILL },
  ship: crashShip,
  camera: filmed(
    [
      chase(crashShip, FROM, { back: 38, up: 9 }),
      chase(crashShip, 4.2, { back: 40, up: 10, side: 8 }),
      chase(crashShip, 5.5, { back: 42, up: 10, side: 16 }),
      chase(crashShip, 6.6, { back: 46, up: 9, side: 22, lead: 30 }),
      // (down inside the oval on its east side, to see it come over the stand and hit)
      { t: 7.5, at: [338, 54, 66], look: [299, 50, 34], fov: 50 },
      { t: 7.9, at: [337, 37, 27], look: [300, 32, 8], fov: 50 },
      { t: IMPACT, at: [324, 13, 10], look: [300, 10, -14], fov: 48 },
      { t: 9.4, at: [322, 14, -30], look: [297, 9, -56], fov: 48, v: [0, 0, 0], lookV: [0, 0, 0] },
    ],
    9.4,
  ),
  gear: [[0, 0]],
  // (its engines stutter on the way down, and die in the blow)
  glow: [
    [FROM, 0.9],
    [5, 0.55],
    [5.3, 0.95],
    [6.6, 0.5],
    [6.8, 0.85],
    [IMPACT, 0.7],
    [IMPACT + 0.12, 0],
  ],
};

export const ARRIVALS = { smooth, crash };

export function trackAt(keys, t) {
  if (!keys?.length) return 0;
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys[keys.length - 1];
  if (t >= last[0]) return last[1];
  let i = 1;
  while (keys[i][0] < t) i++;
  const [[t0, v0], [t1, v1]] = [keys[i - 1], keys[i]];
  return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
}

// a small seeded noise: the same shake every run
const wobble = (t, f, seed) => Math.sin(t * f + seed) * 0.6 + Math.sin(t * f * 2.3 + seed * 1.7) * 0.4;

export function shakeAt(clip, t) {
  const c = clip.crashed;
  if (!c || t < c.at) return [0, 0, 0];
  const k = Math.exp(-(t - c.at) * 2.6) * 1.1;
  return [wobble(t, 41, 1) * k, wobble(t, 47, 2) * k * 0.8, wobble(t, 37, 3) * k * 0.5];
}

const shipPath = (clip, t) => curveAt(clip.ship, t).p;
const rand = (i, k) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// a crash’s smoke: puffs left where the ship was every EVERY s, rising and spreading as they age,
// gone after their life; from the wreck once it is still, a column
const EVERY = 1 / 12;
export function smokeAt(clip, t) {
  const c = clip.crashed;
  if (!c) return [];
  const out = [];
  const first = Math.ceil(clip.from / EVERY);
  for (let i = first; i * EVERY <= t; i++) {
    const born = i * EVERY;
    const age = t - born;
    const wreck = born >= c.still;
    const life = wreck ? 3.2 : born < c.at ? 1.6 : 2.4;
    if (age > life) continue;
    const at = wreck ? [c.rest[0] + (rand(i, 1) - 0.5) * 6, c.rest[1] + 4, c.rest[2] + (rand(i, 2) - 0.5) * 8] : shipPath(clip, born);
    const k = age / life;
    out.push({
      at: [at[0] + (rand(i, 3) - 0.5) * 3 + age * 1.5, at[1] + 2 + age * (wreck ? 5 : 2.2), at[2] + (rand(i, 4) - 0.5) * 3],
      size: (wreck ? 7 : 5) + age * (wreck ? 6 : 9),
      opacity: 0.75 * (1 - k) * Math.min(1, age * 8),
      turn: rand(i, 5) * Math.PI * 2,
    });
  }
  return out;
}

// the earth it throws up: puffs off the ground where it ploughs, from the blow to where it stops
export function dustAt(clip, t) {
  const c = clip.crashed;
  if (!c || t < c.at) return [];
  const out = [];
  for (let i = Math.ceil(c.at / EVERY); i * EVERY <= Math.min(t, c.still); i++) {
    const born = i * EVERY;
    const age = t - born;
    if (age > 2.6) continue;
    const p = shipPath(clip, born);
    const k = age / 2.6;
    for (const side of [-1, 1]) {
      out.push({
        at: [p[0] + side * (9 + age * 3) + (rand(i, side + 7) - 0.5) * 3, PITCH.ground + 2 + age * 2.4, p[2] + (rand(i, side + 9) - 0.5) * 6],
        size: 6 + age * 7,
        opacity: 0.85 * (1 - k) * Math.min(1, age * 10),
        turn: rand(i, side + 11) * Math.PI * 2,
      });
    }
  }
  return out;
}

export function scarAt(clip, t) {
  const c = clip.crashed;
  if (!c || t < c.at) return null;
  const to = shipPath(clip, Math.min(t, c.still));
  const from = shipPath(clip, c.at);
  return { from: [from[0], PITCH.ground, from[2]], to: [to[0], PITCH.ground, to[2]], width: 10 };
}
