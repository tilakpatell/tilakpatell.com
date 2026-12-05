// The temple elephants at the party, as numbers: where they walk in beside
// the hero through his slow-motion entry (up either side of the red carpet,
// outside the photographers, the flag dancers and the lamps, in a staggered
// line), where they stand at the party (a guard of honour at the head of the
// carpet, each side's pair in echelon, facing the dance floor, outside the
// baraat's ring), and how their legs go: a gait read off the ground walked, so
// the feet never slide whatever the clock's speed, each foot set down by a
// two-bone reach. No three.js: ./heroelephants.js draws them, ./partywalk.js
// keeps them in the way, ./elephantplan.test.js holds it all.
//
// heroZ(u) → where the hero is along the carpet through the slow motion (./heroset.js's)
// herd(detail) → [{ side, behind, spot: { x, z, face }, seed }] (two on 'low')
// elephantAt(e, cue, heroZ?) → { x, z, face, walked, stepping }: `face` is a
//   yaw (forward is (sin face, cos face)), `walked` metres of gait (backing up
//   runs it back), `stepping` 0..1 how much the legs are going
// footAt(phase, leg, stepping) → { d, lift }: the foot's reach forward of its hip and its height
// reach(d, h) → { hip, knee }: the leg's bends (rotation about x) to put the foot d ahead, h below
// legPose(d, lift, hipY) → { hipY, hip, knee }: a leg set down d ahead (lift up), its hip
//   let down inside the body as far as it takes for the foot to reach the ground
// footprint(spot) → [[x, z, r]]: the rounds an elephant stood there fills

export const CARPET_END = 17.5; // (./heroset.js's: where the carpet meets the floor)
export const SLOW_FROM = 24.5; // where the hero is when the slow motion starts
export const LANE = 6.6; // the elephants' line, either side of the carpet
export const STRIDE = 2.1; // metres a gait cycle
export const DUTY = 0.68; // how much of a cycle a foot is down
export const STEP_LIFT = 0.26; // how high a foot comes up
// the legs: hip and knee bone lengths (the sole included), the hips' height
export const LEG = { upper: 0.86, lower: 0.86, hip: 1.71 }; // (standing, a knee barely bent: an elephant's legs are columns)
// where each leg hangs off the body, and its phase: diagonal pairs (left fore
// with right hind, right fore with left hind), the hind a touch after the fore
export const LEGS = [
  { name: 'lf', x: 0.5, z: 0.92, off: 0 },
  { name: 'rh', x: -0.5, z: -0.98, off: 0.08 },
  { name: 'rf', x: -0.5, z: 0.92, off: 0.5 },
  { name: 'lh', x: 0.5, z: -0.98, off: 0.58 },
];
// how much of an elephant is where, from its middle: half its width at the
// ears, its reach forward (the trunk hanging), and back (the tail)
export const BULK = { half: 1.2, front: 2.9, back: 2.0 };

const ease = (u) => u * u * (3 - 2 * u);
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const fract = (v) => v - Math.floor(v);
const TAU = Math.PI * 2;
// the short way round from one yaw to another
const turnBy = (a, b) => {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

export const heroZ = (u) => lerp(SLOW_FROM, CARPET_END, ease(Math.min(1, u / 0.6)));

// at the party: each side's pair in echelon at the head of the carpet, the
// inner one ahead, facing the floor (a little in toward it)
const INWARD = 0.25;
const SPOTS = {
  inner: { x: 8.6, z: 22.4 },
  outer: { x: 11.3, z: 26 },
};
const spot = (side, which) => ({ x: side * SPOTS[which].x, z: SPOTS[which].z, face: Math.PI + side * INWARD });

// `behind`: how far behind the hero each walks (its head about level with his
// for the nearer one); the left side a pace behind the right, so the line's staggered
const HERD = [
  { side: 1, behind: 4.0, spot: spot(1, 'inner'), seed: 0.13 },
  { side: -1, behind: 4.8, spot: spot(-1, 'inner'), seed: 0.61 },
  { side: 1, behind: 9.4, spot: spot(1, 'outer'), seed: 0.37 },
  { side: -1, behind: 10.2, spot: spot(-1, 'outer'), seed: 0.84 },
];

export function herd(detail = 'high') {
  return detail === 'low' ? HERD.slice(0, 2) : HERD.slice();
}

const TURN_STEP = 0.9; // metres of gait for each radian turned on the spot
const REF = 2; // metres a unit of the phase's u at which the legs are fully going
const lineStart = (e, hz) => ({ x: e.side * LANE, z: hz(0) + e.behind });
const lineEnd = (e, hz) => ({ x: e.side * LANE, z: hz(1) + e.behind });

// the reveal, as he goes up to his dais: each turns, walks to its place (or,
// with it a few paces behind, backs into it), and turns to face the floor
function revealPose(e, u, hz) {
  const from = lineEnd(e, hz);
  const to = e.spot;
  const vx = to.x - from.x;
  const vz = to.z - from.z;
  const dist = Math.hypot(vx, vz);
  const back = dist < 3.5 && -vz < 0; // (behind it: facing −z, the place is at a larger z)
  const heading = back || dist < 1e-6 ? Math.PI : Math.atan2(vx, vz);
  const t1 = turnBy(Math.PI, heading);
  const t2 = turnBy(heading, to.face);
  const k1 = ease(clamp(u / 0.25, 0, 1));
  const k2 = ease(clamp((u - 0.25) / 0.55, 0, 1));
  const k3 = ease(clamp((u - 0.8) / 0.2, 0, 1));
  const entry = hz(0) - hz(1);
  return {
    x: from.x + vx * k2,
    z: from.z + vz * k2,
    face: Math.PI + t1 * k1 + t2 * k3,
    walked: entry + Math.abs(t1) * TURN_STEP * k1 + (back ? -1 : 1) * dist * k2 + Math.abs(t2) * TURN_STEP * k3,
  };
}

function poseAt(e, cue, hz) {
  if (!cue || cue.phase === 'party') return { ...revealPose(e, 1, hz), x: e.spot.x, z: e.spot.z, face: e.spot.face };
  if (cue.phase === 'slowmo') {
    const z = hz(cue.u) + e.behind;
    return { x: e.side * LANE, z, face: Math.PI, walked: hz(0) - hz(cue.u) };
  }
  if (cue.phase === 'reveal') return revealPose(e, cue.u, hz);
  return { ...lineStart(e, hz), face: Math.PI, walked: 0 }; // (the count and the boom: waiting at the line's start)
}

export function elephantAt(e, cue, hz = heroZ) {
  const p = poseAt(e, cue, hz);
  let stepping = 0;
  if (cue && (cue.phase === 'slowmo' || cue.phase === 'reveal')) {
    const eps = 0.004;
    const a = poseAt(e, { ...cue, u: Math.max(0, cue.u - eps) }, hz).walked;
    const b = poseAt(e, { ...cue, u: Math.min(1, cue.u + eps) }, hz).walked;
    stepping = clamp(Math.abs(b - a) / (2 * eps) / REF, 0, 1);
  }
  return { ...p, stepping };
}

// one foot through a cycle: down and going back under the hip (the body going
// over it), then up and swung forward; `stepping` scales it down to standing
export function footAt(phase, leg, stepping = 1) {
  const p = fract(phase + leg.off);
  const reachAll = STRIDE * DUTY; // (how far the body goes over a planted foot)
  let d;
  let lift = 0;
  if (p < DUTY) d = reachAll / 2 - reachAll * (p / DUTY);
  else {
    const s = (p - DUTY) / (1 - DUTY);
    d = -reachAll / 2 + reachAll * ease(s);
    lift = STEP_LIFT * Math.sin(Math.PI * s);
  }
  return { d: d * stepping, lift: lift * stepping };
}

// a two-bone reach: the knee forward of the line from hip to foot, as an
// elephant's (and a horse's) is; past the leg's length it reaches straight
export function reach(d, h, upper = LEG.upper, lower = LEG.lower) {
  const D = clamp(Math.hypot(d, h), Math.abs(upper - lower) + 1e-4, upper + lower - 1e-4);
  const phi = Math.atan2(d, h); // (forward of straight down)
  const alpha = Math.acos(clamp((upper * upper + D * D - lower * lower) / (2 * upper * D), -1, 1));
  const beta = Math.acos(clamp((upper * upper + lower * lower - D * D) / (2 * upper * lower), -1, 1));
  // (about x, a negative turn swings a hanging leg forward)
  return { hip: -(phi + alpha), knee: Math.PI - beta };
}

export function legPose(d, lift = 0, hipY = LEG.hip) {
  const most = LEG.upper + LEG.lower - 0.005;
  const can = Math.sqrt(Math.max(0, most * most - d * d)) + lift;
  const y = Math.min(hipY, can);
  return { hipY: y, ...reach(d, y - lift) };
}

// what an elephant stood at a spot fills: its body, and its head and trunk
export function footprint(s) {
  const fx = Math.sin(s.face);
  const fz = Math.cos(s.face);
  return [
    [s.x, s.z, 1.45],
    [s.x + fx * 2.05, s.z + fz * 2.05, 0.95],
  ];
}
