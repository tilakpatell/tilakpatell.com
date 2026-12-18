#!/usr/bin/env node
// The bucket's surface sets made into KTX2 for the site's real-time Tatooine
// (plan.mjs says what each file is).
//
//   node scripts/tatooine/port/surfaces/convert.mjs [--version v001] [--sets sand,lag] [--sizes 4k,2k,1k]
//        [--out C:/Users/tilak/tatooine-master/web/surfaces] [--ktx C:/Users/tilak/tools/ktx/bin/ktx.exe]
//
// Reads each set's 4K WebP from the bucket (public/textures/tatooine/index.json
// has the url; cached under <out>/_src/), packs colour and height into one
// RGBA image, resizes with Lanczos, and encodes with KTX-Software's `ktx
// create`. Writes <out>/<version>/<set>/<map>.<size>.ktx2, a set.json each
// (the measured means the shader needs) and <out>/<version>/index.json, then
// points <out>/current.json at the version. A file already made is skipped.

import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { ALL_SETS, MAPS, SIZES, ktxArgs, measure, sourceFile, webFile } from './plan.mjs'

const run = promisify(execFile)
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../../../..')

function args(argv) {
  const a = { version: 'v001', sets: ALL_SETS, sizes: Object.keys(SIZES), out: 'C:/Users/tilak/tatooine-master/web/surfaces', ktx: 'C:/Users/tilak/tools/ktx/bin/ktx.exe', jobs: 3 }
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, ''), v = argv[++i]
    if (k === 'sets' || k === 'sizes') a[k] = v.split(',')
    else if (k === 'jobs') a.jobs = Number(v)
    else a[k] = v
  }
  return a
}

// a set made here rather than from the bucket (street_src.py: the town's scans) has PNGs and a src.json in _src/<set>/
const localSrc = (out, set) => path.join(out, '_src', set, 'src.json')

async function source(index, out, set, map) {
  const local = path.join(out, '_src', set, `${map}.png`)
  if (existsSync(localSrc(out, set))) return local
  const file = path.join(out, '_src', sourceFile(set, map))
  if (existsSync(file)) return file
  const url = index[set]?.files?.find((f) => f.file === `${map}.webp`)?.url
  if (!url) throw new Error(`${set}/${map}: no bucket url in index.json`)
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url}: ${r.status}`)
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file + '.part', Buffer.from(await r.arrayBuffer()))
  await rename(file + '.part', file)
  return file
}

const raw = (file, px, channels) =>
  sharp(file, { limitInputPixels: false }).resize(px, px, { kernel: 'lanczos3' }).removeAlpha().toColourspace(channels === 1 ? 'b-w' : 'srgb').raw({ depth: 'uchar' }).toBuffer()

/** The set's maps at a size as PNGs ready for ktx: colour+height RGBA, normal RGB, ARM RGB. */
async function pngs(src, px, tmp) {
  const [col, hgt, nrm, arm] = await Promise.all([raw(src.color, px, 3), raw(src.height, px, 1), raw(src.normal, px, 3), raw(src.arm, px, 3)])
  const rgba = Buffer.alloc(px * px * 4)
  for (let k = 0, j = 0; k < px * px; k++, j += 3) {
    rgba[k * 4] = col[j]
    rgba[k * 4 + 1] = col[j + 1]
    rgba[k * 4 + 2] = col[j + 2]
    rgba[k * 4 + 3] = hgt[k]
  }
  const files = { colorh: path.join(tmp, 'colorh.png'), normal: path.join(tmp, 'normal.png'), arm: path.join(tmp, 'arm.png') }
  await Promise.all([
    sharp(rgba, { raw: { width: px, height: px, channels: 4 } }).png({ compressionLevel: 1 }).toFile(files.colorh),
    sharp(nrm, { raw: { width: px, height: px, channels: 3 } }).png({ compressionLevel: 1 }).toFile(files.normal),
    sharp(arm, { raw: { width: px, height: px, channels: 3 } }).png({ compressionLevel: 1 }).toFile(files.arm),
  ])
  // the measure reads colour as RGBA, ARM as RGBA and height in the alpha's place
  const col4 = Buffer.alloc(px * px * 4), arm4 = Buffer.alloc(px * px * 4), h4 = Buffer.alloc(px * px * 4)
  for (let k = 0, j = 0; k < px * px; k++, j += 3) {
    col4[k * 4] = col[j], col4[k * 4 + 1] = col[j + 1], col4[k * 4 + 2] = col[j + 2]
    arm4[k * 4] = arm[j], arm4[k * 4 + 1] = arm[j + 1], arm4[k * 4 + 2] = arm[j + 2]
    h4[k * 4] = hgt[k]
  }
  return { files, stats: measure(col4, arm4, h4) }
}

async function convertSet(a, index, set) {
  const vdir = path.join(a.out, a.version)
  const src = {}
  for (const map of ['color', 'normal', 'arm', 'height']) src[map] = await source(index, a.out, set, map)
  const setJson = path.join(vdir, set, 'set.json')
  const before = existsSync(setJson) ? JSON.parse(await readFile(setJson, 'utf8')) : {}
  const own = existsSync(localSrc(a.out, set)) ? JSON.parse(await readFile(localSrc(a.out, set), 'utf8')) : null
  const from = own ?? index[set]
  const info = { set, metres: from?.metres ?? 2, scan: from?.scan, licence: from?.licence, authors: from?.authors, files: { ...before.files }, stats: before.stats, statsPx: before.statsPx }
  for (const size of a.sizes) {
    const px = SIZES[size]
    const want = MAPS.map((m) => path.join(vdir, webFile(set, m, size)))
    if (want.every((f) => existsSync(f)) && info.statsPx >= px) continue
    const tmp = path.join(os.tmpdir(), `tat-surf-${set}-${size}-${process.pid}`)
    await mkdir(tmp, { recursive: true })
    await mkdir(path.join(vdir, set), { recursive: true })
    const t0 = Date.now()
    const { files, stats } = await pngs(src, px, tmp)
    // the means are the largest size's: the closest to the scan itself
    if (!info.statsPx || px >= info.statsPx) (info.stats = stats), (info.statsPx = px)
    for (const [i, map] of MAPS.entries()) {
      if (existsSync(want[i])) continue
      await run(a.ktx, ktxArgs(map, files[map], want[i] + '.part'), { maxBuffer: 1 << 26 })
      await rename(want[i] + '.part', want[i])
    }
    for (const [i, map] of MAPS.entries()) info.files[`${map}.${size}`] = { file: webFile(set, map, size), px, bytes: (await stat(want[i])).size }
    await rm(tmp, { recursive: true, force: true })
    console.log(`${set} ${size}: ${((Date.now() - t0) / 1000).toFixed(0)} s`)
  }
  await writeFile(setJson, JSON.stringify(info, null, 1))
  return info
}

async function main() {
  const a = args(process.argv)
  const index = JSON.parse(await readFile(path.join(ROOT, 'public/textures/tatooine/index.json'), 'utf8'))
  const vdir = path.join(a.out, a.version)
  await mkdir(vdir, { recursive: true })
  const queue = [...a.sets], done = {}
  const worker = async () => {
    for (let set; (set = queue.shift()); ) {
      try {
        done[set] = await convertSet(a, index, set)
      } catch (e) {
        console.error(`${set}: ${e.message}`)
        process.exitCode = 1
      }
    }
  }
  await Promise.all(Array.from({ length: a.jobs }, worker))
  // the index holds every set made so far in this version, not just this run's
  const indexFile = path.join(vdir, 'index.json')
  const prev = existsSync(indexFile) ? JSON.parse(await readFile(indexFile, 'utf8')) : { sets: {} }
  const sets = { ...prev.sets }
  for (const [set, info] of Object.entries(done)) sets[set] = { metres: info.metres, stats: info.stats, files: info.files }
  const made = new Date().toISOString().replace(/\.\d+Z$/, 'Z')
  await writeFile(indexFile, JSON.stringify({ part: 'surfaces', version: a.version, made, maps: MAPS, sizes: SIZES, sets }, null, 1))
  await writeFile(path.join(a.out, 'current.json'), JSON.stringify({ version: a.version, path: `${a.version}/index.json` }, null, 1))
  console.log(`index: ${Object.keys(sets).length} sets -> ${indexFile}`)
}

main()
