#!/usr/bin/env node
// The binding's aerial scans (Poly Haven, CC0; rockColumn.macro of the
// surfaces recipe) for the ground's colour at tens of metres: each scan's
// luminance, linear, one channel each of one KTX2 (R aerial_rocks_02, G
// aerial_ground_rock, B aerial_sand, A dirt_aerial_03), at 2K and 1K.
//
//   node scripts/tatooine/port/surfaces/macro.mjs [--scans ~/houdini-terrain/scans] [--out <shared>/web/surfaces] [--version v001]
//
// Writes <out>/<version>/macro/macro.{2k,1k}.ktx2 and macro.json (each
// channel's scan, width, turn, mean luminance, credit).

import { execFile } from 'node:child_process'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { linear } from './plan.mjs'

const run = promisify(execFile)

export const CHANNELS = Object.freeze([
  { kind: 'rock', asset: 'aerial_rocks_02', widthM: 50 },
  { kind: 'ground', asset: 'aerial_ground_rock', widthM: 20 },
  { kind: 'sand', asset: 'aerial_sand', widthM: 15 },
  { kind: 'second', asset: 'dirt_aerial_03', widthM: 25, turnDeg: 31 },
])
// the third (aerial_rocks_02 at 50 m, turned -53) reads the rock's channel again
export const THIRD = Object.freeze({ kind: 'third', channel: 0, widthM: 50, turnDeg: -53 })

function args(argv) {
  const a = { scans: path.join(os.homedir(), 'houdini-terrain', 'scans'), out: 'C:/Users/tilak/tatooine-master/web/surfaces', version: 'v001', ktx: 'C:/Users/tilak/tools/ktx/bin/ktx.exe' }
  for (let i = 2; i < argv.length; i++) a[argv[i].replace(/^--/, '')] = argv[++i]
  return a
}

async function main() {
  const a = args(process.argv)
  const dir = path.join(a.out, a.version, 'macro')
  await mkdir(dir, { recursive: true })
  const info = { channels: [], third: THIRD, strength: 0.55, files: {} }
  for (const [px, size] of [[2048, '2k'], [1024, '1k']]) {
    const rgba = Buffer.alloc(px * px * 4)
    for (const [c, ch] of CHANNELS.entries()) {
      const src = path.join(a.scans, ch.asset, 'diff.jpg')
      const raw = await sharp(src, { limitInputPixels: false }).resize(px, px, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer()
      let sum = 0
      for (let k = 0; k < px * px; k++) {
        const l = 0.2126 * linear(raw[k * 3]) + 0.7152 * linear(raw[k * 3 + 1]) + 0.0722 * linear(raw[k * 3 + 2])
        rgba[k * 4 + c] = Math.round(Math.min(1, l) * 255)
        sum += Math.round(Math.min(1, l) * 255) / 255
      }
      if (size === '2k') {
        const credit = JSON.parse(await readFile(path.join(a.scans, ch.asset, 'credit.json'), 'utf8').catch(() => '{}'))
        info.channels.push({ ...ch, meanLum: Math.round((sum / (px * px)) * 1e4) / 1e4, credit })
      }
    }
    const tmp = path.join(os.tmpdir(), `tat-macro-${size}.png`)
    await sharp(rgba, { raw: { width: px, height: px, channels: 4 } }).png({ compressionLevel: 1 }).toFile(tmp)
    const file = `macro.${size}.ktx2`
    await run(a.ktx, ['create', '--format', 'R8G8B8A8_UNORM', '--assign-tf', 'linear', '--generate-mipmap', '--mipmap-wrap', 'wrap', '--encode', 'uastc', '--uastc-quality', '2', '--zstd', '18', tmp, path.join(dir, file)])
    await rm(tmp, { force: true })
    info.files[size] = file
  }
  await writeFile(path.join(dir, 'macro.json'), JSON.stringify(info, null, 1))
  console.log(`macro: ${info.channels.map((c) => `${c.asset} ${c.meanLum}`).join(', ')}`)
}

main()
