// Cockpit G-force head inertia and look-into-turn apex glance for first-person
// flight, pure and zero-allocation per frame (no DOM, no three.js).
//
// Translates the pilot’s eye inside a strict ellipsoid (R_x = 0.042 m,
// R_y = 0.028 m, R_z = 0.052 m) via an exact analytical underdamped harmonic
// oscillator (omega = 10.5 rad/s, zeta = 0.80) so the camera never clips the
// canopy or headrest even under an extreme impulse. Adds a subtle look-into-turn
// apex glance (yaw ±5.5°, pitch ±3.5°, critically damped at omega = 9.5 rad/s)
// that dampens by 65% while firing or locked tightly on-bore so gunsight aim
// stays steady. Strictly suppressed to zeros whenever reduced motion is active
// or the visitor’s feel shake setting is 0.
//
// createCockpitFeel() → { step(input, dt) → out, reset() → out, out }
//   out: reused { x, y, z, yaw, pitch } (metres and radians in cabin space:
//     +x right, +y up, +z back toward headrest; +yaw left, +pitch up)

const DEG = Math.PI / 180;

export const COCKPIT_FEEL = Object.freeze({
  rx: 0.042, // m lateral limit
  ry: 0.028, // m vertical limit
  rz: 0.052, // m fore/aft limit
  shiftOmega: 10.5, // rad/s natural frequency for head inertia
  shiftZeta: 0.8, // underdamped ratio (subtle weight, quick settle)
  glanceYawMax: 5.5 * DEG, // rad (±5.5°)
  glancePitchMax: 3.5 * DEG, // rad (±3.5°)
  glanceOmega: 9.5, // rad/s critically-damped frequency
  fireDamp: 0.65, // 65% glance reduction while firing or tightly locked on-bore
  aimTightRad: 10 * DEG, // lock angle considered on-bore
  maxDt: 0.1, // s safety clamp per step
});

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const safe = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);

// Exact analytical 1-D underdamped spring step (zeta < 1).
const W_D = COCKPIT_FEEL.shiftOmega * Math.sqrt(1 - COCKPIT_FEEL.shiftZeta * COCKPIT_FEEL.shiftZeta);
const ALPHA = COCKPIT_FEEL.shiftZeta * COCKPIT_FEEL.shiftOmega;
const W2 = COCKPIT_FEEL.shiftOmega * COCKPIT_FEEL.shiftOmega;
const GLANCE_W = COCKPIT_FEEL.glanceOmega;

function stepUnderdamped(pos, vel, target, dt, outPair) {
  const e = pos - target;
  const decay = Math.exp(-ALPHA * dt);
  const c = Math.cos(W_D * dt);
  const s = Math.sin(W_D * dt);
  const eNext = decay * (e * c + ((vel + ALPHA * e) / W_D) * s);
  const vNext = decay * (vel * c - ((ALPHA * vel + W2 * e) / W_D) * s);
  outPair[0] = target + eNext;
  outPair[1] = vNext;
}

// Exact analytical 1-D critically-damped spring step (zeta = 1).
function stepCritical(pos, vel, target, dt, outPair) {
  const e = pos - target;
  const decay = Math.exp(-GLANCE_W * dt);
  const k = vel + GLANCE_W * e;
  outPair[0] = target + decay * (e + k * dt);
  outPair[1] = decay * (vel - GLANCE_W * k * dt);
}

// Clamp (x, y, z) to the ellipsoid (rx, ry, rz), projecting away outward normal
// velocity so extreme impulses never wind up the spring past the headrest or canopy.
function clampEllipsoid(pos, vel) {
  const nx = pos[0] / COCKPIT_FEEL.rx;
  const ny = pos[1] / COCKPIT_FEEL.ry;
  const nz = pos[2] / COCKPIT_FEEL.rz;
  const m2 = nx * nx + ny * ny + nz * nz;
  if (m2 <= 1) return;
  const inv = 1 / Math.sqrt(m2);
  pos[0] *= inv;
  pos[1] *= inv;
  pos[2] *= inv;
  // Normal in metric space is proportional to (x / rx^2, y / ry^2, z / rz^2).
  const gx = pos[0] / (COCKPIT_FEEL.rx * COCKPIT_FEEL.rx);
  const gy = pos[1] / (COCKPIT_FEEL.ry * COCKPIT_FEEL.ry);
  const gz = pos[2] / (COCKPIT_FEEL.rz * COCKPIT_FEEL.rz);
  const g2 = gx * gx + gy * gy + gz * gz;
  if (g2 <= 1e-12) return;
  const vn = (vel[0] * gx + vel[1] * gy + vel[2] * gz) / g2;
  if (vn > 0) {
    vel[0] -= vn * gx;
    vel[1] -= vn * gy;
    vel[2] -= vn * gz;
  }
}

export function createCockpitFeel() {
  const pos = [0, 0, 0];
  const vel = [0, 0, 0];
  let yaw = 0;
  let yawV = 0;
  let pitch = 0;
  let pitchV = 0;
  const pair = [0, 0];
  const out = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };

  const reset = () => {
    pos[0] = pos[1] = pos[2] = 0;
    vel[0] = vel[1] = vel[2] = 0;
    yaw = yawV = pitch = pitchV = 0;
    out.x = out.y = out.z = out.yaw = out.pitch = 0;
    return out;
  };

  const step = (input = null, rawDt = 0) => {
    if (!input) return reset();
    const shake = Number.isFinite(input.shake) ? clamp(input.shake, 0, 1) : 1;
    if (input.reduced || shake === 0) return reset();
    const dt = clamp(safe(rawDt, 0), 0, COCKPIT_FEEL.maxDt);
    if (dt === 0) return out;

    const rate = safe(input.rate, 0);
    const tipRate = safe(input.tipRate, 0);
    const accel = safe(input.accel, 0);
    const boost = clamp(safe(input.boost, 0), 0, 1);
    const turnRef = Math.max(1e-3, safe(input.turnRef, 2.0));
    const pitchRef = Math.max(1e-3, safe(input.pitchRef, 2.1));
    const accelRef = Math.max(1e-3, safe(input.accelRef, 12));

    // Three-axis inertial G-force targets (normalised inside ellipsoid, scaled by shake):
    // left turn (+rate) pushes head right (+x); pull-up (+tipRate) presses head down (-y);
    // forward surge/boost pushes head back (+z) into the headrest.
    const tx = clamp(rate / turnRef, -1, 1) * COCKPIT_FEEL.rx * 0.85 * shake;
    const ty = clamp(-tipRate / pitchRef, -1, 1) * COCKPIT_FEEL.ry * 0.85 * shake;
    const surge = clamp(accel / accelRef + boost * 0.55, -1, 1);
    const tz = surge * COCKPIT_FEEL.rz * 0.9 * shake;

    stepUnderdamped(pos[0], vel[0], tx, dt, pair);
    pos[0] = pair[0];
    vel[0] = pair[1];
    stepUnderdamped(pos[1], vel[1], ty, dt, pair);
    pos[1] = pair[0];
    vel[1] = pair[1];
    stepUnderdamped(pos[2], vel[2], tz, dt, pair);
    pos[2] = pair[0];
    vel[2] = pair[1];
    clampEllipsoid(pos, vel);

    // Subtle look-into-turn apex glance: left turn (+rate) glances left (+yaw);
    // pull-up (+tipRate) glances up (+pitch); dampened 65% while firing or locked tightly on-bore.
    const lockAngle = Number.isFinite(input.lockAngle) ? input.lockAngle : Infinity;
    const steady = Boolean(input.firing || input.aimTight || lockAngle < COCKPIT_FEEL.aimTightRad);
    const aimShare = steady ? 1 - COCKPIT_FEEL.fireDamp : 1;
    const tYaw = clamp(rate / turnRef, -1, 1) * COCKPIT_FEEL.glanceYawMax * aimShare * shake;
    const tPitch = clamp(tipRate / pitchRef, -1, 1) * COCKPIT_FEEL.glancePitchMax * aimShare * shake;

    stepCritical(yaw, yawV, tYaw, dt, pair);
    yaw = pair[0];
    yawV = pair[1];
    stepCritical(pitch, pitchV, tPitch, dt, pair);
    pitch = pair[0];
    pitchV = pair[1];

    out.x = pos[0];
    out.y = pos[1];
    out.z = pos[2];
    out.yaw = yaw;
    out.pitch = pitch;
    return out;
  };

  return { step, reset, out };
}
