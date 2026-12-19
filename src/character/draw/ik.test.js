import { describe, expect, it } from 'vitest'
import { twoBone } from './ik.js'

const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
// a leg: hip at 1 m, knee 0.45 m under it bent a little forward, ankle under that
const hip = [0, 1, 0], knee = [0, 0.55, 0.05], ankle = [0, 0.1, 0]
const l1 = dist(hip, knee), l2 = dist(knee, ankle)

describe('two-bone IK', () => {
  it('puts the ankle on a target in reach and keeps both bones’ lengths', () => {
    const t = [0.1, 0.25, 0.15]
    const r = twoBone(hip, knee, ankle, t)
    expect(dist(r.ankle, t)).toBeLessThan(1e-9)
    expect(dist(hip, r.knee)).toBeCloseTo(l1, 9)
    expect(dist(r.knee, r.ankle)).toBeCloseTo(l2, 9)
  })

  it('reaches as far as it can toward a target out of reach, straight', () => {
    const r = twoBone(hip, knee, ankle, [0, -2, 0])
    expect(dist(hip, r.ankle)).toBeGreaterThan(0.995 * (l1 + l2))
    expect(dist(hip, r.ankle)).toBeLessThan(l1 + l2)
    expect(dist(hip, r.knee)).toBeCloseTo(l1, 9)
    expect(r.ankle[1]).toBeLessThan(ankle[1])
  })

  it('keeps the knee bent the way the clip bent it', () => {
    const r = twoBone(hip, knee, ankle, [0, 0.3, 0])
    expect(r.knee[2]).toBeGreaterThan(0.05)
    const back = twoBone(hip, [0, 0.55, -0.05], ankle, [0, 0.3, 0])
    expect(back.knee[2]).toBeLessThan(-0.05)
  })

  it('leaves a leg already on its target as it is', () => {
    const bent = [0, 0.55, 0.15]
    const r = twoBone(hip, bent, ankle, ankle)
    expect(dist(r.knee, bent)).toBeLessThan(1e-9)
    expect(dist(r.ankle, ankle)).toBeLessThan(1e-9)
  })

  it('bends a straight leg toward its pole, whichever way it is reached', () => {
    const straight = [0, 0.55, 0]
    for (const t of [[0, 0.2, 0.1], [0, 0.2, -0.1], [0.05, 0.3, 0]]) {
      const r = twoBone(hip, straight, ankle, t, [0, 0, 1])
      expect(r.knee[2] - (t[2] * (hip[1] - r.knee[1])) / (hip[1] - t[1])).toBeGreaterThan(0)
    }
  })

  it('unbends smoothly toward straight: the ankle comes on ever more slowly, never jumping', () => {
    let last = null, lastGain = Infinity
    for (let k = 0.9; k < 1.2; k += 0.01) {
      const r = twoBone(hip, knee, ankle, [0, 1 - k * (l1 + l2), 0])
      const d = dist(hip, r.ankle)
      if (last !== null) {
        expect(d).toBeGreaterThanOrEqual(last)
        if (k > 0.96) expect(d - last).toBeLessThanOrEqual(lastGain + 1e-12)
        lastGain = d - last
      }
      last = d
    }
  })
})
