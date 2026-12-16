import { describe, expect, it } from 'vitest'
import { keyHours, tatooineSky } from './state.js'

const T = 1_800_000_000

describe('the sky at an instant', () => {
  it('is the same for every player', () => {
    expect(tatooineSky(T, 'tatooine')).toEqual(tatooineSky(T, 'tatooine'))
  })

  it('at noon is blinding, metered near EV 15 to 16, with the sky a tenth or so of the light', () => {
    const s = tatooineSky(T, 'tatooine', { hour: 11.5, storm: 0 })
    expect(s.ev100).toBeGreaterThan(14.8)
    expect(s.ev100).toBeLessThan(16.3)
    expect(s.illuminance.sky / s.illuminance.total).toBeGreaterThan(0.06)
    expect(s.illuminance.sky / s.illuminance.total).toBeLessThan(0.3)
  })

  it('gives two suns of different colour at the ground, Tatoo II the warmer and weaker', () => {
    const [one, two] = tatooineSky(T, 'tatooine', { hour: 11.5, storm: 0 }).suns
    expect(two.color[2] / two.color[0]).toBeLessThan(one.color[2] / one.color[0])
    expect(two.illuminance).toBeLessThan(one.illuminance * 0.5)
  })

  it('at the binary sunset has both suns low and deep orange, and Tatoo II at the horizon', () => {
    const h = keyHours(0, 0)
    const s = tatooineSky(T, 'tatooine', { hour: h.binarySunset, storm: 0 })
    const [one, two] = s.suns
    expect(two.elevationDeg).toBeGreaterThan(-0.1)
    expect(two.elevationDeg).toBeLessThan(1.5)
    expect(one.elevationDeg).toBeGreaterThan(two.elevationDeg)
    expect(one.elevationDeg).toBeLessThan(6)
    expect(one.color[2] / one.color[0]).toBeLessThan(0.45)
    expect(s.ev100).toBeLessThan(13)
  })

  it('a sandstorm buries the suns and drops the light', () => {
    const clear = tatooineSky(T, 'tatooine', { hour: 11.5, storm: 0 })
    const storm = tatooineSky(T, 'tatooine', { hour: 11.5, storm: 1 })
    expect(storm.suns[0].illuminance).toBeLessThan(clear.suns[0].illuminance * 0.1)
    expect(storm.ev100).toBeLessThan(clear.ev100 - 1)
  })

  it('at midnight is dark', () => {
    const s = tatooineSky(T, 'tatooine', { hour: 0, storm: 0 })
    expect(s.illuminance.total).toBeLessThan(1)
  })
})
