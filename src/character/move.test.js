import { describe, expect, it } from 'vitest'
import { flatGround, slopeGround, stairGround } from './ground.js'
import { intentOf } from './intent.js'
import { newBody, step, wishOf } from './move.js'
import { NUMBERS } from './numbers.js'

const { walk, run, sprint } = NUMBERS.speed
const deg = Math.PI / 180
const flat = flatGround()
const speedOf = (b) => Math.hypot(b.velocity[0], b.velocity[2])
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

// plays `hands(t)` for `seconds` at `fps`, calling `each(body, t)` after every frame
function play({ body = newBody(), hands, view = () => ({ yaw: 0 }), ground = flat, seconds, fps = 60, each }) {
  const n = Math.round(seconds * fps)
  for (let i = 0; i < n; i++) {
    const t = i / fps
    body = step(body, intentOf(hands(t)), view(t), ground, 1 / fps)
    each?.(body, (i + 1) / fps)
  }
  return body
}

// the first time `test(body)` holds, s
function firstTime(opts, test) {
  let at = Infinity
  play({ ...opts, each: (b, t) => (at === Infinity && test(b) ? (at = t) : 0) })
  return at
}

describe('the body’s weight', () => {
  it('shows a press within 50 ms', () => {
    const b = play({ hands: () => ({ move: [0, 1] }), seconds: 0.05 })
    expect(speedOf(b)).toBeGreaterThan(0.5)
    expect(b.at[2]).toBeGreaterThan(0.01)
  })

  it('reaches 90% of a run within 0.3 s, and the run exactly, never past it', () => {
    let most = 0
    const t = firstTime({ hands: () => ({ move: [0, 1] }), seconds: 1, each: undefined }, (b) => speedOf(b) >= 0.9 * run)
    expect(t).toBeLessThanOrEqual(NUMBERS.weight.reach)
    const b = play({ hands: () => ({ move: [0, 1] }), seconds: 1, each: (x) => (most = Math.max(most, speedOf(x))) })
    expect(speedOf(b)).toBeCloseTo(run, 9)
    expect(most).toBeLessThanOrEqual(run + 1e-9)
  })

  it('stops from a run within 0.25 s, and from a sprint within 0.4 s', () => {
    const running = play({ hands: () => ({ move: [0, 1] }), seconds: 1 })
    const t = firstTime({ body: running, hands: () => ({}), seconds: 1 }, (b) => speedOf(b) < 1e-6)
    expect(t).toBeLessThanOrEqual(NUMBERS.weight.stop)
    const sprinting = play({ hands: () => ({ move: [0, 1], run: true }), seconds: 2 })
    const u = firstTime({ body: sprinting, hands: () => ({}), seconds: 1 }, (b) => speedOf(b) < 1e-6)
    expect(u).toBeLessThanOrEqual(NUMBERS.weight.stopSprint)
  })

  it('sprints at 6 m/s with the run held, and walks with the stick half over', () => {
    expect(speedOf(play({ hands: () => ({ move: [0, 1], run: true }), seconds: 2 }))).toBeCloseTo(sprint, 9)
    expect(speedOf(play({ hands: () => ({ move: [0, 0.5] }), seconds: 2 }))).toBeCloseTo(walk, 9)
    expect(play({ hands: () => ({ move: [0, 1] }), seconds: 2 }).gait).toBe('run')
    expect(play({ hands: () => ({ move: [0, 1], run: true }), seconds: 2 }).gait).toBe('sprint')
    expect(play({ hands: () => ({}), seconds: 0.5 }).gait).toBe('idle')
  })

  it('never passes the top speed, at any frame time', () => {
    let most = 0, seed = 7
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    let body = newBody()
    for (let i = 0; i < 600; i++) {
      const hands = { move: [rand() * 2 - 1, rand() * 2 - 1], run: rand() > 0.5 }
      body = step(body, intentOf(hands), { yaw: rand() * 6 }, flat, rand() * 0.1)
      most = Math.max(most, speedOf(body))
    }
    expect(most).toBeLessThanOrEqual(sprint + 1e-9)
  })
})

describe('moving against the camera', () => {
  it('goes where the camera looks, not where the body faces', () => {
    const b = play({ hands: () => ({ move: [0, 1] }), view: () => ({ yaw: Math.PI / 2 }), seconds: 1 })
    expect(b.at[0]).toBeGreaterThan(2)
    expect(Math.abs(b.at[2])).toBeLessThan(1e-9)
  })

  it('with nothing raised, turns the body into its motion at 720° a second', () => {
    // right, with the camera looking along +z, is -x: a quarter turn
    // a quarter turn takes 0.125 s; seen at 240 frames a second, it is done on the frame after
    const t = firstTime({ hands: () => ({ move: [1, 0] }), seconds: 1, fps: 240 }, (b) => Math.abs(wrap(b.yaw + Math.PI / 2)) < 1e-6)
    expect(t).toBeGreaterThanOrEqual(0.125 - 1e-9)
    expect(t).toBeLessThanOrEqual(0.125 + 1 / 240 + 1e-9)
    const b = play({ hands: () => ({ move: [1, 0] }), seconds: 0.05 })
    expect(Math.abs(b.yaw) / deg).toBeCloseTo(36, 0)
    expect(b.aim).toBe(false)
  })

  it('with a weapon raised, faces the camera’s way and steps sideways at 2.4 m/s', () => {
    const b = play({ hands: () => ({ move: [1, 0], aim: true }), view: () => ({ yaw: 0.4 }), seconds: 1 })
    expect(wrap(b.yaw - 0.4)).toBeCloseTo(0, 9)
    expect(b.aim).toBe(true)
    expect(speedOf(b)).toBeCloseTo(NUMBERS.raised, 9)
    const dir = Math.atan2(b.velocity[0], b.velocity[2])
    expect(Math.abs(wrap(dir - (0.4 - Math.PI / 2)))).toBeLessThan(1e-6)
  })

  it('faces the camera’s way with a foe locked, nothing raised, at a run at most', () => {
    const b = play({ hands: () => ({ move: [0, 1], run: true }), view: () => ({ yaw: 1, locked: true }), seconds: 1 })
    expect(wrap(b.yaw - 1)).toBeCloseTo(0, 9)
    expect(b.aim).toBe(false)
    expect(speedOf(b)).toBeCloseTo(run, 9)
  })

  it('lowers the weapon to sprint', () => {
    const b = play({ hands: () => ({ move: [0, 1], aim: true, run: true }), view: () => ({ yaw: 0 }), seconds: 2 })
    expect(b.aim).toBe(false)
    expect(speedOf(b)).toBeCloseTo(sprint, 9)
  })

  it('is the same at 30, 60 and 144 frames a second: within a centimetre after ten seconds', () => {
    // a start, turns, a sprint, a stop, a strafe and a jump; the hands change on sixths of a second,
    // a time every one of the three frame rates lands on
    const hands = (t) => {
      if (t < 1) return { move: [0, 1] }
      if (t < 2.5) return { move: [0.6, 0.8], run: true }
      if (t < 3) return {}
      if (t < 4.5) return { move: [-1, 0], aim: true }
      if (t < 5) return { move: [0, 1], burst: t < 5 - 1 / 6 }
      if (t < 7) return { move: [0.3, -0.4] }
      return { move: [0, 1] }
    }
    const view = (t) => ({ yaw: t < 6 ? 0 : 0.7 })
    const ends = [30, 60, 144].map((fps) => play({ hands, view, seconds: 10, fps }).at)
    for (const e of ends.slice(1)) expect(Math.hypot(e[0] - ends[0][0], e[1] - ends[0][1], e[2] - ends[0][2])).toBeLessThan(0.01)
  })
})

describe('the body on the ground', () => {
  it('climbs a slope more slowly than it walks the flat, and no slower than the climb’s share', () => {
    const slope = slopeGround({ angle: 20 * deg })
    const b = play({ ground: slope, hands: () => ({ move: [0, 1] }), seconds: 2 })
    const along = speedOf(b)
    expect(along).toBeLessThan(run)
    expect(along).toBeGreaterThan(NUMBERS.ground.climb * run)
    expect(b.grounded).toBe(true)
    expect(b.at[1]).toBeCloseTo(slope.heightAt(b.at[0], b.at[2], b.at[1]), 9)
  })

  it('slides down sand steeper than its repose, and cannot climb it', () => {
    const sand = { kind: 'sand', sink: 0.03, grip: Math.tan(32 * deg) }
    const steep = slopeGround({ angle: 38 * deg, under: sand })
    const b = play({ ground: steep, body: newBody({ at: [0, 0, 0] }), hands: () => ({ move: [0, 1] }), seconds: 2 })
    expect(b.at[2]).toBeLessThan(0)
    expect(b.gait).toBe('slide')
    const gentle = slopeGround({ angle: 25 * deg, under: sand })
    expect(play({ ground: gentle, hands: () => ({ move: [0, 1] }), seconds: 2 }).at[2]).toBeGreaterThan(1)
  })

  it('climbs a stair of 0.2 m steps and is stopped by a 0.5 m ledge', () => {
    const stair = stairGround({ rise: 0.2, run: 0.3, from: 1, steps: 5 })
    const up = play({ ground: stair, hands: () => ({ move: [0, 1] }), seconds: 2 })
    expect(up.at[2]).toBeGreaterThan(3)
    expect(up.at[1]).toBeCloseTo(1, 9)
    const ledge = stairGround({ rise: 0.5, run: 10, from: 1, steps: 1 })
    const stopped = play({ ground: ledge, hands: () => ({ move: [0, 1] }), seconds: 2 })
    expect(stopped.at[2]).toBeLessThan(1)
    expect(stopped.at[1]).toBe(0)
  })

  it('jumps half a metre and comes down on its feet', () => {
    let top = 0
    const b = play({ hands: (t) => ({ burst: t < 1 / 60 }), seconds: 1.5, each: (x) => (top = Math.max(top, x.at[1])) })
    expect(top).toBeCloseTo(NUMBERS.body.jump, 2)
    expect(b.grounded).toBe(true)
    expect(b.at[1]).toBe(0)
  })

  it('stays held to the ground running down a slope, and falls off a ledge', () => {
    const slope = slopeGround({ angle: 30 * deg })
    let off = 0
    play({
      ground: slope,
      body: newBody({ at: [0, slope.heightAt(0, 20), 20] }),
      hands: () => ({ move: [0, -1], run: true }),
      seconds: 2,
      each: (b) => (off += b.grounded ? 0 : 1),
    })
    expect(off).toBe(0)
    const drop = stairGround({ rise: 1, run: 50, from: -1, steps: 1 })
    let fell = false
    play({ ground: drop, body: newBody({ at: [0, 1, 1] }), hands: () => ({ move: [0, -1] }), seconds: 2, each: (b) => (fell ||= !b.grounded) })
    expect(fell).toBe(true)
  })

  it('walks through a 0.9 m doorway and is kept from a wall by its radius', () => {
    const doorway = flatGround({
      solids: [
        { kind: 'wall', ax: -10, az: 5, bx: -0.45, bz: 5 },
        { kind: 'wall', ax: 0.45, az: 5, bx: 10, bz: 5 },
      ],
    })
    expect(play({ ground: doorway, hands: () => ({ move: [0, 1] }), seconds: 4 }).at[2]).toBeGreaterThan(8)
    const wall = flatGround({ solids: [{ kind: 'wall', ax: -10, az: 5, bx: 10, bz: 5 }] })
    const b = play({ ground: wall, hands: () => ({ move: [0, 1] }), seconds: 4 })
    expect(b.at[2]).toBeCloseTo(5 - NUMBERS.body.radius, 3)
    expect(speedOf(b)).toBeLessThan(1e-6)
  })
})

describe('what the hands ask, for the gait', () => {
  it('gives the speed wanted and the yaw the body turns to', () => {
    const body = newBody()
    expect(wishOf(intentOf({ move: [0, 1] }), { yaw: 0.5 }, body)).toEqual({ want: run, face: 0.5 })
    expect(wishOf(intentOf({ move: [1, 0] }), { yaw: 0 }, body).face).toBeCloseTo(-Math.PI / 2, 12)
    const raised = wishOf(intentOf({ move: [1, 0], aim: true }), { yaw: 0.3 }, body)
    expect(raised.want).toBeCloseTo(NUMBERS.raised, 12)
    expect(raised.face).toBe(0.3)
    expect(wishOf(intentOf({}), { yaw: 2 }, newBody({ yaw: 1 }))).toEqual({ want: 0, face: 1 })
  })
})
