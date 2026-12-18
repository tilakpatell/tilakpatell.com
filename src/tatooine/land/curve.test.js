import { describe, expect, it } from 'vitest'
import { PLANET_R, curvePoint } from './curve.js'
import { chart, dirOfLatLon } from './chart.js'
import { fitPlanetCamera, primeDepth } from './planetView.js'

describe('the view from orbit', () => {
  it('keeps the limb in frame from orbit through descent and restores ground precision', () => {
    const camera = { position: {}, updateProjectionMatrix() {} }
    for (const altitude of [23800000, 400000, 38000, 10000, 2]) {
      camera.position.y = altitude
      fitPlanetCamera(camera)
      expect(camera.far).toBeGreaterThan(Math.sqrt(altitude * (altitude + 2 * PLANET_R)))
      expect(camera.near).toBeLessThan(altitude)
    }
    expect(camera.near).toBe(0.1)
    expect(camera.far).toBe(300000)
  })

  it('uses the exported orbit planes and primes only the root from high orbit', () => {
    const shot = { near: 23800, far: 85671249 }
    const camera = { position: { y: 23800000 }, updateProjectionMatrix() {} }
    fitPlanetCamera(camera, shot)
    expect(camera).toMatchObject(shot)
    expect(primeDepth(23800000, 19)).toBe(0)
    expect(primeDepth(2, 19)).toBe(19)
  })
})

describe('the land on the sphere', () => {
  it('drops d²/2R near the eye', () => {
    const eye = [100, 2, -50]
    for (const d of [10, 500, 2000]) {
      const p = curvePoint([eye[0] + d, 0, eye[2]], eye)
      expect(p[1]).toBeCloseTo(-(d * d) / (2 * PLANET_R), 6)
      expect(p[0] - eye[0]).toBeCloseTo(d, 3)
    }
  })

  it('is the true sphere far out: every point R + h from the centre under the eye', () => {
    const eye = [0, 0, 0]
    for (const [x, h] of [[50e3, 100], [1e6, 0], [8e6, 2500], [Math.PI * PLANET_R * 0.99, 10]]) {
      const p = curvePoint([x, h, 0], eye)
      expect(Math.hypot(p[0], p[1] + PLANET_R, p[2]) - (PLANET_R + h)).toBeCloseTo(0, 3)
      // the arc along the datum is the chart's distance
      const arc = Math.atan2(p[0], p[1] + PLANET_R) * PLANET_R
      expect(arc).toBeCloseTo(x, 0)
    }
  })

  it('leaves the eye where it is', () => {
    const eye = [3, 1.7, 4]
    expect(curvePoint(eye, eye)).toEqual([3, 1.7, 4])
  })
})

describe('the chart', () => {
  const ch = chart()
  it('puts the anchor at the origin and walks great circles', () => {
    const up = dirOfLatLon(33.6, 8)
    expect(ch.toDir(0, 0)).toEqual(up)
    const d = ch.toDir(0, -10000) // 10 km north
    const lat = (Math.asin(d[1]) * 180) / Math.PI
    expect(lat - 33.6).toBeCloseTo((10000 / PLANET_R) * (180 / Math.PI), 6)
    const e = ch.toDir(10000, 0)
    // east: longitude grows
    const lon = (Math.atan2(e[2], -e[0]) * 180) / Math.PI - 180
    expect(((lon + 540) % 360) - 180).toBeGreaterThan(8)
  })

  it('goes there and back', () => {
    for (const [x, z] of [[1234.5, -987.25], [-3e5, 4e5], [2e6, 1e6]]) {
      const [x2, z2] = ch.toStage(ch.toDir(x, z))
      expect(x2).toBeCloseTo(x, 3)
      expect(z2).toBeCloseTo(z, 3)
    }
  })
})
