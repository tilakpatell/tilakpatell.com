import { describe, expect, it } from 'vitest'
import { stormAt, weatherAt, STORM_WINDOW_H } from './weather.js'

describe('the weather', () => {
  it('is the same for every player at the same instant and seed', () => {
    expect(weatherAt(1_800_000_000, 's')).toEqual(weatherAt(1_800_000_000, 's'))
  })

  it('is mostly clear, some days hazy and a few overcast with dust', () => {
    const kinds = { clear: 0, haze: 0, overcast: 0, storm: 0 }
    for (let h = 0; h < 23 * 400; h += 23) kinds[weatherAt((h + 12) * 3600, 'tatooine').kind]++
    expect(kinds.clear / 400).toBeGreaterThan(0.5)
    expect(kinds.haze).toBeGreaterThan(40)
    expect(kinds.overcast).toBeGreaterThan(15)
    const clear = weatherAt(0, 'x', { kind: 'clear', storm: 0 })
    expect(clear.aod).toBeLessThan(0.4)
    expect(weatherAt(0, 'x', { kind: 'overcast', storm: 0 }).aod).toBeGreaterThan(2)
  })

  it('has sandstorms now and then, which ramp in and out and bury the sun', () => {
    let seen = 0
    let peak = 0
    let prev = 0
    let maxStep = 0
    for (let h = 0; h < STORM_WINDOW_H * 200; h += 0.05) {
      const s = stormAt(h, 'tatooine')
      if (s > 0.99) peak++
      if (s > 0 && prev === 0) seen++
      maxStep = Math.max(maxStep, Math.abs(s - prev))
      prev = s
    }
    expect(seen).toBeGreaterThan(10)
    expect(seen).toBeLessThan(60)
    expect(peak).toBeGreaterThan(0)
    expect(maxStep).toBeLessThan(0.15)
    const w = weatherAt(0, 'x', { storm: 1 })
    expect(w.aod).toBeGreaterThan(3)
    expect(w.windSpeed).toBeGreaterThan(15)
  })

  it('blows mostly from the west-south-west', () => {
    for (let h = 0; h < 500; h += 3) {
      const w = weatherAt(h * 3600, 3)
      expect(w.windFromDeg).toBeGreaterThan(200)
      expect(w.windFromDeg).toBeLessThan(300)
      expect(Math.hypot(...w.wind)).toBeCloseTo(1, 9)
    }
  })
})
