#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { createManifest, validateManifest } from './manifest.mjs'
import { normalizeTextures } from './ktx2Normalize.mjs'

const stages = [
  ['Spec and canon', 'planet.json, places.json, biome recipes'],
  ['Bake cube faces', 'v003 L0–7, hero L8–10 and coverage'],
  ['Pack surfaces', '1K, 2K and 4K KTX2'],
  ['Compile cast and districts', 'Meshopt GLB, cloth modes and HLOD'],
  ['Build interiors', 'collision, portals, cutouts and SH9'],
  ['Bake atmosphere', 'sky and scattering LUTs'],
  ['Measure parity', 'reference hashes, SSIM, GPU time and VRAM'],
  ['Publish to R2', 'content-addressed assets and world.manifest.json'],
]

export async function run(args) {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options: {
    world: { type: 'string', default: 'tatooine' },
    file: { type: 'string' },
    dir: { type: 'string' },
    encode: { type: 'boolean' },
    'dry-run': { type: 'boolean' },
  } })
  const [command] = positionals
  if (positionals.length !== 1 || !['validate', 'init', 'audit-ktx2', 'plan'].includes(command)) {
    throw new Error('Usage: node scripts/world-factory/index.mjs init|validate|plan|audit-ktx2 --world ID [--file manifest] [--dir textures] [--encode]')
  }
  const world = values.world
  const template = createManifest(world)
  const file = resolve(values.file ?? (world + '.world.manifest.json'))
  if (command === 'init') {
    validateManifest(template)
    await writeFile(file, JSON.stringify(template, null, 2) + '\n', { flag: 'wx' })
    return { world, file }
  }
  if (command === 'audit-ktx2') {
    if (values.encode && values['dry-run']) throw new Error('Choose --encode or --dry-run')
    return normalizeTextures(resolve(values.dir ?? 'public/textures/' + world), { dryRun: !values.encode })
  }
  let manifest = template
  try {
    manifest = JSON.parse(await readFile(file, 'utf8'))
  } catch (error) {
    if (error.code !== 'ENOENT' || values.file) throw error
  }
  validateManifest(manifest)
  if (manifest.id !== template.id) throw new Error('Manifest world mismatch')
  const result = { world, source: manifest === template ? 'built-in template' : file, valid: true }
  if (command === 'plan') result.stages = stages.map(([name, outputs], i) => ({ step: i + 1, name, outputs }))
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).then((result) => {
    console.log(JSON.stringify(result, null, 2))
    if (result.totals?.errors) process.exitCode = 1
  }).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
