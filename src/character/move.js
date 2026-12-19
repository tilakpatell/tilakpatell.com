// The body moved by the hands' intent, over the ground's face (the lane's
// design, #3001 7801707919). Against the camera, never the body: with
// nothing raised the body turns into its motion and the camera is free;
// with a weapon raised or a foe locked it faces the camera's way and steps
// sideways. Acceleration and braking by the numbers; a sprint; the ground's
// grip slowing a climb and, past its limit, a slide; a step climbed;
// gravity and the jump; held to the ground on the way down a slope.
//
// The same at any frame rate: a frame is cut into equal inner steps no
// longer than NUMBERS.tick, and each moves the body by the mean of its
// speeds before and after (exact while the speed changes at a steady rate,
// as every rule here makes it). Pure: no three.js, no DOM, no clock.
//
//   body   { at: [x, y, z], yaw, velocity: [x, y, z], grounded, gait, aim }
//          at is the feet; a yaw of 0 faces +z (as the people's face has it); aim: a weapon raised
//   view   { yaw, locked }: the camera's yaw, and whether a foe is locked

import { meet, newMeeting } from './meet.js'
import { NUMBERS, jumpSpeed } from './numbers.js'

const { weight: WEIGHT, body: BODY, ground: GROUND } = NUMBERS
const SPEED = { ...NUMBERS.speed, raised: NUMBERS.raised }

/** A body standing at `at`, facing `yaw`. */
export function newBody({ at = [0, 0, 0], yaw = 0 } = {}) {
  return { at: [...at], yaw, velocity: [0, 0, 0], grounded: true, gait: 'idle', aim: false }
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

/**
 * How the body stands to the hands: `raised`, a weapon raised (aim held; a sprint lowers it),
 * and `faces`, whether it faces the camera's way (raised, or a foe locked).
 */
export function stanceOf(intent, view) {
  const raised = Boolean(intent.aim) && !intent.run
  return { raised, faces: raised || Boolean(view.locked) }
}

/**
 * The speed the hands ask for, m/s: a stick part-way walks, full runs, the run held sprints;
 * with a weapon raised 2.4 m/s; with a foe locked and nothing raised, a run at most.
 */
export function speedFor(push, run, raised = false, locked = false) {
  if (push <= 0) return 0
  if (raised) return SPEED.raised * push
  if (run && !locked) return SPEED.sprint * push
  return push <= 0.5 ? SPEED.walk * (push / 0.5) : SPEED.walk + (SPEED.run - SPEED.walk) * ((push - 0.5) / 0.5)
}

/** The gait's name for a body moving at `speed` (m/s) on the ground. */
export function gaitFor(speed) {
  if (speed < GROUND.still) return 'idle'
  if (speed < (SPEED.walk + SPEED.run) / 2) return 'walk'
  if (speed < (SPEED.run + SPEED.sprint) / 2) return 'run'
  return 'sprint'
}

/**
 * What the hands ask of the body, seen from `view`: `want`, the speed (m/s), and
 * `face`, the yaw it turns to. The gait reads it (gait.js's `wish`).
 */
export function wishOf(intent, view, body) {
  const { raised, faces } = stanceOf(intent, view)
  const cy = view.yaw ?? 0
  const [mx, my] = intent.move
  const wx = Math.sin(cy) * my - Math.cos(cy) * mx, wz = Math.cos(cy) * my + Math.sin(cy) * mx
  const push = Math.hypot(wx, wz)
  return { want: speedFor(push, intent.run, raised, Boolean(view.locked)), face: faces ? cy : push > 0 ? Math.atan2(wx, wz) : body.yaw }
}

// scratch, made once: the step reads and writes these and keeps nothing between calls
const m = newMeeting()
const n = [0, 1, 0]

/** One inner step of `h` seconds; mutates `s`, a working copy of the body. */
function inner(s, intent, view, ground, h, jump) {
  const { raised, faces } = stanceOf(intent, view)
  s.aim = raised
  // the hands, against the camera: forward is where it looks, right is its right
  const cy = view.yaw ?? 0
  const fx = Math.sin(cy), fz = Math.cos(cy), rx = -fz, rz = fx
  const [mx, my] = intent.move
  let wx = fx * my + rx * mx, wz = fz * my + rz * mx
  const push = Math.hypot(wx, wz)
  if (push > 0) {
    wx /= push
    wz /= push
  }
  let want = speedFor(push, intent.run, raised, Boolean(view.locked))

  // the ground underfoot: its slope against its grip
  const [x0, y0, z0] = s.at
  ground.normalAt(x0, z0, y0, n)
  const grip = ground.underfoot(x0, z0).grip
  const flatN = Math.hypot(n[0], n[2])
  const steep = flatN / n[1] // the slope's tangent
  // the gradient of the height, uphill: -(nx, nz) / ny
  const ux = flatN > 0 ? -n[0] / flatN : 0, uz = flatN > 0 ? -n[2] / flatN : 0
  let sliding = false
  if (s.grounded && steep > grip) {
    sliding = true
    // no headway uphill on what will not hold a body
    const up = wx * ux + wz * uz
    if (up > 0) {
      wx -= up * ux
      wz -= up * uz
      want *= Math.hypot(wx, wz)
      const k = Math.hypot(wx, wz)
      if (k > 0) {
        wx /= k
        wz /= k
      }
    }
  } else if (s.grounded && push > 0) {
    const rise = steep * (wx * ux + wz * uz) // the slope along the way it goes
    if (rise > 0) want *= 1 - (1 - GROUND.climb) * Math.min(1, rise / grip)
  }

  // the speed, toward what is wanted (proofs/Proofs/Character.lean, toward_norm_le)
  const v = s.velocity
  const v0x = v[0], v0z = v[2]
  const tx = wx * want, tz = wz * want
  if (!s.grounded || sliding) {
    // in the air or on a slide the hands steer a little; a slide falls the slope's way
    const gap = Math.hypot(tx - v0x, tz - v0z)
    const k = gap > 0 ? Math.min(1, (WEIGHT.air * h) / gap) : 0
    if (!sliding || push > 0) {
      v[0] += k * (tx - v0x)
      v[2] += k * (tz - v0z)
    }
    if (sliding) {
      const sin = flatN, cos = n[1]
      const a = BODY.gravity * (sin - grip * cos)
      v[0] -= ux * a * h
      v[2] -= uz * a * h
    }
  } else {
    const gap = Math.hypot(tx - v0x, tz - v0z)
    const speeding = want * want >= v0x * v0x + v0z * v0z && tx * v0x + tz * v0z >= 0
    const rate = speeding ? WEIGHT.accel : WEIGHT.brake
    const k = gap > 0 ? Math.min(1, (rate * h) / gap) : 0
    v[0] += k * (tx - v0x)
    v[2] += k * (tz - v0z)
  }

  // the facing (proofs/Proofs/Character.lean, turn_abs_le): the camera's way, raised; else into the motion
  const face = faces ? cy : push > 0 ? Math.atan2(wx, wz) : s.yaw
  const err = wrap(face - s.yaw), a = NUMBERS.turn * h
  s.yaw = wrap(s.yaw + Math.max(-a, Math.min(a, err)))

  // the jump
  if (jump && s.grounded && !sliding) {
    v[1] = jumpSpeed()
    s.grounded = false
  }

  // across the ground, met with its solids
  const dx = ((v0x + v[0]) / 2) * h, dz = ((v0z + v[2]) / 2) * h
  meet(x0, z0, dx, dz, BODY.radius, ground.solids, y0, m)
  for (const [nx, nz] of m.normals) {
    const into = v[0] * nx + v[2] * nz
    if (into < 0) {
      v[0] -= into * nx
      v[2] -= into * nz
    }
  }
  let x = m.x, z = m.z
  // a rise past a step is a wall: try the move along each axis alone, then none
  const tooHigh = (px, pz) => ground.heightAt(px, pz, y0) - y0 > BODY.step + 1e-9
  if (tooHigh(x, z)) {
    if (!tooHigh(x, z0)) {
      z = z0
      v[2] = 0
    } else if (!tooHigh(x0, z)) {
      x = x0
      v[0] = 0
    } else {
      x = x0
      z = z0
      v[0] = 0
      v[2] = 0
    }
  }

  // up and down
  const floor = ground.heightAt(x, z, y0)
  let y = y0
  if (s.grounded) {
    if (floor >= y0 - BODY.hold) y = floor
    else {
      s.grounded = false
      v[1] = 0
    }
  }
  if (!s.grounded) {
    const vy0 = v[1]
    v[1] -= BODY.gravity * h
    y = y0 + ((vy0 + v[1]) / 2) * h
    if (y <= floor && v[1] <= 0) {
      y = floor
      v[1] = 0
      s.grounded = true
    }
  }
  s.at[0] = x
  s.at[1] = y
  s.at[2] = z
  s.sliding = sliding
}

// an inner step, cut where the body comes down: the ground's rules take over at the moment of
// touching, not at the next step, so a landing falls at the same time at any frame rate
function advance(s, intent, view, ground, h, jump) {
  if (!s.grounded && !jump) {
    const [x, y, z] = s.at, vy = s.velocity[1], g = BODY.gravity
    const drop = y - ground.heightAt(x, z, y)
    const touch = drop >= 0 ? (vy + Math.sqrt(vy * vy + 2 * g * drop)) / g : 0
    if (touch > 1e-9 && touch < h - 1e-9) {
      inner(s, intent, view, ground, touch, false)
      if (!s.grounded) {
        // the floor under the new place: down on it, as the moment of touching asks
        const floor = ground.heightAt(s.at[0], s.at[2], s.at[1])
        if (s.at[1] - floor < 1e-6) {
          s.at[1] = floor
          s.velocity[1] = 0
          s.grounded = true
        }
      }
      inner(s, intent, view, ground, h - touch, false)
      return
    }
  }
  inner(s, intent, view, ground, h, jump)
}

/**
 * The body's next state after `dt` seconds of `intent` (intent.js), seen from
 * `view` ({ yaw, locked }), over `ground` (ground.js's face). A new object;
 * `body` is not changed.
 */
export function step(body, intent, view, ground, dt) {
  const s = { at: [...body.at], yaw: body.yaw, velocity: [...body.velocity], grounded: body.grounded, aim: body.aim, sliding: false }
  const pieces = Math.max(1, Math.ceil(dt / NUMBERS.tick - 1e-9))
  const h = dt / pieces
  for (let i = 0; i < pieces && dt > 0; i++) advance(s, intent, view, ground, h, intent.burst && i === 0)
  const speed = Math.hypot(s.velocity[0], s.velocity[2])
  const gait = !s.grounded ? 'air' : s.sliding ? 'slide' : gaitFor(speed)
  return { at: s.at, yaw: s.yaw, velocity: s.velocity, grounded: s.grounded, gait, aim: s.aim }
}
