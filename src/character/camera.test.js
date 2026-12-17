import { describe, expect, it } from 'vitest'
import { blendFrom, blendTo, clearDistance, frame, kick, newCamera, springStep, stepCamera } from './camera.js'
import { crestGround, flatGround } from './ground.js'
import { newBody } from './move.js'
import { NUMBERS } from './numbers.js'

const C = NUMBERS.camera
const deg = Math.PI / 180
const flat = flatGround()
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const NONE = { look: [0, 0] }

// steps the camera behind `bodyAt(t)` for `seconds` at `fps`
function follow({ cam = newCamera(), bodyAt = () => newBody(), input = () => NONE, ground = flat, seconds = 2, fps = 60, opts, each }) {
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    const t = (i + 1) / fps
    cam = stepCamera(cam, bodyAt(t), input(t), ground, 1 / fps, opts)
    each?.(cam, t)
  }
  return cam
}

describe('the spring', () => {
  it('never overshoots from rest, at any step', () => {
    for (const h of [1 / 144, 1 / 30, 0.5, 5]) {
      const s = { x: 2, v: 0 }
      for (let i = 0; i < 200; i++) {
        springStep(s, 0, C.spring, h)
        expect(s.x).toBeGreaterThanOrEqual(0)
        expect(s.x).toBeLessThanOrEqual(2)
      }
    }
  })

  it('lands in the same place in one step or many: stable at any frame time', () => {
    const one = { x: 1, v: -3 }, many = { x: 1, v: -3 }
    springStep(one, 0.5, C.spring, 1)
    for (let i = 0; i < 144; i++) springStep(many, 0.5, C.spring, 1 / 144)
    expect(many.x).toBeCloseTo(one.x, 12)
    expect(many.v).toBeCloseTo(one.v, 12)
  })

  it('keeps the clear distance between nothing and what was wanted', () => {
    expect(clearDistance(3.2, 10, 0.25)).toBe(3.2)
    expect(clearDistance(3.2, 1, 0.25)).toBe(0.75)
    expect(clearDistance(3.2, 0.1, 0.25)).toBe(0)
  })
})

describe('the eye behind the body', () => {
  it('rests 3.2 m behind, over the right shoulder, through a 45° lens', () => {
    const cam = follow({})
    const pivot = [0, C.pivot, 0]
    expect(dist(cam.pose.at, pivot)).toBeCloseTo(Math.hypot(C.distance, C.shoulder), 6)
    expect(cam.pose.at[0]).toBeCloseTo(-C.shoulder, 6)
    expect(cam.pose.at[2]).toBeLessThan(-2.9)
    expect(cam.pose.fov).toBeCloseTo(45 * deg, 9)
  })

  it('comes in to 1.6 m and 38° with a weapon raised', () => {
    const cam = follow({ bodyAt: () => ({ ...newBody(), aim: true }) })
    expect(cam.distance).toBeCloseTo(1.6, 6)
    expect(cam.pose.fov).toBeCloseTo(38 * deg, 6)
  })

  it('opens the lens a little at a sprint, never more than its share', () => {
    const sprinting = { ...newBody(), velocity: [0, 0, NUMBERS.speed.sprint] }
    const cam = follow({ bodyAt: () => sprinting })
    expect(cam.pose.fov).toBeCloseTo(C.fov + C.open, 6)
    const running = { ...newBody(), velocity: [0, 0, NUMBERS.speed.run] }
    expect(follow({ bodyAt: () => running }).pose.fov).toBeCloseTo(C.fov, 6)
  })

  it('turns by the hands and keeps its pitch within its limits', () => {
    const up = follow({ input: () => ({ look: [0, 5] }) })
    expect(up.pitch).toBe(C.pitch.low)
    const down = follow({ input: () => ({ look: [0, -5] }) })
    expect(down.pitch).toBe(C.pitch.high)
    const turned = follow({ input: (t) => ({ look: [t < 0.5 ? 1 / 60 : 0, 0] }) })
    expect(turned.yaw).toBeLessThan(0)
  })

  it('follows a moving body without a jolt, the same at 30 and 144 frames a second', () => {
    const bodyAt = (t) => ({ ...newBody({ at: [0, 0, Math.min(t, 2) * 3.4] }), velocity: [0, 0, t < 2 ? 3.4 : 0] })
    const a = follow({ bodyAt, fps: 30, seconds: 3 }), b = follow({ bodyAt, fps: 144, seconds: 3 })
    expect(dist(a.pose.at, b.pose.at)).toBeLessThan(0.01)
  })
})

describe('the eye kept clear', () => {
  it('never goes through a wall: backed up to one, it comes in and stays on the body’s side', () => {
    const wall = flatGround({ solids: [{ kind: 'wall', ax: -10, az: -1.5, bx: 10, bz: -1.5 }] })
    let least = Infinity
    const cam = follow({
      ground: wall,
      bodyAt: (t) => newBody({ at: [0, 0, Math.max(-1, 2 - t)] }),
      seconds: 4,
      each: (c) => (least = Math.min(least, c.pose.at[2] + 1.5)),
    })
    expect(least).toBeGreaterThanOrEqual(C.margin - 1e-6)
    expect(cam.distance).toBeLessThan(0.6)
  })

  it('stays over the ground over a crest, and is never under it', () => {
    const hill = crestGround({ height: 3, half: 6 })
    let under = Infinity
    const bodyAt = (t) => {
      const z = 1 + t * 1.4
      return { ...newBody({ at: [0, hill.heightAt(0, z), z] }), velocity: [0, 0, 1.4] }
    }
    follow({
      ground: hill,
      bodyAt,
      seconds: 4,
      input: () => ({ look: [0, 0.02] }),
      each: (c) => (under = Math.min(under, c.pose.at[1] - hill.heightAt(c.pose.at[0], c.pose.at[2]))),
    })
    expect(under).toBeGreaterThanOrEqual(C.margin - 1e-6)
  })

  it('goes to the eyes in first person', () => {
    const cam = follow({ input: () => ({ look: [0, 0], first: true }) })
    expect(cam.pose.at[1]).toBeCloseTo(NUMBERS.body.eyes, 6)
    expect(Math.hypot(cam.pose.at[0], cam.pose.at[2])).toBeLessThan(1e-6)
  })
})

describe('blends, framing and kicks', () => {
  const flight = { at: [10, 20, -30], look: [0, -0.6, 0.8], fov: 60 * deg }

  it('blends from a pose it is handed with no cut, and lands on its own', () => {
    let cam = blendFrom(newCamera(), flight, C.blend)
    cam = stepCamera(cam, newBody(), NONE, flat, 0)
    expect(dist(cam.pose.at, flight.at)).toBeLessThan(1e-9)
    let last = cam.pose.at, most = 0
    cam = follow({ cam, seconds: 2, each: (c) => ((most = Math.max(most, dist(c.pose.at, last))), (last = c.pose.at)) })
    expect(most).toBeLessThan(1.5)
    const plain = follow({})
    expect(dist(cam.pose.at, plain.pose.at)).toBeLessThan(1e-6)
  })

  it('blends back to a pose it is handed, ending on it', () => {
    let cam = follow({})
    cam = blendTo(cam, flight, 1)
    cam = follow({ cam, seconds: 1.5 })
    expect(dist(cam.pose.at, flight.at)).toBeLessThan(1e-9)
    expect(cam.pose.fov).toBeCloseTo(flight.fov, 9)
  })

  it('takes a framing request by its weight and blend, and lets it go', () => {
    let cam = frame(follow({}), { target: [5, 1, 0], distance: 4.5, fov: 50 * deg, shoulder: 0.2 }, { weight: 1, blend: 0.4 })
    cam = follow({ cam, seconds: 2 })
    expect(cam.distance).toBeCloseTo(4.5, 3)
    expect(cam.pose.fov).toBeCloseTo(50 * deg, 3)
    // the target framed: the eye looks toward it
    expect(cam.pose.look[0]).toBeGreaterThan(0.5)
    const half = follow({ cam: frame(follow({}), { distance: 5 }, { weight: 0.5, blend: 0.1 }), seconds: 2 })
    expect(half.distance).toBeCloseTo(4.1, 3)
    cam = follow({ cam: frame(cam, null, { blend: 0.4 }), seconds: 2 })
    expect(cam.distance).toBeCloseTo(C.distance, 3)
  })

  it('kicks and settles back, and with reduced motion does not kick at all', () => {
    const rest = follow({})
    let kicked = kick(rest, [0.1, 0.05], { weight: 1 })
    kicked = follow({ cam: kicked, seconds: 0.05 })
    expect(dist(kicked.pose.look, rest.pose.look)).toBeGreaterThan(0.01)
    expect(dist(follow({ cam: kicked, seconds: 2 }).pose.look, rest.pose.look)).toBeLessThan(1e-4)
    let calm = kick(rest, [0.1, 0.05], { weight: 1 }, { reduced: true })
    calm = follow({ cam: calm, seconds: 0.05, opts: { reduced: true } })
    expect(dist(calm.pose.look, rest.pose.look)).toBeLessThan(1e-9)
  })
})
