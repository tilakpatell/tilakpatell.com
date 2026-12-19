// Does everything stand on the land? For every model of web/models/<version>,
// each instance's lowest point (its bounds' floor, turned and scaled as
// placed) against the exported land's height under it (web/land, the finest
// tile there). Writes contacts.json beside index.json and prints the worst.
//
//   node scripts/tatooine/port/models/contacts.mjs [--version v001] [--sample 2000]
//
// A gap over 0.1 m (floating) or a floor more than a quarter of the model's
// height under the ground (buried) is a fault; houses and walls are judged
// at their footprint's corners, since they stand on footings or lean into
// slopes.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { composeInto, readRecord } from '../../../../src/tatooine/models/pack.js'

const SHARED = resolve(process.env.TAT_SHARED ?? join(homedir(), 'tatooine-master'))
const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => (a.startsWith('--') ? [a.slice(2), all[i + 1]] : null)).filter(Boolean))
const VERSION = args.version ?? 'v001'
const SAMPLE = Number(args.sample ?? 2000)
const OUT = join(SHARED, 'web', 'models', VERSION)

const webManifest = JSON.parse(readFileSync(join(SHARED, 'web', 'manifest.json'), 'utf8'))
const LAND = join(SHARED, 'web', webManifest.parts.land.path)
const land = JSON.parse(readFileSync(join(LAND, 'manifest.json'), 'utf8'))
const levels = land.levels.map((l) => l.level).sort((a, b) => b - a)
const tiles = new Map()

/** The land's height at stage x, z (z = -north), from the finest tile that holds it; NaN off the land. */
export function heightAt(x, z) {
  const half = land.root_m / 2
  const north = -z
  for (const level of levels) {
    const size = land.root_m / 2 ** level
    const ix = Math.floor((x + half) / size)
    const iz = Math.floor((half - north) / size)
    const key = `${level}/${ix}_${iz}`
    const range = land.tiles[key]
    if (!range) continue
    let h = tiles.get(key)
    if (!h) {
      const f = join(LAND, 'h', `${key}.u16`)
      if (!existsSync(f)) continue
      const b = readFileSync(f)
      h = new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
      tiles.set(key, h)
    }
    const n = land.samples
    const step = size / (n - 1)
    const c = (x - (-half + ix * size)) / step
    const r = ((half - iz * size) - north) / step
    const c0 = Math.min(n - 2, Math.max(0, Math.floor(c))), r0 = Math.min(n - 2, Math.max(0, Math.floor(r)))
    const fc = c - c0, fr = r - r0
    const v = (rr, cc) => range[0] + (h[rr * n + cc] / 65535) * (range[1] - range[0])
    return v(r0, c0) * (1 - fc) * (1 - fr) + v(r0, c0 + 1) * fc * (1 - fr) + v(r0 + 1, c0) * (1 - fc) * fr + v(r0 + 1, c0 + 1) * fc * fr
  }
  return NaN
}

function main() {
  const index = JSON.parse(readFileSync(join(OUT, 'index.json'), 'utf8'))
  const per = new Map()
  const e = new Float32Array(16)
  const rec = { p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1], seed: 0 }
  for (const cell of Object.values(index.cells)) {
    const buf = readFileSync(join(OUT, cell.file))
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
    for (const [key, start, count] of cell.models) {
      const m = index.models[key]
      if (!m || m.batch) continue
      const row = per.get(key) ?? per.set(key, { gaps: [], seen: 0 }).get(key)
      for (let i = 0; i < count; i++) {
        row.seen++
        // a fair sample of big populations
        if (row.gaps.length >= SAMPLE && Math.random() > SAMPLE / row.seen) continue
        readRecord(view, start + i, rec)
        composeInto(e, 0, rec)
        const [lo, hi] = m.bounds
        // the four floor corners of the bounds as placed: the lowest gap and the deepest
        let gapMin = Infinity, gapMax = -Infinity
        for (const [bx, bz] of [[lo[0], lo[2]], [hi[0], lo[2]], [lo[0], hi[2]], [hi[0], hi[2]], [(lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2]]) {
          const wx = e[0] * bx + e[4] * lo[1] + e[8] * bz + e[12]
          const wy = e[1] * bx + e[5] * lo[1] + e[9] * bz + e[13]
          const wz = e[2] * bx + e[6] * lo[1] + e[10] * bz + e[14]
          const g = heightAt(wx, wz)
          if (Number.isNaN(g)) continue
          gapMin = Math.min(gapMin, wy - g)
          gapMax = Math.max(gapMax, wy - g)
        }
        if (gapMin === Infinity) continue
        const height = (hi[1] - lo[1]) * Math.abs(rec.s[1])
        const g = { min: gapMin, max: gapMax, height, at: [rec.p[0], rec.p[2]] }
        if (row.gaps.length < SAMPLE) row.gaps.push(g)
        else row.gaps[Math.floor(Math.random() * SAMPLE)] = g
      }
    }
  }
  const report = {}
  for (const [key, { gaps, seen }] of per) {
    if (!gaps.length) continue
    // floating: even the lowest corner is over the ground; buried: the highest corner is a quarter of the height under it
    const floating = gaps.filter((g) => g.min > 0.1)
    const buried = gaps.filter((g) => g.max < -0.25 * g.height)
    const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)]
    report[key] = {
      instances: seen,
      sampled: gaps.length,
      floatingPct: +((100 * floating.length) / gaps.length).toFixed(1),
      buriedPct: +((100 * buried.length) / gaps.length).toFixed(1),
      medianLowestGapM: +med(gaps.map((g) => g.min)).toFixed(3),
      worstFloat: floating.sort((a, b) => b.min - a.min)[0] ?? null,
    }
  }
  writeFileSync(join(OUT, 'contacts.json'), JSON.stringify(report, null, 1))
  const bad = Object.entries(report).filter(([, r]) => r.floatingPct > 5 || r.buriedPct > 5).sort((a, b) => b[1].instances - a[1].instances)
  console.log(`${Object.keys(report).length} models checked; ${bad.length} with more than 5 % floating or buried:`)
  for (const [k, r] of bad.slice(0, 40)) console.log(`  ${k}: ${r.instances} placed, floating ${r.floatingPct} %, buried ${r.buriedPct} %, median lowest gap ${r.medianLowestGapM} m`)
}

main()
