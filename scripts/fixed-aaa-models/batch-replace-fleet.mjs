import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { analyzeGlb, auditGlbFile, parseGlbJson } from './pbr-audit.mjs'
import { bakeFile, checkFile } from '../bake-ao.mjs'
import { optimizeGlbBuffer } from './optimize-glb.mjs'
import { Logger, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { dedup, meshopt, prune, simplify } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import { fighter } from '../imperial-finish.mjs'
import sharp from 'sharp'

const scratch = 'C:/Users/tilak/.gemini/antigravity/brain/e73969e0-1267-4dda-a043-8a7888539535/scratch'
const blender = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe'
const work = 'C:/Users/tilak/tatooine-master/work'
const caps = { ywing: 3000000, uwing: 2600000, vwing: 1150000, hyena: 1300000,
  vulture: 800000, trifighter: 900000, cloudcar: 780000 }
const surface = 'airspeeder r2d2 astromech stormtrooper sandtrooper scouttrooper deathtrooper clone dindjarin anakin gonk mousedroid probe superdroid skiff sailbarge'
const weapons = 'a280 dh17 dlt19 dlt19x dlt20a e11 rk3 rt97c'
const keys = [
  ...Object.keys(caps).map(k => 'galaxy/' + k),
  'universe/xwing-traffic', 'galaxy/hero/awing', 'galaxy/hero/xwing',
  ...'fighter interceptor bomber advanced striker'.split(' ').map(k => 'imperial/tie-' + k),
  'imperial/turrets/turbolaser', 'tatooine/courtyard', 'tatooine/courtyard.hq',
  'tatooine/homestead.hq', 'tatooine/sandcrawler.hq',
  ...surface.split(' ').map(k => 'galaxy/surface/' + k),
  ...weapons.split(' ').map(k => 'galaxy/surface/' + k + '.lod1'),
]
const manifest = JSON.parse(readFileSync(new URL('./manifest.json', import.meta.url)))
const beforeDir = join(scratch, 'batch2_before')
const afterDir = join(scratch, 'batch2_after')
for (const dir of [beforeDir, afterDir]) mkdirSync(dir, { recursive: true })
const temp = process.env.FLEET_TEMP || mkdtempSync(join(scratch, 'fleet-'))
console.log(temp)
const isTie = key => key.startsWith('imperial/tie-')
const jobs = keys.map(key => {
  const file = 'public/models/' + key + '.glb'
  const target = manifest.targets.find(t => t.path === file)
  if (target.before.skins !== 0) throw Error('Protected ' + key)
  const safe = key.replaceAll('/', '_') + '.glb'
  // The squad leader export lacks ORM. Use the manifest's textured heavy trooper.
  const source = join(work, key.endsWith('/sandtrooper')
    ? target.alternates.find(s => s.endsWith('/imp_heavy_sandtrooper.usd')) : target.match.source)
  const special = ['galaxy/hero/xwing', 'imperial/turrets/turbolaser'].includes(key)
  return { key, file, source, special, backup: join(beforeDir, safe), output: join(afterDir, safe),
    raw: special ? file : source.endsWith('.glb') ? source : join(temp, basename(source) + (isTie(key) ? '-2k-' : '-') + safe) }
})

async function convert(job) {
  const { file, raw, source } = job
  const before = await auditGlbFile(file)
  if (before.skinCount || !before.bbox) throw Error('Protected or empty GLB')
  if (existsSync(raw)) return
  const dir = dirname(source)
  const local = join(dir, 'textures')
  const textures = [join(local, basename(source, '_touched.usd')),
    ...(source.includes('upgraded_usds') ? [join(dir, '../textures')] : []),
    local, join(dir, '../textures'), join(dir, '../../textures')].find(existsSync)
  const args = ['-b', '-t', '4', '--factory-startup', '--python-exit-code', '1',
    '-P', resolve('scripts/fixed-aaa-models/convert-usd-to-glb.py'), '--',
    '--input', source, '--output', raw, '--target-size', String(Math.max(...before.bbox.size)),
    '--max-tex', isTie(job.key) ? '2048' : '1024']
  if (textures) args.push('--texture-dir', textures)
  const { stdout } = await promisify(execFile)(blender, args, { maxBuffer: 16e6, windowsHide: true })
  if (!stdout.includes('CONVERT_OK')) throw Error(stdout.slice(-500))
  console.log('converted', job.key)
}

async function pool(tasks, count, run) {
  const queue = tasks.slice()
  await Promise.all(Array.from({ length: count }, async () => {
    while (queue.length) {
      const job = queue.shift()
      try { await run(job) } catch (e) {
        job.error = (e.stdout || e.message).slice(-600)
        console.error(job.key, job.error)
      }
    }
  }))
}
await pool(jobs, 4, convert)


const published = JSON.parse(readFileSync('src/data/galaxyAssets.json'))
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
})
const logger = new Logger(Logger.Verbosity.ERROR)
const check = (ok, reason) => { if (!ok) throw Error(reason) }
const rows = []
function limits({ key, file }) {
  const name = basename(key)
  if (key === 'galaxy/hero/xwing') return [statSync(file).size + 1024, Infinity]
  if (isTie(key)) return [name === 'tie-interceptor' ? 6200000 : 25 * 1024 ** 2 - 1, Infinity]
  if (key.startsWith('tatooine/')) return name.endsWith('.hq')
    ? [10485760, 127200] : [4194304, 63600]
  if (key.endsWith('.lod1')) {
    const plain = file.replace('.lod1', '')
    const bytes = existsSync(plain) ? statSync(plain).size : published[plain.slice(7)].bytes
    return [Math.ceil(bytes * 0.68) - 1, Infinity]
  }
  return [caps[name] ?? (key.includes('/surface/') ? 2200000 : name === 'awing' ? 5500000 : 6500000), Infinity]
}

// Preserve all binary chunks, buffer offsets and accessor data.
function patchJson(bytes, edit) {
  const { json } = parseGlbJson(bytes)
  edit(json)
  const body = Buffer.from(JSON.stringify(json))
  const length = (body.length + 3) & ~3
  const input = Buffer.from(bytes)
  const output = Buffer.concat([input.subarray(0, 20), body, Buffer.alloc(length - body.length, 32),
    input.subarray(20 + input.readUInt32LE(12))])
  output.writeUInt32LE(output.length, 8)
  output.writeUInt32LE(length, 12)
  return output
}

function canopy(bytes) {
  return patchJson(bytes, json => {
    const glass = json.materials.find(m => m.name === 'xwing_glass')
    glass.extensions = { ...glass.extensions, KHR_materials_ior: { ior: 1.376 },
      KHR_materials_clearcoat: { clearcoatFactor: 0.35, clearcoatRoughnessFactor: 0.06 } }
    json.extensionsUsed = [...new Set([...json.extensionsUsed, ...Object.keys(glass.extensions)])]
  })
}

// Source fighters face +Z. Restore the site's authored yaw before fitting.
// TIE hulls keep their native forward axis even where wings span more than their length.
function align(bytes, target, row) {
  const box = analyzeGlb(parseGlbJson(bytes)).bbox
  const turns = { awing: -1, vwing: -1, hyena: -1, cloudcar: 1, uwing: 2, vulture: 2, gonk: 1 }
  const angle = (turns[basename(row.key)] || 0) * Math.PI / 2
  const swap = Math.abs(angle) === Math.PI / 2
  const size = swap ? [...box.size].reverse() : box.size
  const scale = size.map((v, i) => target.size[i] / v)
  row.aspectMismatch = Math.max(...scale) / Math.min(...scale)
  check(row.aspectMismatch <= 2, 'aspect mismatch > 2')
  const centre = b => b.min.map((v, i) => (v + b.max[i]) / 2)
  const [x, y, z] = centre(box)
  const c = Math.cos(angle), s = Math.sin(angle)
  const rotated = [x * c + z * s, y, z * c - x * s]
  const translation = centre(target).map((v, i) => v - rotated[i] * scale[i])
  return patchJson(bytes, json => {
    const scene = json.scenes[0]
    const child = json.nodes.push({ children: scene.nodes, rotation: [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)] }) - 1
    scene.nodes = [json.nodes.push({ children: [child], scale, translation }) - 1]
  })
}

// The arsenal GLBs reference the original extraction tree. Bind the fixed
// material maps from the sibling weapons directory before binary decoding.
function weaponInput(job) {
  const dir = join(dirname(job.source), '../textures/weapons', basename(job.source, '.glb'))
  return patchJson(readFileSync(job.source), json => {
    const images = [], textures = []
    for (const m of json.materials) {
      const pbr = m.pbrMetallicRoughness
      for (const [slot, suffix] of [[pbr.baseColorTexture, 'albedo'], [m.normalTexture, 'normal_gl'],
        [pbr.metallicRoughnessTexture, 'orm']]) {
        if (!slot) continue
        const path = join(dir, m.name + '_' + suffix + '.png')
        const uri = 'data:image/png;base64,' + readFileSync(path).toString('base64')
        const source = images.push({ uri, name: m.name + '_' + suffix }) - 1
        slot.index = textures.push({ ...json.textures[slot.index], source }) - 1
        if (suffix === 'orm') m.occlusionTexture = { ...slot }
      }
    }
    json.images = images
    json.textures = textures
  })
}

async function encode(job, row) {
  const raw = job.key.endsWith('.lod1') ? weaponInput(job) : readFileSync(job.raw)
  const { buffer } = await optimizeGlbBuffer(raw, { maxTex: isTie(job.key) ? 2048 : 1024, maxMb: 120, meshopt: false })
  const doc = await io.readBinary(buffer)
  doc.setLogger(logger)
  const root = doc.getRoot()
  // Some source exports have skeletons. Only their static bind meshes go on site.
  if (root.listSkins().length) {
    for (const anim of root.listAnimations()) anim.dispose()
    // glTF bind-space positions ignore the skeleton's parent transforms.
    for (const node of root.listNodes()) if (node.getSkin()) {
      const mesh = node.getMesh()
      node.setMesh(null)
      root.listScenes()[0].addChild(doc.createNode(node.getName()).setMesh(mesh))
    }
    for (const skin of root.listSkins()) skin.dispose()
    for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) {
      for (const a of p.listSemantics()) if (/^(JOINTS|WEIGHTS)_/.test(a)) p.setAttribute(a, null)
    }
  }
  await doc.transform(dedup(), prune({ keepSolidTextures: true }))
  const count = analyzeGlb(parseGlbJson(buffer)).triangles
  if (count > row.triCap) {
    const target = row.triCap === 63600 ? 61000 : job.key.includes('sandcrawler') ? 117000 : 118000
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: target / count, error: 0.01 }))
  }
  // meshopt includes reorder and quantize.
  // Bake 4K enamel on unquantized UVs. Some collector tiles are smaller than the 2K hull maps.
  if (isTie(job.key)) {
    const interceptor = job.key === 'imperial/tie-interceptor'
    for (const texture of root.listTextures()) {
      const image = await sharp(texture.getImage()).resize(2048, 2048)
        .webp({ quality: interceptor ? 76 : 90, effort: 5 }).toBuffer()
      texture.setImage(image).setMimeType('image/webp').setURI('')
    }
    await fighter(doc, interceptor ? 74 : 84)
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  doc.createExtension(EXTTextureWebP).setRequired(true)
  if (isTie(job.key)) {
    row.maxTex = 4096
    return align(await io.writeBinary(doc), row.before.bbox, row)
  }
  const data = new Set(root.listMaterials().flatMap(m =>
    [m.getNormalTexture(), m.getMetallicRoughnessTexture(), m.getOcclusionTexture()]))
  const images = root.listTextures().map(t => [t, t.getImage(), data.has(t)])
  const steps = [[1024, 86], [768, 82], [512, 78], [384, 78], [256, 78]]
  for (const [width, quality] of steps) {
    for (const [texture, original, isData] of images) {
      const side = isData && width < 1024 ? Math.min(512, width) : width
      const image = await sharp(original).resize(side, side, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: quality + (isData ? 6 : 0), effort: 4 }).toBuffer()
      texture.setImage(image).setMimeType('image/webp').setURI('')
    }
    const bytes = await io.writeBinary(doc)
    row.maxTex = width
    row.candidateBytes = bytes.length
    if (bytes.length <= row.byteCap || width === 256) return align(bytes, row.before.bbox, row)
  }
}

async function replace(job) {
  const { key, file, backup, output } = job
  const row = { key, source: job.source, status: 'skipped' }
  rows.push(row)
  try {
    const original = existsSync(backup) ? backup : file
    const current = readFileSync(file)
    const bytes = readFileSync(original)
    check(current.equals(bytes) || (existsSync(output) && current.equals(readFileSync(output))), 'unrecognized changes since backup')
    row.before = await auditGlbFile(original)
    check(!row.before.skinCount && !parseGlbJson(current).json.skins?.length, 'protected skin')
    check(!job.error, job.error)
    if (key.endsWith('/turbolaser')) throw Error('complete PBR, preserve pitch and muzzle nodes')
    ;[row.byteCap, row.triCap] = limits(job)
    const candidate = job.special ? canopy(bytes) : await encode(job, row)
    const stage = join(temp, 'final-' + basename(output))
    writeFileSync(stage, candidate)
    if (key === 'universe/xwing-traffic') {
      await bakeFile(stage)
      check(await checkFile(stage), 'missing AO')
    }
    const after = row.candidate = await auditGlbFile(stage)
    const { json } = parseGlbJson(readFileSync(stage))
    check(!after.skinCount && after.chromeBugs === 0 && after.triangles > 0 && after.triangles <= row.triCap, 'geometry or PBR check')
    check(after.extensions.meshopt && json.scenes.length === 1, 'meshopt or scene check')
    check(json.images.every(i => i.mimeType === 'image/webp'), 'non-WebP image')
    for (const side of ['min', 'max']) {
      const delta = after.bbox[side].map((v, i) => v - row.before.bbox[side][i])
      check(Math.hypot(...delta) < 0.02, 'bounds ' + side)
    }
    if (key.startsWith('tatooine/')) {
      const metres = key.includes('homestead') ? 9 : key.includes('sandcrawler') ? 36 : 22
      check(Math.abs(Math.max(after.bbox.size[0], after.bbox.size[2]) / metres - 1) < 0.03, 'footprint')
    }
    if (key.endsWith('.lod1')) {
      check(after.bytes < row.before.bytes, 'original LOD smaller')
      check(after.triangles >= row.before.triangles, 'LOD detail loss')
    } else {
      const lod = file.replace('.glb', '.lod1.glb')
      if (existsSync(lod)) check(statSync(lod).size < 0.7 * after.bytes, 'companion LOD ratio')
    }
    check(after.bytes <= row.byteCap, 'byte cap')
    check(readFileSync(file).equals(current), 'concurrent edit')
    if (!existsSync(backup)) writeFileSync(backup, bytes, { flag: 'wx' })
    writeFileSync(output, readFileSync(stage))
    writeFileSync(file, readFileSync(output))
    row.status = job.special ? 'PBR only' : 'replaced'
    row.after = after
    row.after.path = file
  } catch (error) {
    row.reason = error.message
  }
  console.log(key, row.status, row.reason || row.after.bytes, row.candidateBytes || '')
}

try {
  await pool(jobs, 4, replace)
  for (const key of ['AT-AT', 'AT-ST', 'X-34 Landspeeder', '74-Z Speeder Bike']) {
    rows.push({ key, status: 'unmapped-not-in-site-public-models' })
  }
  writeFileSync(join(scratch, 'batch2_fleet_report.json'), JSON.stringify(rows, null, 2))
  console.table(rows.filter(r => r.before).map(({ key, before, after = before, status }) => ({
    key, MB: [before, after].map(a => (a.bytes / 1e6).toFixed(3)).join(' -> '),
    tris: before.triangles + ' -> ' + after.triangles, noN: after.missingNormal, noORM: after.missingOrm,
    'cc/sh/ior/opt': ['clearcoat', 'sheen', 'ior', 'meshopt'].map(k => +after.extensions[k]).join('/'),
    chromeBugs: after.chromeBugs, status,
  })))
} finally {
  if (!process.env.FLEET_TEMP) rmSync(temp, { recursive: true, force: true })
}
