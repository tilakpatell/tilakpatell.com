import { expect, it } from 'vitest'
import { createManifest, validateManifest, WORLD_IDS } from './manifest.mjs'

it.each(WORLD_IDS)('round trips a versioned %s asset plan', (world) => {
  const generated = createManifest(world, { version: 'v015' })
  const manifest = JSON.parse(JSON.stringify(generated))
  expect(validateManifest(manifest)).toBe(manifest)
  expect(manifest.schema).toBe('world.factory.v1')
  expect(manifest.id).toBe(world)
  expect(manifest.planetTiles.tileUrlTemplate).toContain('/worlds/' + world + '/v015/')
  expect(manifest.parity).toMatchObject({ ssim: null, gpuMs1440p: null, peakVramMB: null })
})

it('retains the authored terrain and seven lazy interior entries', () => {
  const manifest = createManifest()
  expect(manifest.body).toMatchObject({ radiusM: 5232500, gravityG: 1, dayHours: 23, axialTiltDeg: 12, seaLevelM: null })
  expect(manifest.planetTiles).toMatchObject({
    schema: 'v003.t3tile', levels: [0, 7], heroLevels: [8, 10],
    heightEncoding: { minM: -1000, stepM: 0.1 },
    areaTable: { 1: 'erg', 7: 'canyons' }, physicsTable: { 1: 'sand', 7: 'rock' },
  })
  expect(manifest.surfaces.sets).toHaveLength(6)
  expect(manifest.interiors.map(({ id }) => id)).toEqual(['lars', 'palace', 'barge', 'cantina', 'bay94', 'sandcrawler', 'kenobi'])
  expect(manifest.interiors[0]).toMatchObject({ worldAnchor: { x: 3000, z: -3600 }, footprintXZ: [[-80, -80], [80, 80]] })
  expect(manifest.interiors[0].collisionBinUrl).toMatch(/\/lars\.colbin\.gz$/)
  expect(manifest.atmosphere.suns.map((sun) => sun.relativeFlux)).toEqual([0.56, 0.44])
})

it('uses named sea, lava and cloud reference datums', () => {
  expect(createManifest('naboo').body).toMatchObject({ datum: 'sea', seaLevelM: 0 })
  expect(createManifest('kamino').body).toMatchObject({ datum: 'sea', seaLevelM: 0 })
  expect(createManifest('mustafar').body).toMatchObject({ datum: 'lava', seaLevelM: 0 })
  expect(createManifest('bespin').body).toMatchObject({ datum: 'cloud-deck', seaLevelM: 0 })
})

it.each([
  ['negative radius', (manifest) => { manifest.body.radiusM = -1 }, /body.radiusM/],
  ['overlapping tile levels', (manifest) => { manifest.planetTiles.heroLevels[0] = 7 }, /planetTiles.heroLevels/],
  ['missing tile address', (manifest) => { manifest.planetTiles.tileUrlTemplate = 'https://example.com/fixed' }, /tileUrlTemplate/],
  ['duplicate areas', (manifest) => { manifest.planetTiles.areaTable[1] = 'canyons' }, /areaTable/],
  ['reversed fade', (manifest) => { manifest.surfaces.microFadeM.reverse() }, /microFadeM/],
  ['invalid forward scattering', (manifest) => { manifest.atmosphere.mieG = 1.2 }, /mieG/],
  ['negative sun flux', (manifest) => { manifest.atmosphere.suns[1].relativeFlux = -0.1 }, /relativeFlux/],
  ['duplicate room', (manifest) => { manifest.interiors.push(manifest.interiors[0]) }, /unique/],
  ['zero-width footprint', (manifest) => { manifest.interiors[0].footprintXZ[1][0] = -80 }, /footprintXZ/],
  ['local clip URI', (manifest) => { manifest.cast.sharedClipsUrl = 'file:///clips.glb' }, /sharedClipsUrl/],
  ['bad reference hash', (manifest) => { manifest.parity.karmaSha256 = 'f00d' }, /karmaSha256/],
  ['SSIM above one', (manifest) => { manifest.parity.ssim = 1.001 }, /parity.ssim/],
])('rejects %s', (_name, alter, expected) => {
  const manifest = createManifest()
  alter(manifest)
  expect(() => validateManifest(manifest)).toThrow(expected)
})

it('rejects unknown worlds and unsafe publication paths', () => {
  expect(() => createManifest('__proto__')).toThrow(/Unknown world/)
  expect(() => createManifest('hoth', { version: '../../another' })).toThrow(/Invalid world version/)
})
