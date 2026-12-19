// Pure naval capital maneuvers, fighter dogfight AI and staggered salvo timing.
// No three.js: plain [x, y, z] arrays, metres/map units, seconds and radians.
// Angles use Three.js right-handed YXZ convention with bow at −Z:
//   forward(yaw, pitch) = [−sin(yaw)·cos(pitch), sin(pitch), −cos(yaw)·cos(pitch)]
//   bank > 0 banks right wing down, applied as Euler(pitch, yaw, −bank, 'YXZ').

import { lead } from './bolts';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const forwardFromYawPitch = (yaw, pitch = 0) => {
  const cp = Math.cos(pitch);
  return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
};

export const yawFromDir = (dx, dz) => Math.atan2(-dx, -dz);

export const pitchFromDir = (dx, dy, dz) => Math.atan2(dy, Math.max(1e-6, Math.hypot(dx, dz)));

const initAngles = (obj) => {
  if (obj.yaw != null && obj.pitch != null) return;
  const v = obj.velocity ?? [0, 0, -1];
  const spd = Math.hypot(v[0], v[1], v[2]);
  if (spd > 1e-4) {
    if (obj.yaw == null) obj.yaw = yawFromDir(v[0], v[2]);
    if (obj.pitch == null) obj.pitch = pitchFromDir(v[0], v[1], v[2]);
  } else {
    obj.yaw ??= 0;
    obj.pitch ??= 0;
  }
  obj.bank ??= 0;
  obj.yawRate ??= 0;
  obj.pitchRate ??= 0;
};

const steerToward = (craft, wantYaw, wantPitch, dt, { maxYawRate, maxPitchRate, rateGain, accel, targetSpeed, minSpeed, bankGain, bankMax }) => {
  const yawErr = wrapAngle(wantYaw - craft.yaw);
  const pitchErr = clamp(wantPitch, -0.85, 0.85) - craft.pitch;
  const desYawRate = clamp(yawErr * rateGain, -maxYawRate, maxYawRate);
  const desPitchRate = clamp(pitchErr * rateGain, -maxPitchRate, maxPitchRate);
  const k = 1 - Math.exp(-accel * dt);
  craft.yawRate += (desYawRate - craft.yawRate) * k;
  craft.pitchRate += (desPitchRate - craft.pitchRate) * k;
  craft.yaw = wrapAngle(craft.yaw + craft.yawRate * dt);
  craft.pitch = clamp(craft.pitch + craft.pitchRate * dt, -0.85, 0.85);
  const wantBank = clamp(-craft.yawRate * bankGain, -bankMax, bankMax);
  craft.bank += (wantBank - craft.bank) * k;
  const curSpd = craft.speed ?? Math.hypot(craft.velocity?.[0] ?? 0, craft.velocity?.[1] ?? 0, craft.velocity?.[2] ?? 0);
  craft.speed = Math.max(minSpeed, curSpd + (targetSpeed - curSpd) * (1 - Math.exp(-1.2 * dt)));
  const fwd = forwardFromYawPitch(craft.yaw, craft.pitch);
  craft.velocity = [fwd[0] * craft.speed, fwd[1] * craft.speed, fwd[2] * craft.speed];
  craft.at = [
    craft.at[0] + craft.velocity[0] * dt,
    craft.at[1] + craft.velocity[1] * dt,
    craft.at[2] + craft.velocity[2] * dt,
  ];
  return fwd;
};

// Naval capital ship steering: bow-aligned velocity (zero sideways crabbing),
// approach → broadside → evade phases, gentle 3D altitude weave and subtle roll bank.
export function stepCapitalManeuver(ship, target, dt, opts = {}) {
  const t = Math.max(0, dt);
  if (t <= 0) return { phase: ship.maneuverPhase ?? 'approach', yaw: ship.yaw ?? 0, pitch: ship.pitch ?? 0, bank: ship.bank ?? 0, speed: ship.speed ?? 0 };
  initAngles(ship);
  const {
    standOff = 2800,
    speed = 32,
    turnRate = 0.14,
    pitchRate = 0.05,
    pitchMax = 0.2,
    bankGain = 0.65,
    bankMax = 0.14,
    altAmp = standOff * 0.05,
    baseLift = 0,
    time = 0,
    phaseOffset = 0,
    side = ship.maneuverSide ?? 1,
  } = opts;
  ship.maneuverSide = side >= 0 ? 1 : -1;
  ship.maneuverAge = (ship.maneuverAge ?? 0) + t;

  const tgtAt = target?.at ?? [0, 0, 0];
  const dx = tgtAt[0] - ship.at[0];
  const dy = tgtAt[1] - ship.at[1];
  const dz = tgtAt[2] - ship.at[2];
  const dist = Math.hypot(dx, dy, dz) || 1;
  const horiz = Math.hypot(dx, dz) || 1;

  // Hysteresis so capital ships don't rapidly flip between broadside/approach/evade
  const prev = ship.maneuverPhase ?? 'approach';
  let phase = prev;
  if (dist > standOff * (prev === 'approach' ? 1.05 : 1.25)) phase = 'approach';
  else if (dist < standOff * (prev === 'evade' ? 0.8 : 0.62)) phase = 'evade';
  else phase = 'broadside';
  ship.maneuverPhase = phase;

  const toTargetYaw = yawFromDir(dx, dz);
  let wantYaw;
  let targetSpeed = speed;
  if (phase === 'approach') {
    // Angle slightly off the direct nose so the ship curves smoothly onto a firing beam
    const offset = ship.maneuverSide * 0.22 * clamp(1 - standOff / Math.max(dist, standOff), 0, 1);
    wantYaw = wrapAngle(toTargetYaw + offset);
    targetSpeed = speed * 1.08;
  } else if (phase === 'broadside') {
    // Tangent around target (±90° from bearing) with slight inward bias to keep stand-off
    const radialBias = clamp((dist - standOff) / Math.max(1, standOff * 0.45), -0.35, 0.35);
    wantYaw = wrapAngle(toTargetYaw + ship.maneuverSide * (Math.PI * 0.5 - radialBias));
    targetSpeed = speed * 0.85;
  } else {
    // Evade outward on an oblique arc rather than stopping or reversing
    wantYaw = wrapAngle(toTargetYaw + ship.maneuverSide * 2.15);
    targetSpeed = speed * 1.12;
  }

  // Gentle 3D altitude weave around target plane
  const desiredY = tgtAt[1] + baseLift + Math.sin(time * 0.16 + phaseOffset) * altAmp;
  const altErr = desiredY - ship.at[1];
  const wantPitch = clamp(Math.atan2(altErr, Math.max(horiz * 0.35, standOff * 0.45)) + clamp(dy / Math.max(dist, 1), -0.1, 0.1) * 0.2, -pitchMax, pitchMax);

  steerToward(ship, wantYaw, wantPitch, t, {
    maxYawRate: turnRate,
    maxPitchRate: pitchRate,
    rateGain: 0.9,
    accel: 2.2,
    targetSpeed,
    minSpeed: speed * 0.25,
    bankGain,
    bankMax,
  });

  return { phase, yaw: ship.yaw, pitch: ship.pitch, bank: ship.bank, speed: ship.speed };
}

// Fighter dogfight AI: approach → attack-run (using ballistic lead) → break-away peel-off,
// or sweeping escort orbit around `homePos` when no target exists.
export function stepFighterDogfight(craft, target, homePos, dt, opts = {}) {
  const t = Math.max(0, dt);
  if (t <= 0) return { phase: craft.dogfightPhase ?? 'escort', fireReady: false };
  initAngles(craft);
  const {
    maxSpeed = 320,
    boltSpeed = 900,
    engageRange = 1100,
    breakRange = 220,
    breakTime = 2.6,
    runLimit = 6.5,
    turnRate = 1.65,
    pitchRate = 1.35,
    bankGain = 0.72,
    bankMax = 1.15,
    time = 0,
    orbitRadius = 680,
    phaseOffset = craft.phase ?? 0,
    shooterSpeed = craft.speed ?? maxSpeed * 0.75,
  } = opts;

  craft.dogfightTimer = (craft.dogfightTimer ?? 0) + t;
  craft.breakDir ??= (phaseOffset % 2 >= 1 ? 1 : -1);

  if (!target) {
    craft.dogfightPhase = 'escort';
    const c = homePos ?? [0, 0, 0];
    const ang = phaseOffset + time * 0.28;
    const goal = [
      c[0] + Math.cos(ang) * orbitRadius,
      c[1] + 90 + Math.sin(ang * 0.7) * (orbitRadius * 0.14),
      c[2] + Math.sin(ang) * orbitRadius,
    ];
    const dx = goal[0] - craft.at[0], dy = goal[1] - craft.at[1], dz = goal[2] - craft.at[2];
    const wantYaw = yawFromDir(dx, dz);
    const wantPitch = clamp(pitchFromDir(dx, dy, dz), -0.45, 0.45);
    steerToward(craft, wantYaw, wantPitch, t, {
      maxYawRate: turnRate * 0.75,
      maxPitchRate: pitchRate * 0.7,
      rateGain: 2.2,
      accel: 3.8,
      targetSpeed: maxSpeed * 0.72,
      minSpeed: maxSpeed * 0.4,
      bankGain,
      bankMax,
    });
    return { phase: 'escort', fireReady: false };
  }

  const tgtR = target.radius ?? 15;
  const minBreak = Math.max(breakRange, tgtR * 1.65);
  const dx = target.at[0] - craft.at[0];
  const dy = target.at[1] - craft.at[1];
  const dz = target.at[2] - craft.at[2];
  const dist = Math.hypot(dx, dy, dz) || 1;

  let phase = craft.dogfightPhase;
  if (!phase || phase === 'escort') {
    phase = 'approach';
    craft.dogfightTimer = 0;
  }

  if (phase === 'break-away') {
    if (craft.dogfightTimer >= breakTime && dist > minBreak * 1.35) {
      phase = dist > engageRange ? 'approach' : 'attack-run';
      craft.dogfightTimer = 0;
      craft.breakDir = -craft.breakDir;
    }
  } else if (dist < minBreak) {
    phase = 'break-away';
    craft.dogfightTimer = 0;
  } else if (phase === 'attack-run' && craft.dogfightTimer > runLimit) {
    phase = 'break-away';
    craft.dogfightTimer = 0;
  } else if (phase === 'approach' && dist <= engageRange) {
    phase = 'attack-run';
    craft.dogfightTimer = 0;
  } else if (phase === 'attack-run' && dist > engageRange * 1.35) {
    phase = 'approach';
    craft.dogfightTimer = 0;
  }
  craft.dogfightPhase = phase;

  const solved = lead(craft.at, { at: target.at, velocity: target.velocity ?? [0, 0, 0] }, boltSpeed, {
    shooterVelocity: [0, 0, 0],
  });
  const aimPt = solved?.at ?? target.at;
  const adx = aimPt[0] - craft.at[0], ady = aimPt[1] - craft.at[1], adz = aimPt[2] - craft.at[2];
  const adist = Math.hypot(adx, ady, adz) || 1;

  let wantYaw;
  let wantPitch;
  let targetSpeed = maxSpeed;

  if (phase === 'break-away') {
    // High-G climbing peel-off away from the target so craft sweeps past dramatically
    const awayYaw = yawFromDir(-dx, -dz);
    wantYaw = wrapAngle(awayYaw + craft.breakDir * 0.85);
    wantPitch = craft.breakDir > 0 ? 0.34 : -0.2;
    targetSpeed = maxSpeed * 1.05;
  } else {
    wantYaw = yawFromDir(adx, adz);
    wantPitch = clamp(pitchFromDir(adx, ady, adz), -0.68, 0.68);
    targetSpeed = phase === 'attack-run' ? maxSpeed * 0.92 : maxSpeed;
  }

  const fwd = steerToward(craft, wantYaw, wantPitch, t, {
    maxYawRate: turnRate,
    maxPitchRate: pitchRate,
    rateGain: phase === 'break-away' ? 3.2 : 2.8,
    accel: 5.0,
    targetSpeed: Math.max(shooterSpeed * 0.6, targetSpeed),
    minSpeed: maxSpeed * 0.55,
    bankGain,
    bankMax,
  });

  const align = (fwd[0] * adx + fwd[1] * ady + fwd[2] * adz) / adist;
  const fireReady = phase === 'attack-run' && dist <= engageRange && dist >= minBreak * 0.8 && align >= 0.92;
  return { phase, fireReady, aim: aimPt, align };
}

export function createSalvoState({ wait = 2 } = {}) {
  return { wait, remaining: 0, shotGap: 0, index: 0 };
}

// Staggered salvo timer: fires `shots` bolts `gap` seconds apart, then waits `reload` seconds.
export function stepSalvo(salvo, dt, { shots = 3, gap = 0.16, reload = 3.6 } = {}) {
  const t = Math.max(0, dt);
  if (salvo.remaining > 0) {
    salvo.shotGap -= t;
    if (salvo.shotGap <= 1e-9) {
      const index = salvo.index;
      salvo.index += 1;
      salvo.remaining -= 1;
      const last = salvo.remaining <= 0;
      if (last) {
        salvo.wait = reload;
        salvo.shotGap = 0;
      } else {
        salvo.shotGap = gap;
      }
      return { fire: true, index, last };
    }
    return { fire: false, index: -1, last: false };
  }
  salvo.wait -= t;
  if (salvo.wait <= 1e-9) {
    salvo.remaining = Math.max(1, shots);
    salvo.index = 0;
    const index = salvo.index;
    salvo.index += 1;
    salvo.remaining -= 1;
    const last = salvo.remaining <= 0;
    if (last) salvo.wait = reload;
    else salvo.shotGap = gap;
    return { fire: true, index, last };
  }
  return { fire: false, index: -1, last: false };
}
