// How a world turns on its axis: its day, its tilt and which way the axis
// leans, from its id alone, so every pilot sees the same face of it at the
// same moment. Hand-made and generated worlds both read it (universe/planets.js,
// expanse/scene/near.js and rogues.js); the scene turns the numbers into a
// transform. Pure (no three.js), so it runs in Node.
//
// A world goes round a whole number of times in SPIN_CYCLE seconds of the
// shared clock (expanse/gen/orbits.js's ORBIT_CYCLE, the same number: a test
// holds them together), so the end of one cycle meets the start of the next
// with no jump, and only the fraction of a cycle is ever multiplied: the
// angle keeps its precision however far the clock has run.
//
// SPIN_CYCLE (seconds); DAYS: { kind: [least, most] seconds a turn }; TILT_MOST (radians)
// spinOf(id, { kind = 'planet', day = null, tilt = null, retro = null }) → Spin:
//   { turns (whole turns a cycle, under nought for a world that turns backwards),
//     tilt (radians its axis leans from its orbit's), lean (which way round, radians), phase }
//   kind: 'planet' | 'gas' | 'moon' | 'rogue'; day, tilt and retro given are kept as given
//   (a ringed world's tilt is 0, so its ring stays round its middle)
// spinAngle(spin, t) → radians about its own axis at t (the shared clock's seconds)
// spinAxis(spin, normal = [0, 1, 0], out = []) → the unit axis it turns about: `normal`
//   (its orbit's, or the map's up) leaned by its tilt
// spinQuat(spin, angle, normal = [0, 1, 0], out = [0, 0, 0, 1]) → [x, y, z, w]: a body
//   whose own axis is +y, leaned onto its axis and turned `angle` about it (angle 0: the
//   lean alone, for a body that is turned about y by its own means)

export const SPIN_CYCLE = 65536;
// (seconds a turn: quick enough to see a world turn while you look at it, as
// the hand-made planets always have, a minute or two; a giant spins fastest,
// a moon slowest, a world with no sun somewhere between)
export const DAYS = Object.freeze({ planet: [70, 150], gas: [45, 90], moon: [120, 300], rogue: [100, 260] });
export const TILT_MOST = 0.5;
const RETRO = 1 / 8; // (one world in eight turns backwards)
const TAU = 2 * Math.PI;

// FNV-1a over the id's characters, to [0, 1)
function unitOf(id, salt) {
  const s = `${id}\u0000${salt}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // (a last stir: ids that differ in one late character must not land together)
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

export function spinOf(id, { kind = 'planet', day = null, tilt = null, retro = null } = {}) {
  const [least, most] = DAYS[kind] ?? DAYS.planet;
  const seconds = day ?? least + (most - least) * unitOf(id, 'day');
  const back = retro ?? unitOf(id, 'retro') < RETRO;
  const u = unitOf(id, 'tilt');
  return {
    turns: Math.max(1, Math.round(SPIN_CYCLE / seconds)) * (back ? -1 : 1),
    // (most worlds stand nearly upright; a few lean right over)
    tilt: tilt ?? TILT_MOST * u * u,
    lean: TAU * unitOf(id, 'lean'),
    phase: TAU * unitOf(id, 'phase'),
  };
}

export function spinAngle(spin, t) {
  const f = t / SPIN_CYCLE;
  // (the fraction of the cycle, then the fraction of a turn: the angle stays within one turn of its phase)
  const turns = spin.turns * (f - Math.floor(f));
  return spin.phase + TAU * (turns - Math.floor(turns));
}

export function spinAxis(spin, normal = [0, 1, 0], out = []) {
  const [nx, ny, nz] = normal;
  // two directions square to the normal: level where the normal is up
  let ux = -nz;
  let uy = 0;
  let uz = nx;
  let ul = Math.hypot(ux, uz);
  if (ul < 1e-9) {
    ux = 1;
    uz = 0;
    ul = 1;
  }
  ux /= ul;
  uz /= ul;
  const vx = ny * uz - nz * uy;
  const vy = nz * ux - nx * uz;
  const vz = nx * uy - ny * ux;
  const ct = Math.cos(spin.tilt);
  const st = Math.sin(spin.tilt);
  const cl = Math.cos(spin.lean) * st;
  const sl = Math.sin(spin.lean) * st;
  out[0] = nx * ct + ux * cl + vx * sl;
  out[1] = ny * ct + uy * cl + vy * sl;
  out[2] = nz * ct + uz * cl + vz * sl;
  return out;
}

const axis = [0, 1, 0];
export function spinQuat(spin, angle, normal = [0, 1, 0], out = [0, 0, 0, 1]) {
  const [ax, ay, az] = spinAxis(spin, normal, axis);
  // the shortest turn that takes +y onto the axis…
  let qx = az;
  let qy = 0;
  let qz = -ax;
  let qw = 1 + ay;
  if (qw < 1e-9) {
    // (straight down: half a turn about x)
    qx = 1;
    qz = 0;
    qw = 0;
  }
  const l = Math.hypot(qx, qz, qw);
  qx /= l;
  qz /= l;
  qw /= l;
  // …then the turn about +y, done first
  const s = Math.sin(angle / 2);
  const c = Math.cos(angle / 2);
  out[0] = qx * c - qz * s; // (q ⊗ [0, s, 0, c], with q’s y nought)
  out[1] = qw * s + qy * c;
  out[2] = qz * c + qx * s;
  out[3] = qw * c - qy * s;
  return out;
}
