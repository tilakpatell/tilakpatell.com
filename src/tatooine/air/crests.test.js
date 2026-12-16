import { describe, expect, it } from 'vitest'
import { crestMask } from './crests.js'

// one transverse dune along z: a long back slope rising toward +x, a sharp brink at x = 0, a 32° slip face beyond
const dune = (x) => (x < 0 ? Math.max(0, 20 + x * 0.15) : Math.max(0, 20 - x * Math.tan((32 * Math.PI) / 180)))
const height = (x) => dune(x)

describe('the crest mask', () => {
  const m = crestMask(height, [-200, -100], 400, 200)
  const texel = (x, z) => {
    const i = Math.floor(((x + 200) / 400) * 200)
    const j = Math.floor(((z + 100) / 400) * 200)
    return Array.from(m.data.slice((j * 200 + i) * 4, (j * 200 + i) * 4 + 4))
  }

  it('marks the brink and nothing on the back slope or the flat', () => {
    const brink = Math.max(texel(0, 0)[0], texel(-1, 0)[0], texel(1, 0)[0], texel(2, 0)[0])
    expect(brink).toBeGreaterThan(0.5)
    expect(texel(-80, 0)[0]).toBeLessThan(0.05)
    expect(texel(150, 0)[0]).toBeLessThan(0.05)
  })

  it('packs the ground height to unpack again', () => {
    const [, , b] = texel(-80, 0)
    const y = m.minY + b * (m.maxY - m.minY)
    expect(y).toBeCloseTo(height(-80), 0)
  })

  it('faces the lee slope downhill, toward +x', () => {
    const [, g] = texel(15, 0)
    const angle = g * 2 * Math.PI
    expect(Math.cos(angle)).toBeGreaterThan(0.9)
  })
})
