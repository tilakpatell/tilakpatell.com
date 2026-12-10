// Flying through a planet's ring, as plain numbers (no three.js), so it's
// tested in Node: scene.js's ring passes (ringScene.js) ask it each frame
// whether the ship's step went through a ring's plane inside its band, and
// how much of the ring it met there.
//
// The crossing is exact for the frame's straight step, in the ring's own
// moving frame: the ship's place is taken relative to the ring's middle at
// the start and at the end of the step (q0 = p0 − c0, q1 = p1 − c1), so a
// ring going round its star with its planet sweeps over a ship sitting still
// as surely as a ship flies through a ring at rest. Its height over the
// plane, h = q·n, is linear in the step's share t, so it is zero at exactly
// t = h0 / (h0 − h1), wherever the two ends lie either side; there the ship
// is in the plane, at ρ = |q(t)| from the middle, and in the ring when
// inner ≤ ρ ≤ outer. No step is too long to catch: nothing is sampled.
//
// How much it meets: a ring is a sheet of loose ice and dust. Seen square
// on, a share α of what's behind it is hidden (its opacity at that radius,
// the band profile it's drawn with: BANDS). That is the sheet's optical
// depth τ⊥ = −ln(1 − α). Flown through at a slant, the way through it is
// 1/μ times as long (μ = |cos| of the angle between the way the ship goes,
// relative to the ring, and the ring's normal), and so is the depth:
// τ = τ⊥ / μ. The share of the ship's front that meets a grain on the way
// through is f = 1 − e^(−τ) = 1 − (1 − α)^(1/μ): α square on, all of it
// flown along the plane. The spray, the knock and the drag go by f.
//
//   crossing(p0, p1, ring0, ring1?) → { t, rho, u, point, side, mu, step } | null
//     ring: { at: [x, y, z], normal: unit [x, y, z], inner, outer }, at the step's start (ring0)
//     and its end (ring1, the same when omitted); point is in the map's frame, where the ship
//     was at t; side is +1 coming from the normal's side, −1 from the other; step is how far
//     the ship went relative to the ring (its speed through it, over the step's time)
//   metAt(alpha, mu) → f, as above (0 … 1)
//   passOf({ alpha, mu, speed }) → { f, tau, drag, shake, spray, knock }
//   BANDS: the profiles, u (0 at the inner edge … 1 at the outer) → α, the same functions the
//     rings are painted with (planets.js), so what's drawn is what's hit

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

export const RING_PASS = Object.freeze({
  mu: 0.02, // the least |cos| taken: flown along the plane, its depth is held at fifty times square on's
  drag: 0.16, // of the ship's speed, at most, lost to the grains (f 1)
  cruise: 3.3, // map units/s: SHIP.cruise, the speed a pass is felt at whole (ship.js has it; this file imports nothing)
  boost: 12, // SHIP.boost: at and past it, the knock is a hit on the shields (knock 1)
  shake: 0.55, // the camera's shake at f 1 and the boost
  spray: 1, // the spray's size at f 1 (the scene scales it by the ship)
  again: 0.3, // seconds before the same ring counts again (a ship sitting in its plane, nosing either side)
});

// Where the step from p0 to p1 goes through the ring's plane inside its band, or null. ring0 and
// ring1 are the ring at the step's start and end (its middle moves; its normal is taken from ring1,
// a ring's tilt being fixed in the step). The plane itself counts as below (h ≤ 0), so a ship
// whose step ends exactly in it is counted once either way through: coming down, on the step that
// arrives; coming up, on the step that leaves.
export function crossing(p0, p1, ring0, ring1 = ring0) {
  const n = ring1.normal;
  const q0 = sub(p0, ring0.at);
  const q1 = sub(p1, ring1.at);
  const h0 = dot(q0, n);
  const h1 = dot(q1, n);
  // (strictly either side: above is h > 0; the plane itself is below)
  if (h0 > 0 === h1 > 0) return null;
  const t = h0 === 0 ? 0 : h0 / (h0 - h1);
  if (!(t >= 0 && t <= 1)) return null;
  const q = [q0[0] + (q1[0] - q0[0]) * t, q0[1] + (q1[1] - q0[1]) * t, q0[2] + (q1[2] - q0[2]) * t];
  // (in the plane at t, up to rounding: its in-plane part, so the radius is the plane's)
  const hq = dot(q, n);
  const rho = len([q[0] - n[0] * hq, q[1] - n[1] * hq, q[2] - n[2] * hq]);
  const { inner, outer } = ring1;
  if (rho < inner || rho > outer) return null;
  const c = [ring0.at[0] + (ring1.at[0] - ring0.at[0]) * t, ring0.at[1] + (ring1.at[1] - ring0.at[1]) * t, ring0.at[2] + (ring1.at[2] - ring0.at[2]) * t];
  const d = sub(q1, q0);
  const dl = len(d);
  return { t, rho, u: (rho - inner) / (outer - inner), point: [c[0] + q[0], c[1] + q[1], c[2] + q[2]], side: h0 > 0 ? 1 : -1, mu: dl > 0 ? Math.abs(dot(d, n)) / dl : 1, step: dl };
}

// The share of the ship's front that meets a grain, flown through a sheet of opacity alpha at a
// slant whose |cos| to the normal is mu: 1 − (1 − α)^(1/μ)
export function metAt(alpha, mu) {
  const a = clamp(alpha, 0, 1);
  if (a >= 1) return 1;
  const m = Math.max(RING_PASS.mu, clamp(mu, 0, 1));
  return 1 - Math.exp(Math.log1p(-a) / m);
}

// What a pass does, from the opacity where it went through, its slant and the ship's speed
// through the ring (relative to it): f, the share met; tau, the depth along the way; drag, the share
// of the speed lost; shake (the camera's), spray (its size) and knock (0 … 1: past the cruise's pace
// it's felt, at the boost's a hit on the shields)
export function passOf({ alpha, mu, speed = 0 }) {
  const f = metAt(alpha, mu);
  const tau = -Math.log1p(-clamp(alpha, 0, 0.999999)) / Math.max(RING_PASS.mu, clamp(mu, 0, 1));
  const pace = clamp(speed / RING_PASS.cruise, 0, 1);
  const hard = clamp((speed - RING_PASS.cruise) / (RING_PASS.boost - RING_PASS.cruise), 0, 1);
  return { f, tau, drag: RING_PASS.drag * f, shake: RING_PASS.shake * f * (0.35 + 0.65 * hard), spray: RING_PASS.spray * f * (0.4 + 0.6 * pace), knock: f * hard };
}

// ── the band profiles: u across the ring (0 its inner edge, 1 its outer) → its opacity there ──

// the sitar's rings (the music planet): dense in the middle, thin toward the edges, ringlets
// across it, and a gap two-thirds out. planets.js paints its disc with this times a grain of
// 0.7 … 1 a column, so the mean it's hit with is this times GRAIN
const musicBody = (k) => Math.sin(k * Math.PI) ** 0.6 * (0.55 + 0.45 * Math.sin(k * 41 + Math.sin(k * 13) * 2)) * (k > 0.62 && k < 0.66 ? 0.1 : 1);
// the dust Invincible's broken moon is grinding into: a faint band (its texture's alpha, before
// its material's opacity, DUST_OPACITY)
const dustBody = (k) => Math.sin(k * Math.PI) ** 1.4 * (0.45 + 0.55 * Math.abs(Math.sin(k * 23 + Math.sin(k * 7) * 2))) * 0.55;
// a generated ring: its shader's own grain is the GPU's (ringLook.js), so this is its mean, the
// same edges (in over its first 5 %, out over its last 7 %) at its bands' mean opacity
const generatedBody = (k) => {
  const s = (a, b, x) => {
    const m = clamp((x - a) / (b - a), 0, 1);
    return m * m * (3 - 2 * m);
  };
  return s(0, 0.05, k) * (1 - s(0.93, 1, k)) * 0.62;
};

export const GRAIN = 0.85; // the mean of the painted grain, 0.7 … 1
export const DUST_OPACITY = 0.2; // the dust band's material opacity (planets.js)

export const BANDS = Object.freeze({
  music: (u) => clamp(musicBody(clamp(u, 0, 1)), 0, 1),
  dust: (u) => clamp(dustBody(clamp(u, 0, 1)), 0, 1),
  generated: (u) => generatedBody(clamp(u, 0, 1)),
});

// the opacity a pass meets at u in a ring of `band` (a BANDS key)
export function alphaAt(band, u) {
  if (band === 'music') return BANDS.music(u) * GRAIN;
  if (band === 'dust') return BANDS.dust(u) * DUST_OPACITY;
  return BANDS.generated(u);
}
