#!/usr/bin/env node
// Bake one Astra world's geology (src/astra/bake/) and draw it whole, from
// orbit, beside the ground it has today, as one picture: the whole sphere in
// an equirectangular map, tinted by height and lit from the north-west.
//
//   node scripts/bake-world.mjs --at u1:mw:0:2 [--n 256] [--steps 300] [--out <dir>]
//   node scripts/bake-world.mjs --at u1:mw:3360:6 --r 5232 --preset tatooine --n 1024   (a named world: its base, its radius, its preset)
//
// Writes <out>/<address>-bake-<n>.png (today's ground above, baked below)
// and <out>/<address>-bake-<n>.f32 (the baked heights, metres, face by
// face). The out folder defaults to lab/bake/. With --write, also the world's
// levels as the site would fetch them: <out>/<address>/<N>.astb.gz for N, N/2
// and N/4 (height; drained area, log2 of texels drained over 24; lake depth
// over 200 m; crust), with their sizes.
import { mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import sharp from 'sharp'
import { worldOf } from '../src/lib/space/world.js'
import { terrainHeight } from '../src/astra/terrain.js'
import { bakeWorld } from '../src/astra/bake/world.js'
import { locate } from '../src/astra/bake/grid.js'
import { encodeBake, halve } from '../src/astra/bake/baked.js'

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback }
const at = arg('at', 'u1:mw:0:2'), N = +arg('n', 256), steps = +arg('steps', 300), out = arg('out', 'lab/bake')
const found = worldOf(at)
if (!found) throw new Error('No world at ' + at)
const o = arg('r') ? { ...found, r: +arg('r') } : found
const preset = arg('preset') ? (await import(`../src/astra/presets/${arg('preset')}.js`)).default : null
const world = { seed: o.seed, radiusKm: o.r, kind: o.k, ocean: o.ocean ?? 0.7 }
const dryWorld = !!(preset && preset.sea && preset.sea.none)
console.log(`${o.name} (${o.id}): r ${o.r.toFixed(0)} km, kind ${o.k}, ocean ${(world.ocean * 100).toFixed(0)}%, ${N} a face`)

const t0 = performance.now()
const B = bakeWorld(world, { N, steps, preset })
console.log(`baked in ${((performance.now() - t0) / 1000).toFixed(1)} s`)

// The bake read at a direction: bilinear inside a face (the picture's own
// look; the shader's reader is a cubic across the faces' edges).
function baked(x, y, z) {
  const a = locate(x, y, z, N), per = N * N
  const u = Math.min(N - 1.001, Math.max(0, a.u - 0.5)), v = Math.min(N - 1.001, Math.max(0, a.v - 0.5))
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, b = a.face * per
  const h = (ii, jj) => B.h[b + jj * N + ii]
  return (h(i, j) * (1 - fu) + h(i + 1, j) * fu) * (1 - fv) + (h(i, j + 1) * (1 - fu) + h(i + 1, j + 1) * fu) * fv
}
const today = (x, y, z) => terrainHeight({ x, y, z }, o.k, o.seed, o.r, false) * o.r * 1000
// A dry world has no sea: its picture's water colour is never used, and its 'land' counts every texel above its lowest basins.

const W = 1600, H = 800
function draw(heightAt) {
  const hm = new Float64Array(W * H)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const lat = Math.PI * (0.5 - (j + 0.5) / H), lon = 2 * Math.PI * ((i + 0.5) / W) - Math.PI
    hm[j * W + i] = heightAt(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon))
  }
  const px = Buffer.alloc(W * H * 3), m = (o.r * 1000 * 2 * Math.PI) / W
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const h = hm[j * W + i]
    const e = hm[j * W + Math.min(W - 1, i + 1)] - hm[j * W + Math.max(0, i - 1)]
    const n = hm[Math.max(0, j - 1) * W + i] - hm[Math.min(H - 1, j + 1) * W + i]
    const scale = Math.cos(Math.PI * (0.5 - (j + 0.5) / H)) || 1e-3
    const sx = e / (2 * m * scale), sy = n / (2 * m)
    // Lit from the north-west, 40 degrees up; relief exaggerated 6x.
    const lit = Math.max(0, Math.min(1, 0.55 + 6 * (-0.64 * sx + 0.64 * sy) * 0.45))
    let c
    // A dry world: its basins sand and salt, its uplands rock, by height alone (the picture's own guess).
    if (dryWorld) c = h < -600 ? [226, 190, 132] : h < 0 ? [214, 196, 168] : h < 700 ? [196, 152, 104] : h < 1500 ? [170, 124, 86] : [138, 104, 82]
    else if (h <= 0) { const d = Math.min(1, -h / 6000); c = [20 + 40 * (1 - d), 50 + 70 * (1 - d), 95 + 90 * (1 - d)] }
    else if (h < 300) c = [86, 120, 62]
    else if (h < 1000) c = [120, 130, 74]
    else if (h < 2200) c = [140, 116, 82]
    else if (h < 3800) c = [120, 104, 92]
    else c = [236, 236, 240]
    const shade = h <= 0 && !dryWorld ? 0.85 + 0.15 * lit : 0.35 + 0.9 * lit
    for (let ch = 0; ch < 3; ch++) px[(j * W + i) * 3 + ch] = Math.max(0, Math.min(255, c[ch] * shade))
  }
  return px
}
const stats = f => {
  const land = []
  for (let k = 0; k < 20000; k++) {
    const y = 1 - 2 * (k + 0.5) / 20000, r = Math.sqrt(1 - y * y), a = k * 2.399963229728653
    const h = f(r * Math.cos(a), y, r * Math.sin(a))
    if (h > 0) land.push(h)
  }
  land.sort((a, b) => a - b)
  const q = p => (land[Math.floor(p * (land.length - 1))] ?? 0).toFixed(0)
  return `land ${(land.length / 200).toFixed(0)}%, median ${q(0.5)} m, 90% ${q(0.9)} m, 99% ${q(0.99)} m, top ${q(1)} m`
}
console.log('today:', stats(today))
console.log('baked:', stats(baked))
mkdirSync(out, { recursive: true })
const name = `${(preset ? preset.id : o.id).replace(/[^a-z0-9]+/gi, '-')}-bake-${N}`
const top = draw(today), bottom = draw(baked)
await sharp(Buffer.concat([top, bottom]), { raw: { width: W, height: 2 * H, channels: 3 } }).png().toFile(join(out, name + '.png'))
writeFileSync(join(out, name + '.f32'), Buffer.from(new Float32Array(B.h).buffer))
// A dry world's tablelands, a byte a texel (the region refine's caprock).
if (B.tectonics.plateau && B.tectonics.plateau.includes(1)) writeFileSync(join(out, name + '-plateau.u8'), Buffer.from(B.tectonics.plateau.buffer))
console.log('wrote', join(out, name + '.png'))

if (process.argv.includes('--write')) {
  const dir = join(out, o.id.replace(/[^a-z0-9]+/gi, '-'))
  mkdirSync(dir, { recursive: true })
  const { n, area } = B.grid
  let fields = {
    height: Float32Array.from(B.h),
    area: Float32Array.from({ length: n }, (_, k) => Math.min(1, Math.log2(B.A[k] / (area[k] * world.radiusKm * world.radiusKm * 1e6)) / 24)),
    lake: Float32Array.from(B.lake, d => Math.min(1, d / 200)),
    crust: Float32Array.from(B.tectonics.crust),
  }
  let size = N, cellArea = area
  for (let level = 0; level < 3; level++) {
    const bytes = encodeBake({ N: size, key: `${o.id}/${o.seed}/${o.r}/${o.k}`, fields })
    const gz = gzipSync(bytes, { level: 9 })
    writeFileSync(join(dir, size + '.astb.gz'), gz)
    console.log(`level ${size}: ${(bytes.length / 1048576).toFixed(2)} MB raw, ${(gz.length / 1048576).toFixed(2)} MB gzipped`)
    // The next level: heights, lakes and crust by area; a river keeps its
    // greatest drained area.
    const M = size >> 1, next = {}
    for (const [name, f] of Object.entries(fields)) {
      if (name === 'area') {
        const a = new Float32Array(6 * M * M)
        for (let fc = 0; fc < 6; fc++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
          let m = 0
          for (let d = 0; d < 4; d++) m = Math.max(m, f[fc * size * size + (2 * j + (d >> 1)) * size + 2 * i + (d & 1)])
          a[fc * M * M + j * M + i] = m
        }
        next[name] = a
      } else next[name] = halve(size, f, cellArea)
    }
    fields = next
    cellArea = halve(size, cellArea, null).map(a => a * 4)
    size = M
  }
}
