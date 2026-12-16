import { describe, it, expect } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { writeExr } from './exr.mjs'
import { loadHoudini, stampN } from './houdini.mjs'

async function fixture({ northUp = true, sidecar = 'meta.json' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'houdini-')), dir = join(root, 'peak')
  mkdirSync(dir)
  const w = 64, height = new Float32Array(w * w), form = Buffer.alloc(w * w)
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { height[j * w + i] = 1000 - j * 10; form[j * w + i] = i < 32 ? 255 : 0 }
  writeFileSync(join(dir, 'height.exr'), writeExr(w, w, { height }, { zip: true }))
  writeFileSync(join(dir, 'form.png'), await sharp(form, { raw: { width: w, height: w, channels: 1 } }).png().toBuffer())
  writeFileSync(join(dir, sidecar), JSON.stringify({ id: 'peak', kind: 'stratovolcano', body: 'earth', footprintKm: 6.4, northUp, masks: { form: 'form.png', flow: 'missing.png' } }))
  return root
}

describe('the Houdini source', () => {
  it('reads the height in metres, north row first, and the form mask', async () => {
    const { meta, dem, masks } = await loadHoudini('peak', { root: await fixture() })
    expect(meta.kind).toBe('stratovolcano')
    expect([dem.w, dem.h, dem.cellM]).toEqual([64, 64, 100])
    expect(dem.data[0]).toBe(1000); expect(dem.data[63 * 64]).toBe(370)
    expect(masks.form[5]).toBe(1); expect(masks.form[60]).toBe(0)
    expect(masks.flow).toBeUndefined()
  })
  it('turns a south-up map north-up, and finds a sidecar by its id', async () => {
    const { dem } = await loadHoudini('peak', { root: await fixture({ northUp: false, sidecar: 'peak.json' }) })
    expect(dem.data[0]).toBe(370)
  })
  it('reads the sidecar as the ASK on #3001 gives it: metresPerPixel, the masks by their own names', async () => {
    const root = mkdtempSync(join(tmpdir(), 'houdini-')), dir = join(root, 'chaos')
    mkdirSync(dir)
    const w = 32, height = new Float32Array(w * w).fill(12), strata = Buffer.alloc(w * w, 128)
    writeFileSync(join(dir, 'chaos.exr'), writeExr(w, w, { R: height }))
    writeFileSync(join(dir, 'strata.png'), await sharp(strata, { raw: { width: w, height: w, channels: 1 } }).png().toBuffer())
    writeFileSync(join(dir, 'chaos.json'), JSON.stringify({ id: 'chaos', kind: 'rift', footprintKm: 30, metresPerPixel: 937.5, reliefM: 0, seed: 1, houdiniVersion: '21.0', licence: 'Houdini Apprentice, non-commercial', script: 'scripts/houdini/chaos.py' }))
    const { dem, masks } = await loadHoudini('chaos', { root })
    expect(dem.cellM).toBe(937.5); expect(dem.data[0]).toBe(12)
    expect(masks.strata[0]).toBeCloseTo(128 / 255, 6); expect(masks.form).toBeUndefined()
  })
  it('keeps a fine source fine', () => {
    expect([stampN(300), stampN(512), stampN(2048)]).toEqual([256, 512, 1024])
  })
})
