import { describe, expect, it } from 'vitest'
import { airParams, opticalDepths, opticalDepthsMarched, skyRadiance, transmittanceAt, RAYLEIGH_SCALE_HEIGHT } from './air.js'
import { luminance } from './spectrum.js'

const norm = (v) => {
  const l = Math.hypot(...v)
  return v.map((x) => x / l)
}
const fromElevation = (deg, azDeg = 0) => {
  const e = (deg * Math.PI) / 180
  const a = (azDeg * Math.PI) / 180
  return [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)]
}
const sun = (elevDeg, azDeg = 180) => ({ direction: fromElevation(elevDeg, azDeg), rgb: [118000, 118000, 118000] })
const saturation = (c) => (Math.max(...c) - Math.min(...c)) / Math.max(...c)

describe('the air', () => {
  it('has a molecular column of one scale height straight up', () => {
    const [m] = opticalDepths(0, 1)
    expect(m / RAYLEIGH_SCALE_HEIGHT).toBeCloseTo(1, 1)
  })

  it('is far longer toward the horizon than overhead (about 38 air masses)', () => {
    const up = opticalDepths(0, 1)[0]
    const flat = opticalDepths(0, 0)[0]
    expect(flat / up).toBeGreaterThan(25)
    expect(flat / up).toBeLessThan(45)
  })

  it('has a closed-form column within 1% of a fine march with the sun above 17°, and 6% at a graze', () => {
    for (const h of [0, 500, 3000, 12000]) {
      for (const mu of [1, 0.7, 0.3, 0.1, 0.02, 0, -0.02]) {
        const a = opticalDepths(h, mu)
        const b = opticalDepthsMarched(h, mu)
        if (!Number.isFinite(b[0])) continue
        const tol = mu >= 0.3 ? 0.01 : 0.06
        expect(Math.abs(a[0] / b[0] - 1)).toBeLessThan(tol)
        expect(Math.abs(a[1] / b[1] - 1)).toBeLessThan(tol)
      }
    }
  })

  it('blocks a sun below the horizon', () => {
    expect(transmittanceAt(550, opticalDepths(0, -0.2), airParams())).toBe(0)
  })

  it('lets most noon light through and reddens the low sun', () => {
    const p = airParams()
    const noon = opticalDepths(0, 1)
    const low = opticalDepths(0, Math.sin((3 * Math.PI) / 180))
    expect(transmittanceAt(550, noon, p)).toBeGreaterThan(0.75)
    const ratioNoon = transmittanceAt(440, noon, p) / transmittanceAt(680, noon, p)
    const ratioLow = transmittanceAt(440, low, p) / transmittanceAt(680, low, p)
    expect(ratioLow).toBeLessThan(ratioNoon * 0.3)
  })
})

describe('a desert sky', () => {
  const p = airParams({ aod: 0.12 })
  const noon = [sun(70)]

  it('is deep blue overhead and pale at the horizon', () => {
    // overhead, on the side of the sky away from the sun
    const zenith = skyRadiance(norm(fromElevation(75, 0)), noon, p)
    const horizon = skyRadiance(norm(fromElevation(5, 0)), noon, p)
    expect(zenith[2]).toBeGreaterThan(zenith[0] * 1.8)
    expect(saturation(horizon)).toBeLessThan(saturation(zenith) * 0.75)
    expect(luminance(horizon)).toBeGreaterThan(luminance(zenith))
  })

  it('is a few thousand nits at noon, as a clear blue sky is', () => {
    const l = luminance(skyRadiance(norm(fromElevation(45, 0)), noon, p))
    expect(l).toBeGreaterThan(1500)
    expect(l).toBeLessThan(15000)
  })

  it('glows around the sun, from the dust scattering forward', () => {
    const near = luminance(skyRadiance(norm(fromElevation(65, 180)), noon, p))
    const away = luminance(skyRadiance(norm(fromElevation(65, 0)), noon, p))
    expect(near).toBeGreaterThan(away * 2)
  })

  it('goes paler and less blue as the dust load rises', () => {
    const view = norm(fromElevation(20, 0))
    const clear = skyRadiance(view, noon, airParams({ aod: 0.1 }))
    const dusty = skyRadiance(view, noon, airParams({ aod: 1.2 }))
    expect(saturation(dusty)).toBeLessThan(saturation(clear))
  })

  it('turns warm toward a sun on the horizon (the binary sunset)', () => {
    const sunset = [sun(1, 270)]
    const towardSun = skyRadiance(norm(fromElevation(3, 270)), sunset, p)
    expect(towardSun[0]).toBeGreaterThan(towardSun[2] * 1.3)
  })
})
