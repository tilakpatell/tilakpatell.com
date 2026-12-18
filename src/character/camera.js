// The rules of the eye: where the camera is and what it looks at, with no
// three.js (the drawing side sets a camera from `pose`). A critically damped
// spring stepped by its exact solution, so it is stable at any frame time
// and never overshoots from rest (proofs/Proofs/Character.lean, flow_add,
// rest_abs_le, err_abs_le); 3.2 m behind over the right shoulder, 1.6 m and
// 38° with a weapon raised; the pitch within its limits; the distance kept
// clear of the ground's face and of solids (clear_nonneg, clear_le), never
// under the ground; the lens opening a little with speed; first person; one
// blend from a pose handed in and back; and the face the combat UI lane
// lays over it, frame() and kick(), each with a weight and a blend time.
// With reduced motion, no kick.
//
//   pose   { at: [x, y, z], look: [x, y, z] (a unit direction), fov (radians, vertical) }
//   yaw    0 looks along +z; pitch above 0 looks down on the body

import { NUMBERS } from './numbers.js'
import { rayHit } from './shapes.js'

const C = NUMBERS.camera
const SOLIDS = []
const GROUND_STEP = 0.05 // m between samples of the ground along the line of sight

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const smooth = (t) => {
  const k = clamp(t, 0, 1)
  return k * k * (3 - 2 * k)
}

/** One exact step of `h` seconds of a critically damped spring at rate `ω`, on `s` = { x, v }, toward `target`. Mutates `s`. */
export function springStep(s, target, ω, h) {
  const e = s.x - target, k = s.v + ω * e, E = Math.exp(-ω * h)
  s.x = target + (e + k * h) * E
  s.v = (s.v - ω * k * h) * E
  return s
}

/** The distance kept: what was wanted, or short of the first thing met by `margin`; never below nought. */
export function clearDistance(want, hit, margin) {
  return Math.max(0, Math.min(want, hit - margin))
}

/** A camera behind a body, its springs at rest. */
export function newCamera({ yaw = 0, pitch = C.pitch.rest } = {}) {
  return {
    yaw,
    pitch,
    first: false,
    pivot: null,
    pivotV: [0, 0, 0],
    // the springs' state: each { x, v }; `distance` is the distance kept, after anything met
    spring: { distance: { x: C.distance, v: 0 }, shoulder: { x: C.shoulder, v: 0 }, fov: { x: C.fov, v: 0 } },
    distance: C.distance,
    kick: { yaw: { x: 0, v: 0 }, pitch: { x: 0, v: 0 }, rate: C.spring * 2 },
    frames: [],
    blend: null,
    pose: { at: [0, 0, 0], look: [0, 0, 1], fov: C.fov },
  }
}

const copy = (cam) => ({
  ...cam,
  pivot: cam.pivot && [...cam.pivot],
  pivotV: [...cam.pivotV],
  spring: { distance: { ...cam.spring.distance }, shoulder: { ...cam.spring.shoulder }, fov: { ...cam.spring.fov } },
  kick: { yaw: { ...cam.kick.yaw }, pitch: { ...cam.kick.pitch }, rate: cam.kick.rate },
  frames: cam.frames.map((f) => ({ ...f })),
  blend: cam.blend && { ...cam.blend },
  pose: { at: [...cam.pose.at], look: [...cam.pose.look], fov: cam.pose.fov },
})

/**
 * A framing laid over the camera by the combat UI lane: `{ target, distance, fov, shoulder }`
 * (a point to look toward, and any of the three), at `weight` (0 to 1), blended in over `blend`
 * seconds. `null` lets every framing go over `blend`. A new camera.
 */
export function frame(cam, request, { weight = 1, blend = 0.3 } = {}) {
  const c = copy(cam)
  for (const f of c.frames) if (!f.letting) Object.assign(f, { letting: true, t: 0, blend, from: f.share })
  if (request) c.frames.push({ request, weight: clamp(weight, 0, 1), blend, t: 0, letting: false, share: 0, from: 0 })
  return c
}

/**
 * A kick to the eye: `impulse` [yaw, pitch] in radians, at `weight`, settling over `blend`
 * seconds. With reduced motion (`{ reduced: true }`), none. A new camera.
 */
export function kick(cam, impulse, { weight = 1, blend = 0.3 } = {}, { reduced = false } = {}) {
  if (reduced) return cam
  const c = copy(cam)
  c.kick.yaw.x += impulse[0] * weight
  c.kick.pitch.x += impulse[1] * weight
  c.kick.rate = 4.74 / Math.max(blend, 1e-3) // 95% settled at `blend`
  return c
}

/** One blend from `pose` (the flight's camera at touchdown) to the camera's own, over `seconds`. A new camera. */
export function blendFrom(cam, pose, seconds = C.blend) {
  return { ...copy(cam), blend: { pose: clonePose(pose), seconds, t: 0, to: false } }
}

/** One blend from the camera's own to `pose` (back to the flight's camera), over `seconds`. A new camera. */
export function blendTo(cam, pose, seconds = C.blend) {
  return { ...copy(cam), blend: { pose: clonePose(pose), seconds, t: 0, to: true } }
}

const clonePose = (p) => ({ at: [...p.at], look: [...p.look], fov: p.fov })

function mixPose(a, b, k, out) {
  for (let i = 0; i < 3; i++) {
    out.at[i] = a.at[i] + (b.at[i] - a.at[i]) * k
    out.look[i] = a.look[i] + (b.look[i] - a.look[i]) * k
  }
  const l = Math.hypot(out.look[0], out.look[1], out.look[2]) || 1
  for (let i = 0; i < 3; i++) out.look[i] /= l
  out.fov = a.fov + (b.fov - a.fov) * k
  return out
}

// how far along the line from `p` by `d` (its length `len`) the eye may go before it meets a
// solid or the ground's face, kept `margin` off each
function clearAlong(p, d, len, ground) {
  let hit = Infinity
  const hx = d[0], hz = d[2], flat = Math.hypot(hx, hz)
  if (flat > 1e-9) {
    const n = ground.solids.near(p[0] + hx / 2, p[2] + hz / 2, flat / 2 + C.margin, SOLIDS)
    for (let i = 0; i < n; i++) {
      const s = SOLIDS[i]
      const t = rayHit(s, p[0], p[2], hx / flat, hz / flat, flat, C.margin)
      if (t < Infinity) hit = Math.min(hit, (t / flat) * len)
    }
  }
  const steps = Math.ceil(len / GROUND_STEP)
  for (let k = 1; k <= steps; k++) {
    const f = k / steps
    const x = p[0] + d[0] * f, y = p[1] + d[1] * f, z = p[2] + d[2] * f
    if (y < ground.heightAt(x, z, y) + C.margin) {
      hit = Math.min(hit, ((k - 1) / steps) * len)
      break
    }
  }
  return hit
}

/**
 * The camera after `dt` seconds behind `body` (move.js's state), turned by `input`
 * ({ look: [dx, dy], first }), over `ground`. `opts.reduced`: reduced motion. A new
 * camera; its `pose` is what the drawing side sets.
 */
export function stepCamera(cam, body, input, ground, dt, { reduced = false } = {}) {
  const c = copy(cam)
  const look = input.look ?? [0, 0]
  c.yaw = wrap(c.yaw - look[0] * C.look)
  c.pitch = clamp(c.pitch - look[1] * C.look, C.pitch.low, C.pitch.high)
  if (input.first !== undefined) c.first = Boolean(input.first)

  // what the rules want, before any framing
  const speed = Math.hypot(body.velocity[0], body.velocity[2])
  const { run, sprint } = NUMBERS.speed
  let want = body.aim
    ? { distance: C.aim.distance, fov: C.aim.fov, shoulder: C.aim.shoulder }
    : { distance: C.distance, fov: C.fov + C.open * clamp((speed - run) / (sprint - run), 0, 1), shoulder: C.shoulder }
  let yaw = c.yaw

  // the framings laid over it, each by its weight and blend
  const pivotTarget = c.first ? [body.at[0], body.at[1] + NUMBERS.body.eyes, body.at[2]] : [body.at[0], body.at[1] + C.pivot, body.at[2]]
  c.frames = c.frames.filter((f) => {
    f.t += dt
    f.share = f.letting ? f.from * (1 - smooth(f.t / f.blend)) : f.weight * smooth(f.t / f.blend)
    return !(f.letting && f.t >= f.blend)
  })
  for (const f of c.frames) {
    const r = f.request, k = f.share
    want = {
      distance: r.distance !== undefined ? want.distance + (r.distance - want.distance) * k : want.distance,
      fov: r.fov !== undefined ? want.fov + (r.fov - want.fov) * k : want.fov,
      shoulder: r.shoulder !== undefined ? want.shoulder + (r.shoulder - want.shoulder) * k : want.shoulder,
    }
    if (r.target) yaw = wrap(yaw + wrap(Math.atan2(r.target[0] - body.at[0], r.target[2] - body.at[2]) - yaw) * k)
  }
  if (c.first) want = { ...want, distance: 0, shoulder: 0 }

  // the springs, stepped exactly
  if (!c.pivot) c.pivot = [...pivotTarget]
  for (let i = 0; i < 3; i++) {
    const s = springStep({ x: c.pivot[i], v: c.pivotV[i] }, pivotTarget[i], C.spring, dt)
    c.pivot[i] = s.x
    c.pivotV[i] = s.v
  }
  const sp = c.spring
  springStep(sp.distance, want.distance, C.spring, dt)
  springStep(sp.shoulder, want.shoulder, C.spring, dt)
  springStep(sp.fov, want.fov, C.spring, dt)
  if (reduced) {
    c.kick.yaw.x = c.kick.yaw.v = c.kick.pitch.x = c.kick.pitch.v = 0
  } else {
    springStep(c.kick.yaw, 0, c.kick.rate, dt)
    springStep(c.kick.pitch, 0, c.kick.rate, dt)
  }

  // the eye: back along the look from the pivot, out to the right by the shoulder
  const Y = yaw + c.kick.yaw.x, P = clamp(c.pitch + c.kick.pitch.x, C.pitch.low, C.pitch.high)
  const dir = [Math.sin(Y) * Math.cos(P), -Math.sin(P), Math.cos(Y) * Math.cos(P)]
  const right = [-Math.cos(Y), 0, Math.sin(Y)]
  const p = c.pivot
  const d = [0, 1, 2].map((i) => -dir[i] * sp.distance.x + right[i] * sp.shoulder.x)
  const len = Math.hypot(d[0], d[1], d[2])
  if (len > 1e-9) {
    // kept clear: pulled in at once, let out again by the spring
    const clear = clearDistance(len, clearAlong(p, d, len, ground), 0)
    if (clear < len) {
      const k = clear / len
      for (let i = 0; i < 3; i++) d[i] *= k
      sp.distance.x *= k
      sp.shoulder.x *= k
      sp.distance.v = Math.min(0, sp.distance.v)
      sp.shoulder.v = Math.min(0, sp.shoulder.v)
    }
  }
  const at = [p[0] + d[0], p[1] + d[1], p[2] + d[2]]
  // never under the ground, between the samples or at the end
  const floor = ground.heightAt(at[0], at[2], at[1]) + C.margin
  if (len > 1e-9 && at[1] < floor) at[1] = floor
  c.distance = sp.distance.x
  const own = { at, look: dir, fov: sp.fov.x }

  // one blend from a pose handed in, or back to one
  if (c.blend) {
    c.blend.t += dt
    const k = smooth(c.blend.t / c.blend.seconds)
    c.pose = c.blend.to ? mixPose(own, c.blend.pose, k, clonePose(own)) : mixPose(c.blend.pose, own, k, clonePose(own))
    if (!c.blend.to && c.blend.t >= c.blend.seconds) c.blend = null
  } else {
    c.pose = own
  }
  return c
}
