// The Lakitu camera, as the original keeps it: behind Mario at one of three
// distances, turned a quarter of a half turn at a press (or freely by a drag
// or the right stick), swinging slowly round behind him when he runs and
// the player has left it alone, holding its height through a jump until he
// lands somewhere higher, and coming in front of any wall between it and
// him. It looks along (sin yaw, cos yaw), so the stick's up is the way it
// looks.
//
// And out of Mario's own eyes (the page's V; the original's C-up look, but
// here he walks on): a blend, 0 behind him and 1 at his eyes (lib/viewMode's),
// stepped with everything else and drawn between two steps as everything
// else is. In there the camera stands at his eyes and looks along Lakitu's
// own heading, so the stick's up is still the way it looks, and a drag or
// the right stick tilts the look up and down; Lakitu goes on being stepped
// behind him, so coming back out is to where it would have been.
//
// newCam(m) → c; stepCam(c, m, { turn, drag, stick, zoomPress }, world), one
// frame at 30 a second; camYaw(c).
// stepEyes(c, first, { dragY, stickY }), one frame of the blend and the tilt;
// keepCam(c) → what's drawn from between two steps (c.last);
// camPose(c, m, alpha) → { pos: [x, y, z], look: [x, y, z], eyes: the blend },
// `alpha` of the way from the last step to this one.

import { easeView, eyesPose, mixPose } from '../../../lib/viewMode';
import { raycast } from './collide';
import { angleDiff, clamp } from './vec';

export const ZOOMS = [650, 1000, 1500];
const PITCH = 0.32;
const LOOK_UP = 120; // the focus, above his feet
const FOLLOW_AFTER = 45; // frames left alone before it swings behind him
const NEAREST = 150;
// (hand: his eyes over his feet, of his 160; how far the look tilts either way, short of straight up; how far on it looks)
export const EYES = { up: 132, tilt: 1.15, reach: 1000 };

export function newCam(m) {
  const c = {
    yaw: m.yaw,
    yawTo: m.yaw,
    zoom: 1,
    dist: ZOOMS[1],
    pitch: PITCH,
    groundY: m.pos.y,
    focus: { x: m.pos.x, y: m.pos.y + LOOK_UP, z: m.pos.z },
    pos: { x: 0, y: 0, z: 0 },
    idle: 0,
    eyes: 0,
    tilt: 0,
  };
  place(c, null);
  return c;
}

export const camYaw = (c) => c.yaw;

function place(c, w) {
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const f = c.focus;
  const ideal = { x: f.x - Math.sin(c.yaw) * c.dist * cp, y: f.y + c.dist * sp, z: f.z - Math.cos(c.yaw) * c.dist * cp };
  let t = 1;
  const hit = w ? raycast(w, f, ideal) : null;
  if (hit) t = Math.max(NEAREST / c.dist, hit.t - 40 / c.dist);
  c.pos.x = f.x + (ideal.x - f.x) * t;
  c.pos.y = f.y + (ideal.y - f.y) * t;
  c.pos.z = f.z + (ideal.z - f.z) * t;
}

export function stepCam(c, m, inp, w) {
  if (inp.turn) {
    c.yawTo += (inp.turn * Math.PI) / 4;
    c.idle = 0;
  }
  if (inp.drag) {
    c.yawTo -= inp.drag * 0.008;
    c.idle = 0;
  }
  if (inp.stick) {
    c.yawTo -= inp.stick * 0.08;
    c.idle = 0;
  }
  if (inp.zoomPress) c.zoom = (c.zoom + 1) % ZOOMS.length;
  c.idle++;
  // left alone while he runs, it swings round behind him
  if (c.idle > FOLLOW_AFTER && m.fwd > 8 && !m.airborne && m.action !== 'swim') {
    c.yawTo += angleDiff(m.yaw, c.yawTo) * 0.02 * Math.min(1, m.fwd / 32);
  }
  c.yaw += angleDiff(c.yawTo, c.yaw) * 0.25;
  c.dist += (ZOOMS[c.zoom] - c.dist) * 0.15;
  if (Math.abs(ZOOMS[c.zoom] - c.dist) < 0.5) c.dist = ZOOMS[c.zoom];
  // its height: where he stands, not where he jumps (unless he falls lower,
  // or swims, or climbs far above it)
  if (!m.airborne || m.pos.y < c.groundY || m.pos.y > c.groundY + 600 || m.action === 'swim' || m.action === 'surface') c.groundY = m.pos.y;
  c.focus.x = m.pos.x;
  c.focus.z = m.pos.z;
  c.focus.y += (c.groundY + LOOK_UP - c.focus.y) * 0.2;
  if (Math.abs(c.groundY + LOOK_UP - c.focus.y) < 0.5) c.focus.y = c.groundY + LOOK_UP;
  place(c, w);
}

export function stepEyes(c, first, inp = {}) {
  c.eyes = easeView(c.eyes, Boolean(first), 1 / 30);
  // (the tilt is his eyes' alone: behind him again, it comes level for the next time)
  if (first) c.tilt = clamp(c.tilt - (inp.dragY ?? 0) * 0.006 - (inp.stickY ?? 0) * 0.06, -EYES.tilt, EYES.tilt);
  else c.tilt *= 0.8;
}

export const keepCam = (c) => ({ x: c.pos.x, y: c.pos.y, z: c.pos.z, fx: c.focus.x, fy: c.focus.y, fz: c.focus.z, yaw: c.yaw, eyes: c.eyes, tilt: c.tilt });

const lerp = (a, b, t) => a + (b - a) * t;

export function camPose(c, m, alpha) {
  const cl = c.last ?? keepCam(c);
  const third = { pos: [lerp(cl.x, c.pos.x, alpha), lerp(cl.y, c.pos.y, alpha), lerp(cl.z, c.pos.z, alpha)], look: [lerp(cl.fx, c.focus.x, alpha), lerp(cl.fy, c.focus.y, alpha), lerp(cl.fz, c.focus.z, alpha)] };
  const eyes = lerp(cl.eyes ?? c.eyes, c.eyes, alpha);
  if (!(eyes > 0)) return { ...third, eyes: 0 };
  const ml = m.last ?? m.pos;
  const head = [lerp(ml.x, m.pos.x, alpha), lerp(ml.y, m.pos.y, alpha) + EYES.up, lerp(ml.z, m.pos.z, alpha)];
  const yaw = (cl.yaw ?? c.yaw) + angleDiff(c.yaw, cl.yaw ?? c.yaw) * alpha;
  return { ...mixPose(third, eyesPose(head, yaw, lerp(cl.tilt ?? c.tilt, c.tilt, alpha), { reach: EYES.reach }), eyes), eyes };
}
