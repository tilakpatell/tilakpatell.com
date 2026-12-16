import { describe, expect, it } from 'vitest'
import { adaptEV, ev100FromIlluminance, NIGHT_EV100, preExposure } from './exposure.js'

describe('exposure', () => {
  it('meters desert noon (about 130,000 lux) near sunny-16, EV 15 to 16', () => {
    const ev = ev100FromIlluminance(130000)
    expect(ev).toBeGreaterThan(15)
    expect(ev).toBeLessThan(16)
  })

  it('brings lit sand (albedo 0.4) to a mid-to-light tone, not white', () => {
    const lux = 130000
    const sand = (0.4 * lux) / Math.PI
    const v = sand * preExposure(ev100FromIlluminance(lux))
    expect(v).toBeGreaterThan(0.15)
    expect(v).toBeLessThan(0.5)
  })

  it('never exposes past a starlit night', () => {
    expect(preExposure(-20)).toBe(preExposure(NIGHT_EV100))
  })

  it('adapts smoothly toward the target', () => {
    const a = adaptEV(10, 15, 0.5)
    expect(a).toBeGreaterThan(10)
    expect(a).toBeLessThan(15)
    expect(adaptEV(10, 15, 100)).toBeCloseTo(15, 6)
    expect(adaptEV(NaN, 12, 0.1)).toBe(12)
  })
})

describe('the averaging meter', () => {
  it('reads an 18% card under desert noon at the same EV as the incident meter, within half a stop', async () => {
    const { ev100FromLuminance } = await import('./exposure.js')
    const lux = 130000
    expect(Math.abs(ev100FromLuminance((0.18 * lux) / Math.PI) - ev100FromIlluminance(lux))).toBeLessThan(0.5)
  })
})

describe('night vision', () => {
  it('leaves daylight alone', async () => {
    const { nightVision } = await import('./exposure.js')
    const n = nightVision(15)
    expect(n.stops).toBe(0)
    expect(n.tint).toEqual([1, 1, 1])
  })

  it('keeps a moonlit desert dark and blue, not a long exposure of day', async () => {
    const { nightVision } = await import('./exposure.js')
    const n = nightVision(-1)
    expect(n.stops).toBeGreaterThan(1.5)
    expect(n.tint[2]).toBeGreaterThan(n.tint[0] * 1.6)
  })
})

describe('night vision by day', () => {
  it('stays off while a sun is up, so the gloom under a storm stays brown', async () => {
    const { nightVision } = await import('./exposure.js')
    expect(nightVision(4, true)).toEqual({ stops: 0, tint: [1, 1, 1] })
  })
})

describe('the camera exposure', () => {
  it('holds the incident exposure over pale sand, however much of the frame it fills', async () => {
    const { cameraEV } = await import('./exposure.js')
    expect(cameraEV(15.7, 16.9)).toBe(15.7)
    expect(cameraEV(15.7, 15.0)).toBe(15.7)
  })

  it('stops down past it looking into a low sun, so the dunes go to silhouette', async () => {
    const { cameraEV } = await import('./exposure.js')
    expect(cameraEV(10.6, 14.6)).toBeCloseTo(13.1, 6)
  })
})
