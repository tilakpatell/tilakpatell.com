// A CPU view of stamps set into a world's ground, for judging seams before
// the bake reads them: a patch of ground (hashed fBm on a tilt), the same
// patch with stamps blended in (src/astra/stamps/blend.js), and that again
// after a few steps of implicit stream power (Braun and Willett 2013, the
// bake's own law, here on a flat patch) so rivers cross the stamps' edges.
// Shaded relief, light from the north-west; written as one WebP.
//
//   node scripts/stamps/blend-view.mjs --in <build dir> --out <file.webp> [--M 512] [--span 400] [--steps 40]
//
// A proxy for the bake, not the bake: no plates, no isostasy, a flat patch.
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { join } from 'node:path'
import sharp from 'sharp'
import { decodeStamp } from '../../src/astra/stamps/format.js'
import { blendStamps } from '../../src/astra/stamps/blend.js'
import { flood } from '../../src/astra/stamps/clean.js'
import { unit } from '../../src/astra/stamps/hash.js'

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1] }
const input = arg('--in'), out = arg('--out'), M = +arg('--M', 512), span = +arg('--span', 400), steps = +arg('--steps', 40)
const R = 6.0e6
const manifest = JSON.parse(readFileSync(join(input, 'manifest.json'), 'utf8'))
const library = {}
for (const [id, m] of Object.entries(manifest.stamps)) library[id] = decodeStamp(gunzipSync(readFileSync(join(input, m.file))))

// The patch round +Z, M x M texels over `span` km.
const pos = new Float64Array(M * M * 3)
for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
  const x = ((i + 0.5) / M - 0.5) * span * 1000 / R, y = (0.5 - (j + 0.5) / M) * span * 1000 / R
  const l = Math.sqrt(x * x + y * y + 1), k = (j * M + i) * 3
  pos[k] = x / l; pos[k + 1] = y / l; pos[k + 2] = 1 / l
}
const fade = t => t * t * (3 - 2 * t)
function vnoise(x, y, o) {
  const i = Math.floor(x), j = Math.floor(y), fx = fade(x - i), fy = fade(y - j), at = (a, b) => unit(o, a, b)
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy
}
const h = new Float64Array(M * M)
for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
  let s = 0, a = 1400, f = 4 / M
  for (let o = 0; o < 8; o++) { s += a * (vnoise(i * f, j * f, o) - 0.5); a *= 0.55; f *= 2 }
  h[j * M + i] = 900 + s + 300 * (j / M)
}
const ground = Float64Array.from(h)

// Hand placements across the patch: [id, x km, y km, size km, heading of the stamp's axis as a cosine and sine].
const dir = (x, y, a, b) => { const l = Math.sqrt(a * a + b * b); const v = [x * 1000 / R, y * 1000 / R, 1], n = Math.hypot(...v); return { centre: v.map(c => c / n), angle: [a / l, b / l] } }
const want = [
  ['grand-canyon', -100, 100, 130, 1, 0.3, 'set', 0.4], ['crater-lake', 110, 120, 40, 1, 0, 'set', 0.2],
  ['fuji', 100, -10, 60, 1, 0, 'add', 0], ['sognefjord', -90, -110, 120, 0.2, 1, 'set', 0.3],
  ['tycho', 110, -130, 90, 1, 0, 'set', 0.3],
].filter(w => library[w[0]])
const placements = want.map(([id, x, y, size, a, b, mode, keep], s) => ({
  id, ...dir(x, y, a, b), sizeKm: size, reliefM: Math.min(library[id].reliefM, 2500),
  stretch: [1, 1], mirror: false, mode, keep, level: 512, warp: 1000 + s,
}))
blendStamps({ n: M * M, pos }, h, placements, library, { radiusM: R, level: 512 })
const stamped = Float64Array.from(h)

// Implicit stream power, the edge at base level: h_i = (h_i + F h_r) / (1 + F), F = K dt A^0.5 / dx.
const dx = span * 1000 / M, cellA = dx * dx
for (let s = 0; s < steps; s++) {
  const { A, rec, order } = flood(Float32Array.from(h), M)
  for (let t = 0; t < M * M; t++) {
    const k = order[t], r = rec[k]
    if (r < 0) continue
    const F = 2e-6 * 2e4 * Math.sqrt(A[k] * cellA) / dx
    if (h[k] > h[r]) h[k] = (h[k] + F * h[r]) / (1 + F)
  }
}

function shade(f) {
  const px = Buffer.alloc(M * M), L = [-0.5, 0.5, 0.7071]
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const at = (a, b) => f[Math.min(M - 1, Math.max(0, b)) * M + Math.min(M - 1, Math.max(0, a))] * 3
    const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * dx), gy = (at(i, j - 1) - at(i, j + 1)) / (2 * dx)
    const n = [-gx, -gy, 1], l = Math.hypot(...n)
    px[j * M + i] = Math.round(255 * Math.max(0, (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]) / l))
  }
  return sharp(px, { raw: { width: M, height: M, channels: 1 } }).png().toBuffer()
}
const tiles = await Promise.all([ground, stamped, h].map(shade))
await sharp({ create: { width: M * 3 + 16, height: M, channels: 3, background: '#000' } })
  .composite(tiles.map((input, t) => ({ input, left: t * (M + 8), top: 0 })))
  .webp({ quality: 88 }).toFile(out)
let moved = 0
for (let k = 0; k < M * M; k++) moved = Math.max(moved, Math.abs(stamped[k] - ground[k]))
console.log(`${placements.length} stamps over ${span} km at ${dx.toFixed(0)} m a texel; most a texel moved: ${moved.toFixed(0)} m; ${steps} erosion steps. ${out}`)
