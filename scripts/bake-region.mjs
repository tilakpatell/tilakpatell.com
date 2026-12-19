#!/usr/bin/env node
// Refine two nested regions of a baked world (src/astra/bake/region.js) round
// its highest range, and write them for scripts/bake-shot.mjs to draw:
//   wide: --wide-km (160) at --wide-m (200) metres a cell, round the range;
//   near: --near-km (16) at --near-m (25) metres a cell, round a valley in it
//         (the wide tile's cell with the most drained area among those over
//         1.5 km up, so a river with mountains round it).
//
//   node scripts/bake-region.mjs --at u1:mw:0:2 --bake <file.f32> --n <N> --out <dir>
//
// Writes <out>/wide.f32, <out>/near.f32 (heights, metres, row by row) and
// <out>/regions.json (their frames, sizes and the drained area's cells).
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { worldOf } from '../src/lib/space/world.js'
import { createGrid } from '../src/astra/bake/grid.js'
import { sampler } from '../src/astra/bake/baked.js'
import { refineRegion, regionReader } from '../src/astra/bake/region.js'

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback }
const o = worldOf(arg('at', 'u1:mw:0:2'))
const N = +arg('n', 1024), out = arg('out', 'lab/bake/region')
// --dry: a world with no sea (Tatooine): its tiles drain across their rims,
// and its ranges and escarpments are sought lower.
const dry = process.argv.includes('--dry'), sea = dry ? -1e9 : 0
const band = dry ? [300, 4000] : [1500, 6000], valleyBand = dry ? [-400, 2500] : [800, 3500]
const R = (arg('r') ? +arg('r') : o.r) * 1000
const heights = new Float32Array(readFileSync(arg('bake')).buffer.slice(0))
const read = sampler(N, heights)
// A dry world's tablelands (bake-world.mjs's -plateau.u8 beside the bake), read
// smoothly 0..1; and its rock in beds (canyon country).
const plateauFile = arg('bake').replace(/\.f32$/, '-plateau.u8')
const plateau = dry && existsSync(plateauFile) ? Float32Array.from(readFileSync(plateauFile)) : null
const caprock = plateau ? sampler(N, plateau) : null
const strata = dry ? { period: 150, share: 0.3, hard: 0.2 } : null
const g = createGrid(N)
// The centre: the land texel with the most relief round it (highest minus
// lowest within two rings of neighbours) among those in the height band (1.5 to
// 6 km up; 0.3 to 4 km on a dry world): a range
// cut by its valleys, not a plateau's flat top.
let top = -1, most = 0
for (let k = 0; k < g.n; k++) {
  if (heights[k] < band[0] || heights[k] > band[1]) continue
  if (plateau) { let edge = false; for (let t = 0; t < g.count[k]; t++) if (plateau[g.nbr[k * 8 + t]] !== plateau[k]) edge = true; if (!edge) continue }
  let lo = heights[k], hi = heights[k]
  for (let t = 0; t < g.count[k]; t++) {
    const q = g.nbr[k * 8 + t]
    for (let u = 0; u < g.count[q]; u++) { const v = heights[g.nbr[q * 8 + u]]; if (v < lo) lo = v; if (v > hi) hi = v }
  }
  if (hi - lo > most) { most = hi - lo; top = k }
}
console.log(`centre: ${heights[top].toFixed(0)} m, ${most.toFixed(0)} m of relief within two texels`)
const centre = [g.pos[top * 3], g.pos[top * 3 + 1], g.pos[top * 3 + 2]]

const wideKm = +arg('wide-km', 160), wideM = +arg('wide-m', 200)
let t0 = performance.now()
const W = refineRegion(read, { centre, sizeM: wideKm * 1000, M: Math.round(wideKm * 1000 / wideM), radiusM: R, sea, caprock: caprock && ((x, y, z) => Math.min(1, Math.max(0, caprock(x, y, z)))), strata })
console.log(`wide: ${W.M}² at ${W.cell} m in ${((performance.now() - t0) / 1000).toFixed(0)} s`)

// The valley: among cells 0.8 to 3.5 km up, away from the rim, the river
// draining 20 to 300 km² with the highest ground within 3 km of it.
let best = -1, score = 0
for (let j = W.M / 4; j < (3 * W.M) / 4; j += 2) for (let i = W.M / 4; i < (3 * W.M) / 4; i += 2) {
  const k = j * W.M + i
  if (W.h[k] < valleyBand[0] || W.h[k] > valleyBand[1] || W.A[k] < 2e7 || W.A[k] > 3e8) continue
  let hi = 0
  for (let dj = -15; dj <= 15; dj += 3) for (let di = -15; di <= 15; di += 3) hi = Math.max(hi, W.h[(j + dj) * W.M + i + di])
  if (hi - W.h[k] > score) { score = hi - W.h[k]; best = k }
}
const bi = best % W.M, bj = (best / W.M) | 0
const { c, e1, e2 } = W.frame
const a = ((bi + 0.5) / W.M - 0.5) * W.sizeM / R, b = ((bj + 0.5) / W.M - 0.5) * W.sizeM / R
const vc = [c[0] + a * e1[0] + b * e2[0], c[1] + a * e1[1] + b * e2[1], c[2] + a * e1[2] + b * e2[2]]
const nearKm = +arg('near-km', 16), nearM = +arg('near-m', 25)
t0 = performance.now()
const V = refineRegion(regionReader(W), { centre: vc, sizeM: nearKm * 1000, M: Math.round(nearKm * 1000 / nearM), radiusM: R, steps: 200, reach: 16, seed: 2, sea, strata })
console.log(`near: ${V.M}² at ${V.cell} m in ${((performance.now() - t0) / 1000).toFixed(0)} s, round a valley ${W.h[best].toFixed(0)} m up draining ${(W.A[best] / 1e6).toFixed(0)} km², ridges ${score.toFixed(0)} m over it`)

mkdirSync(out, { recursive: true })
const meta = r => ({ M: r.M, sizeM: r.sizeM, cell: r.cell, frame: r.frame, radiusM: R })
writeFileSync(join(out, 'wide.f32'), Buffer.from(Float32Array.from(W.h).buffer))
writeFileSync(join(out, 'wide-area.f32'), Buffer.from(Float32Array.from(W.A).buffer))
writeFileSync(join(out, 'near.f32'), Buffer.from(Float32Array.from(V.h).buffer))
writeFileSync(join(out, 'near-area.f32'), Buffer.from(Float32Array.from(V.A).buffer))
writeFileSync(join(out, 'regions.json'), JSON.stringify({ world: o.id, dry, wide: meta(W), near: meta(V) }))
console.log('wrote', out)
