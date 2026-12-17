import { describe, expect, it } from 'vitest'
import { INTENT_KEYS, checkIntent, intentOf, NO_INTENT } from './intent.js'

describe('the hands, as intent', () => {
  it('has exactly the face the design posted', () => {
    expect(INTENT_KEYS).toEqual(['move', 'look', 'run', 'burst', 'fire', 'aim', 'act', 'power', 'second', 'cycle', 'target', 'swap'])
    expect(Object.keys(NO_INTENT)).toEqual(INTENT_KEYS)
    expect(Object.isFrozen(NO_INTENT)).toBe(true)
  })

  it('fills what a ground leaves out with nothing pressed', () => {
    const i = intentOf({ move: [0, 1] })
    expect(i.move).toEqual([0, 1])
    expect(i.look).toEqual([0, 0])
    expect(i.run).toBe(false)
    expect(i.target).toBe(0)
  })

  it('clamps a move to the unit circle, so a diagonal on the keys is no quicker', () => {
    const i = intentOf({ move: [1, 1] })
    expect(Math.hypot(...i.move)).toBeCloseTo(1, 12)
    expect(i.move[0]).toBeCloseTo(Math.SQRT1_2, 12)
  })

  it('keeps a stick part-way as it is', () => {
    expect(intentOf({ move: [0.3, -0.4] }).move).toEqual([0.3, -0.4])
  })

  it('reads anything not a finite number as nothing, and anything truthy as pressed', () => {
    const i = intentOf({ move: [NaN, Infinity], look: ['a', 2], fire: 1, aim: 'yes', target: 3.7 })
    expect(i.move).toEqual([0, 0])
    expect(i.look).toEqual([0, 2])
    expect(i.fire).toBe(true)
    expect(i.aim).toBe(true)
    expect(i.target).toBe(1)
  })

  it('takes a target as -1, 0 or +1: last, none, next', () => {
    expect(intentOf({ target: -2 }).target).toBe(-1)
    expect(intentOf({ target: 0.2 }).target).toBe(1)
    expect(intentOf({ target: 0 }).target).toBe(0)
  })

  it('names what is wrong with a shape that is not intent', () => {
    expect(checkIntent(intentOf({}))).toEqual([])
    expect(checkIntent({ move: [0] })).toContain('move: two numbers')
    expect(checkIntent({ ...NO_INTENT, jump: true })).toContain('jump: not a hand')
    expect(checkIntent(null)).toEqual(['intent: an object'])
  })
})
