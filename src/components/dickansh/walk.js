// Walking a floor of this world, as plain numbers (no three.js): the picture
// hall's (./hall.js) and the island's (./island.js). A floor is a `plan`:
// { floor: metres from its middle a walker may stand, solids: [...] }, each
// solid a box or a pillar with a top. What is taller than a step above your
// feet is in your way, and you slide along it; what your feet have reached
// the top of (a jump onto the stage, a kerb stepped up) is ground to stand on.
//
// A plan may have `paths` out past its floor: stairways round its edge, each
// { a0, a1, rIn, rOut, head, foot, y1 }: an arc about the plan's middle from
// the angle a0 (its head, level with the floor, and open to it) to a1 (its
// foot, y1 metres up, so a negative number for a way down), between the
// radii rIn and rOut; `head` and `foot` are the parts of the way along (0…1)
// that are level landings. Off the sides of one there's no stepping.
//
// box(x, z, hw, hd, top, rot = 0) → a solid: a rectangle hw by hd either side
//   of (x, z), turned `rot` about the upright as three.js turns a thing
//   (rotation.y), `top` metres tall
// round(x, z, r, top) → a pillar
// stride(h, input, dt, plan) → a walker h = { x, z, yaw, y, vy, speed, side }
//   after dt seconds of `input` = { move, strafe, turn (each −1…1), run,
//   press }. `yaw` is nought looking down −z and grows to the left; `y` is
//   the feet's height; speed and side are the map's units a second (the
//   universe's walker's, for a figure's motion: universe/shared/foot.js)
// forwardOf(yaw) → [x, 0, z], the way a walker faces
// groundAt(plan, x, z, y) → the height underfoot at (x, z) for feet at y
// clearView(plan, head, pos) → `pos` (a camera's), brought toward `head`
//   until nothing solid stands between the two

import { METRE } from '../universe/shared/foot';

export const BODY = 0.3; // a walker's radius, metres
export const STEP = 0.32; // what's stepped up onto without a jump
// metres and seconds. Brisker than the universe's walk on a planet: a hall is
// a few strides across, and a stroll's pace made it a chore to cross
export const PACE = { walk: 2.8, run: 6, back: 2.2, side: 2.6, accel: 22, turn: 2.6, air: 0.4, jump: 4.2, gravity: 9.8 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const forwardOf = (yaw) => [-Math.sin(yaw), 0, -Math.cos(yaw)];

export const box = (x, z, hw, hd, top, rot = 0) => ({ x, z, hw, hd, top, c: Math.cos(rot), s: Math.sin(rot) });
export const round = (x, z, r, top) => ({ x, z, r, top });

// (x, z) in a box's own frame: three.js's rotation.y, undone
const into = (s, x, z) => [(x - s.x) * s.c - (z - s.z) * s.s, (x - s.x) * s.s + (z - s.z) * s.c];

// is the point (x, z) over the solid, `pad` inside its edge or outside it
function over(s, x, z, pad = 0) {
  if (s.r !== undefined) return Math.hypot(x - s.x, z - s.z) < s.r + pad;
  const [lx, lz] = into(s, x, z);
  return Math.abs(lx) < s.hw + pad && Math.abs(lz) < s.hd + pad;
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// how far along a path (x, z) is: 0 at its head, 1 at its foot (and past either)
const along = (p, x, z) => wrap(Math.atan2(z, x) - p.a0) / (p.a1 - p.a0);
const EDGE = 0.5; // a path is looked for from this far inside the floor's edge

// pathAt(plan, x, z) → the path (x, z) is on, or null
export function pathAt(plan, x, z) {
  if (!plan.paths) return null;
  const r = Math.hypot(x, z);
  if (r <= plan.floor - EDGE) return null;
  for (const p of plan.paths) {
    const u = along(p, x, z);
    if (u >= 0 && u <= 1 && r <= p.rOut && (u <= p.head || r >= p.rIn)) return p;
  }
  return null;
}

// pathHeight(p, x, z) → the height of a path's tread at (x, z)
export function pathHeight(p, x, z) {
  const u = clamp((along(p, x, z) - p.head) / (1 - p.head - p.foot), 0, 1);
  return p.y1 * u || 0;
}

// the floor itself under (x, z): nought on the plan's own, a path's tread off it
function base(plan, x, z) {
  if (!plan.paths || Math.hypot(x, z) <= plan.floor) return 0;
  const p = pathAt(plan, x, z);
  return p ? pathHeight(p, x, z) : 0;
}

// (x, z) brought back onto a path it has stepped off the side or the end of
function keepOn(p, x, z) {
  // (a hair inside its edges, so the sums' last place can't put it off them)
  const u = clamp(along(p, x, z), 1e-6, 1 - 1e-6);
  const r = clamp(Math.hypot(x, z), u <= p.head ? 0 : p.rIn + 1e-6, p.rOut - 1e-6);
  const a = p.a0 + u * (p.a1 - p.a0);
  return [Math.cos(a) * r, Math.sin(a) * r];
}

export function groundAt(plan, x, z, y) {
  let g = base(plan, x, z);
  for (const s of plan.solids) if (s.top > g && s.top <= y + STEP && over(s, x, z)) g = s.top;
  return g;
}

// a walker at (x, z), feet at y, put a body's width outside whatever is in
// the way: each solid pushes straight out from its nearest point, so the
// rest of the step is left to run along its face
function settle(plan, x, z, y) {
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const s of plan.solids) {
      if (y >= s.top - STEP) continue; // over it, or a step from its top
      if (s.r !== undefined) {
        const dx = x - s.x;
        const dz = z - s.z;
        const d = Math.hypot(dx, dz);
        if (d >= s.r + BODY) continue;
        const k = d > 1e-6 ? (s.r + BODY) / d : 0;
        x = d > 1e-6 ? s.x + dx * k : s.x + s.r + BODY;
        z = d > 1e-6 ? s.z + dz * k : s.z;
      } else {
        let [lx, lz] = into(s, x, z);
        const qx = clamp(lx, -s.hw, s.hw);
        const qz = clamp(lz, -s.hd, s.hd);
        const ex = lx - qx;
        const ez = lz - qz;
        const d = Math.hypot(ex, ez);
        if (d >= BODY) continue;
        if (d > 1e-6) {
          lx = qx + (ex / d) * BODY;
          lz = qz + (ez / d) * BODY;
        } else if (s.hw - Math.abs(lx) < s.hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (s.hw + BODY);
        else lz = Math.sign(lz || 1) * (s.hd + BODY);
        // (back out of its frame: three.js's rotation.y)
        x = s.x + lx * s.c + lz * s.s;
        z = s.z - lx * s.s + lz * s.c;
      }
      moved = true;
    }
    if (!moved) break;
  }
  return [x, z];
}

export function stride(h, input, dt, plan) {
  dt = clamp(dt, 0, 0.05);
  const move = clamp(input.move || 0, -1, 1);
  const strafe = clamp(input.strafe || 0, -1, 1);
  const yaw = h.yaw - clamp(input.turn || 0, -1, 1) * PACE.turn * dt;
  let y = h.y || 0;
  let vy = h.vy || 0;
  const standing = vy <= 0 && y <= groundAt(plan, h.x, h.z, y) + 1e-6;
  // (forward and aside at once: no faster on the slant than straight ahead)
  const both = Math.hypot(move, strafe);
  const k = both > 1 ? 1 / both : 1;
  const top = move > 0 ? (input.run ? PACE.run : PACE.walk) : PACE.back;
  // (less say over where you're going while you're in the air)
  const rate = PACE.accel * (standing ? 1 : PACE.air) * dt;
  const ease = (v, want) => v + clamp(want - v, -rate, rate);
  let speed = ease((h.speed || 0) / METRE, move * k * top);
  let side = ease((h.side || 0) / METRE, strafe * k * PACE.side);
  const [fx, , fz] = forwardOf(yaw);
  // (to the right of that way: forward turned a quarter clockwise, seen from above)
  const dx = (fx * speed - fz * side) * dt;
  const dz = (fz * speed + fx * side) * dt;
  let [x, z] = settle(plan, h.x + dx, h.z + dz, y);
  const out = Math.hypot(x, z);
  if (out > plan.floor && !pathAt(plan, x, z)) {
    // (off the floor: back onto the stair you were on, or inside the edge)
    const was = pathAt(plan, h.x, h.z);
    if (was && Math.hypot(h.x, h.z) > plan.floor) [x, z] = keepOn(was, x, z);
    else {
      x *= plan.floor / out;
      z *= plan.floor / out;
    }
  }
  // (stopped dead by something: no pace to walk on the spot with)
  const meant = Math.hypot(dx, dz);
  if (meant > 1e-9 && Math.hypot(x - h.x, z - h.z) < meant * 0.15) speed = side = 0;
  // the feet: on what's under them (a kerb is stepped up), or falling to it
  let ground = groundAt(plan, x, z, y);
  // (a step down is stepped, not fallen: a stair's treads, a kerb)
  const on = vy <= 0 && (y <= ground + 1e-6 || (standing && y - ground <= STEP));
  if (on) {
    y = ground;
    vy = 0;
  }
  // (the jump is a press, the universe's createJump: one to a press, and one
  // made a hair before landing is kept for the floor)
  input.press?.ground(on, dt);
  if (input.press?.take()) vy = PACE.jump;
  if (!on || vy > 0) {
    vy -= PACE.gravity * dt;
    y += vy * dt;
    ground = groundAt(plan, x, z, Math.max(y, ground - STEP));
    if (vy <= 0 && y <= ground) {
      y = ground;
      vy = 0;
    }
  }
  return { ...h, x, z, yaw, y, vy, speed: speed * METRE, side: side * METRE };
}

const VIEW_STEPS = 14;
const VIEW_PAD = 0.18; // a camera keeps this far off a wall's face
const VIEW_FROM = 0.15; // (the walker's own shoulder is never what's in the way)

export function clearView(plan, head, pos) {
  let clear = VIEW_FROM;
  for (let i = 1; i <= VIEW_STEPS; i++) {
    const t = VIEW_FROM + ((1 - VIEW_FROM) * i) / VIEW_STEPS;
    const x = head[0] + (pos[0] - head[0]) * t;
    const y = head[1] + (pos[1] - head[1]) * t;
    const z = head[2] + (pos[2] - head[2]) * t;
    if (plan.solids.some((s) => y < s.top + VIEW_PAD && over(s, x, z, VIEW_PAD))) break;
    clear = t;
  }
  if (clear === 1) return pos;
  return [head[0] + (pos[0] - head[0]) * clear, head[1] + (pos[1] - head[1]) * clear, head[2] + (pos[2] - head[2]) * clear];
}
