// The orbit-to-ground camera's rules (docs/superpowers/specs/2026-12-16-
// astra-planet-engine-design.md, section 2, `flight.js`): where the eye is,
// how fast it goes, and that it never goes under the ground.
//
// The eye is in float64, metres from the planet's centre, as the engine keeps
// it (./origin.js). Its speed is its height over the ground times a rate (a
// logarithmic flight: the same share of the height a second, fast in orbit,
// slow and smooth near the ground), held between a walk and half the world a
// second. Collision is the canonical ground (./lattice.js's groundAt): the
// eye stands at least `eyeHeight` over the very triangles the engine draws
// next to it, so the camera never clips the picture, on any machine.
//
// Pure: runs in Node and in a worker.
//
//   FLIGHT → { rate, walk, eyeHeight }
//   speedFor(clearance, R) → metres a second at that height over the ground
//   frameAt(eye) → { up, east, north } at the eye (unit [x, y, z]; east and north on the ground's tangent)
//   clampToGround(world, eye, eyeHeight) → the eye, lifted onto the ground plus eyeHeight if it was under
//   step(world, state, input, dt) → the next state: state { eye, heading, pitch }; input { ahead, side, rise,
//     turn, tilt } each −1…1; heading from north toward east, pitch from level, radians
//   view(state) → { forward, up } unit vectors for a camera at the eye
//   dive(world, dir, from, to, t, { heading, pitch }) → a state on a straight dive over `dir`, at a height over
//     the ground from `from` to `to` metres, geometric in t ∈ [0, 1] (equal times for equal shares of height)

import { groundAt } from './lattice.js';

export const FLIGHT = { rate: 0.8, walk: 1.4, eyeHeight: 1.7 };

const len = (v) => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
const unit = (v) => { const l = len(v); return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export const speedFor = (clearance, R) => Math.min(R / 2, Math.max(FLIGHT.walk, FLIGHT.rate * clearance));

// north toward the pole (+Y); at a pole, east is +X
export function frameAt(eye) {
  const up = unit(eye);
  let east = cross([0, 1, 0], up);
  if (len(east) < 1e-9) east = [1, 0, 0];
  east = unit(east);
  return { up, east, north: cross(up, east) };
}

export function clampToGround(world, eye, eyeHeight = FLIGHT.eyeHeight) {
  const r = len(eye), dir = [eye[0] / r, eye[1] / r, eye[2] / r];
  const floor = world.R + groundAt(world, dir) + eyeHeight;
  return r >= floor ? eye : [dir[0] * floor, dir[1] * floor, dir[2] * floor];
}

const clearanceOf = (world, eye) => {
  const r = len(eye);
  return r - world.R - groundAt(world, [eye[0] / r, eye[1] / r, eye[2] / r]);
};

export function view({ eye, heading, pitch }) {
  const { up, east, north } = frameAt(eye);
  const level = [0, 1, 2].map((a) => north[a] * Math.cos(heading) + east[a] * Math.sin(heading));
  const forward = [0, 1, 2].map((a) => level[a] * Math.cos(pitch) + up[a] * Math.sin(pitch));
  const right = unit(cross(forward, up));
  return { forward, up: unit(cross(right, forward)) };
}

export function step(world, state, input, dt) {
  const { up, east, north } = frameAt(state.eye);
  const heading = state.heading + (input.turn ?? 0) * 1.2 * dt;
  const pitch = Math.max(-1.55, Math.min(1.55, state.pitch + (input.tilt ?? 0) * 1.0 * dt));
  const v = speedFor(Math.max(0, clearanceOf(world, state.eye)), world.R) * dt;
  const ahead = [0, 1, 2].map((a) => north[a] * Math.cos(heading) + east[a] * Math.sin(heading));
  const side = [0, 1, 2].map((a) => east[a] * Math.cos(heading) - north[a] * Math.sin(heading));
  const eye = [0, 1, 2].map((a) => state.eye[a] + v * ((input.ahead ?? 0) * ahead[a] + (input.side ?? 0) * side[a] + (input.rise ?? 0) * up[a]));
  return { eye: clampToGround(world, eye), heading, pitch };
}

export function dive(world, dir, from, to, t, { heading = 0, pitch = -0.3 } = {}) {
  const h = from * (to / from) ** Math.min(1, Math.max(0, t));
  const r = world.R + groundAt(world, dir) + h;
  return { eye: [dir[0] * r, dir[1] * r, dir[2] * r], heading, pitch };
}
