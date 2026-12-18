import { describe, expect, it } from 'vitest'
import { assignSlots, bracket, daylightAt, daylightFor, ladder, settingLight, sunLight } from './daylight.js'
import V003 from './v003.json'

const S = V003.settings
const near = (a, b, digits = 9) => expect(a / b).toBeCloseTo(1, digits)
const T0 = 1_800_000_000

describe('sky v003 round the day', () => {
  it('orders the settings by Tatoo I: sunset, morning, noon', () => {
    expect(ladder()).toEqual(['sunset', 'morning', 'noon'])
  })

  it('mixes the two settings either side of Tatoo I, held at both ends', () => {
    expect(bracket(-10)).toMatchObject({ a: 'sunset', b: 'sunset', w: 0 })
    const dawn = bracket(11)
    expect([dawn.a, dawn.b]).toEqual(['sunset', 'morning'])
    expect(dawn.w).toBeCloseTo(0.5, 9)
    const day = bracket(39)
    expect([day.a, day.b]).toEqual(['morning', 'noon'])
    expect(day.w).toBeCloseTo(0.5, 9)
    expect(bracket(75)).toMatchObject({ a: 'noon', b: 'noon', w: 0 })
  })

  it("gives each sun Houdini's light at each setting's elevation, held above noon, none below the horizon", () => {
    for (const s of Object.values(S)) {
      for (const k of [0, 1]) {
        const got = sunLight(k, s.suns[k].elevationDeg)
        got.rgbLux.forEach((c, j) => near(c, s.suns[k].rgbLux[j]))
        near(got.normalLux, s.suns[k].normalLux)
      }
    }
    expect(sunLight(0, 75)).toEqual(sunLight(0, S.noon.suns[0].elevationDeg))
    expect(sunLight(0, -1)).toEqual({ rgbLux: [0, 0, 0], normalLux: 0 })
    expect(sunLight(1, -1)).toEqual({ rgbLux: [0, 0, 0], normalLux: 0 })
    const mid = sunLight(0, 30).rgbLux
    mid.forEach((c, j) => {
      expect(c).toBeGreaterThan(S.morning.suns[0].rgbLux[j])
      expect(c).toBeLessThan(S.noon.suns[0].rgbLux[j])
    })
  })

  it("is the setting itself where the suns stand as the setting's", () => {
    for (const [name, s] of Object.entries(S)) {
      const d = daylightFor(s.suns)
      near(d.skyOnLevelLux, s.skyOnLevelLux)
      // Houdini's own sum is up to 1 part in 10,000 off its suns' (its rounding)
      near(d.sunsOnLevelLux, s.sunsOnLevelLux, 3)
      near(d.levelLux, s.levelLux, 3)
      expect(d.meterEvComp).toBeCloseTo(s.meterEvComp, 9)
      const own = d.mix.find((m) => m.name === name)
      expect(own.weight).toBeCloseTo(1, 9)
      expect(own.turn).toBeCloseTo(0, 9)
      const held = settingLight(name)
      expect(held.levelLux).toBe(s.levelLux)
      expect(held.mix).toEqual([{ name, weight: 1, turn: 0 }])
    }
  })

  it('runs smoothly round a whole day: no jumps, the mix always whole, each setting turned to Tatoo I', () => {
    let last = null
    for (let m = 0; m <= 23 * 60; m++) {
      const d = daylightAt(T0 + m * 60)
      expect(d.mix.reduce((s, x) => s + x.weight, 0)).toBeCloseTo(1, 9)
      for (const x of d.mix) {
        const off = (((S[x.name].suns[0].azimuthDeg + (x.turn * 180) / Math.PI - d.suns[0].azimuthDeg) % 360) + 360) % 360
        expect(Math.min(off, 360 - off)).toBeLessThan(1e-6)
      }
      if (last) expect(Math.abs(Math.log(d.levelLux / last.levelLux))).toBeLessThan(0.1)
      last = d
    }
  })

  it('keeps a setting in its texture slot while it stays in the mix', () => {
    expect(assignSlots([null, null], ['sunset'])).toEqual({ slots: ['sunset', null], at: [0] })
    expect(assignSlots(['sunset', null], ['sunset', 'morning'])).toEqual({ slots: ['sunset', 'morning'], at: [0, 1] })
    // past the morning the noon takes the sunset's slot; the morning stays where it was
    expect(assignSlots(['sunset', 'morning'], ['morning', 'noon'])).toEqual({ slots: ['noon', 'morning'], at: [1, 0] })
    expect(assignSlots(['noon', 'morning'], ['noon'])).toEqual({ slots: ['noon', 'morning'], at: [0] })
  })

  it('holds the sunset when both suns are down, with no sun light', () => {
    let d = null
    for (let m = 0; m < 23 * 60; m++) {
      d = daylightAt(T0 + m * 60)
      if (d.elevationDeg < -10) break
    }
    expect(d.elevationDeg).toBeLessThan(-10)
    expect(d.mix).toEqual([expect.objectContaining({ name: 'sunset', weight: 1 })])
    expect(d.sunsOnLevelLux).toBe(0)
    expect(d.suns.every((s) => s.normalLux === 0)).toBe(true)
  })
})
