import { describe, expect, it } from 'vitest'
import { newPlants, plantStep, PLANT } from './plant.js'

const flat = () => 0
const ANKLE = 0.1
const planted = { planted: true, t: 0.5 }, swung = { planted: false, t: 0.5 }
const both = (l, r = l) => ({ left: l, right: r })

describe('the feet held to the ground', () => {
  it('locks a planted foot where it landed while the clip slides it', () => {
    let p = newPlants()
    const root = [0, 0, 0]
    p = plantStep(p, both(planted), { left: [0.1, 0.1, 0.3], right: [-0.1, 0.1, 0] }, root, flat, ANKLE, 1 / 60)
    expect(p.targets.left).toEqual([0.1, 0.1, 0.3])
    p = plantStep(p, both(planted), { left: [0.1, 0.1, 0.28], right: [-0.1, 0.1, 0] }, root, flat, ANKLE, 1 / 60)
    expect(p.targets.left).toEqual([0.1, 0.1, 0.3])
  })

  it('sets a planted sole on the ground under it, on a slope', () => {
    const slope = (x, z) => 0.36 * z
    const p = plantStep(newPlants(), both(planted), { left: [0.1, 0.1, 0.5], right: [-0.1, 0.1, -0.5] }, [0, 0, 0], slope, ANKLE, 1 / 60)
    expect(p.targets.left[1]).toBeCloseTo(0.18 + ANKLE, 9)
    expect(p.targets.right[1]).toBeCloseTo(-0.18 + ANKLE, 9)
    expect(p.drop).toBeGreaterThan(0)
    const up = 1 / Math.hypot(0.36, 1)
    const laid = plantStep(newPlants(), both(planted), { left: [0.1, 0.1, 0.5], right: [-0.1, 0.1, -0.5] }, [0, 0, 0], slope, ANKLE, 1 / 60, () => up)
    expect(laid.targets.left[1]).toBeCloseTo(0.18 + ANKLE / up, 9)
  })

  it('lets a foot go over a short blend as it lifts, and keeps a swung sole off the ground', () => {
    let p = plantStep(newPlants(), both(planted), { left: [0, 0.1, 0], right: [0, 0.1, 0] }, [0, 0, 0], flat, ANKLE, 1 / 60)
    p = plantStep(p, both(swung, planted), { left: [0, 0.2, 0.2], right: [0, 0.1, 0] }, [0, 0, 0], flat, ANKLE, PLANT.release / 2)
    expect(p.targets.left[2]).toBeCloseTo(0.1, 6)
    p = plantStep(p, both(swung, planted), { left: [0, 0.2, 0.2], right: [0, 0.1, 0] }, [0, 0, 0], flat, ANKLE, PLANT.release)
    expect(p.targets.left).toEqual([0, 0.2, 0.2])
    const low = plantStep(newPlants(), both(swung), { left: [0, 0.02, 0], right: [0, 0.1, 0] }, [0, 0, 0], flat, ANKLE, 1 / 60)
    expect(low.targets.left[1]).toBe(ANKLE)
  })

  it('lets go of a foot left too far behind and plants it afresh', () => {
    let p = plantStep(newPlants(), both(planted), { left: [0, 0.1, 0], right: [0, 0.1, 0] }, [0, 0, 0], flat, ANKLE, 1 / 60)
    p = plantStep(p, both(planted), { left: [0, 0.1, PLANT.reach + 0.01], right: [0, 0.1, 0] }, [0, 0, 0], flat, ANKLE, 1 / 60)
    expect(p.targets.left[2]).toBeGreaterThan(0)
  })

  it('lowers the hips at a bounded rate, and lifts them back', () => {
    const slope = (x, z) => 0.36 * z
    let p = newPlants()
    for (let i = 0; i < 3; i++) p = plantStep(p, both(planted), { left: [0, 0.1, 0.5], right: [0, 0.1, -0.5] }, [0, 0, 0], slope, ANKLE, 1 / 60)
    expect(p.drop).toBeCloseTo(Math.min(0.18, (3 * PLANT.dropRate) / 60), 9)
    for (let i = 0; i < 200; i++) p = plantStep(p, both(swung), { left: [0, 0.1, 0.5], right: [0, 0.1, -0.5] }, [0, 0, 0], flat, ANKLE, 1 / 60)
    expect(p.drop).toBe(0)
  })

  it('lets a foot planted above the ground down onto it, its place held', () => {
    let p = plantStep(newPlants(), both(planted), { left: [0, 0.2, 0.3], right: [0, 0.1, 0] }, [0, 0, 0], flat, ANKLE, 1 / 60)
    expect(p.targets.left).toEqual([0, 0.2, 0.3])
    expect(p.left.set).toBe(0)
    p = plantStep(p, both(planted), { left: [0, 0.2, 0.25], right: [0, 0.1, 0] }, [0, 0, 0], flat, ANKLE, PLANT.settle / 2)
    expect(p.targets.left[1]).toBeCloseTo(0.15, 9)
    expect(p.targets.left[2]).toBe(0.3)
    p = plantStep(p, both(planted), { left: [0, 0.2, 0.2], right: [0, 0.1, 0] }, [0, 0, 0], flat, ANKLE, PLANT.settle)
    expect(p.targets.left).toEqual([0, 0.1, 0.3])
  })
})
