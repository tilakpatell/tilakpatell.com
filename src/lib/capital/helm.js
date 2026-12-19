// A capital ship's helm: how a hull of its length and mass turns and gathers way. Not a fighter's
// stick: a turn is a few degrees a second and is built up to and wound down from, and full speed
// is minutes away. Pure, no three.js; the scene steps it and hands the result to its own flight.
//
//   helmFor({ length, mass, flown = false }) → { turnMax, turnAccel, speedMax, accel, decel, timeToFull, timeToTurn, strafeMax, strafeAccel, hoverMax, hoverAccel, timeToStrafe }
//     length in metres, mass in tonnes (estimated from the length when not given: a hull's mass
//     grows as its volume, MASS_PER_M3 of its length cubed). turnMax and turnAccel in radians a
//     second and a second squared, speedMax in metres a second, accel and decel in metres a
//     second squared, timeToFull the seconds from rest to full speed, timeToTurn the seconds to
//     reach turnMax from a steady course. `strafeMax`/`strafeAccel` and `hoverMax`/`hoverAccel`:
//     lateral and dorsal/ventral maneuvering thruster authority and ramp over `timeToStrafe`.
//     `flown`: a capital the player flies (FLOWN, below) turns and builds its turn faster than its true hull does.
//   stepHelm(state, input, helm, dt, { engines = 1 }) → state
//     state: { yawRate, pitchRate, speed, strafeSpeed, hoverSpeed } (radians a second, metres a second);
//     input: { yaw, pitch, strafe, hover } in −1 … 1 (the turn and thrusters asked for) and throttle 0 … 1;
//     engines: what is left of the engines, 0 … 1: it scales the turn and the thrust both
//     (a damaged drive turns slower and gathers way slower; none leaves the ship drifting).
//     A rate moves toward what is asked at turnAccel at most and never passes turnMax; the speed
//     toward throttle × speedMax at accel (decel slowing), never past speedMax. Maneuvering thruster
//     velocities (`strafeSpeed`, `hoverSpeed`) ramp smoothly toward input × max × engines and damp back
//     to 0 on release even at low drive.

// (a 1,600 m hull: 3° a second at most, eight seconds to build the turn, two and a half minutes to full speed)
const REF = { length: 1600, turnMax: (3 * Math.PI) / 180, timeToTurn: 8, speedMax: 220, timeToFull: 150 };
export const MASS_PER_M3 = 1e-5; // tonnes a cubic metre of the length cubed (1,600 m: 41,000 t)

// A capital the player flies (the Destroyer, the one ship of her hull) turns three times her true rate
// and builds the turn three times as fast: the owner's ask on #3001 (comment 7819759367, 2026-12-17),
// "in Star destroyer you can barely even move". `buildLeast`: the least seconds a flown turn takes to build.
export const FLOWN = { turn: 3, build: 3, buildLeast: 2 };

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function helmFor({ length, mass, flown = false } = {}) {
  const L = Math.max(100, Number(length) || REF.length);
  const m = Number(mass) > 0 ? Number(mass) : MASS_PER_M3 * L ** 3;
  const refMass = MASS_PER_M3 * REF.length ** 3;
  // a turn is slower the longer the hull (its moment of inertia grows as m·L² against a torque that
  // grows as the drives do, with the length): the turn rate falls as the square root of the length
  let turnMax = clamp(REF.turnMax * Math.sqrt(REF.length / L), (1 * Math.PI) / 180, (12 * Math.PI) / 180);
  // and the heavier for its length, the longer it takes to build that turn and to gather way
  const heft = Math.sqrt(m / refMass) * Math.sqrt(REF.length / L) ** 3;
  let timeToTurn = clamp(REF.timeToTurn * Math.sqrt(L / REF.length) * Math.sqrt(heft), 3, 30);
  if (flown) {
    turnMax = Math.min(turnMax * FLOWN.turn, (12 * Math.PI) / 180);
    timeToTurn = Math.max(FLOWN.buildLeast, timeToTurn / FLOWN.build);
  }
  const timeToFull = clamp(REF.timeToFull * Math.sqrt(heft), 60, 600);
  const speedMax = REF.speedMax * Math.min(1.6, Math.sqrt(REF.length / L) ** 0.5);
  // Lateral and dorsal/ventral maneuvering thrusters scale physically from speedMax and heft,
  // with flown capitals ramping crisply over ~2.5–3.5 s for responsive diagonal flight.
  let timeToStrafe = clamp(9 * Math.sqrt(L / REF.length) * Math.sqrt(heft), 4, 24);
  if (flown) timeToStrafe = clamp(timeToStrafe / FLOWN.build, 2.5, 3.5);
  const strafeMax = speedMax * 0.45;
  const hoverMax = speedMax * 0.35;
  return {
    turnMax,
    turnAccel: turnMax / timeToTurn,
    speedMax,
    accel: speedMax / timeToFull,
    decel: (speedMax / timeToFull) * 1.5,
    timeToFull,
    timeToTurn,
    strafeMax,
    strafeAccel: strafeMax / timeToStrafe,
    hoverMax,
    hoverAccel: hoverMax / timeToStrafe,
    timeToStrafe,
  };
}

const toward = (now, want, step) => (want > now ? Math.min(want, now + step) : Math.max(want, now - step));

export function stepHelm(state, input, helm, dt, { engines = 1 } = {}) {
  const e = clamp(Number(engines) || 0, 0, 1);
  const t = Math.max(0, Number(dt) || 0);
  const max = helm.turnMax * e;
  const yawWant = clamp(input?.yaw ?? 0, -1, 1) * max;
  const pitchWant = clamp(input?.pitch ?? 0, -1, 1) * max;
  const turnStep = helm.turnAccel * Math.max(e, 0.15) * t; // (a dead drive still has its thrusters to wind a turn down)
  const speedWant = clamp(input?.throttle ?? 0, 0, 1) * helm.speedMax * e;
  const speed0 = state?.speed ?? 0;
  const speedStep = (speedWant >= speed0 ? helm.accel * e : helm.decel) * t;
  const strafeMax = helm.strafeMax ?? 0;
  const hoverMax = helm.hoverMax ?? 0;
  const maneuverRate = Math.max(e, 0.25); // (maneuvering thrusters keep smooth damping authority at low drive)
  const strafeWant = clamp(input?.strafe ?? 0, -1, 1) * strafeMax * e;
  const hoverWant = clamp(input?.hover ?? 0, -1, 1) * hoverMax * e;
  const strafeStep = (helm.strafeAccel ?? 0) * maneuverRate * t;
  const hoverStep = (helm.hoverAccel ?? 0) * maneuverRate * t;
  return {
    yawRate: clamp(toward(state?.yawRate ?? 0, yawWant, turnStep), -helm.turnMax, helm.turnMax),
    pitchRate: clamp(toward(state?.pitchRate ?? 0, pitchWant, turnStep), -helm.turnMax, helm.turnMax),
    speed: clamp(e === 0 ? speed0 : toward(speed0, speedWant, speedStep), 0, helm.speedMax),
    strafeSpeed: clamp(toward(state?.strafeSpeed ?? 0, strafeWant, strafeStep), -strafeMax, strafeMax),
    hoverSpeed: clamp(toward(state?.hoverSpeed ?? 0, hoverWant, hoverStep), -hoverMax, hoverMax),
  };
}
