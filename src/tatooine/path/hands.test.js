import { describe, expect, it } from 'vitest'
import { checkIntent, intentOf } from '../../character/intent.js'
import { handsOf, newHands, PAD } from './hands.js'

const keys = (...codes) => new Set(codes)
const pad = ({ axes = [0, 0, 0, 0], pressed = [] } = {}) => ({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) })
const read = (input, prev = newHands()) => handsOf(prev, { keys: keys(), mouse: [0, 0], pad: null, dt: 1 / 60, ...input })

describe('the hands on Tatooine’s path, by the foot’s rows', () => {
  it('moves against the camera by W A S D, a full push, which runs', () => {
    expect(read({ keys: keys('KeyW') }).hands.move).toEqual([0, 1])
    expect(read({ keys: keys('KeyD') }).hands.move).toEqual([1, 0])
    const [x, y] = read({ keys: keys('KeyW', 'KeyA') }).hands.move
    expect(Math.hypot(x, y)).toBeCloseTo(1, 12)
    expect(x).toBeLessThan(0)
  })

  it('walks with Alt held (half a push), sprints with Shift held', () => {
    expect(read({ keys: keys('KeyW', 'AltLeft') }).hands.move).toEqual([0, 0.5])
    expect(read({ keys: keys('KeyW', 'ShiftLeft') }).hands.run).toBe(true)
  })

  it('jumps on Space, aims on Z, fires on F, acts on E', () => {
    const h = read({ keys: keys('Space', 'KeyZ', 'KeyF', 'KeyE') }).hands
    expect([h.burst, h.aim, h.fire, h.act]).toEqual([true, true, true, true])
  })

  it('looks by the mouse and the arrows, right and up positive', () => {
    const m = read({ mouse: [100, -40] }).hands.look
    expect(m[0]).toBeGreaterThan(0)
    expect(m[1]).toBeGreaterThan(0)
    const a = read({ keys: keys('ArrowLeft', 'ArrowUp') }).hands.look
    expect(a[0]).toBeLessThan(0)
    expect(a[1]).toBeGreaterThan(0)
  })

  it('reads a standard controller: the sticks past their dead zone, A, LT, RT', () => {
    expect(read({ pad: pad({ axes: [0.1, -0.1, 0, 0] }) }).hands.move).toEqual([0, 0])
    const half = read({ pad: pad({ axes: [0, -0.575, 0, 0] }) }).hands.move
    expect(half[1]).toBeCloseTo(0.5, 9)
    const h = read({ pad: pad({ axes: [0, 0, 1, 0], pressed: [PAD.burst, PAD.aim, PAD.fire] }) }).hands
    expect(h.look[0]).toBeGreaterThan(0)
    expect([h.burst, h.aim, h.fire]).toEqual([true, true, true])
  })

  it('runs on L3 as a toggle, let go when the stick comes to rest', () => {
    let s = read({ pad: pad({ axes: [0, -1, 0, 0], pressed: [PAD.run] }) })
    expect(s.hands.run).toBe(true)
    s = read({ pad: pad({ axes: [0, -1, 0, 0] }) }, s)
    expect(s.hands.run).toBe(true)
    s = read({ pad: pad({ axes: [0, 0, 0, 0] }) }, s)
    expect(s.hands.run).toBe(false)
  })

  it('hands the character a whole intent', () => {
    expect(checkIntent(intentOf(read({ keys: keys('KeyW', 'ShiftLeft'), mouse: [3, 2] }).hands))).toEqual([])
  })
})
