import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GROUPS, modelFile, placeProps, SCATTER, SITES } from './props.js'

// a toy land: soft rock west of x = -1000, sandstone north of z = -1000
const share = (name, x, z) => (name === 'softRock' ? (x < -1000 ? 1 : 0) : name === 'sandstone' ? (z < -1000 ? 1 : 0) : 0)

describe('what stands on the land', () => {
  it('names every credited file in its source, as the credits test reads it', () => {
    const src = readFileSync(new URL('./props.js', import.meta.url), 'utf8')
    for (const m of ['sandcrawler', 'vaporator', 'espahouse', 'boulder1', 'boulder2', 'honeycomb', 'talus1', 'talus2']) {
      expect(src).toContain(`/models/tatooine/${m}.glb`)
    }
  })
  it('picks the cut for a quality', () => {
    expect(modelFile('boulder1', 'ultra')).toBe('/models/tatooine/boulder1.ultra.glb')
    expect(modelFile('boulder1', 'mid')).toBe('/models/tatooine/boulder1.glb')
    expect(modelFile('boulder1', 'low')).toBe('/models/tatooine/boulder1.lo.glb')
  })
  it('places the same props for everyone, the sites first', () => {
    const a = placeProps(share, 1977, 2000), b = placeProps(share, 1977, 2000)
    expect(a).toEqual(b)
    expect(a.slice(0, SITES.length).map((p) => p.model)).toEqual(SITES.map((s) => s.model))
  })
  it('scatters rocks only on their class', () => {
    const all = placeProps(share, 1977, 2000).slice(SITES.length)
    expect(all.length).toBeGreaterThan(20)
    for (const p of all) {
      const on = SCATTER.find((s) => s.model === p.model).on
      expect(share(on, p.x, p.z)).toBe(1)
      expect(p.scale).toBeGreaterThanOrEqual(0.7)
      expect(p.scale).toBeLessThanOrEqual(1.3)
    }
  })

  it("moves the homestead and the town to the sites Houdini's land names, keeping their layout", () => {
    const at = placeProps(share, 1977, 100, { homestead: { x: 3000, z: 3600 }, town: { x: -1600, z: -2600 } })
    const home = at.find((p) => p.model === 'homestead'), yard = at.find((p) => p.model === 'courtyard')
    expect(yard.x - home.x).toBeCloseTo(SITES[1].x - SITES[0].x, 6)
    expect(yard.z - home.z).toBeCloseTo(SITES[1].z - SITES[0].z, 6)
    expect(Math.hypot(home.x - 3000, home.z - 3600)).toBeLessThan(60)
    const houses = at.filter((p) => p.model === 'espahouse')
    for (const h of houses) expect(Math.hypot(h.x + 1600, h.z + 2600)).toBeLessThan(60)
    expect(GROUPS.homestead.models).toContain('vaporator')
    // the sandcrawler stays where it was
    expect(at.find((p) => p.model === 'sandcrawler')).toMatchObject({ x: 1900, z: -2700 })
  })
})
