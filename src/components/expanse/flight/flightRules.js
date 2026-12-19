// The ship's rules on a planet: a kinematic body, no physics engine (the
// ground is read, never collided by Rapier: the spec's “What is not here”).
// Speed between a standstill and the afterburner's top under the throttle;
// pitch, roll and yaw at fixed rates; a bank turns it, as a plane's does,
// and the wings level when let go, so a keyboard alone flies it. Pure, so
// it's tested.
//
// Flown fast it is a plane, down to the slowest a plane flies. Slowed under
// that (SHIP.hover, speedMin's own 40, so a ship at 40 or more flies exactly
// as it always did) its lift jets take the weight, blended in as it slows
// (hoverOf): the nose comes level, the stick
// that pitched it sinks and raises it (W down, S up), a bank slides it
// sideways rather than turning it, and the yaw turns it on the spot, twice
// as fast at a standstill. So a pilot can stop over a valley, look round,
// let down onto a ledge, or rise straight back up. Held at full throttle
// past SHIP.speedMax it burns (the afterburner) toward SHIP.burn, and eases
// back to speedMax once let go.
//
//   SHIP: { speedMin (the slowest a lift-off climbs at: ./landing.js), speedMax, accel,
//     pitchRate, yawRate, rollRate, clearance, hover, burn, burnAccel, climb, strafe }
//   driveOf(kind) → SHIP or the Star Destroyer’s own drive for free flight
//   stepShip(ship, input, dt, drive) → a new ship ({ x, y, z, pitch, yaw, roll, speed, vy });
//     input: { pitch, yaw, roll, throttle }, each −1…1 (pitch −1: the nose down; hovering, down)
//     vy: metres a second up, as this step moved it (the HUD's climb rate)
//   hoverOf(speed) → 0…1: how much the lift jets hold it (1 at a standstill, 0 from SHIP.hover)
//   burning(ship, drive) → whether it flies past speedMax, on the afterburner
//   forwardOf({ pitch, yaw }) → [x, y, z], the way the nose points (yaw 0: −z)
//   crashed(ship, groundY) → under groundY + clearance (never over NaN: ground not yet in)
//   settles(ship, groundY?) → slow and level enough to touch the ground rather than hit it (and,
//     given the ground, no deeper into it than a step's sink: a ship found buried has hit it)

import { HULLS } from '../../../data/hulls';

export const SHIP = { speedMin: 40, speedMax: 320, accel: 60, pitchRate: 1.2, yawRate: 0.9, rollRate: 2.4, clearance: 3, hover: 40, burn: 560, burnAccel: 110, climb: 45, strafe: 35 };

// In the planet’s metres and seconds the capital ship takes the table’s rates directly.
const hull = HULLS.destroyer;
const DESTROYER = { ...SHIP, speedMax: hull.cruise, burn: hull.boost, accel: hull.accel, burnAccel: hull.accel, brake: hull.brake, pitchRate: hull.turn, yawRate: hull.turn, rollRate: hull.roll };
export const driveOf = (kind) => kind === 'destroyer' ? DESTROYER : SHIP;

const MAX_PITCH = 1.45; // rad: short of straight up, so the camera never flips over
const MAX_ROLL = 1.1; // rad
const HOVER_ROLL = 0.3; // rad: as far as a slide tilts it
const LEVEL = 2.0; // a second: gentle wing righting once hands are off past ROLL_HOLD
const ROLL_HOLD = 0.9; // seconds auto-level stays suppressed during/after active roll or pitch
const TURN_EASE = 10; // a second: smooth onset/damping for pitch and yaw (no 1-frame snap)
const ROLL_EASE = 12; // a second: smooth onset/damping for roll
const BANK_TURN = 0.7; // rad a second at full bank
const SETTLE = { pitch: 0.35, sink: 12 }; // rad, m/s: as nose-down and as fast down as a touch may be

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (k) => k * k * (3 - 2 * k);

export const forwardOf = ({ pitch, yaw }) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

export const hoverOf = (speed) => smooth(clamp(1 - (Number(speed) || 0) / SHIP.hover, 0, 1));
export const burning = (ship, drive = SHIP) => (ship?.speed ?? 0) > drive.speedMax + 0.5;

function speedOf(speed, throttle, dt, drive) {
  if (throttle > 0 && speed >= drive.speedMax - 1e-9) return Math.min(drive.burn, speed + throttle * drive.burnAccel * dt);
  // (let go past the top, the burn eases back down to it)
  if (speed > drive.speedMax) {
    const coast = drive.burnAccel * 0.5;
    const extra = drive.brake == null ? drive.accel : drive.brake - coast;
    return Math.max(drive.speedMax, speed - coast * dt + Math.min(0, throttle) * extra * dt);
  }
  const rate = throttle < 0 ? drive.brake ?? drive.accel : drive.accel;
  return clamp(speed + throttle * rate * dt, 0, drive.speedMax);
}

export function stepShip(ship, input, dt, drive = SHIP) {
  const speed = speedOf(ship.speed, input.throttle || 0, dt, drive);
  const h = hoverOf(speed);
  const plane = 1 - h;
  const smoothRates = drive !== DESTROYER;
  const kTurn = smoothRates ? 1 - Math.exp(-TURN_EASE * dt) : 1;
  const kRoll = smoothRates ? 1 - Math.exp(-ROLL_EASE * dt) : 1;
  const pitchWant = (input.pitch || 0) * drive.pitchRate * plane;
  const pitchVel = (ship.pitchVel || 0) + (pitchWant - (ship.pitchVel || 0)) * kTurn;
  // the nose: pitched smoothly by the stick as a plane, brought level as the jets take it
  let pitch = clamp(ship.pitch + pitchVel * dt, -MAX_PITCH, MAX_PITCH);
  pitch *= Math.exp(-LEVEL * h * dt);
  const maxRoll = MAX_ROLL * plane + HOVER_ROLL * h;
  const activeRoll = Boolean(input.roll);
  const activePitch = Math.abs(input.pitch || 0) > 0.2;
  const rollHold = activeRoll || activePitch ? ROLL_HOLD : Math.max(0, (ship.rollHold || 0) - dt);
  const rollWant = activeRoll ? input.roll * drive.rollRate : rollHold > 0 ? 0 : -clamp(ship.roll * 2, -1, 1) * LEVEL * maxRoll;
  const rollVel = (ship.rollVel || 0) + (rollWant - (ship.rollVel || 0)) * kRoll;
  let roll = ship.roll;
  if (activeRoll || !smoothRates) {
    roll = activeRoll ? clamp(roll + (smoothRates ? rollVel : input.roll * drive.rollRate) * dt, -maxRoll, maxRoll) : roll * Math.exp(-LEVEL * dt);
  } else if (rollHold > 0) {
    roll = clamp(roll + rollVel * dt, -maxRoll, maxRoll);
  } else {
    roll *= Math.exp(-LEVEL * dt);
  }
  roll = clamp(roll, -maxRoll, maxRoll);
  // (a bank to the right, roll > 0, turns to the right: yaw down; hovering, it slides instead)
  // A bank and the hover assist still respect the Destroyer’s turn limit.
  const yawWant = (input.yaw || 0) * drive.yawRate * (1 + h) - Math.sin(roll) * Math.min(BANK_TURN, drive.yawRate) * plane;
  const yawVel = (ship.yawVel || 0) + (yawWant - (ship.yawVel || 0)) * kTurn;
  const turn = smoothRates ? yawVel : clamp(yawWant, -drive.yawRate, drive.yawRate);
  const yaw = ship.yaw + turn * dt;
  const [fx, fy, fz] = forwardOf({ pitch, yaw });
  const lift = (input.pitch || 0) * SHIP.climb * h; // (pitch −1, W: down)
  const slide = (input.roll || 0) * SHIP.strafe * h;
  // (right of the nose on the ground's plane: +x at yaw 0)
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const vy = fy * speed + lift;
  return { ...ship, x: ship.x + (fx * speed + rx * slide) * dt, y: ship.y + vy * dt, z: ship.z + (fz * speed + rz * slide) * dt, pitch, yaw, roll, speed, vy, pitchVel, rollVel, yawVel, rollHold };
}

export const crashed = (ship, groundY) => Number.isFinite(groundY) && ship.y < groundY + SHIP.clearance;

export const settles = (ship, groundY = NaN) =>
  ship.speed < SHIP.hover && ship.pitch > -SETTLE.pitch && (ship.vy ?? 0) > -SETTLE.sink && !(Number.isFinite(groundY) && ship.y < groundY - SHIP.clearance);
