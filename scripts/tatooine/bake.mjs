#!/usr/bin/env node
// Bake Tatooine's land (src/tatooine/land/bake/): grow the three dune seas
// by wind, cut their slip faces, lay out the region and write what the world
// loads, the same for every player:
//
//   public/tatooine/land/height.bin   n×n heights, uint16 little-endian, h = lo + v/65535·(hi−lo)
//   public/tatooine/land/classes.bin  m×m texels, 8 bytes each: the share of each class, 0..255
//   public/tatooine/land/crests.bin  n×n texels, 2 bytes each: the brink's share, and the slip face's fall as a share of a turn
//   public/tatooine/land/light.bin   (from a patch with light maps) m×m texels: sky visibility, AO at 2 m and at 50 m, 0..255
//   public/tatooine/land/horizon.bin (from a patch with a horizon) m×m texels: eight horizon angles (horizon.js's bytes)
//   public/tatooine/land/instances.bin (from a patch with an instance list) Houdini's records, unchanged (instances.js)
//   public/tatooine/land/land.json    n, m, size, lo, hi, the classes' names, the seed, how it was grown
//
//   node scripts/tatooine/bake.mjs [--n 2049] [--m 1025] [--tile 256] [--sweeps 1500] [--preview <dir>] [--houdini <patch dir> [--stride 2]]
//
// --preview writes each dune tile's hillshade as a PNG, to judge the dunes by eye.
// --houdini takes the land from a Houdini patch (houdini.mjs; #3001, 7784230249): its
// height is the ground, on its own grid; the dunes grow on its sand; its masks give the classes.
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { REGIMES } from '../../src/tatooine/land/bake/dunes.js'
import { seaTile } from '../../src/tatooine/land/bake/seas.js'
import { crestMask } from '../../src/tatooine/land/bake/crests.js'
import { horizonByte } from '../../src/tatooine/land/horizon.js'
import { INSTANCE_FLOATS, readInstances } from '../../src/tatooine/land/instances.js'
import { despike, tent } from '../../src/tatooine/land/bake/despike.js'
import { CLASSES, landAt } from '../../src/tatooine/land/bake/regions.js'
import { patchLandAt, tileTop } from '../../src/tatooine/land/bake/patchLand.js'
import { loadPatch } from './houdini.mjs'
import { REGION, TATOOINE_SEED } from '../../src/tatooine/land/ground.js'

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? Number(process.argv[i + 1]) : fallback
}
const N = arg('n', 2049), M = arg('m', 1025), TILE = arg('tile', 256), SWEEPS = arg('sweeps', 1500)
const option = (name) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : null)
const PREVIEW = option('preview')
const PATCH = option('houdini') ? loadPatch(option('houdini')) : null
// a patch read every STRIDE-th sample (--stride), low-passed first
const STRIDE = PATCH ? arg('stride', 1) : 1
// the sea is grown on cells of CELL metres and cut on cells UP times finer
const CELL = 24, UP = 2
const SEAS = {
  barchan: { regime: REGIMES.barchan, supply: 0.8 },
  linear: { regime: REGIMES.linear, supply: 2.5 },
}

// a greyscale PNG, for the previews
function png(path, n, px) {
  const table = Array.from({ length: 256 }, (_, k) => {
    let c = k
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (b) => {
    let r = 0xffffffff
    for (const v of b) r = table[(r ^ v) & 255] ^ (r >>> 8)
    return (r ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4), sum = Buffer.alloc(4), body = Buffer.concat([Buffer.from(type), data])
    len.writeUInt32BE(data.length)
    sum.writeUInt32BE(crc(body))
    return Buffer.concat([len, body, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(n, 0)
  head.writeUInt32BE(n, 4)
  head[8] = 8
  const rows = Buffer.alloc(n * (n + 1))
  for (let y = 0; y < n; y++) px.subarray(y * n, y * n + n).forEach((v, x) => (rows[y * (n + 1) + 1 + x] = v))
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]))
}

// a tile's hillshade, lit low from the west-north-west
function hillshade({ n, cell, h }) {
  const L = [-0.8, 0.45, -0.3], l = Math.hypot(...L), px = new Uint8Array(n * n)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const gx = (h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)]) / (2 * cell)
      const gz = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) / (2 * cell)
      const d = Math.max(0, (-gx * L[0] + L[1] - gz * L[2]) / (Math.hypot(gx, 1, gz) * l))
      px[y * n + x] = Math.round(255 * (0.15 + 0.85 * d))
    }
  }
  return px
}

const out = join(dirname(fileURLToPath(import.meta.url)), '../../public/tatooine/land')
mkdirSync(out, { recursive: true })

const tiles = {}
for (const [name, { regime, supply }] of Object.entries(SEAS)) {
  const t0 = Date.now()
  tiles[name] = seaTile(regime, { n: TILE, cell: CELL, up: UP, sweeps: SWEEPS, supply, seed: TATOOINE_SEED + name.length * 101 })
  let top = 0
  for (const v of tiles[name].h) top = Math.max(top, v)
  if (PREVIEW) png(join(PREVIEW, `${name}.png`), tiles[name].n, hillshade(tiles[name]))
  console.log(`${name}: ${TILE}² cells of ${CELL} m, ${SWEEPS} sweeps, cut at ${CELL / UP} m, tallest ${top.toFixed(1)} m, ${((Date.now() - t0) / 1000).toFixed(1)} s`)
}

if (PATCH) {
  // needles out of the patch's height (bake/despike.js): no rock stands narrower than three samples
  const { height, cut, most } = despike(PATCH.height, PATCH.n, 2 * PATCH.metres)
  if (cut) console.log(`needles: ${cut} samples cut to the ground round them, the tallest by ${most.toFixed(1)} m`)
  // read every STRIDE-th sample: low-passed first, as a coarser read must be
  PATCH.height = STRIDE > 1 ? tent(height, PATCH.n, STRIDE - 1) : height
  tiles.barchanTop = tileTop(tiles.barchan)
  tiles.linearTop = tileTop(tiles.linear)
}
// the land's grid: the patch's own, every STRIDE-th sample of it, or the region's at --n
if (PATCH && ((PATCH.n - 1) % (2 * STRIDE) || STRIDE < 1)) throw new Error(`--stride ${STRIDE} does not divide the patch's ${PATCH.n - 1} cells evenly in two`)
const GRID = PATCH ? (PATCH.n - 1) / STRIDE + 1 : N
const SIZE = PATCH ? (PATCH.n - 1) * PATCH.metres : REGION
const CLASS_GRID = PATCH ? (PATCH.n - 1) / (2 * STRIDE) + 1 : M
// the patch's sample under a class texel (i east, j south from the north-west corner)
const patchK = (i, j) => (PATCH.n - 1 - 2 * STRIDE * j) * PATCH.n + 2 * STRIDE * i
// the land at a sample of the height grid, or of the class grid (i east, j south from the north-west corner)
const sampleLand = (i, j, classGrid, o) => {
  const step = (classGrid ? 2 : 1) * STRIDE
  if (PATCH) return patchLandAt(PATCH, tiles, i * step, PATCH.n - 1 - j * step, o)
  const cell = SIZE / ((classGrid ? CLASS_GRID : GRID) - 1)
  return landAt(-SIZE / 2 + i * cell, -SIZE / 2 + j * cell, TATOOINE_SEED, tiles, o)
}
const heights = new Float32Array(GRID * GRID)
const o = { h: 0, w: new Float32Array(CLASSES.length) }
let lo = Infinity, hi = -Infinity
for (let j = 0; j < GRID; j++) {
  for (let i = 0; i < GRID; i++) {
    sampleLand(i, j, false, o)
    heights[j * GRID + i] = o.h
    lo = Math.min(lo, o.h)
    hi = Math.max(hi, o.h)
  }
}
lo = Math.floor(lo - 1)
hi = Math.ceil(hi + 1)
const h16 = new Uint16Array(GRID * GRID)
for (let k = 0; k < GRID * GRID; k++) h16[k] = Math.round(((heights[k] - lo) / (hi - lo)) * 65535)
writeFileSync(join(out, 'height.bin'), Buffer.from(h16.buffer))

writeFileSync(join(out, 'crests.bin'), Buffer.from(crestMask(heights, GRID, SIZE / (GRID - 1)).buffer))

const classes = new Uint8Array(CLASS_GRID * CLASS_GRID * 8)
for (let j = 0; j < CLASS_GRID; j++) {
  for (let i = 0; i < CLASS_GRID; i++) {
    sampleLand(i, j, true, o)
    for (let c = 0; c < 8; c++) classes[(j * CLASS_GRID + i) * 8 + c] = Math.round(255 * (o.w[c] ?? 0))
  }
}
writeFileSync(join(out, 'classes.bin'), Buffer.from(classes.buffer))

// Houdini's light maps, on the class grid, when the patch has them
const lightMaps = PATCH && ['skyVisibility', 'ao2', 'ao50'].some((k) => PATCH.masks[k])
if (lightMaps) {
  const light = new Uint8Array(CLASS_GRID * CLASS_GRID * 4)
  for (let j = 0; j < CLASS_GRID; j++) {
    for (let i = 0; i < CLASS_GRID; i++) {
      const k = patchK(i, j)
      const at = ((j * CLASS_GRID + i) * 4)
      light[at] = Math.round(255 * (PATCH.masks.skyVisibility?.[k] ?? 1))
      light[at + 1] = Math.round(255 * (PATCH.masks.ao2?.[k] ?? 1))
      light[at + 2] = Math.round(255 * (PATCH.masks.ao50?.[k] ?? 1))
      light[at + 3] = 255
    }
  }
  writeFileSync(join(out, 'light.bin'), Buffer.from(light.buffer))
}
const horizonMap = PATCH?.masks.horizon
if (horizonMap) {
  const hz = new Uint8Array(CLASS_GRID * CLASS_GRID * 8)
  for (let j = 0; j < CLASS_GRID; j++) {
    for (let i = 0; i < CLASS_GRID; i++) {
      const k = patchK(i, j)
      for (let d = 0; d < 8; d++) hz[(j * CLASS_GRID + i) * 8 + d] = horizonByte(horizonMap[d][k])
    }
  }
  writeFileSync(join(out, 'horizon.bin'), Buffer.from(hz.buffer))
}

// what Houdini placed on its land, copied through (src/tatooine/land/instances.js); the scene reads it in
let instanceMeta = null
if (PATCH?.instances) {
  const { models, data } = PATCH.instances
  const { placements, dropped } = readInstances(data, models)
  const half = SIZE / 2
  const outside = placements.filter((p) => Math.abs(p.x) > half || Math.abs(p.z) > half).length
  writeFileSync(join(out, 'instances.bin'), Buffer.from(data.buffer, data.byteOffset, data.byteLength))
  instanceMeta = { models, count: data.length / INSTANCE_FLOATS }
  console.log(`instances: ${placements.length} placed${dropped ? `, ${dropped} left out (an unnamed model or a bad number)` : ''}${outside ? `, ${outside} off the land` : ''}`)
}

const meta = {
  version: 1,
  seed: TATOOINE_SEED,
  size: SIZE,
  n: GRID,
  m: CLASS_GRID,
  light: Boolean(lightMaps),
  horizon: Boolean(horizonMap),
  ...(instanceMeta ? { instances: instanceMeta } : {}),
  // where Houdini seated the homestead and the town, in the land's frame (its z runs north; the land's south)
  ...(PATCH?.meta.sites
    ? {
        sites: Object.fromEntries(
          [
            ['homestead', PATCH.meta.sites.homesteadPit],
            ['town', PATCH.meta.sites.mosEisleyPad],
          ]
            .filter(([, s]) => Number.isFinite(s?.x) && Number.isFinite(s?.z))
            .map(([k, s]) => [k, { x: s.x, z: -s.z }]),
        ),
      }
    : {}),
  ...(PATCH ? { houdini: { id: PATCH.meta.id, metresPerPixel: PATCH.metres, n: PATCH.n, stride: STRIDE, houdini: PATCH.meta.houdini ?? null, network: PATCH.meta.network ?? null } } : {}),
  lo,
  hi,
  classes: CLASSES,
  dunes: { tile: TILE, cell: CELL, up: UP, sweeps: SWEEPS, seas: Object.fromEntries(Object.entries(SEAS).map(([k, v]) => [k, { supply: v.supply, regime: v.regime }])) },
}
writeFileSync(join(out, 'land.json'), JSON.stringify(meta, null, 1) + '\n')
console.log(`land${PATCH ? ` from Houdini's ${PATCH.meta.id}` : ''}: ${GRID}² heights over ${SIZE} m (${lo} to ${hi} m), ${CLASS_GRID}² class texels, written to public/tatooine/land/`)
