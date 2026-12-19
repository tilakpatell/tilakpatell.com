#!/usr/bin/env node
// Houdini's light, from the very height the game draws, into the game.
//
//   python scripts/houdini/tatooine/light_data.py <dir> --game public/tatooine/land
//   node scripts/tatooine/light.mjs <dir>
//
// The first bakes sky visibility, occlusion and the eight horizon angles from
// public/tatooine/land/height.bin (dunes, despiking and all), so a cast shadow
// falls where the drawn ground stands. This packs them on the class grid
// (bake/lightMaps.js) as light.bin and horizon.bin and turns land.json's
// `light` and `horizon` on. A new bake.mjs run rewrites height.bin: run both
// again after it.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadPatch } from './houdini.mjs'
import { packLight } from '../../src/tatooine/land/bake/lightMaps.js'

const dir = process.argv[2]
if (!dir) throw new Error('usage: node scripts/tatooine/light.mjs <light_data.py --game output>')
const out = join(dirname(fileURLToPath(import.meta.url)), '../../public/tatooine/land')
const land = JSON.parse(readFileSync(join(out, 'land.json'), 'utf8'))
const patch = loadPatch(dir)
if (patch.n !== land.n) throw new Error(`the light is on ${patch.n}² samples, the game's height on ${land.n}²: bake it from height.bin`)
if (Math.abs(patch.metres * (patch.n - 1) - land.size) > 1e-3) throw new Error(`the light spans ${patch.metres * (patch.n - 1)} m, the land ${land.size} m`)
const { light, horizon } = packLight(patch, land.m, (patch.n - 1) / (land.m - 1))
if (!light || !horizon) throw new Error(`${dir} holds no light maps or no horizon: run light_data.py on it first`)
writeFileSync(join(out, 'light.bin'), Buffer.from(light.buffer))
writeFileSync(join(out, 'horizon.bin'), Buffer.from(horizon.buffer))
land.light = true
land.horizon = true
writeFileSync(join(out, 'land.json'), JSON.stringify(land, null, 1) + '\n')
let open = 0
for (let k = 0; k < light.length; k += 4) open += light[k]
console.log(`light: ${land.m}² texels from ${patch.n}² heights; sky seen ${(open / (255 * land.m * land.m)).toFixed(3)} on average; written to public/tatooine/land/`)
