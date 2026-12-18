#!/usr/bin/env node
// The site's ground albedo against Houdini's own albedo of a close patch, straight down, 40 m square:
// the materials' parity without light or grade in the way.
//
//   node scripts/tatooine/port/harness/compare_patch.mjs --shot walk [--q ultra]
//
// Reads renders/2026-12-17-site-materials-harness/top-<shot>-<q>-albedo.png (shots.mjs --top 1 --view albedo)
// and surfaces/ground-v3/<shot>/<current>/albedo.png (row 0 north, column 0 west, sRGB), both resized to the
// site frame's size. Writes top-<shot>-side.jpg (Houdini left) and top-<shot>-compare.json beside the frame.

import { readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`)
  return i < 0 ? d : process.argv[i + 1]
}
const SHARED = process.env.TAT_SHARED ?? join(homedir(), 'tatooine-master')
const shot = arg('shot', 'walk')
const q = arg('q', 'ultra')
const dir = join(SHARED, 'renders', '2026-12-17-site-materials-harness')
const siteFile = join(dir, `top-${shot}-${q}-albedo.png`)
const cur = JSON.parse(readFileSync(join(SHARED, 'surfaces', 'ground-v3', shot, 'current.json'), 'utf8'))
const houFile = join(SHARED, 'surfaces', 'ground-v3', shot, cur.version, 'albedo.png')

const lin = (v) => {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

async function load(file, n) {
  const { data } = await sharp(file, { limitInputPixels: false }).resize(n, n, { fit: 'fill', kernel: 'lanczos3' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const rgb = new Float32Array(n * n * 3)
  for (let k = 0; k < n * n * 3; k++) rgb[k] = lin(data[k])
  return { rgb, png: data }
}

/** Mean colour, the spread of 4 m blocks' luminance and the fine contrast (against a 1 m box mean), both over the mean. */
function stats(rgb, n) {
  const L = new Float32Array(n * n)
  const m = [0, 0, 0]
  for (let k = 0; k < n * n; k++) {
    for (let c = 0; c < 3; c++) m[c] += rgb[k * 3 + c]
    L[k] = 0.2126 * rgb[k * 3] + 0.7152 * rgb[k * 3 + 1] + 0.0722 * rgb[k * 3 + 2]
  }
  for (let c = 0; c < 3; c++) m[c] /= n * n
  const mean = 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]
  const b = Math.floor(n / 10)
  const blocks = []
  for (let by = 0; by < 10; by++) {
    for (let bx = 0; bx < 10; bx++) {
      let s = 0
      for (let y = by * b; y < (by + 1) * b; y++) for (let x = bx * b; x < (bx + 1) * b; x++) s += L[y * n + x]
      blocks.push(s / (b * b))
    }
  }
  const bm = blocks.reduce((a, v) => a + v, 0) / blocks.length
  const bsd = Math.sqrt(blocks.reduce((a, v) => a + (v - bm) ** 2, 0) / blocks.length)
  const r = Math.max(1, Math.round(n / 80))
  const S = new Float64Array((n + 1) * (n + 1))
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) S[(y + 1) * (n + 1) + x + 1] = L[y * n + x] + S[y * (n + 1) + x + 1] + S[(y + 1) * (n + 1) + x] - S[y * (n + 1) + x]
  let f = 0
  let cnt = 0
  for (let y = r; y < n - r; y += 2) {
    for (let x = r; x < n - r; x += 2) {
      const a = S[(y + r + 1) * (n + 1) + x + r + 1] - S[(y - r) * (n + 1) + x + r + 1] - S[(y + r + 1) * (n + 1) + x - r] + S[(y - r) * (n + 1) + x - r]
      f += (L[y * n + x] - a / (2 * r + 1) ** 2) ** 2
      cnt++
    }
  }
  const round = (v) => Math.round(v * 1e4) / 1e4
  return { meanLinear: m.map(round), lum: round(mean), rg: round(m[0] / m[1]), rb: round(m[0] / m[2]), blockSpread: round(bsd / mean), fineContrast: round(Math.sqrt(f / cnt) / mean) }
}

const meta = await sharp(siteFile).metadata()
const n = Math.min(meta.width, meta.height, 2048)
const [site, hou] = await Promise.all([load(siteFile, n), load(houFile, n)])
const out = { shot, quality: q, houdini: houFile, site: siteFile, size: n, houdiniStats: stats(hou.rgb, n), siteStats: stats(site.rgb, n) }
out.ratio = { lum: Math.round((out.siteStats.lum / out.houdiniStats.lum) * 1000) / 1000, rb: Math.round((out.siteStats.rb / out.houdiniStats.rb) * 1000) / 1000 }
writeFileSync(join(dir, `top-${shot}-compare.json`), JSON.stringify(out, null, 1))
const h = 1024
const raw = { width: n, height: n, channels: 3 }
const a = await sharp(hou.png, { raw }).resize(h, h).png().toBuffer()
const b = await sharp(site.png, { raw }).resize(h, h).png().toBuffer()
await sharp({ create: { width: 2 * h, height: h, channels: 3, background: '#000' } })
  .composite([{ input: a, left: 0, top: 0 }, { input: b, left: h, top: 0 }])
  .jpeg({ quality: 90 })
  .toFile(join(dir, `top-${shot}-side.jpg`))
console.log(JSON.stringify({ houdini: out.houdiniStats, site: out.siteStats, ratio: out.ratio }))
