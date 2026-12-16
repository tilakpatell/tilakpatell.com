import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import library from './library.json'
import { KINDS, BODIES } from './format.js'
import { RULES } from './place.js'

const recipes = JSON.parse(readFileSync(new URL('../../../scripts/stamps/recipes.json', import.meta.url), 'utf8')).stamps

describe('the stamp library on R2', () => {
  it('has a published stamp for every recipe, and none without one', () => {
    expect(Object.keys(library.stamps).sort()).toEqual(recipes.map(r => r.id).sort())
  })
  it('names each by its hash, under astra/stamps/', () => {
    for (const [id, s] of Object.entries(library.stamps)) expect(s.path).toMatch(new RegExp(`^[0-9a-f]{12}/astra/stamps/${id}\\.asts\\.gz$`))
  })
  it('agrees with its recipe, and every kind has a rule', () => {
    for (const r of recipes) {
      const s = library.stamps[r.id]
      expect(s.kind).toBe(r.kind); expect(s.body).toBe(r.body); expect(s.source).toBe(r.source); expect(s.footprintKm).toBe(r.footprintKm)
      expect(KINDS).toContain(s.kind); expect(BODIES).toContain(s.body); expect(RULES[s.kind]).toBeTruthy()
      expect(Math.hypot(...s.axis)).toBeCloseTo(1, 3)
      expect([256, 512, 1024]).toContain(s.N)
    }
  })
})
