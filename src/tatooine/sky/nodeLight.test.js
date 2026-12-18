import { existsSync, readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createTatooineLight } from './nodeLight.js'
import { decodeDome, repackDome } from './dome.js'

// the port's export on this PC (absent elsewhere: the tests that need it are skipped)
const WEB = 'C:/Users/tilak/tatooine-master/web'
const MORNING = `${WEB}/sky/v003/morning/dome.f16`
const exported = existsSync(MORNING)

const half = THREE.DataUtils.fromHalfFloat
const zenith = (rgba, w, h) => {
  // the top row's mean: three's equirect has the nadir in row 0, the zenith in the last
  const sum = [0, 0, 0]
  for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) sum[c] += rgba(((h - 1) * w + i) * 4 + c)
  return sum.map((s) => s / w)
}

afterEach(() => vi.unstubAllGlobals())

describe.skipIf(!exported)("the morning sky is v003's", () => {
  it("v003's morning dome is blue at the zenith", () => {
    const dome = decodeDome(new Uint16Array(readFileSync(MORNING).buffer.slice(0)))
    const out = repackDome(dome, 512, 256, 128, 64)
    const [r, , b] = zenith((k) => out[k], 128, 64)
    expect(b).toBeGreaterThan(1.5 * r)
  })

  it('a held morning (a pin or a shot) paints its dome once it comes, blue at the zenith', async () => {
    const served = []
    vi.stubGlobal('fetch', async (url) => {
      const file = `${WEB}/${String(url).replace(/^https?:\/\/[^/]+\//, '')}`
      served.push(file)
      if (!existsSync(file)) return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) }
      const bytes = readFileSync(file)
      return { ok: true, status: 200, json: async () => JSON.parse(bytes.toString('utf8')), arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) }
    })
    const scene = new THREE.Scene()
    const light = createTatooineLight({ scene, pinName: 'low' })
    await vi.waitFor(() => expect(light.dome).toBe('v003'), { timeout: 5000 })
    const env = scene.environment.image
    const [r, , b] = zenith((k) => half(env.data[k]), env.width, env.height)
    expect(b).toBeGreaterThan(1.5 * r)
    light.dispose()
  })
})
