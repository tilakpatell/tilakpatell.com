// What stands on the land, for the page: every model the Houdini world places,
// as glTF cuts with meshopt and KTX2 maps, and every instance packed into
// 512 m cells (src/tatooine/models/pack.js). Reads what placements.py and
// meshes.py (hython) wrote under <shared>/web/_work/models/.
//
//   node scripts/tatooine/port/models/build.mjs [--version v001] [--only REGEX]
//        [--textures] [--jobs 6] [--publish]
//
// Out, <shared>/web/models/<version>/:
//   index.json                 models (cuts, errors, bounds, materials), cells, batches, sources
//   m/<safe key>/lod<i>.gltf   + lod<i>.bin   a cut: EXT_meshopt_compression, float positions,
//                                             its maps by URI from ../../tex/
//   tex/<hash>.ktx2            each source map once (UASTC, mipmapped; colour in sRGB, the rest linear)
//   cells/<cx>_<cz>.bin        the cell's instance records, model after model (index.json gives offsets)
//
// Houses placed once each (town/houses/*) are merged into 128 m blocks, a
// block one model drawn once (its tone per vertex), so Mos Eisley's 3,794
// houses are some 80 draws, not 3,794.

import { Document, Logger, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRTextureBasisu, KHRTextureTransform, ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { promisify } from 'node:util'
import { CELL, STRIDE, cellKey, cellOf, packCells, writeRecord } from '../../../../src/tatooine/models/pack.js'
import { basisuPath, encodeArgs } from '../../../ktx2.mjs'

const run = promisify(execFile)
const SHARED = resolve(process.env.TAT_SHARED ?? join(homedir(), 'tatooine-master'))
const WORK = join(SHARED, 'web', '_work', 'models')

const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => a.startsWith('--') ? [a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true] : null).filter(Boolean))
const VERSION = args.version ?? 'v001'
const OUT = join(SHARED, 'web', 'models', VERSION)
const ONLY = args.only ? new RegExp(args.only) : null
const JOBS = Number(args.jobs ?? 6)
const BLOCK = 128
const SKIP = /^(mos_eisley\/people\/|life\/scale\/)/

export const safe = (key) => key.replace(/[^A-Za-z0-9_.-]+/g, '__')
const sha = (s) => createHash('sha1').update(s).digest('hex').slice(0, 16)
const typed = (T, b) => new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
const isBatched = (key, row) => row.count === 1 && /^town\/houses\//.test(key)

// ---- geometry ----

function readGeo(key) {
  const d = join(WORK, 'geo', safe(key))
  if (!existsSync(join(d, 'mesh.json'))) return null
  const meta = JSON.parse(readFileSync(join(d, 'mesh.json'), 'utf8'))
  const f32 = (n) => (existsSync(join(d, n)) ? typed(Float32Array, readFileSync(join(d, n))) : null)
  const idx = typed(Uint32Array, readFileSync(join(d, 'idx.u32')))
  return { meta, pos: f32('pos.f32'), nrm: f32('nrm.f32'), uv: f32('uv.f32'), idx }
}

/** Every corner its own vertex in, shared vertices out: one welded vertex per equal (position, normal, uv). */
export function weld({ pos, nrm, uv, idx }) {
  const n = pos.length / 3
  const map = new Map()
  const remap = new Uint32Array(n)
  const keep = []
  const q = (v, s) => Math.round(v * s)
  for (let i = 0; i < n; i++) {
    let k = `${q(pos[i * 3], 1e4)},${q(pos[i * 3 + 1], 1e4)},${q(pos[i * 3 + 2], 1e4)}`
    if (nrm) k += `,${q(nrm[i * 3], 1e3)},${q(nrm[i * 3 + 1], 1e3)},${q(nrm[i * 3 + 2], 1e3)}`
    if (uv) k += `,${q(uv[i * 2], 1e5)},${q(uv[i * 2 + 1], 1e5)}`
    let j = map.get(k)
    if (j === undefined) {
      j = keep.length
      map.set(k, j)
      keep.push(i)
    }
    remap[i] = j
  }
  const m = keep.length
  const P = new Float32Array(m * 3)
  const N = nrm ? new Float32Array(m * 3) : null
  const U = uv ? new Float32Array(m * 2) : null
  keep.forEach((i, j) => {
    P.set(pos.subarray(i * 3, i * 3 + 3), j * 3)
    if (N) N.set(nrm.subarray(i * 3, i * 3 + 3), j * 3)
    if (U) U.set(uv.subarray(i * 2, i * 2 + 2), j * 2)
  })
  const I = new Uint32Array(idx.length)
  for (let i = 0; i < idx.length; i++) I[i] = remap[idx[i]]
  return { pos: P, nrm: N, uv: U, idx: I, remap }
}

/** Area-weighted vertex normals, shared across vertices at one position (smooth through uv seams). */
export function vertexNormals(pos, idx) {
  const n = pos.length / 3
  const key = new Map()
  const group = new Uint32Array(n)
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`
    let g = key.get(k)
    if (g === undefined) key.set(k, (g = key.size))
    group[i] = g
  }
  const acc = new Float64Array(key.size * 3)
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2]
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    for (const v of [idx[t], idx[t + 1], idx[t + 2]]) {
      const g = group[v] * 3
      acc[g] += nx; acc[g + 1] += ny; acc[g + 2] += nz
    }
  }
  const out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const g = group[i] * 3
    const l = Math.hypot(acc[g], acc[g + 1], acc[g + 2]) || 1
    out[i * 3] = acc[g] / l; out[i * 3 + 1] = acc[g + 1] / l; out[i * 3 + 2] = acc[g + 2] / l
  }
  return out
}

// The cuts, by the error each may take in metres (a cut is drawn while its
// error covers under a pixel, lod.js). Each is simplified from the one before,
// bounded by its error; a cut that saves under 30 % is skipped. From 15 cm on
// a model is seen too far for its maps: one primitive, each material's mean
// colour per vertex, simplified on the mesh welded by position alone (the
// flat cuts carry no uv or normal, and a scan's face-varying uv leaves every
// triangle its own island, which edge collapse cannot touch).
const CUTS = [0.003, 0.012, 0.05, 0.15, 0.5, 2, 8]
const FLAT_AT = 0.15
const MIN_TRIS = 12

/** The mesh's vertices welded by position alone: `map` from a vertex to its welded one, and their positions. */
export function shadowOf(pos) {
  const n = pos.length / 3
  const seen = new Map()
  const map = new Uint32Array(n)
  const keep = []
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 1e4)},${Math.round(pos[i * 3 + 1] * 1e4)},${Math.round(pos[i * 3 + 2] * 1e4)}`
    let j = seen.get(k)
    if (j === undefined) {
      j = keep.length
      seen.set(k, j)
      keep.push(i)
    }
    map[i] = j
  }
  const out = new Float32Array(keep.length * 3)
  keep.forEach((i, j) => out.set(pos.subarray(i * 3, i * 3 + 3), j * 3))
  return { pos: out, map }
}

/** Index buffers of each cut for each group, and each cut's error in metres. */
function cutsOf(geo, groups) {
  const total = groups.reduce((s, g) => s + g.count / 3, 0)
  const out = [{ parts: groups.map((g) => geo.idx.subarray(g.start, g.start + g.count)), error: 0, tris: total }]
  const shadow = shadowOf(geo.pos)
  for (const limit of CUTS) {
    const prev = out.at(-1)
    if (prev.tris <= MIN_TRIS * 2) break
    const flat = limit >= FLAT_AT
    const pos = flat ? shadow.pos : geo.pos
    const from = flat && !prev.flat ? prev.parts.map((p) => p.map((v) => shadow.map[v])) : prev.parts
    const parts = []
    let err = prev.error
    for (const src of from) {
      if (src.length < 3) {
        parts.push(new Uint32Array(0))
        continue
      }
      const [ix, e] = MeshoptSimplifier.simplify(src, pos, 3, 0, limit, flat ? ['ErrorAbsolute', 'Prune'] : ['ErrorAbsolute'])
      parts.push(ix)
      err = Math.max(err, e)
    }
    const tris = parts.reduce((s, p) => s + p.length / 3, 0)
    if (tris < MIN_TRIS) break
    if (tris > 0.7 * prev.tris && !(flat && !prev.flat)) continue
    out.push({ parts, error: Math.max(err, limit * 0.5), tris, flat })
  }
  out.shadow = shadow
  return out
}

// ---- a material's mean colour, for the flat far cuts ----

const means = new Map()
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
async function meanColour(m) {
  const f = m.textures?.color?.file
  const factor = m.baseColorFactor ?? [1, 1, 1, 1]
  if (!f || !existsSync(f)) return factor.slice(0, 3)
  if (!means.has(f)) {
    means.set(f, sharp(f, { limitInputPixels: false }).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer().then((px) => {
      const acc = [0, 0, 0]
      for (let i = 0; i < px.length; i += 3) for (let k = 0; k < 3; k++) acc[k] += toLinear(px[i + k] / 255)
      return acc.map((v) => v / (px.length / 3))
    }).catch(() => [0.5, 0.45, 0.4]))
  }
  const mc = await means.get(f)
  return mc.map((v, k) => v * factor[k])
}
// ---- textures ----

const texJobs = new Map() // file|role|cap -> { hash, file, role, cap }

function texRef(file, role, cap) {
  const st = existsSync(file) ? statSync(file) : null
  const hash = sha(`${file}|${role}|${cap}|${st?.mtimeMs ?? 0}`)
  texJobs.set(hash, { hash, file, role, cap })
  return `../../tex/${hash}.ktx2`
}

function combinedArm({ occlusion, roughness, metalness }, cap) {
  // separate grey maps become one ARM map (R occlusion, G roughness, B metalness) before encoding
  const files = [occlusion?.file, roughness?.file, metalness?.file]
  const hash = sha(`arm|${files.join('|')}|${cap}`)
  texJobs.set(hash, { hash, arm: files, role: 'arm', cap })
  return `../../tex/${hash}.ktx2`
}

async function encodeTexture(job) {
  const out = join(OUT, 'tex', `${job.hash}.ktx2`)
  if (existsSync(out)) return 'kept'
  const tmp = await mkdtemp(join(tmpdir(), 'tatm-'))
  try {
    const png = join(tmp, 'in.png')
    if (job.arm) {
      const chan = async (f) => {
        if (!f || !existsSync(f)) return null
        return sharp(f).greyscale().resize(job.cap, job.cap, { fit: 'inside', withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true })
      }
      const [o, r, m] = await Promise.all(job.arm.map((f) => chan(f)))
      const ref = r ?? o ?? m
      const { width, height } = ref.info
      const px = Buffer.alloc(width * height * 3)
      const at = (c, i, d) => (c && c.info.width === width && c.info.height === height ? c.data[i] : d)
      for (let i = 0; i < width * height; i++) {
        px[i * 3] = at(o, i, 255)
        px[i * 3 + 1] = at(r, i, 230)
        px[i * 3 + 2] = at(m, i, 0)
      }
      await sharp(px, { raw: { width, height, channels: 3 } }).png().toFile(png)
    } else {
      let img = sharp(job.file, { limitInputPixels: false }).resize(job.cap, job.cap, { fit: 'inside', withoutEnlargement: true })
      if (job.role !== 'color') img = img.removeAlpha()
      await img.png().toFile(png)
    }
    const role = job.role === 'color' ? 'color' : job.role === 'normal' ? 'normal' : 'arm'
    mkdirSync(dirname(out), { recursive: true })
    await run(basisuPath(), [...encodeArgs({ role }), '-file', png, '-output_file', out], { maxBuffer: 1 << 26 })
    return 'made'
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

// ---- materials ----

function materialSig(m) {
  const rest = { ...m }
  delete rest.name
  delete rest.path
  return sha(JSON.stringify(rest))
}

function buildMaterial(doc, m, cap, tone, textures) {
  const mat = doc.createMaterial(m.name ?? 'm')
  // one texture a map in a file: two with one URI would be renamed apart on write
  const ext = (uri, role) => {
    if (!textures.has(uri)) textures.set(uri, doc.createTexture(role).setURI(uri).setMimeType('image/ktx2').setImage(new Uint8Array(4)))
    return textures.get(uri)
  }
  const T = m.textures ?? {}
  const bc = m.baseColorFactor ?? [1, 1, 1, 1]
  mat.setBaseColorFactor(bc)
  mat.setRoughnessFactor(m.roughnessFactor ?? (T.roughness || T.orm ? 1 : 0.85))
  mat.setMetallicFactor(m.metallicFactor ?? (T.metalness || T.orm ? 1 : 0))
  const transform = (info, t) => {
    if (t?.projected && info) {
      const tr = doc.createExtension(KHRTextureTransform).createTransform().setScale([t.projected, t.projected])
      info.setExtension('KHR_texture_transform', tr)
    }
  }
  if (T.color) {
    mat.setBaseColorTexture(ext(texRef(T.color.file, 'color', cap), 'color'))
    transform(mat.getBaseColorTextureInfo(), T.color)
  }
  if (T.normal) {
    mat.setNormalTexture(ext(texRef(T.normal.file, 'normal', cap), 'normal'))
    mat.setNormalScale(T.normal.scale ?? 1)
    transform(mat.getNormalTextureInfo(), T.normal)
  }
  const sameOrm = T.orm || (T.roughness && T.metalness && T.roughness.file === T.metalness.file)
  if (sameOrm) {
    const f = (T.orm ?? T.roughness).file
    const t = ext(texRef(f, 'arm', cap), 'arm')
    mat.setMetallicRoughnessTexture(t)
    if (T.orm || T.occlusion?.file === f) mat.setOcclusionTexture(t)
    transform(mat.getMetallicRoughnessTextureInfo(), T.orm ?? T.roughness)
  } else if (T.roughness || T.metalness || T.occlusion) {
    const t = ext(combinedArm(T, cap), 'arm')
    mat.setMetallicRoughnessTexture(t)
    if (T.occlusion) mat.setOcclusionTexture(t)
    if (!T.metalness) mat.setMetallicFactor(m.metallicFactor ?? 0)
    transform(mat.getMetallicRoughnessTextureInfo(), T.roughness ?? T.metalness)
  }
  mat.setExtras({ usd: { kind: m.kind, path: m.path, ...(m.extras ?? {}) }, sig: materialSig(m), ...(tone ? { tone } : {}) })
  return mat
}

// ---- one cut to .gltf + .bin ----

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })

async function writeCut(file, geo, parts, materials, cap, { color, tone } = {}) {
  const doc = new Document().setLogger(new Logger(Logger.Verbosity.WARN))
  const buffer = doc.createBuffer()
  doc.createExtension(KHRTextureBasisu).setRequired(true)
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
  // only the vertices this cut uses
  const used = new Int32Array(geo.pos.length / 3).fill(-1)
  let m = 0
  for (const p of parts) for (const v of p) if (used[v] < 0) used[v] = m++
  const pick = (src, k) => {
    if (!src) return null
    const out = new Float32Array(m * k)
    for (let v = 0; v < used.length; v++) if (used[v] >= 0) out.set(src.subarray(v * k, v * k + k), used[v] * k)
    return out
  }
  const pos = doc.createAccessor().setType('VEC3').setArray(pick(geo.pos, 3)).setBuffer(buffer)
  const nrm = doc.createAccessor().setType('VEC3').setArray(pick(geo.nrm, 3)).setBuffer(buffer)
  const uv = geo.uv ? doc.createAccessor().setType('VEC2').setArray(pick(geo.uv, 2)).setBuffer(buffer) : null
  const col = color ? doc.createAccessor().setType('VEC3').setArray(pick(color, 3)).setBuffer(buffer) : null
  const mesh = doc.createMesh('m')
  const mats = new Map()
  const textures = new Map()
  parts.forEach((p, gi) => {
    if (!p.length) return
    const mi = geo.groupMaterial[gi]
    if (!mats.has(mi)) mats.set(mi, buildMaterial(doc, materials[mi], cap, tone, textures))
    const ix = new Uint32Array(p.length)
    for (let i = 0; i < p.length; i++) ix[i] = used[p[i]]
    const prim = doc.createPrimitive().setAttribute('POSITION', pos).setAttribute('NORMAL', nrm).setMaterial(mats.get(mi))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(m < 65536 ? Uint16Array.from(ix) : ix).setBuffer(buffer))
    if (uv) prim.setAttribute('TEXCOORD_0', uv)
    if (col) prim.setAttribute('COLOR_0', col)
    mesh.addPrimitive(prim)
  })
  doc.createScene().addChild(doc.createNode('m').setMesh(mesh))
  await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'performance' }), quantize({ pattern: /^(NORMAL|TEXCOORD_0|COLOR_0)$/ }))
  const { json, resources } = await io.writeJSON(doc, { format: 'gltf', basename: file.split(/[\\/]/).pop().replace(/\.gltf$/, '') })
  mkdirSync(dirname(file), { recursive: true })
  for (const [uri, data] of Object.entries(resources)) if (uri.endsWith('.bin')) writeFileSync(join(dirname(file), uri), data)
  writeFileSync(file, JSON.stringify(json))
}

// a far cut: every group in one primitive, each group's mean colour per vertex, one plain material
const FAR = { name: 'far', kind: 'far', baseColorFactor: [1, 1, 1, 1], roughnessFactor: 0.92, metallicFactor: 0 }
async function writeFlat(file, pos, parts, materials, groupMaterial) {
  const n = pos.length / 3
  const color = new Float32Array(n * 3).fill(0.4)
  for (const [gi, p] of parts.entries()) {
    const mc = await meanColour(materials[groupMaterial[gi]])
    for (const v of p) color.set(mc, v * 3)
  }
  const all = new Uint32Array(parts.reduce((s, p) => s + p.length, 0))
  let o = 0
  for (const p of parts) { all.set(p, o); o += p.length }
  await writeCut(file, { pos, nrm: vertexNormals(pos, all), uv: null, groupMaterial: [0] }, [all], [FAR], 0, { color })
}

function groupMaterials(meta) {
  return meta.groups.map((g) => g.material)
}

function bounds(pos) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k])
  }
  return [lo, hi]
}

// map size by how a model is seen: heroes and film models close up get 4K, scatter and tiled maps 2K
// (the game's palaces bring hundreds of small maps each, seen from hundreds of metres: 1K)
const capOf = (key, row) => (/^models\/bf_jabba_palace/.test(key) ? 1024 : row.count > 2000 || /^(models\/(sandstone|cap|talus|boulder)|region\/plants)/.test(key) ? 2048 : 4096)

async function buildModel(key, row) {
  const g = readGeo(key)
  if (!g) return null
  const welded = weld(g)
  welded.nrm ??= vertexNormals(welded.pos, welded.idx)
  // groups survive the weld (indices keep their order)
  const groups = g.meta.groups.map((x) => ({ start: x.start, count: x.count }))
  welded.groupMaterial = groupMaterials(g.meta)
  const cuts = cutsOf(welded, groups)
  const dir = join(OUT, 'm', safe(key))
  const cap = capOf(key, row)
  for (const [i, c] of cuts.entries()) {
    if (c.flat) await writeFlat(join(dir, `lod${i}.gltf`), cuts.shadow.pos, c.parts, g.meta.materials, welded.groupMaterial)
    else await writeCut(join(dir, `lod${i}.gltf`), welded, c.parts, g.meta.materials, cap, { tone: g.meta.tone })
  }
  const [lo, hi] = bounds(welded.pos)
  return {
    dir: `m/${safe(key)}`,
    cuts: cuts.map((c, i) => ({ file: `m/${safe(key)}/lod${i}.gltf`, tris: c.tris, error: c.error, ...(c.flat ? { flat: true } : {}) })),
    bounds: [lo, hi],
    radius: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2,
    materials: g.meta.materials.map(materialSig),
  }
}

// ---- the town's houses, merged a 128 m block at a time ----

function rowsOf(row) {
  return typed(Float32Array, readFileSync(join(WORK, row.raw)))
}

async function buildBatches(models) {
  const blocks = new Map()
  for (const [key, row] of models) {
    const m = rowsOf(row)
    const [bx, bz] = cellOf(m[9], m[11], BLOCK)
    const k = `${bx}_${bz}`
    if (!blocks.has(k)) blocks.set(k, { bx, bz, items: [] })
    blocks.get(k).items.push({ key, row, m })
  }
  const out = {}
  for (const [k, b] of blocks) {
    const ox = b.bx * BLOCK, oz = b.bz * BLOCK
    const P = [], N = [], U = [], C = [], byMat = new Map(), materials = []
    let base = 0
    let hasUv = false
    for (const it of b.items) {
      const g = readGeo(it.key)
      if (!g) continue
      const w = weld(g)
      w.nrm ??= vertexNormals(w.pos, w.idx)
      const m = it.m
      const n = w.pos.length / 3
      const p = new Float32Array(n * 3), nn = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) {
        const x = w.pos[i * 3], y = w.pos[i * 3 + 1], z = w.pos[i * 3 + 2]
        p[i * 3] = x * m[0] + y * m[3] + z * m[6] + m[9] - ox
        p[i * 3 + 1] = x * m[1] + y * m[4] + z * m[7] + m[10]
        p[i * 3 + 2] = x * m[2] + y * m[5] + z * m[8] + m[11] - oz
        const a = w.nrm[i * 3], bb = w.nrm[i * 3 + 1], c = w.nrm[i * 3 + 2]
        const nx = a * m[0] + bb * m[3] + c * m[6], ny = a * m[1] + bb * m[4] + c * m[7], nz = a * m[2] + bb * m[5] + c * m[8]
        const l = Math.hypot(nx, ny, nz) || 1
        nn[i * 3] = nx / l; nn[i * 3 + 1] = ny / l; nn[i * 3 + 2] = nz / l
      }
      P.push(p); N.push(nn)
      U.push(w.uv ?? new Float32Array(n * 2))
      hasUv ||= !!w.uv
      const tone = g.meta.tone ?? it.row.tone ?? [1, 1, 1]
      const c = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) c.set(tone, i * 3)
      C.push(c)
      const uvs = U.at(-1)
      const scaled = new Uint8Array(n)
      g.meta.groups.forEach((gr) => {
        // each house projects the same scans at its own scale: baked into its uv, so the town's houses share
        // one material a set of maps and a block is a few draws, not one a house
        const own = g.meta.materials[gr.material]
        const s = own.textures?.color?.projected
        const mat = s ? { name: own.name, kind: own.kind, textures: { color: { file: own.textures.color.file } }, baseColorFactor: own.baseColorFactor, roughnessFactor: own.roughnessFactor, metallicFactor: own.metallicFactor } : own
        if (s) for (let i = gr.start; i < gr.start + gr.count; i++) {
          const v = w.idx[i]
          if (scaled[v]) continue
          scaled[v] = 1
          uvs[v * 2] *= s
          uvs[v * 2 + 1] *= s
        }
        const sig = materialSig(mat)
        if (!byMat.has(sig)) { byMat.set(sig, []); materials.push(mat) }
        const ix = w.idx.subarray(gr.start, gr.start + gr.count)
        const shifted = new Uint32Array(ix.length)
        for (let i = 0; i < ix.length; i++) shifted[i] = ix[i] + base
        byMat.get(sig).push(shifted)
      })
      base += n
    }
    if (!base) continue
    const cat = (list) => {
      const o = new Float32Array(list.reduce((s, a) => s + a.length, 0))
      let at = 0
      for (const a of list) { o.set(a, at); at += a.length }
      return o
    }
    const geo = { pos: cat(P), nrm: cat(N), uv: hasUv ? cat(U) : null }
    const sigs = [...byMat.keys()]
    const idxParts = sigs.map((s) => byMat.get(s))
    const all = []
    const groups = []
    let at = 0
    for (const parts of idxParts) {
      const len = parts.reduce((s, a) => s + a.length, 0)
      groups.push({ start: at, count: len })
      for (const a of parts) all.push(a)
      at += len
    }
    const idx = new Uint32Array(at)
    let o = 0
    for (const a of all) { idx.set(a, o); o += a.length }
    geo.idx = idx
    geo.groupMaterial = sigs.map((_, i) => i)
    const cuts = cutsOf(geo, groups)
    const key = `batch/houses/${k}`
    const dir = join(OUT, 'm', safe(key))
    for (const [i, c] of cuts.entries()) {
      if (c.flat) await writeFlat(join(dir, `lod${i}.gltf`), cuts.shadow.pos, c.parts, materials, geo.groupMaterial)
      else await writeCut(join(dir, `lod${i}.gltf`), geo, c.parts, materials, 4096)
    }
    const [lo, hi] = bounds(geo.pos)
    out[key] = {
      batch: true,
      houses: b.items.map((x) => x.key),
      origin: [ox, 0, oz],
      dir: `m/${safe(key)}`,
      cuts: cuts.map((c, i) => ({ file: `m/${safe(key)}/lod${i}.gltf`, tris: c.tris, error: c.error, ...(c.flat ? { flat: true } : {}) })),
      bounds: [lo, hi],
      radius: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2,
      materials: materials.map(materialSig),
    }
    console.log(`batch ${k}: ${b.items.length} houses, ${cuts[0].tris} triangles`)
  }
  return out
}

// ---- cells ----

function writeCells(index, instanced, batches) {
  const cells = new Map() // cellKey -> [{ key, bytes }]
  const add = (k, key, bytes) => {
    if (!cells.has(k)) cells.set(k, [])
    cells.get(k).push({ key, bytes })
  }
  for (const [key, row] of instanced) {
    const packed = packCells(rowsOf(row))
    for (const [k, bytes] of packed) add(k, key, bytes)
  }
  for (const [key, b] of Object.entries(batches)) {
    const bytes = new Uint8Array(STRIDE)
    writeRecord(new DataView(bytes.buffer), 0, { p: b.origin, q: [0, 0, 0, 1], s: [1, 1, 1] }, 0)
    add(cellKey(...cellOf(b.origin[0] + 1, b.origin[2] + 1)), key, bytes)
  }
  mkdirSync(join(OUT, 'cells'), { recursive: true })
  index.cells = {}
  for (const [k, list] of cells) {
    const total = list.reduce((s, x) => s + x.bytes.byteLength, 0)
    const buf = new Uint8Array(total)
    const sections = []
    let at = 0
    for (const x of list) {
      buf.set(x.bytes, at)
      sections.push([x.key, at / STRIDE, x.bytes.byteLength / STRIDE])
      at += x.bytes.byteLength
    }
    const [cx, cz] = k.split(',').map(Number)
    const file = `cells/${cx}_${cz}.bin`
    writeFileSync(join(OUT, file), buf)
    index.cells[k] = { file, count: total / STRIDE, models: sections }
  }
}

// ---- main ----

async function pool(items, n, fn) {
  const out = []
  let i = 0
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) {
      const j = i++
      out[j] = await fn(items[j], j)
    }
  }))
  return out
}

async function main() {
  await MeshoptEncoder.ready
  await MeshoptSimplifier.ready
  const src = JSON.parse(readFileSync(join(WORK, 'sources.json'), 'utf8'))
  mkdirSync(OUT, { recursive: true })
  const idxFile = join(OUT, 'index.json')
  const index = existsSync(idxFile) ? JSON.parse(readFileSync(idxFile, 'utf8')) : { models: {} }
  index.version = VERSION
  index.cell = CELL
  index.stride = STRIDE
  index.frame = 'stage frame: x east, y up, z = -north, metres'
  index.sources = src.sources
  // the grey scale figures (the town's and the stage's) give way to the walking person (people.js, person.mjs)
  for (const k of Object.keys(index.models)) if (SKIP.test(k)) delete index.models[k]
  const all = Object.entries(src.models).filter(([k]) => !SKIP.test(k) && (!ONLY || ONLY.test(k)))
  const instanced = all.filter(([k, r]) => !isBatched(k, r))
  const batched = all.filter(([k, r]) => isBatched(k, r))
  let done = 0
  for (const [key, row] of instanced) {
    const t0 = Date.now()
    const prev = index.models[key]
    const geoFile = join(WORK, 'geo', safe(key), 'mesh.json')
    if (!args.force && prev?.cuts && prev.maps && existsSync(geoFile) && prev.cuts.every((c) => existsSync(join(OUT, c.file)) && statSync(join(OUT, c.file)).mtimeMs > statSync(geoFile).mtimeMs)) {
      for (const j of prev.maps) texJobs.set(j.hash, j)
      Object.assign(prev, { count: row.count, from: row.from })
      done++
      continue
    }
    const before = new Set(texJobs.keys())
    try {
      const m = await buildModel(key, row)
      if (m) m.maps = [...texJobs.values()].filter((j) => !before.has(j.hash))
      if (m) index.models[key] = { ...m, count: row.count, from: row.from }
      else console.log(`${key}: no geometry (meshes.py)`)
    } catch (e) {
      console.log(`${key}: FAILED ${e.stack ?? e}`)
    }
    if (done % 10 === 9) writeFileSync(idxFile, JSON.stringify(index, null, 1))
    if (++done % 20 === 0 || Date.now() - t0 > 20000) console.log(`[${done}/${instanced.length}] ${key} ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  }
  if (batched.length) Object.assign(index.models, await buildBatches(batched))
  const batches = Object.fromEntries(Object.entries(index.models).filter(([, m]) => m.batch))
  writeCells(index, Object.entries(src.models).filter(([k, r]) => !isBatched(k, r) && index.models[k]), batches)
  writeFileSync(idxFile, JSON.stringify(index, null, 1))
  console.log(`${Object.keys(index.models).length} models, ${Object.keys(index.cells).length} cells, ${texJobs.size} maps`)
  writeFileSync(join(OUT, 'textures.json'), JSON.stringify([...texJobs.values()], null, 1))
  if (args.textures) {
    const jobs = [...texJobs.values()]
    let n = 0
    await pool(jobs, JOBS, async (j) => {
      try {
        const r = await encodeTexture(j)
        if (++n % 10 === 0 || r === 'made') console.log(`map ${n}/${jobs.length} ${r} ${j.file ?? 'arm'}`)
      } catch (e) {
        console.log(`map FAILED ${j.file}: ${e.message}`)
      }
    })
  }
  writeFileSync(join(OUT, 'textures.json'), JSON.stringify([...texJobs.values()], null, 1))
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) main()
