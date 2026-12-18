#!/usr/bin/env node
// Houdini's own ground tiles (surfaces/<name>/ in the master: albedo, height in metres, roughness;
// the library the close patches near the cameras are laid from, ground.py on
// claude/tatooine-surfaces-2) made KTX2 sets for the site's near ground, beside the bucket's:
// lib-<name>/{colorh,normal,arm}.{4k,2k,1k}.ktx2. The normal is derived from the height in metres
// at the tile's own texel (16-bit where the PNG is); the height rides in colour's alpha over the
// tile's own range, which index.json keeps.
//
//   node scripts/tatooine/port/surfaces/library.mjs [--names wash_gravel,...] [--sizes 4k,2k,1k] [--version v001]

import { execFile } from 'node:child_process'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { SIZES, ktxArgs, measure, webFile } from './plan.mjs'

const run = promisify(execFile)
export const LIBRARY = Object.freeze(['wash_sand_rippled', 'desert_pavement_fine', 'limestone_cap', 'wash_gravel'])
const MAPS = ['colorh', 'normal', 'arm']

function args(argv) {
  const a = { shared: 'C:/Users/tilak/tatooine-master', version: 'v001', names: LIBRARY, sizes: Object.keys(SIZES), ktx: 'C:/Users/tilak/tools/ktx/bin/ktx.exe' }
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, '')
    const v = argv[++i]
    a[k] = k === 'names' || k === 'sizes' ? v.split(',') : v
  }
  a.out ??= path.join(a.shared, 'web', 'surfaces')
  return a
}

/** A tile's height in metres at its own size. */
async function heights(file, minM, maxM) {
  const meta = await sharp(file, { limitInputPixels: false }).metadata()
  const sixteen = meta.depth === 'ushort'
  // (extractChannel on a 16-bit PNG hands back 8-bit values in 16-bit words: grey16 keeps all 16 bits)
  const { data, info } = await sharp(file, { limitInputPixels: false })
    .toColourspace(sixteen ? 'grey16' : 'b-w')
    .raw({ depth: sixteen ? 'ushort' : 'uchar' })
    .toBuffer({ resolveWithObject: true })
  const src = sixteen ? new Uint16Array(data.buffer, data.byteOffset, data.byteLength / 2) : data
  const top = sixteen ? 65535 : 255
  const h = new Float32Array(info.width * info.height)
  for (let k = 0; k < h.length; k++) h[k] = minM + (src[k] / top) * (maxM - minM)
  return { h, w: info.width, n: info.height, sixteen }
}

/** OpenGL normals (green toward the image's top) from heights in metres, wrapping at the edges (the tiles are seamless). */
function normals({ h, w, n }, texelM) {
  const out = Buffer.alloc(w * n * 3)
  for (let y = 0; y < n; y++) {
    const up = ((y - 1 + n) % n) * w
    const dn = ((y + 1) % n) * w
    const row = y * w
    for (let x = 0; x < w; x++) {
      const dx = (h[row + ((x + 1) % w)] - h[row + ((x - 1 + w) % w)]) / (2 * texelM)
      const dy = (h[up + x] - h[dn + x]) / (2 * texelM)
      const k = 1 / Math.hypot(dx, dy, 1)
      const o = (row + x) * 3
      out[o] = Math.round((-dx * k * 0.5 + 0.5) * 255)
      out[o + 1] = Math.round((-dy * k * 0.5 + 0.5) * 255)
      out[o + 2] = Math.round((k * 0.5 + 0.5) * 255)
    }
  }
  return out
}

async function convert(a, name) {
  const dir = path.join(a.shared, 'surfaces', name)
  const sj = JSON.parse(await readFile(path.join(dir, 'surface.json'), 'utf8'))
  const { minM, maxM } = sj.height
  const set = `lib-${name}`
  const vdir = path.join(a.out, a.version)
  await mkdir(path.join(vdir, set), { recursive: true })
  const t0 = Date.now()
  const H = await heights(path.join(dir, sj.height.file ?? 'height.png'), minM, maxM)
  const nrm = normals(H, sj.tileM / H.w)
  const h8 = Buffer.alloc(H.w * H.n)
  for (let k = 0; k < h8.length; k++) h8[k] = Math.round(Math.min(1, Math.max(0, (H.h[k] - minM) / (maxM - minM))) * 255)
  console.log(`${set}: ${H.w}x${H.n}, ${H.sixteen ? '16' : '8'}-bit height, normals in ${((Date.now() - t0) / 1000).toFixed(0)} s`)
  const files = {}
  let stats = null
  for (const size of a.sizes) {
    const px = SIZES[size]
    const tmp = path.join(os.tmpdir(), `tat-lib-${name}-${size}-${process.pid}`)
    await mkdir(tmp, { recursive: true })
    const fit = { kernel: 'lanczos3', fit: 'fill' }
    const col = await sharp(path.join(dir, sj.albedo?.file ?? 'albedo.png'), { limitInputPixels: false }).resize(px, px, fit).removeAlpha().toColourspace('srgb').raw({ depth: 'uchar' }).toBuffer()
    const hh = await sharp(h8, { raw: { width: H.w, height: H.n, channels: 1 }, limitInputPixels: false }).resize(px, px, fit).raw({ depth: 'uchar' }).toBuffer()
    const nn = await sharp(nrm, { raw: { width: H.w, height: H.n, channels: 3 }, limitInputPixels: false }).resize(px, px, fit).raw({ depth: 'uchar' }).toBuffer()
    const rough = await sharp(path.join(dir, sj.rough?.file ?? 'rough.png'), { limitInputPixels: false }).resize(px, px, fit).extractChannel(0).raw({ depth: 'uchar' }).toBuffer()
    const rgba = Buffer.alloc(px * px * 4)
    const arm = Buffer.alloc(px * px * 3)
    const arm4 = Buffer.alloc(px * px * 4)
    const h4 = Buffer.alloc(px * px * 4)
    for (let k = 0; k < px * px; k++) {
      rgba[k * 4] = col[k * 3]
      rgba[k * 4 + 1] = col[k * 3 + 1]
      rgba[k * 4 + 2] = col[k * 3 + 2]
      rgba[k * 4 + 3] = hh[k]
      arm[k * 3] = 255
      arm[k * 3 + 1] = rough[k]
      arm4[k * 4] = 255
      arm4[k * 4 + 1] = rough[k]
      h4[k * 4] = hh[k]
    }
    stats ??= measure(rgba, arm4, h4)
    const pngs = { colorh: path.join(tmp, 'colorh.png'), normal: path.join(tmp, 'normal.png'), arm: path.join(tmp, 'arm.png') }
    await Promise.all([
      sharp(rgba, { raw: { width: px, height: px, channels: 4 } }).png({ compressionLevel: 1 }).toFile(pngs.colorh),
      sharp(nn, { raw: { width: px, height: px, channels: 3 } }).png({ compressionLevel: 1 }).toFile(pngs.normal),
      sharp(arm, { raw: { width: px, height: px, channels: 3 } }).png({ compressionLevel: 1 }).toFile(pngs.arm),
    ])
    for (const map of MAPS) {
      const out = path.join(vdir, webFile(set, map, size))
      await run(a.ktx, ktxArgs(map, pngs[map], out + '.part'), { maxBuffer: 1 << 26 })
      await rename(out + '.part', out)
      files[`${map}.${size}`] = { file: webFile(set, map, size), px, bytes: (await stat(out)).size }
    }
    await rm(tmp, { recursive: true, force: true })
    console.log(`${set} ${size}: ${((Date.now() - t0) / 1000).toFixed(0)} s`)
  }
  return { set, row: { metres: sj.tileM, kind: 'library', from: `surfaces/${name}`, height: { minM, maxM }, measuredAlbedo: sj.measured?.meanAlbedo, stats, files } }
}

async function main() {
  const a = args(process.argv)
  const done = []
  for (const name of a.names) done.push(await convert(a, name))
  // read the index only now: convert.mjs may have added sets meanwhile
  const indexFile = path.join(a.out, a.version, 'index.json')
  const index = JSON.parse(await readFile(indexFile, 'utf8'))
  for (const { set, row } of done) index.sets[set] = { ...index.sets[set], ...row, files: { ...index.sets[set]?.files, ...row.files } }
  await writeFile(indexFile, JSON.stringify(index, null, 1))
  console.log(`index: ${Object.keys(index.sets).length} sets`)
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
