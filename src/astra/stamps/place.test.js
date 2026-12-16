import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { placeStamps, RULES, sinDeg, cosDeg, texelKmAt, BAKE_TEXELS } from './place.js'
import { frameOf } from './blend.js'
import { KINDS } from './format.js'

// A Fibonacci sphere of n texels, and a world's sites laid on it by latitude
// and longitude bands, so a test knows where each rule should land.
function sphere(n = 4000) {
  const pos = new Float64Array(n * 3), g = Math.PI * (3 - Math.sqrt(5))
  for (let k = 0; k < n; k++) {
    const y = 1 - 2 * (k + 0.5) / n, r = Math.sqrt(1 - y * y)
    pos[k * 3] = Math.cos(g * k) * r; pos[k * 3 + 1] = y; pos[k * 3 + 2] = Math.sin(g * k) * r
  }
  return { n, pos }
}
const grid = sphere()
// Land where x > 0; a convergent ocean-continent margin along x ~ 0.05;
// a rift at z ~ 0.5; cold above |y| 0.75; dry near the equator on land.
function site(k) {
  const x = grid.pos[k * 3], y = grid.pos[k * 3 + 1], z = grid.pos[k * 3 + 2]
  const land = x > 0, margin = Math.abs(x - 0.05) < 0.04
  return {
    land, coast: Math.abs(x) < 0.03,
    boundary: margin ? 'ocean-continent' : land && Math.abs(z - 0.5) < 0.04 ? 'divergent' : null,
    uplift: margin ? 1e-3 : 0, aridity: land && Math.abs(y) < 0.3 ? 0.9 : 0.2, cold: Math.abs(y) > 0.75 ? 1 : 0,
  }
}
const library = KINDS.flatMap(kind => [
  { id: `${kind}-a`, kind, body: 'earth', footprintKm: 60, reliefM: 2000 },
  { id: `${kind}-b`, kind, body: 'mars', footprintKm: 80, reliefM: 3000 },
])
const world = { seed: 1234, body: 'earth', radiusKm: 6000, gravity: 9.81, airless: false }
const preset = { landforms: [{ kind: 'stratovolcano', count: 4 }, { kind: 'rift', count: 1 }, { kind: 'fjord', count: 2 }] }
const run = (o = {}) => placeStamps({ world, preset, grid, site, library, bakerVersion: 1, ...o })

describe('placing stamps', () => {
  it('is a pure function of the seed and the baker version', () => {
    expect(run()).toEqual(run())
    expect(run({ world: { ...world, seed: 99 } })).not.toEqual(run())
    expect(run({ bakerVersion: 2 })).not.toEqual(run())
  })
  it('places the preset’s signature landforms, where their rules want them', () => {
    const ps = run(), by = kind => ps.filter(p => p.kind === kind)
    expect(by('stratovolcano').length).toBe(4)
    for (const p of by('stratovolcano')) expect(site(p.texel).boundary).toBe('ocean-continent')
    expect(by('rift').length).toBe(1)
    expect(site(by('rift')[0].texel).boundary).toBe('divergent')
    for (const p of by('fjord')) { expect(site(p.texel).cold).toBe(1); expect(site(p.texel).coast).toBe(true) }
  })
  it('keeps placements apart', () => {
    const ps = run()
    for (let a = 0; a < ps.length; a++) for (let b = a + 1; b < ps.length; b++) {
      const c = ps[a].centre, d = ps[b].centre, cos = c[0] * d[0] + c[1] * d[1] + c[2] * d[2]
      const km = Math.acos(Math.min(1, cos)) * world.radiusKm
      expect(km).toBeGreaterThan(0.5 * Math.max(ps[a].sizeKm, ps[b].sizeKm))
    }
  })
  it('takes a stamp of the right kind, from the same body first, turned, stretched and warped', () => {
    for (const p of run()) {
      expect(p.id.startsWith(p.kind)).toBe(true)
      expect(p.id.endsWith('-a')).toBe(true)
      expect(Math.abs(p.angle[0] ** 2 + p.angle[1] ** 2 - 1)).toBeLessThan(1e-12)
      for (const s of p.stretch) { expect(s).toBeGreaterThanOrEqual(0.85); expect(s).toBeLessThanOrEqual(1.15) }
      expect(['bake', 'detail']).toContain(p.layer)
      expect(p.lift).toBe(!!RULES[p.kind].lift)
    }
  })
  it('makes a volcano taller on a world of weaker gravity', () => {
    const earth = run().find(p => p.kind === 'stratovolcano')
    const low = run({ world: { ...world, gravity: 3.71 } }).find(p => p.kind === 'stratovolcano')
    expect(low.reliefM / low.reliefScale).toBeGreaterThan(earth.reliefM / earth.reliefScale * 2)
  })
  it('puts small forms in the runtime layer and big ones in the bake', () => {
    const lib = [{ id: 'dunes-star-a', kind: 'dunes-star', body: 'earth', footprintKm: 12, reliefM: 300 }, ...library]
    const ps = run({ preset: { landforms: [{ kind: 'dunes-star', count: 1, stamp: 'dunes-star-a' }] }, library: lib })
    expect(ps[0].layer).toBe('detail'); expect(ps[0].level).toBe(null)
    expect(run()[0].layer).toBe('bake')
  })
  it('places only what the body allows: no fjord on an airless world', () => {
    const ps = run({ world: { ...world, airless: true, body: 'moon' }, preset: { landforms: [{ kind: 'fjord', count: 2 }, { kind: 'crater-central-peak', count: 3 }] } })
    expect(ps.filter(p => p.kind === 'fjord').length).toBe(0)
    expect(ps.filter(p => p.kind === 'crater-central-peak').length).toBe(3)
  })
  it('has a rule for every kind of stamp', () => {
    for (const k of KINDS) expect(RULES[k]).toBeTruthy()
  })
  it('decides nothing with Math’s chance or transcendentals', () => {
    for (const f of ['place.js', 'blend.js', 'hash.js']) {
      const src = readFileSync(new URL(`./${f}`, import.meta.url), 'utf8')
      expect(src).not.toMatch(/Math\.(random|sin|cos|tan|exp|log|pow|atan|acos|asin)\b/)
    }
  })
  it('enters each form at the first level of the chain that holds it, ranges at the first', () => {
    for (const p of run({ preset: { landforms: [{ kind: 'caldera', count: 2 }, { kind: 'alpine-range', count: 1 }] } })) {
      if (p.lift) { expect(p.level).toBe(128); continue }
      expect(p.sizeKm).toBeGreaterThanOrEqual(BAKE_TEXELS * texelKmAt(p.level, world.radiusKm))
      if (p.level > 128) expect(p.sizeKm).toBeLessThan(BAKE_TEXELS * texelKmAt(p.level / 2, world.radiusKm))
    }
  })
  it('reads the bake lane’s preset shape: a stamp by name, count and size ranges, where', () => {
    const ps = run({ preset: { landforms: [
      { stamp: 'caldera', where: 'arc', count: [1, 3], size: [15, 40] },
      { stamp: 'canyon-b', count: 1 },
      { stamp: 'mesa', where: { lat: [-20, 20] }, count: 2 },
    ] } })
    const cal = ps.filter(p => p.kind === 'caldera')
    expect(cal.length).toBeGreaterThanOrEqual(1); expect(cal.length).toBeLessThanOrEqual(3)
    for (const p of cal) { expect(p.sizeKm).toBeGreaterThanOrEqual(15); expect(p.sizeKm).toBeLessThanOrEqual(40); expect(site(p.texel).boundary).toBe('ocean-continent') }
    expect(ps.find(p => p.kind === 'canyon').id).toBe('canyon-b')
    for (const p of ps.filter(q => q.kind === 'mesa')) expect(Math.abs(p.centre[1])).toBeLessThanOrEqual(sinDeg(20) + 1e-12)
    expect(() => run({ preset: { landforms: [{ stamp: 'nowhere' }] } })).toThrow(/library/)
  })
  it('places a stamp by hand, its axis on the heading asked', () => {
    const lib = [{ id: 'grand-canyon', kind: 'canyon', body: 'earth', footprintKm: 300, reliefM: 1800, axis: [1, 0] }]
    const [p] = run({ library: lib, preset: { landforms: [{ stamp: 'grand-canyon', at: [12.5, -40.2], size: [300, 300], heading: 90 }] } })
    expect(p.centre[1]).toBeCloseTo(Math.sin(12.5 * Math.PI / 180), 12)
    expect(p.sizeKm).toBe(300)
    // the stamp's axis, through the turn and the frame, points east
    const [e1, e2] = frameOf(p.centre), ax = p.mirror ? -1 : 1
    const tx = ax * p.angle[0], ty = ax * p.angle[1]
    const dir = [0, 1, 2].map(i => e1[i] * tx + e2[i] * ty)
    const east = [p.centre[2], 0, -p.centre[0]], el = Math.hypot(...east)
    expect(dir.reduce((s, d, i) => s + d * east[i] / el, 0)).toBeGreaterThan(0.999)
  })
  it('turns a fjord or a range along the coast or belt it stands on', () => {
    const along = [0, 0, 1]
    const ps = run({ site: k => ({ ...site(k), along }), preset: { landforms: [{ kind: 'stratovolcano', count: 1 }, { kind: 'volcanic-chain', count: 2 }] } })
    for (const p of ps.filter(q => q.kind === 'volcanic-chain')) {
      const [e1, e2] = frameOf(p.centre), ax = p.mirror ? -1 : 1
      const dir = [0, 1, 2].map(i => e1[i] * ax * p.angle[0] + e2[i] * ax * p.angle[1])
      const t = along.map((a, i) => a - (along[0] * p.centre[0] + along[1] * p.centre[1] + along[2] * p.centre[2]) * p.centre[i]), tl = Math.hypot(...t)
      expect(dir.reduce((s, d, i) => s + d * t[i] / tl, 0)).toBeGreaterThan(0.999)
    }
  })
  it('has a sine of its own that matches Math’s to 1e-12', () => {
    for (let d = -720; d <= 720; d += 7.3) { expect(sinDeg(d)).toBeCloseTo(Math.sin(d * Math.PI / 180), 12); expect(cosDeg(d)).toBeCloseTo(Math.cos(d * Math.PI / 180), 12) }
  })
})
