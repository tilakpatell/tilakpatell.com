#!/usr/bin/env node
// What Houdini's binding mixes the land from, for the site's ground material:
// the rock column and its laminae, the recipe's numbers, and the weathering
// lane's wear masks.
//
//   node scripts/tatooine/port/surfaces/binding.mjs [--place mouth-v3] [--version v001]
//        [--shared C:/Users/tilak/tatooine-master] [--recipe <surfaces.json>]
//
// Resolves every input through its pointer (surfaces/binding_<place>.usd,
// weathering/out/land/<place>-<land version>/current.json) and writes into
// <shared>/web/surfaces/<version>/:
//   binding/column.bin    float32 RGBA a texel: the bed's linear albedo and hardness, one texel every columnCellM
//   binding/laminae.bin   float32 RGBA a texel: each lamina's three random numbers (the scan's shift inside it)
//   binding/binding.json  the datum, the column's foot, the recipe (palette, broad, varnish, macro, rock sets) and the sources
//   wear/<grid>.png       RGBA 8-bit: dust, varnish, streak, drift; row 0 north, texel k centred on sample k
//   wear/wear.json        each grid's frame { x0, north1, step, texels } and the recipe's suggested colours

import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import * as THREE from 'three'
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js'
import { parseNpy } from './npy.mjs'

function args(argv) {
  const a = {
    place: 'mouth-v3',
    version: 'v001',
    shared: 'C:/Users/tilak/tatooine-master',
    recipe: 'C:/Users/tilak/src/tilakpatell.com/.claude/worktrees/tatooine-surfaces-2/scripts/houdini/world/recipes/tatooine/surfaces.json',
  }
  for (let i = 2; i < argv.length; i++) a[argv[i].replace(/^--/, '')] = argv[++i]
  return a
}

const json = async (f) => JSON.parse(await readFile(f, 'utf8'))

async function exr(file) {
  const b = await readFile(file)
  const l = new EXRLoader()
  l.setDataType(THREE.FloatType)
  const r = l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
  // the column is written as four identical rows: keep one
  return { width: r.width, data: new Float32Array(r.data.slice(0, r.width * 4)) }
}

async function main() {
  const a = args(process.argv)
  const out = path.join(a.shared, 'web', 'surfaces', a.version)
  // the binding: its pointer names the version
  const ptr = await readFile(path.join(a.shared, 'surfaces', `binding_${a.place}.usd`), 'utf8')
  const rel = /subLayers\s*=\s*\[@([^@]+)@/.exec(ptr)?.[1]
  if (!rel) throw new Error(`no subLayer in binding_${a.place}.usd`)
  const bdir = path.join(a.shared, 'surfaces', path.dirname(rel))
  const binding = await json(path.join(bdir, 'binding.json'))
  const column = await exr(path.join(bdir, 'column.exr'))
  const laminae = await exr(path.join(bdir, 'laminae.exr'))
  const rc = (await json(a.recipe)).rockColumn
  await mkdir(path.join(out, 'binding'), { recursive: true })
  await writeFile(path.join(out, 'binding', 'column.bin'), Buffer.from(column.data.buffer))
  await writeFile(path.join(out, 'binding', 'laminae.bin'), Buffer.from(laminae.data.buffer))
  const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]))
  await writeFile(
    path.join(out, 'binding', 'binding.json'),
    JSON.stringify(
      {
        place: a.place,
        from: `surfaces/${rel.replace(/^\.\//, '')}`,
        bindingVersion: binding.version,
        datumM: binding.bedsDatumM,
        columnBottomM: binding.columnBottomM,
        columnCellM: binding.columnCellM,
        texels: column.width,
        recipe: {
          ...pick(rc, ['palette', 'broad', 'varnish', 'varnishCover', 'freshGain', 'faceFromDeg', 'roughness', 'jointBlockM']),
          macro: { strength: rc.macro?.strength },
          detail: binding.detail,
        },
        patches: binding.patches,
      },
      null,
      1,
    ),
  )
  console.log(`binding ${binding.version}: column ${column.width} texels, datum ${binding.bedsDatumM} m`)

  // the wear: the weathering lane's masks for this land's current version
  const land = await json(path.join(a.shared, 'land', a.place, 'current.json'))
  const wroot = path.join(a.shared, 'weathering', 'out', 'land', `${a.place}-${land.version}`)
  if (!existsSync(wroot)) {
    console.log(`no wear for ${a.place}-${land.version}`)
    return
  }
  const wver = (await json(path.join(wroot, 'current.json'))).version
  const wdir = path.join(wroot, wver)
  const meta = await json(path.join(wdir, 'meta.json'))
  await mkdir(path.join(out, 'wear'), { recursive: true })
  const grids = {}
  for (const [key, tile] of Object.entries(meta.tiles)) {
    const name = tile.folder === '.' ? 'mouth' : tile.folder
    const n = tile.samples
    const rgba = Buffer.alloc(n * n * 4)
    for (const [c, mask] of ['dust', 'varnish', 'streak', 'drift'].entries()) {
      const f = path.join(wdir, tile.folder, `${mask}.npy`)
      if (!existsSync(f)) continue
      const { shape, data } = parseNpy(await readFile(f))
      if (shape[0] !== n || shape[1] !== n) throw new Error(`${f}: shape ${shape} is not ${n}x${n}`)
      for (let k = 0; k < n * n; k++) rgba[k * 4 + c] = Math.round(Math.min(1, Math.max(0, data[k])) * 255)
    }
    await sharp(rgba, { raw: { width: n, height: n, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(out, 'wear', `${name}.png`))
    const w = tile.window
    grids[name] = { from: key, x0: w.x0, north1: w.z0 + w.size, step: w.size / (n - 1), texels: n, stats: tile.stats }
    console.log(`wear ${name}: ${n}x${n}, step ${(w.size / (n - 1)).toFixed(3)} m`)
  }
  await writeFile(
    path.join(out, 'wear', 'wear.json'),
    JSON.stringify({ from: path.relative(a.shared, wdir).replace(/\\/g, '/'), channels: ['dust', 'varnish', 'streak', 'drift'], grids, suggest: meta.suggest, windToward: meta.windToward }, null, 1),
  )
  const v = await readdir(out)
  console.log(`wrote ${out}: ${v.join(', ')}`)
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
