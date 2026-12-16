#!/usr/bin/env node
// Bake Tatooine's land (src/tatooine/land/bake/): grow the three dune seas
// by wind, cut their slip faces, lay out the region and write what the world
// loads, the same for every player:
//
//   public/tatooine/land/height.bin   n×n heights, uint16 little-endian, h = lo + v/65535·(hi−lo)
//   public/tatooine/land/classes.bin  m×m texels, 8 bytes each: the share of each class, 0..255
//   public/tatooine/land/land.json    n, m, size, lo, hi, the classes' names, the seed, how it was grown
//
//   node scripts/tatooine/bake.mjs [--n 2049] [--m 1025] [--tile 512] [--sweeps 400]
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createSea, DIRS, grow, REGIMES } from '../../src/tatooine/land/bake/dunes.js'
import { blur, REPOSE_DEG, slipFaces } from '../../src/tatooine/land/bake/sculpt.js'
import { CLASSES, landAt } from '../../src/tatooine/land/bake/regions.js'
import { REGION, TATOOINE_SEED } from '../../src/tatooine/land/ground.js'

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? Number(process.argv[i + 1]) : fallback
}
const N = arg('n', 2049), M = arg('m', 1025), TILE = arg('tile', 512), SWEEPS = arg('sweeps', 400)
const CELL = 12 // metres a dune cell
// a slab's height: two slabs a cell is the angle of repose
const SLAB = (CELL * Math.tan((REPOSE_DEG * Math.PI) / 180)) / 2
const SEAS = {
  barchan: { regime: REGIMES.barchan, supply: 1.4 },
  linear: { regime: REGIMES.linear, supply: 3 },
  star: { regime: REGIMES.star, supply: 4.5 },
}

const out = join(dirname(fileURLToPath(import.meta.url)), '../../public/tatooine/land')
mkdirSync(out, { recursive: true })

const tiles = {}
for (const [name, { regime, supply }] of Object.entries(SEAS)) {
  const t0 = Date.now()
  const sea = grow(createSea(TILE, supply, TATOOINE_SEED + name.length * 101), regime, SWEEPS)
  const metres = Float32Array.from(sea.h, (v) => v * SLAB)
  const smooth = blur(metres, TILE, 1)
  const winds = regime.filter(([, w]) => w >= 0.2).map(([d]) => DIRS[d])
  tiles[name] = { n: TILE, cell: CELL, h: slipFaces(smooth, TILE, CELL, winds) }
  let top = 0
  for (const v of tiles[name].h) top = Math.max(top, v)
  console.log(`${name}: ${TILE}² cells of ${CELL} m, ${SWEEPS} sweeps, tallest ${top.toFixed(1)} m, ${((Date.now() - t0) / 1000).toFixed(1)} s`)
}

const half = REGION / 2
const heights = new Float32Array(N * N)
const o = { h: 0, w: new Float32Array(CLASSES.length) }
let lo = Infinity, hi = -Infinity
for (let j = 0; j < N; j++) {
  const z = -half + (j * REGION) / (N - 1)
  for (let i = 0; i < N; i++) {
    landAt(-half + (i * REGION) / (N - 1), z, TATOOINE_SEED, tiles, o)
    heights[j * N + i] = o.h
    lo = Math.min(lo, o.h)
    hi = Math.max(hi, o.h)
  }
}
lo = Math.floor(lo - 1)
hi = Math.ceil(hi + 1)
const h16 = new Uint16Array(N * N)
for (let k = 0; k < N * N; k++) h16[k] = Math.round(((heights[k] - lo) / (hi - lo)) * 65535)
writeFileSync(join(out, 'height.bin'), Buffer.from(h16.buffer))

const classes = new Uint8Array(M * M * 8)
for (let j = 0; j < M; j++) {
  const z = -half + (j * REGION) / (M - 1)
  for (let i = 0; i < M; i++) {
    landAt(-half + (i * REGION) / (M - 1), z, TATOOINE_SEED, tiles, o)
    for (let c = 0; c < 8; c++) classes[(j * M + i) * 8 + c] = Math.round(255 * (o.w[c] ?? 0))
  }
}
writeFileSync(join(out, 'classes.bin'), Buffer.from(classes.buffer))

const meta = {
  version: 1,
  seed: TATOOINE_SEED,
  size: REGION,
  n: N,
  m: M,
  lo,
  hi,
  classes: CLASSES,
  dunes: { tile: TILE, cell: CELL, slab: SLAB, sweeps: SWEEPS, seas: Object.fromEntries(Object.entries(SEAS).map(([k, v]) => [k, { supply: v.supply, regime: v.regime }])) },
}
writeFileSync(join(out, 'land.json'), JSON.stringify(meta, null, 1) + '\n')
console.log(`land: ${N}² heights over ${REGION} m (${lo} to ${hi} m), ${M}² class texels, written to public/tatooine/land/`)
