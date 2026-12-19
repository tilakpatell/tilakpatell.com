import { describe, expect, it } from 'vitest'
import { gaitOf, newGait } from './gait.js'
import { newBody } from './move.js'

// a clip set as a rig hands it in: each moving clip's own speed (m/s at rate 1) and cycle (s)
const plants = { left: [0, 0.5], right: [0.5, 1] }
const CLIPS = {
  idle: {},
  walk: { speed: 1.4, cycle: 1.1, plants },
  run: { speed: 3.4, cycle: 0.72, plants },
  sprint: { speed: 6, cycle: 0.62, plants },
  walkBack: { speed: 1.2, cycle: 1.1, plants },
  walkLeft: { speed: 1.3, cycle: 1.1, plants },
  walkRight: { speed: 1.3, cycle: 1.1, plants },
  runBack: { speed: 2.8, cycle: 0.72, plants },
  runLeft: { speed: 3, cycle: 0.72, plants },
  runRight: { speed: 3, cycle: 0.72, plants },
  turnLeft: {},
  turnRight: {},
  start: {},
  stop: {},
  jump: {},
  fall: {},
  land: {},
}

// a body moving at `speed` m/s in the direction `dir` (radians from its facing; −π/2 is its right)
const moving = (speed, dir = 0, yaw = 0) => ({ ...newBody({ yaw }), velocity: [speed * Math.sin(yaw + dir), 0, speed * Math.cos(yaw + dir)] })
const weightOf = (g, role) => g.roles.find((r) => r.role === role)?.weight ?? 0
const natural = (g, clips = CLIPS) => g.roles.reduce((s, r) => s + r.weight * (clips[r.role].speed ?? 0), 0)

describe('the gait', () => {
  it('stands still on idle', () => {
    const g = gaitOf(newGait(), newBody(), newBody(), CLIPS, 1 / 60)
    expect(g.roles).toEqual([{ role: 'idle', weight: 1 }])
    expect(g.rate).toBe(1)
  })

  it('matches the stride to the ground covered at every speed: a planted foot stays still', () => {
    for (let s = 0.2; s <= 6; s += 0.1) {
      const g = gaitOf(newGait(), moving(s), moving(s), CLIPS, 1 / 60)
      expect(Math.abs(s - g.rate * natural(g))).toBeLessThan(1e-9)
      expect(g.roles.reduce((a, r) => a + r.weight, 0)).toBeCloseTo(1, 12)
      expect(g.roles.every((r) => r.weight > 0)).toBe(true)
    }
  })

  it('plays each clip at its own rate between its speeds, and slower below a walk', () => {
    expect(gaitOf(newGait(), moving(2.4), moving(2.4), CLIPS, 1 / 60).rate).toBeCloseTo(1, 12)
    const half = gaitOf(newGait(), moving(0.7), moving(0.7), CLIPS, 1 / 60)
    expect(half.roles).toEqual([{ role: 'walk', weight: 1 }])
    expect(half.rate).toBeCloseTo(0.5, 12)
    const between = gaitOf(newGait(), moving(4.7), moving(4.7), CLIPS, 1 / 60)
    expect(weightOf(between, 'run')).toBeCloseTo(0.5, 12)
    expect(weightOf(between, 'sprint')).toBeCloseTo(0.5, 12)
  })

  it('reads the direction of motion against the facing: a side step, a step back, a diagonal', () => {
    expect(weightOf(gaitOf(newGait(), moving(1.3, -Math.PI / 2), moving(1.3, -Math.PI / 2), CLIPS, 1 / 60), 'walkRight')).toBeCloseTo(1, 9)
    expect(weightOf(gaitOf(newGait(), moving(1.3, Math.PI / 2, 2), moving(1.3, Math.PI / 2, 2), CLIPS, 1 / 60), 'walkLeft')).toBeCloseTo(1, 9)
    expect(weightOf(gaitOf(newGait(), moving(1.2, Math.PI), moving(1.2, Math.PI), CLIPS, 1 / 60), 'walkBack')).toBeCloseTo(1, 9)
    const diag = gaitOf(newGait(), moving(1.3, -Math.PI / 4), moving(1.3, -Math.PI / 4), CLIPS, 1 / 60)
    expect(weightOf(diag, 'walk')).toBeCloseTo(0.5, 9)
    expect(weightOf(diag, 'walkRight')).toBeCloseTo(0.5, 9)
    expect(Math.abs(1.3 - diag.rate * natural(diag))).toBeLessThan(1e-9)
  })

  it('falls back to the forward clips when a rig has no clip for a direction', () => {
    const few = { idle: {}, walk: CLIPS.walk, run: CLIPS.run }
    const g = gaitOf(newGait(), moving(1.4, Math.PI), moving(1.4, Math.PI), few, 1 / 60)
    expect(g.roles).toEqual([{ role: 'walk', weight: 1 }])
    const fast = gaitOf(newGait(), moving(6), moving(6), few, 1 / 60)
    expect(fast.roles).toEqual([{ role: 'run', weight: 1 }])
    expect(Math.abs(6 - fast.rate * natural(fast, few))).toBeLessThan(1e-9)
  })

  it('covers one clip’s stride in one cycle, so the feet land where they should', () => {
    let g = newGait(), b = moving(2.4), covered = 0
    const dt = 1 / 240
    // run until the phase wraps once from where it started
    let laps = 0, last = 0
    while (laps < 1) {
      g = gaitOf(g, b, b, CLIPS, dt)
      covered += 2.4 * dt
      if (g.phase < last) laps++
      last = g.phase
    }
    // at 2.4 m/s, half walk and half run: the stride is the blend's speed times the blend's cycle
    const cycle = 0.5 * CLIPS.walk.cycle + 0.5 * CLIPS.run.cycle
    expect(covered).toBeCloseTo(2.4 * cycle, 1)
  })

  it('says where each foot is in its stride: one planted, then the other', () => {
    let g = newGait()
    const b = moving(1.4), seen = []
    for (let i = 0; i < 264; i++) {
      g = gaitOf(g, b, b, CLIPS, 1 / 240)
      seen.push(`${g.feet.left.planted ? 'L' : '-'}${g.feet.right.planted ? 'R' : '-'}`)
      expect(g.feet.left.planted).not.toBe(g.feet.right.planted)
      expect(g.feet.left.t).toBeGreaterThanOrEqual(0)
      expect(g.feet.left.t).toBeLessThan(1)
    }
    expect(seen).toContain('L-')
    expect(seen).toContain('-R')
  })

  it('calls a start, a stop, a turn on the spot, a jump and a landing', () => {
    const still = newBody()
    expect(gaitOf(newGait(), still, moving(0.6), CLIPS, 1 / 60, { want: 3.4 }).call).toBe('start')
    expect(gaitOf(newGait(), moving(3.4), moving(3.2), CLIPS, 1 / 60, { want: 0 }).call).toBe('stop')
    expect(gaitOf(newGait(), still, still, CLIPS, 1 / 60, { face: 1.2 }).call).toBe('turnLeft')
    expect(gaitOf(newGait(), still, still, CLIPS, 1 / 60, { face: -1.2 }).call).toBe('turnRight')
    expect(gaitOf(newGait(), still, still, CLIPS, 1 / 60, { face: 0.3 }).call).toBe(null)
    const up = { ...still, grounded: false, velocity: [0, 3, 0] }
    expect(gaitOf(newGait(), still, up, CLIPS, 1 / 60).call).toBe('jump')
    expect(gaitOf(newGait(), up, still, CLIPS, 1 / 60).call).toBe('land')
    const down = { ...still, grounded: false, velocity: [0, -1, 0] }
    expect(gaitOf(newGait(), still, down, CLIPS, 1 / 60).call).toBe('fall')
    expect(gaitOf(newGait(), down, down, CLIPS, 1 / 60).roles).toEqual([{ role: 'fall', weight: 1 }])
  })

  it('enters a stride from standing half through the left foot’s plant', () => {
    const g = gaitOf(newGait(), newBody(), moving(0.5), CLIPS, 1 / 60)
    expect(g.feet.left.planted).toBe(true)
    expect(g.feet.right.planted).toBe(false)
    expect(g.phase).toBeGreaterThan(0.25)
    expect(g.phase).toBeLessThan(0.3)
  })
})
