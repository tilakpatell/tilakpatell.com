// Tatooine's ground: the baked height field (scripts/tatooine/bake.mjs; the
// slice-1 test land when no bake is given) plus the detail the vertices
// carry, the same sum the shader draws. tatooineGround(x, z) is what
// everything that stands on the ground asks: the other lanes' assets, dust
// devils and life (#3001, the land's design). Pure, but for loadGround's fetch.

import { createField, sampleField } from './field.js'
import { fbm } from './noise.js'
import { testHeight } from './testLand.js'

export const TATOOINE_SEED = 1977
export const REGION = 24576 // metres across the land's field

// The detail in the vertices: from 24 m down to 0.75 m. Finer detail is
// in the fragment's normal alone (DETAIL_FINE).
export const DETAIL = Object.freeze({ top: 24, amp: 0.22, octaves: 6, gain: 0.5 })
export const DETAIL_FINE = Object.freeze({ top: 0.75, amp: 0.012, octaves: 5, gain: 0.55 })

/**
 * The ground: from baked `heights` (n×n metres) and `classes` ({ m, names,
 * data: m×m texels of 8 shares 0..255 }), or, given neither, slice 1's test land.
 */
export function createGround({ seed = TATOOINE_SEED, n = 2049, size = REGION, heights = null, classes = null } = {}) {
  const field = createField(n, size, heights ?? new Float32Array(n * n))
  const half = size / 2
  if (!heights) {
    for (let j = 0; j < n; j++) {
      const z = -half + j * field.cell
      for (let i = 0; i < n; i++) field.data[j * n + i] = testHeight(-half + i * field.cell, z, seed)
    }
  }
  const f = [0, 0, 0], d = [0, 0, 0]
  /** out = [height, nx, ny, nz]: the ground's height in metres and its unit normal. */
  const sample = (x, z, out = [0, 0, 0, 0], footprint = 0) => {
    sampleField(field, x, z, f)
    fbm(x, z, seed, DETAIL.top, DETAIL.amp, DETAIL.octaves, DETAIL.gain, footprint, d)
    const gx = f[1] + d[1], gz = f[2] + d[2], k = 1 / Math.hypot(gx, 1, gz)
    out[0] = f[0] + d[0]
    out[1] = -gx * k
    out[2] = k
    out[3] = -gz * k
    return out
  }
  /** The share of ground class `name` at (x, z), 0..1, from the nearest texel; 0 with no classes. */
  const share = (name, x, z) => {
    if (!classes) return 0
    const c = classes.names.indexOf(name)
    if (c < 0) return 0
    const m = classes.m, i = Math.round(((x + half) / size) * (m - 1)), j = Math.round(((z + half) / size) * (m - 1))
    if (i < 0 || j < 0 || i >= m || j >= m) return 0
    return classes.data[(j * m + i) * 8 + c] / 255
  }
  return { seed, field, classes, sample, share }
}

/** The baked land's files, decoded: heights in metres and the class texels. Pure. */
export function decodeLand(meta, heightBytes, classBytes) {
  const h16 = new Uint16Array(heightBytes.buffer ?? heightBytes, heightBytes.byteOffset ?? 0, meta.n * meta.n)
  const heights = new Float32Array(meta.n * meta.n)
  for (let k = 0; k < heights.length; k++) heights[k] = meta.lo + (h16[k] / 65535) * (meta.hi - meta.lo)
  const data = new Uint8Array(classBytes.buffer ?? classBytes, classBytes.byteOffset ?? 0, meta.m * meta.m * 8)
  return { heights, classes: { m: meta.m, names: meta.classes, data } }
}

/** Fetch the baked land and make it the world's ground. */
export async function loadGround(base = '/tatooine/land/') {
  const get = async (name) => {
    const r = await fetch(base + name)
    if (!r.ok) throw new Error(`Tatooine's land: ${name} ${r.status}`)
    return r
  }
  const meta = await (await get('land.json')).json()
  const [h, c] = await Promise.all([get('height.bin').then((r) => r.arrayBuffer()), get('classes.bin').then((r) => r.arrayBuffer())])
  const { heights, classes } = decodeLand(meta, new Uint8Array(h), new Uint8Array(c))
  world = createGround({ seed: meta.seed, n: meta.n, size: meta.size, heights, classes })
  // Houdini's light maps, when the bake has them (#3001, 7785197438): sky visibility and occlusion, and the horizon
  const optional = async (flag, name, per) =>
    flag ? get(name).then(async (r) => ({ m: meta.m, per, data: new Uint8Array(await r.arrayBuffer()) })).catch(() => null) : null
  world.light = await optional(meta.light, 'light.bin', 4)
  world.horizon = await optional(meta.horizon, 'horizon.bin', 8)
  // where Houdini seated the homestead and the town (props.js's GROUPS), when it made the land
  world.sites = meta.sites ?? {}
  // what Houdini placed on it (instances.js), when the bake has it; it stands in for props.js's scatter
  world.instances = meta.instances
    ? await get('instances.bin')
        .then(async (r) => ({ models: meta.instances.models, data: new Float32Array(await r.arrayBuffer()) }))
        .catch(() => null)
    : null
  // the brinks sand streams off in a wind, for the light lane's storms (bake/crests.js); optional
  world.crests = await get('crests.bin')
    .then(async (r) => ({ n: meta.n, data: new Uint8Array(await r.arrayBuffer()) }))
    .catch(() => null)
  return world
}

let world = null
/** The world's one ground, made once and shared by the drawing and everything that stands on it. */
export function groundWorld() {
  world ??= createGround()
  return world
}

/** The world's ground at (x, z): out = [height, nx, ny, nz]. The same for every player. */
export function tatooineGround(x, z, out = [0, 0, 0, 0]) {
  return groundWorld().sample(x, z, out)
}

const one = [0, 0, 0, 0]
/** The ground's height alone, metres at (x, z): what the light lane's devils and life stand on (`light.setGround`). */
export const tatooineHeight = (x, z) => tatooineGround(x, z, one)[0]

// The steepest ground each kind will stand on, degrees. Off the pan's damp
// margin and out of the town too, but for the birds.
export const STEEPEST = Object.freeze({ bantha: 18, dewback: 24, 'womp-rat': 30, 'carrion-bird': 90 })

/** Whether a kind may stand at (x, z): the light lane's herds ask it (`allowed`). */
export function groundAllows(kind, x, z) {
  const g = groundWorld()
  if (kind !== 'carrion-bird' && (g.share('damp', x, z) > 0.5 || g.share('town', x, z) > 0.5)) return false
  const ny = g.sample(x, z, one)[2]
  return Math.acos(Math.min(1, ny)) * (180 / Math.PI) <= (STEEPEST[kind] ?? 20)
}
