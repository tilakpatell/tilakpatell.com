#!/usr/bin/env node
// The material check of the site's Tatooine (src/tatooine/materials/check.js's rules):
//   1. no surface flat grey or white: every set's mean colour, every bed of the rock column;
//   2. every albedo inside the measured ranges: the recipe's palette, the column, the town sets,
//      and pixel by pixel the harness's albedo frames (renders/2026-12-17-site-materials-harness/*-albedo.png);
//   3. texel density at the nearest distance: each set at each quality against the pixels a metre
//      the walker's eye (1.7 m, 60 degrees, 2560 x 1440 on Ultra and High, 1920 x 1080 on Mid and Low)
//      and each Houdini close camera put on the ground at their nearest, logged per material.
//
//   node scripts/tatooine/port/surfaces/check.mjs [--shared C:/Users/tilak/tatooine-master] [--version v001]
//
// Writes <shared>/notes/material-check.md and renders/2026-12-17-site-materials-check/check.json; exits 1 on a fault.

import { existsSync, readdirSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { RANGES, inRange, isFlatGrey, nearestGround, pixelsPerMetre, texelsPerMetre } from '../../../../src/tatooine/materials/check.js'
import { LAND_LAYERS, recipeFrom, setPalette } from '../../../../src/tatooine/materials/recipe.js'
import { TOWN_PALETTE } from '../../../../src/tatooine/materials/modelKinds.js'
import { streetGain } from '../../../../src/tatooine/materials/street.js'
import { linear } from './plan.mjs'

const a = { shared: 'C:/Users/tilak/tatooine-master', version: 'v001' }
for (let i = 2; i < process.argv.length; i++) a[process.argv[i].replace(/^--/, '')] = process.argv[++i]
const web = path.join(a.shared, 'web', 'surfaces', a.version)
const json = async (f) => JSON.parse(await readFile(f, 'utf8'))

const index = await json(path.join(web, 'index.json'))
const binding = existsSync(path.join(web, 'binding', 'binding.json')) ? await json(path.join(web, 'binding', 'binding.json')) : null
const recipe = recipeFrom(binding)
const street = existsSync(path.join(web, 'street', 'street.json')) ? await json(path.join(web, 'street', 'street.json')) : null
const faults = []
const rows = []
const fmt = (c) => c.map((v) => v.toFixed(3)).join(' ')

// 1 and 2: colours
const TOWN = ['adobe', 'stucco', 'paintedmetal', 'baremetal']
for (const [set, row] of Object.entries(index.sets)) {
  const town = TOWN.includes(set)
  // what the set is drawn at: a town set at its palette (painted metal as scanned), a land set at its look's palette
  // a library tile (Houdini's own close-patch tile) is drawn as it is; a street scan at the street's colour
  const lib = set.startsWith('lib-')
  const streetScan = street?.scans?.[set]
  const drawn = town
    ? (TOWN_PALETTE[set] ?? row.stats.meanLinear)
    : lib
      ? row.stats.meanLinear
      : streetScan
        ? row.stats.meanLinear.map((v, i) => v * streetGain(row.stats.meanLinear, street.colour.chroma, street.colour.lum)[i])
        : setPalette(set, recipe)
  const kind = town ? set : set === recipe.detail.salt.crust || set === recipe.detail.salt.margin ? 'salt' : 'ground'
  const grey = isFlatGrey(drawn)
  const r = inRange(drawn, kind)
  rows.push({ what: `set ${set} (drawn as ${kind})`, colour: fmt(drawn), ok: !grey && r.ok, why: [...(grey ? ['flat grey or white'] : []), ...r.why].join('; ') })
}
for (const [look, c] of Object.entries(recipe.palette)) {
  if (look === 'about') continue
  const r = inRange(c, look === 'salt' ? 'salt' : 'ground')
  rows.push({ what: `palette ${look}`, colour: fmt(c), ok: r.ok && !isFlatGrey(c), why: r.why.join('; ') })
}
if (binding) {
  const col = new Float32Array((await readFile(path.join(web, 'binding', 'column.bin'))).buffer.slice(0))
  const beds = new Map()
  for (let k = 0; k < col.length / 4; k += 1) {
    const c = [col[k * 4], col[k * 4 + 1], col[k * 4 + 2]]
    if (c[0] + c[1] + c[2] === 0) continue
    const key = c.map((v) => v.toFixed(2)).join(' ')
    beds.set(key, c)
  }
  let bad = 0
  for (const c of beds.values()) {
    // varnished and fresh extremes of each lamina too
    for (const [name, v] of [['bed', c], ['varnished', c.map((x, i) => x + (recipe.varnish[i] - x) * recipe.varnishCover)], ['fresh', c.map((x) => x * recipe.freshGain)]]) {
      const r = inRange(v, 'rock')
      if (!r.ok || isFlatGrey(v)) (bad++, faults.push(`rock column ${name} ${fmt(v)}: ${r.why.join('; ')}`))
    }
  }
  rows.push({ what: `rock column (${beds.size} laminae tones, bed/varnished/fresh)`, colour: '', ok: bad === 0, why: bad ? `${bad} out of range` : '' })
}

// the harness's albedo frames, pixel by pixel (sky is black there and left out)
const harness = path.join(a.shared, 'renders', '2026-12-17-site-materials-harness')
const frames = existsSync(harness) ? readdirSync(harness).filter((f) => /-albedo\.png$/.test(f)) : []
for (const f of frames) {
  const { data, info } = await sharp(path.join(harness, f)).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  let n = 0, out = 0, grey = 0
  for (let k = 0; k < info.width * info.height; k++) {
    const c = [linear(data[k * 3]), linear(data[k * 3 + 1]), linear(data[k * 3 + 2])]
    if (c[0] + c[1] + c[2] < 0.003 || c[0] + c[1] + c[2] > 2.95) continue
    n++
    if (!inRange(c, 'ground').ok) out++
    if (isFlatGrey(c)) grey++
  }
  const share = out / Math.max(1, n)
  rows.push({ what: `frame ${f}`, colour: `${n} px`, ok: share < 0.02 && grey / Math.max(1, n) < 0.01, why: `${(share * 100).toFixed(2)}% outside the ground range, ${((grey / Math.max(1, n)) * 100).toFixed(2)}% grey` })
}

// 3: texel density
const SCREENS = { ultra: 1440, high: 1440, mid: 1080, low: 1080 }
const SIZE = { ultra: 4096, high: 4096, mid: 2048, low: 1024 }
const cams = []
cams.push({ name: 'walker (1.7 m, 60 deg, 30 deg down)', near: nearestGround(1.7, -30, 60), vfov: 60 })
const patch = existsSync(path.join(web, 'harness', 'patch.json')) ? await json(path.join(web, 'harness', 'patch.json')) : null
for (const name of ['ground', 'walk']) {
  const c = patch?.cameras?.[name]
  if (!c) continue
  const vfov = (2 * Math.atan(c.verticalAperture / 2 / c.focalLength) * 180) / Math.PI
  // USD's rows are the axes; the camera looks down -z, so its pitch is asin(-z.y)
  const pitch = (Math.asin(-c.matrix[9]) * 180) / Math.PI
  cams.push({ name: `Houdini ${name} (${c.focalLength} mm, eye 1.6 m)`, near: nearestGround(1.6, pitch, vfov), vfov })
}
const near = new Set(['lib-wash_sand_rippled', 'lib-desert_pavement_fine', 'lib-limestone_cap', 'lib-wash_gravel', 'baseball_playground', 'sand_01', 'park_sand', 'dry_ground_01', 'sandy_gravel_02', 'sand', 'lag', 'pavement', 'gravel', 'rubble', 'hardpan', 'outcrop', 'mudstone', 'saltcrust', 'saltmargin', 'adobe', 'stucco', 'paintedmetal', 'baremetal'])
const density = []
for (const set of [...LAND_LAYERS, ...TOWN, ...Object.keys(index.sets).filter((s) => s.startsWith('lib-') || street?.scans?.[s])]) {
  const row = index.sets[set]
  if (!row) continue
  for (const q of Object.keys(SCREENS)) {
    const tpm = texelsPerMetre(SIZE[q], row.metres, TOWN.includes(set) ? 1 : 1.25)
    const worst = Math.max(...cams.map((c) => pixelsPerMetre(c.near, c.vfov, SCREENS[q])))
    const ok = !near.has(set) || q !== 'ultra' || tpm >= worst
    density.push({ set, quality: q, metres: row.metres, texelsPerMetre: Math.round(tpm), pixelsPerMetreNearest: Math.round(worst), ratio: +(tpm / worst).toFixed(2), ok })
    if (!ok) faults.push(`texel density ${set} at ${q}: ${Math.round(tpm)} texels/m against ${Math.round(worst)} px/m`)
  }
}
for (const r of rows) if (!r.ok) faults.push(`${r.what}: ${r.why}`)

const out = path.join(a.shared, 'renders', '2026-12-17-site-materials-check')
await mkdir(out, { recursive: true })
await writeFile(path.join(out, 'check.json'), JSON.stringify({ version: a.version, made: new Date().toISOString(), ranges: RANGES, cameras: cams, rows, density, faults }, null, 1))
const md = [
  `# Material check: the site's Tatooine (site-materials, ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC)`,
  '',
  `Made by scripts/tatooine/port/surfaces/check.mjs (branch claude/tatooine-web-materials) on web/surfaces/${a.version}. Rules: src/tatooine/materials/check.js (ranges from notes/colour-check.md and notes/pbr-audit.md). ${faults.length ? `**${faults.length} faults.**` : '**It passes.**'}`,
  '',
  '## Colour',
  '',
  '| what | linear colour | ok | why |',
  '| --- | --- | --- | --- |',
  ...rows.map((r) => `| ${r.what} | ${r.colour} | ${r.ok ? 'yes' : '**no**'} | ${r.why} |`),
  '',
  '## Texel density at the nearest distance',
  '',
  `Cameras: ${cams.map((c) => `${c.name}: nearest ground ${c.near.toFixed(1)} m`).join('; ')}. A set's texels a metre are its size over its width, at the hex tiling's largest scale (1.25); the pixels a metre the worst camera puts on the ground at its nearest, at the quality's screen (1440 rows on Ultra and High, 1080 on Mid and Low). Held at Ultra for the sets seen close; logged for every quality.`,
  '',
  '| set | quality | width m | texels/m | px/m nearest | ratio | ok |',
  '| --- | --- | --- | --- | --- | --- | --- |',
  ...density.map((d) => `| ${d.set} | ${d.quality} | ${d.metres} | ${d.texelsPerMetre} | ${d.pixelsPerMetreNearest} | ${d.ratio} | ${d.ok ? 'yes' : '**no**'} |`),
  '',
  '## Faults',
  '',
  ...(faults.length ? faults.map((f) => `- ${f}`) : ['None.']),
  '',
]
await writeFile(path.join(a.shared, 'notes', 'material-check.md'), md.join('\n'))
console.log(`${rows.length} colour rows, ${density.length} density rows, ${faults.length} faults`)
for (const f of faults.slice(0, 20)) console.log(' ', f)
process.exitCode = faults.length ? 1 : 0
