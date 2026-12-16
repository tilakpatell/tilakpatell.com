// What a ship's broken pieces look like, as plain rules: which of the six
// wreckage models (public/models/gen3d/break-*, #2863) a piece is drawn as,
// how that model is turned and sized to the piece's collider, how a piece
// flies and turns, and how long it burns, glows and lingers. No three, no
// DOM: ./wreckage.js draws by it.
//
// A piece is lib/combat/flight/breakup.js's `pieceOf` (issue #2894):
// { id, kind, pos, vel, spin, mass, collider: { shape, size } }, sizes in map
// units (the parts table's unit size times the ship's metres). A hull broken
// in two at its seam (breakup.js's `halves`) is two pieces of kind 'fore' and
// 'aft'. A part a ship loses leaves its torn root on the hull: `STUB`.
//
//   MODELS: kind → { model, box } (box: the model's size in its own frame,
//     measured from the files: every one is 1.9 on its longest side)
//   modelFor(kind) → the model's name (break-debris-chunks for a kind it has
//     none of)
//   fitTo(name, size) → { turn: [x, y, z, w], scale }: the quarter turns that
//     lay the model's sides along the piece's, longest on longest, and the one
//     scale that fits it inside the piece's box (never stretched, never out
//     past the collider)
//   createPieceState(piece, turn) → { pos, vel, spin, q, age } (copies)
//   stepPiece(s, dt) → s, moved on and turned by its spin (changes s)
//   heatAt(age) → 0..1: the torn edges' glow; burnOf(age) → the smoke's
//     `hurt` (./hurtLook.js: under a quarter burns), or null once it is out
//   fadeAt(age) → 1..0: how much of the piece is left to see
//   LIVE[level]: the most pieces drawn at once; the oldest goes first

export const WRECKAGE = Object.freeze({
  burn: 3.5, // s a piece burns and trails fire
  smoke: 9, // s it trails smoke (thinning after the fire)
  glow: 5, // s its torn edges cool from white-orange to nothing
  linger: 30, // s it stays, cold, before it fades
  fade: 2, // s to fade
});

export const LIVE = Object.freeze({ low: 6, mid: 12, high: 24, ultra: 40 });

// the measured sizes (scripts: the files' bounds, every cut alike)
export const MODELS = Object.freeze({
  'break-wing-stub': [1.9, 0.52, 0.29],
  'break-panel-shard': [1.89, 0.62, 1.76],
  'break-bell-ruptured': [1.62, 1.71, 1.9],
  'break-turret-wreck': [0.93, 1.1, 1.9],
  'break-hull-section': [1.9, 1.28, 1.25],
  'break-debris-chunks': [1.9, 1.81, 0.23],
});

// a part's kind (lib/combat/shipParts.js's PART_KINDS) → what it leaves as
const BY_KIND = {
  wing: 'break-panel-shard',
  panel: 'break-panel-shard',
  foil: 'break-panel-shard',
  engine: 'break-bell-ruptured',
  turret: 'break-turret-wreck',
  fore: 'break-hull-section',
  aft: 'break-hull-section',
  body: 'break-hull-section',
};
// what a wing, panel or foil leaves on the hull it came off
export const STUB = 'break-wing-stub';

export const modelFor = (kind) => BY_KIND[kind] ?? 'break-debris-chunks';

const order = (v) => [0, 1, 2].sort((a, b) => v[b] - v[a]); // axes, longest first

// a rotation matrix's quaternion [x, y, z, w] (m in rows)
function quatOf(m) {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const tr = a + e + i;
  if (tr > 0) {
    const s = 0.5 / Math.sqrt(tr + 1);
    return [(h - f) * s, (c - g) * s, (d - b) * s, 0.25 / s];
  }
  if (a > e && a > i) {
    const s = 2 * Math.sqrt(1 + a - e - i);
    return [0.25 * s, (b + d) / s, (c + g) / s, (h - f) / s];
  }
  if (e > i) {
    const s = 2 * Math.sqrt(1 + e - a - i);
    return [(b + d) / s, 0.25 * s, (f + h) / s, (c - g) / s];
  }
  const s = 2 * Math.sqrt(1 + i - a - e);
  return [(c + g) / s, (f + h) / s, 0.25 * s, (d - b) / s];
}

export function fitTo(name, size) {
  const box = MODELS[name] ?? MODELS['break-debris-chunks'];
  const want = [0, 1, 2].map((k) => Math.max(1e-6, Number(size?.[k]) || 0));
  const from = order(box);
  const to = order(want);
  // the matrix that takes the model's axis from[r] onto the piece's to[r]
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let r = 0; r < 3; r++) m[to[r]][from[r]] = 1;
  // a mirror is no turn: flip the shortest axis to keep it one
  const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  if (det < 0) m[to[2]][from[2]] = -1;
  return { turn: quatOf(m), scale: Math.min(...[0, 1, 2].map((r) => want[to[r]] / box[from[r]])) };
}

const mul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];

export function createPieceState(piece, turn = [0, 0, 0, 1]) {
  const three = (v) => [0, 1, 2].map((k) => Number(v?.[k]) || 0);
  return { pos: three(piece.pos), vel: three(piece.vel), spin: three(piece.spin), q: [...turn], age: 0 };
}

// on by its velocity, and turned by its spin (world radians a second) for dt
export function stepPiece(s, dt) {
  if (!(dt > 0)) return s;
  for (let k = 0; k < 3; k++) s.pos[k] += s.vel[k] * dt;
  const [x, y, z] = s.spin;
  const w = Math.sqrt(x * x + y * y + z * z);
  if (w > 1e-9) {
    const half = (w * dt) / 2;
    const k = Math.sin(half) / w;
    const q = mul([x * k, y * k, z * k, Math.cos(half)], s.q);
    const n = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]);
    s.q = q.map((v) => v / n);
  }
  s.age += dt;
  return s;
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// the torn edges' glow: hot at once, cooling as a hot metal does (fast first)
export const heatAt = (age) => (age < 0 ? 0 : Math.pow(clamp01(1 - age / WRECKAGE.glow), 2));

// the smoke's `hurt` (./hurtLook.js's: under a quarter it burns): burning to
// WRECKAGE.burn, then smoke that thins toward a whole ship's (1) until
// WRECKAGE.smoke, then none
export function burnOf(age) {
  if (!(age >= 0) || age >= WRECKAGE.smoke) return null;
  if (age < WRECKAGE.burn) return 0.05 + 0.15 * (age / WRECKAGE.burn);
  return 0.3 + 0.65 * ((age - WRECKAGE.burn) / (WRECKAGE.smoke - WRECKAGE.burn));
}

export function fadeAt(age) {
  const t = age - WRECKAGE.linger;
  return t <= 0 ? 1 : clamp01(1 - t / WRECKAGE.fade);
}

export const isGone = (age) => age >= WRECKAGE.linger + WRECKAGE.fade;
