// A rock and a wreck met through the crash rule (impact.js): what your ship
// takes from a rock of the belts and the debris, or from a piece of a ship that
// has come apart (breakup.js's pieceOf), as one body meets another. A rock's
// mass is by its size beside a fighter's, cubed, as shipHits.js weighs a
// ship; a piece carries its own mass and way. The answer is
// the damage your ship takes (some of it, the scene's, past the shields to the
// system the contact faced), its new way, and the turn a blow off its middle
// gives a ship longer than it is wide. Momentum is kept, as impact.js keeps it.
// The design is docs/superpowers/specs/2026-12-15-space-combat-crash-and-destruction-design.md
// sections 1 and 2. Pure: impact.js only, no three, no React; vectors are plain [x, y, z].

import { impact, spin } from './impact.js';

export const DEBRIS = Object.freeze({
  mass: 50, // (your ship's: ship.js's SHIP.mass, shipHits.js's)
  fighter: 0.36, // (a fighter's size, the length masses are measured by)
  rock: 1, // (a rock beside a fighter of its size: shipHits.js weighs a ship the same way, so a rock a TIE's size is a TIE's mass)
  least: 0.05, // (the least a body counts as, of a fighter's mass: a pebble still has some)
  long: 2.5, // (your ship's length over its width: where a blow aslant of the nose lands)
  inertia: 20, // (how hard your ship is to turn: shipHits.js's)
});

const unit = (v) => {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : null;
};

/** A rock's mass from its radius: a fighter's mass by its size beside a fighter's, cubed. */
export function rockMass(r) {
  if (!(r > 0) || !Number.isFinite(r)) return 0;
  return DEBRIS.mass * DEBRIS.rock * Math.max(DEBRIS.least, ((2 * r) / DEBRIS.fighter) ** 3);
}

/** Your ship's nose, a unit vector, from its heading and pitch (ship.js's frame: heading 0 looks down −z). */
export function noseOf(pose) {
  const cp = Math.cos(pose.pitch || 0);
  return [-Math.sin(pose.heading || 0) * cp, Math.sin(pose.pitch || 0), -Math.cos(pose.heading || 0) * cp];
}

/**
 * The turn a crash gives your ship: struck at the point of its long body that faces `normal` (the way from the
 * body toward you), by `kick` (the change in its momentum). → { yaw (about the map's up), roll (about the nose) },
 * radians a second, each at most impact.js's IMPACT.spinMost.
 */
export function crashTurn(pose, normal, kick, radius) {
  const f = noseOf(pose);
  const along = normal[0] * f[0] + normal[1] * f[1] + normal[2] * f[2];
  const centre = [pose.x, pose.y, pose.z];
  const arm = [0, 1, 2].map((k) => centre[k] - (f[k] * along * DEBRIS.long + (normal[k] - f[k] * along)) * radius);
  const t = spin(arm, centre, kick, DEBRIS.inertia);
  return { yaw: t[1], roll: t[0] * f[0] + t[1] * f[1] + t[2] * f[2] };
}

/**
 * Your ship (`pose` ship.js's, `vel` its way, flightPath.js's flightVelocity) meeting a body ({ at, vel?, mass })
 * at `point` (where your ship was as they met). → { kind: 'none' | 'scrape' | 'square', square, energy, damage,
 * vel (yours, new), them (theirs, new), yaw, roll }, or null for a body that is nothing to hit.
 */
export function meet(pose, vel, body, point, radius) {
  if (!(body?.mass > 0)) return null;
  const them = body.vel ?? [0, 0, 0];
  // (the way from the body toward you; met dead in its middle, straight back along your way)
  const normal = unit([point[0] - body.at[0], point[1] - body.at[1], point[2] - body.at[2]]) ?? unit([them[0] - vel[0], them[1] - vel[1], them[2] - vel[2]]) ?? [0, 1, 0];
  const hit = impact({ mass: DEBRIS.mass, vel }, { mass: body.mass, vel: them }, normal);
  const kick = [0, 1, 2].map((k) => (hit.a.vel[k] - vel[k]) * DEBRIS.mass);
  const { yaw, roll } = hit.kind === 'none' ? { yaw: 0, roll: 0 } : crashTurn(pose, normal, kick, radius);
  return { kind: hit.kind, square: hit.square, energy: hit.energy, damage: hit.a.damage, vel: hit.a.vel, them: hit.b.vel, yaw, roll };
}

/** A rock ({ at, r }, still) met through the crash rule. */
export function rockCrash(pose, vel, rock, point, radius) {
  return meet(pose, vel, { at: rock.at, mass: rockMass(rock.r) }, point, radius);
}

/** A piece of a wreck (breakup.js's pieceOf: { pos, vel, mass }) met through the crash rule. */
export function pieceCrash(pose, vel, piece, point, radius) {
  return meet(pose, vel, { at: piece.pos, vel: piece.vel, mass: piece.mass }, point, radius);
}

/** Your speed along the nose after a crash: what of the new way lies along it, never under `least`, its sign kept. */
export function speedAfter(pose, speed, vel, least) {
  const f = noseOf(pose);
  const along = Math.abs(vel[0] * f[0] + vel[1] * f[1] + vel[2] * f[2]);
  return Math.sign(speed || 1) * Math.max(least, Math.min(Math.abs(speed), along));
}
