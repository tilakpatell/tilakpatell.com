import { describe, expect, it } from 'vitest'
import { keyHours, tatooineSky } from './state.js'
import { skyTime } from './clock.js'

const T = 1_800_000_000
const sunsetHour = () => {
  const t = skyTime(T, 'tatooine')
  return keyHours(t.day, t.yearFraction).binarySunset
}

describe('the sky at an instant', () => {
  it('is the same for every player', () => {
    expect(tatooineSky(T, 'tatooine')).toEqual(tatooineSky(T, 'tatooine'))
  })

  it('at noon is blinding, metered near EV 15 to 16, with the sky a tenth or so of the light', () => {
    const s = tatooineSky(T, 'tatooine', { hour: 11.5, storm: 0, kind: 'clear' })
    expect(s.ev100).toBeGreaterThan(14.8)
    expect(s.ev100).toBeLessThan(16.3)
    expect(s.illuminance.sky / s.illuminance.total).toBeGreaterThan(0.06)
    expect(s.illuminance.sky / s.illuminance.total).toBeLessThan(0.3)
  })

  it('gives two suns of different colour at the ground, Tatoo II the warmer and weaker', () => {
    const [one, two] = tatooineSky(T, 'tatooine', { hour: 11.5, storm: 0, kind: 'clear' }).suns
    expect(two.color[2] / two.color[0]).toBeLessThan(one.color[2] / one.color[0])
    expect(two.illuminance).toBeLessThan(one.illuminance * 0.5)
  })

  it('at the binary sunset has both suns low and deep orange, and Tatoo II at the horizon', () => {
    const s = tatooineSky(T, 'tatooine', { hour: sunsetHour(), storm: 0, kind: 'clear' })
    const [one, two] = s.suns
    expect(two.elevationDeg).toBeGreaterThan(0.5)
    expect(two.elevationDeg).toBeLessThan(1.5)
    expect(one.elevationDeg).toBeGreaterThan(two.elevationDeg)
    expect(one.elevationDeg).toBeLessThan(6)
    expect(one.color[2] / one.color[0]).toBeLessThan(0.45)
    expect(s.ev100).toBeLessThan(13)
  })

  it('a sandstorm buries the suns and drops the light', () => {
    const clear = tatooineSky(T, 'tatooine', { hour: 11.5, storm: 0, kind: 'clear' })
    const storm = tatooineSky(T, 'tatooine', { hour: 11.5, storm: 1 })
    expect(storm.suns[0].illuminance).toBeLessThan(clear.suns[0].illuminance * 0.1)
    expect(storm.ev100).toBeLessThan(clear.ev100 - 1)
  })

  it('at midnight is dark', () => {
    const s = tatooineSky(T, 'tatooine', { hour: 0, storm: 0, kind: 'clear' })
    expect(s.illuminance.total).toBeLessThan(1)
  })
})

describe('the camera meter', () => {
  it('at noon, looking over pale ground, reads one to two stops over the incident meter (the +1 EV compensation answers it)', async () => {
    const { meterView } = await import('./state.js')
    const s = tatooineSky(T, 'tatooine', { hour: 11.5, storm: 0, kind: 'clear' })
    const over = meterView(s, [0, -0.1, -0.995]) - s.ev100
    expect(over).toBeGreaterThan(0.5)
    expect(over).toBeLessThan(2)
  })

  it('at the binary sunset, looking into the suns, exposes for the sky (two stops or more under incident)', async () => {
    const { meterView } = await import('./state.js')
    const s = tatooineSky(T, 'tatooine', { hour: sunsetHour(), storm: 0, kind: 'clear' })
    const toward = s.suns[0].direction
    const f = [toward[0], 0.05, toward[2]]
    const l = Math.hypot(...f)
    expect(meterView(s, f.map((x) => x / l))).toBeGreaterThan(s.ev100 + 2)
  })
})

describe('the proof pins', () => {
  it('give a clear noon and the binary sunset of the day being shot', async () => {
    const { proofPin } = await import('./state.js')
    const noon = tatooineSky(T, 'tatooine', proofPin('noon', T, 'tatooine'))
    expect(noon.weather.kind).toBe('clear')
    expect(noon.suns[0].elevationDeg).toBeGreaterThan(50)
    const sunset = tatooineSky(T, 'tatooine', proofPin('sunset', T, 'tatooine'))
    expect(sunset.suns[1].elevationDeg).toBeGreaterThan(0.5)
    expect(sunset.suns[1].elevationDeg).toBeLessThan(1.5)
    expect(() => proofPin('dawn', T, 'tatooine')).toThrow()
  })
})

describe('the gale pin', () => {
  it('blows hard under a clear low sun', async () => {
    const { proofPin } = await import('./state.js')
    const s = tatooineSky(T, 'tatooine', proofPin('gale', T, 'tatooine'))
    expect(s.weather.windSpeed).toBe(15)
    expect(s.weather.storm).toBe(0)
    expect(s.suns[0].elevationDeg).toBeLessThan(15)
  })
})
