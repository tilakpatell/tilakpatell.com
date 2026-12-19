#!/usr/bin/env node
// A patch of the land for the materials harness (materials.html, dev only),
// until site-terrain's tiles land: the 0.25 m land round the canyon mouth's
// close cameras (land/<place>/<version>/near), its masks packed as the land
// export packs them, the shot cameras and the morning's suns.
//
//   node scripts/tatooine/port/harness/patch.mjs [--place mouth-v3] [--shared C:/Users/tilak/tatooine-master] [--version v001]
//
// Writes <shared>/web/surfaces/<version>/harness/: height.bin (float32, row 0
// north), s0.png s1.png d.png (RGBA: rock pavement gravel sand / silt talus
// ledge varnish / deposit fresh shelter salt), patch.json (the frame, the
// cameras, the suns).

import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { parseNpy } from '../surfaces/npy.mjs'

const PACK = { s0: ['rock', 'pavement', 'gravel', 'sand'], s1: ['silt', 'talus', 'ledge', 'varnish'], d: ['deposit', 'fresh', 'shelter', 'salt'] }

function args(argv) {
  const a = { place: 'mouth-v3', shared: 'C:/Users/tilak/tatooine-master', version: 'v001', cameras: 'stage/v3/cameras.usda', suns: 'sky/build-v003/morning/suns.json' }
  for (let i = 2; i < argv.length; i++) a[argv[i].replace(/^--/, '')] = argv[++i]
  return a
}

/** The cameras of a cameras.usda: name -> { matrix (16, row-major as USD writes it), focalLength, horizontalAperture, verticalAperture }. */
export function parseCameras(text) {
  const out = {}
  const re = /def Camera "(\w+)"[\s\S]*?\{([\s\S]*?)\n\s*\}/g
  for (const [, name, body] of text.matchAll(re)) {
    const num = (k) => Number(new RegExp(`${k}\\s*=\\s*([-\\d.e]+)`).exec(body)?.[1])
    const mt = /xformOp:transform\s*=\s*\(([^\n]+)\)\s*$/m.exec(body)?.[1]
    const matrix = mt ? [...mt.matchAll(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)].map((x) => Number(x[0])) : null
    out[name] = { matrix, focalLength: num('focalLength'), horizontalAperture: num('horizontalAperture'), verticalAperture: num('verticalAperture') }
  }
  return out
}

async function main() {
  const a = args(process.argv)
  const land = JSON.parse(await readFile(path.join(a.shared, 'land', a.place, 'current.json'), 'utf8'))
  const dir = path.join(a.shared, 'land', a.place, land.version, 'near')
  const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8'))
  const out = path.join(a.shared, 'web', 'surfaces', a.version, 'harness')
  await mkdir(out, { recursive: true })
  const h = parseNpy(await readFile(path.join(dir, 'height.npy')))
  const n = h.shape[0]
  await writeFile(path.join(out, 'height.bin'), Buffer.from(new Float32Array(h.data).buffer))
  for (const [key, names] of Object.entries(PACK)) {
    const rgba = Buffer.alloc(n * n * 4)
    for (const [c, name] of names.entries()) {
      const f = path.join(dir, `${name}.npy`)
      if (!existsSync(f)) continue
      const { data } = parseNpy(await readFile(f))
      for (let k = 0; k < n * n; k++) rgba[k * 4 + c] = Math.round(Math.min(1, Math.max(0, data[k])) * 255)
    }
    await sharp(rgba, { raw: { width: n, height: n, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(out, `${key}.png`))
  }
  const w = meta.window ?? meta.tile?.window
  const cams = parseCameras(await readFile(path.join(a.shared, a.cameras), 'utf8'))
  const suns = JSON.parse(await readFile(path.join(a.shared, a.suns), 'utf8'))
  const frame = { x0: w.x0, north1: w.z0 + w.size, step: w.size / (n - 1), texels: n }
  await writeFile(
    path.join(out, 'patch.json'),
    JSON.stringify({ place: a.place, land: land.version, frame, channels: PACK, cameras: cams, suns: suns.suns, skyOnLevelRgbLux: suns.skyOnLevelRgbLux }, null, 1),
  )
  console.log(`harness patch: ${n}x${n} at ${frame.step} m, x0 ${frame.x0}, north1 ${frame.north1}; cameras ${Object.keys(cams).join(', ')}`)
}

if (process.argv[1]?.endsWith('patch.mjs')) main()
