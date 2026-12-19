import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { NodeIO, Primitive, PropertyType } from '@gltf-transform/core'
import {
  ALL_EXTENSIONS,
  EXTMeshoptCompression,
  KHRMaterialsClearcoat,
  KHRMaterialsIOR,
  KHRMaterialsSheen,
} from '@gltf-transform/extensions'
import {
  dedup,
  getGLPrimitiveCount,
  getTextureColorSpace,
  listTextureSlots,
  meshopt,
  metalRough,
  prune,
  reorder,
  simplifyPrimitive,
  weld,
} from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const MIRROR = /chrome|phasma|beskar|c3po|c-3po|gold[-_ ]mirror/i
const COAT = /armo[u]?r|plastoid|vader|obsidian|royal[-_ ]*guard|lacquer|naboo.*(?:yellow|n[-_ ]?1)|n[-_ ]?1.*(?:yellow|starfighter)/i
const SHEEN = /jedi|wool|linen|robe|cape|cloak|cloth|fabric/i
const WET_GLASS = /cornea|canop(?:y|ies)|windshield|cockpit.*(?:glass|tint)|(?:glass|tint).*cockpit/i
const GLASS = /(?:^|[_. -])glass(?=$|[_. -])/i
const COLOR_SLOTS = /color|emissive|^diffuseTexture$/i
const DIRECTX = /(?:^|[_. /\\-])(?:dx|directx)(?=$|[_. /\\-])/i
const OPENGL = /(?:^|[_. /\\-])(?:opengl|plus[-_ ]?y)(?=$|[_. /\\-])/i
const PACKED_ORM = /(?:^|[_. /\\-])orm(?=$|[_. /\\-])/i
const UNLIT = 'KHR_materials_unlit'
const TRIANGLE_MODES = new Set([
  Primitive.Mode.TRIANGLES, Primitive.Mode.TRIANGLE_STRIP, Primitive.Mode.TRIANGLE_FAN,
])
const MIB = 1024 ** 2

function textureLimit(outputName = '') {
  if (/\.far\.glb$/i.test(outputName)) return 512
  if (/\.lo\.glb$/i.test(outputName)) return 1024
  return 2048
}

function makeIO() {
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  })
}

function primitives(document) {
  return document.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives())
}

function triangles(primitive) {
  return TRIANGLE_MODES.has(primitive.getMode()) ? Math.max(0, getGLPrimitiveCount(primitive)) : 0
}

function extensionNames(document) {
  return document.getRoot().listExtensionsUsed().map((extension) => extension.extensionName).sort()
}

function snapshot(document) {
  return {
    triangles: primitives(document).reduce((sum, primitive) => sum + triangles(primitive), 0),
    textures: document.getRoot().listTextures().map((texture) => {
      const [width, height] = texture.getSize() ?? [null, null]
      return { name: texture.getName(), width, height, mimeType: texture.getMimeType() }
    }),
    extensions: extensionNames(document),
  }
}

function textureName(texture) {
  return texture ? texture.getName() || texture.getURI() : null
}

function materialReport(material) {
  return {
    name: material.getName(),
    metallicFactor: material.getMetallicFactor(),
    roughnessFactor: material.getRoughnessFactor(),
    emissiveFactor: material.getEmissiveFactor(),
    baseColorTexture: textureName(material.getBaseColorTexture()),
    normalTexture: textureName(material.getNormalTexture()),
    metallicRoughnessTexture: textureName(material.getMetallicRoughnessTexture()),
    occlusionTexture: textureName(material.getOcclusionTexture()),
    emissiveTexture: textureName(material.getEmissiveTexture()),
    extensions: material.listExtensions().map((extension) => extension.extensionName).sort(),
  }
}

function physicalMaterial(document, material) {
  const sourceName = material.getName()
  const name = sourceName.split(/_m_/i).at(-1).replace(/([a-z])([A-Z][a-z])/g, '$1_$2')
  const wetGlass = WET_GLASS.test(name) || (GLASS.test(name) && /(?:cockpit|naboo|n[-_ ]?1starfighter)/i.test(sourceName))
  const roughness = material.getRoughnessFactor()
  const metallic = material.getMetallicFactor()
  const hasMetallicRoughness = Boolean(material.getMetallicRoughnessTexture())
  const wasUnlit = Boolean(material.getExtension(UNLIT))
  material.setExtension(UNLIT, null)
  if (!hasMetallicRoughness && MIRROR.test(name)) {
    material.setMetallicFactor(1).setRoughnessFactor(roughness >= 0.035 && roughness <= 0.12 ? roughness : 0.06)
  } else if (!hasMetallicRoughness && metallic >= 0.99 && roughness <= 0.01) {
    material.setMetallicFactor(0.15).setRoughnessFactor(0.48)
  } else if (!hasMetallicRoughness && wasUnlit && metallic === 1 && roughness === 1) {
    material.setMetallicFactor(0).setRoughnessFactor(0.48)
  }

  if (COAT.test(name) && !wetGlass && !/droid|rubber/i.test(name) && !material.getExtension(KHRMaterialsClearcoat.EXTENSION_NAME)) {
    const coat = document.createExtension(KHRMaterialsClearcoat).createClearcoat()
    const lacquer = /vader|obsidian|royal[-_ ]*guard|lacquer|naboo/i.test(name)
    coat.setClearcoatFactor(lacquer ? 0.55 : 0.35).setClearcoatRoughnessFactor(lacquer ? 0.14 : 0.24)
    material.setExtension(KHRMaterialsClearcoat.EXTENSION_NAME, coat)
  }
  if (SHEEN.test(name) && !material.getExtension(KHRMaterialsSheen.EXTENSION_NAME)) {
    const sheen = document.createExtension(KHRMaterialsSheen).createSheen()
      .setSheenColorFactor([0.22, 0.22, 0.22]).setSheenRoughnessFactor(0.6)
    material.setExtension(KHRMaterialsSheen.EXTENSION_NAME, sheen)
  }
  if (wetGlass && !material.getExtension(KHRMaterialsIOR.EXTENSION_NAME)) {
    const ior = document.createExtension(KHRMaterialsIOR).createIOR().setIOR(1.376)
    material.setExtension(KHRMaterialsIOR.EXTENSION_NAME, ior)
  }
}

function imagePipeline(texture, data = false) {
  const image = texture.getImage()
  if (!image) throw new Error(`Texture "${textureName(texture)}" has no embedded image data`)
  return sharp(image, { ignoreIcc: data })
}

async function positiveY(document, texture, corrected) {
  if (!texture) return texture
  const hint = `${texture.getName()} ${texture.getURI()}`
  if (!DIRECTX.test(hint) || OPENGL.test(hint)) return texture
  if (corrected.has(texture)) return corrected.get(texture)

  const { data, info } = await imagePipeline(texture, true).raw().toBuffer({ resolveWithObject: true })
  if (info.channels < 3) throw new Error(`DirectX normal map "${textureName(texture)}" lacks RGB channels`)
  for (let offset = 1; offset < data.length; offset += info.channels) data[offset] = 255 - data[offset]
  const pipeline = sharp(data, { raw: info })
  const webp = texture.getMimeType() === 'image/webp'
  const image = await (webp ? pipeline.webp({ lossless: true }) : pipeline.png()).toBuffer()
  const copy = document.createTexture(`${texture.getName() || 'normal'}_opengl`)
    .setImage(image).setMimeType(webp ? 'image/webp' : 'image/png').setExtras(texture.getExtras())
  corrected.set(texture, copy)
  return copy
}

function packedSize(textures, cap) {
  const sizes = textures.filter(Boolean).map((texture) => texture.getSize())
  if (sizes.some((size) => !size)) return null
  const width = Math.max(...sizes.map((size) => size[0]))
  const height = Math.max(...sizes.map((size) => size[1]))
  const scale = Math.min(1, cap / Math.max(width, height))
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))]
}

async function rgbPixels(texture, width, height) {
  if (!texture) return null
  return imagePipeline(texture, true).removeAlpha().toColourspace('srgb')
    .resize(width, height, { fit: 'fill' }).raw().toBuffer()
}

async function packORM(document, material, cap) {
  const mr = material.getMetallicRoughnessTexture()
  const ao = material.getOcclusionTexture()
  if (ao === mr) return

  const mrInfo = material.getMetallicRoughnessTextureInfo()
  const aoInfo = material.getOcclusionTextureInfo()
  const alreadyPacked = mr && PACKED_ORM.test(`${mr.getName()} ${mr.getURI()}`)
  let packed = mr || ao
  if (ao || !alreadyPacked) {
    // GPU-compressed images need a dedicated decoder. Keep both source slots in that case.
    if ([mr, ao].some((texture) => texture?.getMimeType() === 'image/ktx2')) return
    const size = packedSize([mr, ao], cap)
    if (!size) throw new Error(`Cannot read ORM map dimensions for "${material.getName()}"`)
    const [width, height] = size
    const [mrPixels, aoPixels] = await Promise.all([
      rgbPixels(mr, width, height), rgbPixels(ao, width, height),
    ])
    const data = Buffer.allocUnsafe(width * height * 3)
    for (let offset = 0; offset < data.length; offset += 3) {
      data[offset] = aoPixels?.[offset] ?? (alreadyPacked ? mrPixels[offset] : 255)
      data[offset + 1] = mrPixels?.[offset + 1] ?? 255
      data[offset + 2] = mrPixels?.[offset + 2] ?? 255
    }
    const pipeline = sharp(data, { raw: { width, height, channels: 3 } })
    const webp = packed.getMimeType() === 'image/webp'
    const image = await (webp ? pipeline.webp({ lossless: true }) : pipeline.png()).toBuffer()
    packed = document.createTexture(`${material.getName() || 'material'}_ORM`)
      .setImage(image).setMimeType(webp ? 'image/webp' : 'image/png')
  }

  material.setMetallicRoughnessTexture(packed).setOcclusionTexture(packed)
  // Each slot samples the packed image with its original UV set, transforms, and sampler.
  if (!mrInfo) material.getMetallicRoughnessTextureInfo().copy(aoInfo)
  if (!aoInfo) material.getOcclusionTextureInfo().copy(mrInfo)
}

function isLosslessWebP(image) {
  const bytes = Buffer.from(image.buffer, image.byteOffset, image.byteLength)
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const chunk = bytes.toString('ascii', offset, offset + 4)
    if (chunk === 'VP8L') return true
    if (chunk === 'VP8 ' || chunk === 'ANIM') return false
    const size = bytes.readUInt32LE(offset + 4)
    offset += 8 + size + (size % 2)
  }
  return false
}

async function resizeTexture(texture, maxTex) {
  const mime = texture.getMimeType()
  const size = texture.getSize()
  if (!size || !texture.getImage()) throw new Error(`Cannot read embedded texture "${textureName(texture)}"`)
  const resize = Math.max(...size) > maxTex
  const data = listTextureSlots(texture).some((slot) => !COLOR_SLOTS.test(slot))
  if (mime === 'image/ktx2') {
    if (resize) throw new Error(`KTX2 texture "${textureName(texture)}" exceeds ${maxTex}px and requires a KTX2 transcoder`)
    return
  }
  const losslessWebP = mime === 'image/webp' && isLosslessWebP(texture.getImage())
  const recode = data && mime !== 'image/png' && !losslessWebP
  const calibrate = !data && getTextureColorSpace(texture) && (await imagePipeline(texture).metadata()).icc
  if (!resize && !recode && !calibrate) return

  let pipeline = imagePipeline(texture, data)
  if (resize) pipeline = pipeline.resize(maxTex, maxTex, { fit: 'inside', withoutEnlargement: true })
  if (calibrate) pipeline = pipeline.withIccProfile('srgb', { attach: false })
  if (mime === 'image/webp') pipeline = pipeline.webp({ lossless: data || losslessWebP, quality: 90 })
  else if (data || mime === 'image/png') pipeline = pipeline.png()
  else if (mime === 'image/jpeg') pipeline = pipeline.jpeg({ quality: 92, chromaSubsampling: '4:4:4' })
  else if (mime === 'image/avif') pipeline = pipeline.avif({ quality: 85, chromaSubsampling: '4:4:4' })
  else throw new Error(`Unsupported texture format ${mime} for "${textureName(texture)}"`)

  texture.setImage(await pipeline.toBuffer())
  if (data && mime !== 'image/webp') texture.setMimeType('image/png')
}

async function splitProfiledColorSlots(document) {
  const materials = document.getRoot().listMaterials()
  for (const texture of document.getRoot().listTextures()) {
    if (texture.getMimeType() === 'image/ktx2' || !getTextureColorSpace(texture)) continue
    if (!listTextureSlots(texture).some((slot) => !COLOR_SLOTS.test(slot))) continue
    if (!(await imagePipeline(texture).metadata()).icc) continue

    // A shared data slot must keep its raw channels when color slots convert to sRGB.
    const colorUsers = materials.filter((material) =>
      material.getBaseColorTexture() === texture || material.getEmissiveTexture() === texture)
    if (!colorUsers.length) continue
    const color = texture.clone().setName(`${textureName(texture) || 'texture'}_sRGB`)
    for (const material of colorUsers) {
      if (material.getBaseColorTexture() === texture) material.setBaseColorTexture(color)
      if (material.getEmissiveTexture() === texture) material.setEmissiveTexture(color)
    }
  }
}

async function normalizeMaterials(document, maxTex) {
  if (document.hasExtension('KHR_materials_pbrSpecularGlossiness')) await document.transform(metalRough())
  const corrected = new Map()
  for (const material of document.getRoot().listMaterials()) {
    physicalMaterial(document, material)
    material.setNormalTexture(await positiveY(document, material.getNormalTexture(), corrected))
    const coat = material.getExtension(KHRMaterialsClearcoat.EXTENSION_NAME)
    if (coat) coat.setClearcoatNormalTexture(await positiveY(document, coat.getClearcoatNormalTexture(), corrected))
    await packORM(document, material, maxTex)
  }
  document.disposeExtension(UNLIT)
  await splitProfiledColorSlots(document)
}

async function optimizeGeometry(document, compressed, low) {
  const root = document.getRoot()
  document.disposeExtension(EXTMeshoptCompression.EXTENSION_NAME)
  if (document.hasExtension('KHR_mesh_primitive_restart')) {
    throw new Error('Geometry optimization requires triangle indices without KHR_mesh_primitive_restart')
  }
  await document.transform(weld())
  if (low) {
    await MeshoptSimplifier.ready
    for (const primitive of primitives(document)) {
      // Keep small primitives, which often carry their own material or fine details.
      if (triangles(primitive) < 4) continue
      simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio: 0.5, error: 0.01, lockBorder: true })
    }
  }
  if (!root.listAccessors().length) return

  // Avoid re-normalizing quantized positions or applying quantization transforms to skins.
  const canQuantize = root.listMeshes().length && !root.listSkins().length
    && !document.hasExtension('KHR_mesh_quantization')
  if (compressed && canQuantize) {
    await document.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', cleanup: false }))
  } else {
    await document.transform(reorder({ encoder: MeshoptEncoder, target: compressed ? 'size' : 'performance' }))
    if (compressed) document.createExtension(EXTMeshoptCompression).setRequired(true)
  }
}

async function optimizeVariant(io, document, before, opts, maxTex, low) {
  await normalizeMaterials(document, maxTex)
  await optimizeGeometry(document, opts.meshopt, low)
  // Keep materials, their textures and extension data, and authored nodes. Prune discarded resources.
  await document.transform(prune({
    propertyTypes: [PropertyType.TEXTURE, PropertyType.ACCESSOR],
    keepAttributes: true, keepSolidTextures: true, keepExtras: true,
  }))
  for (const texture of document.getRoot().listTextures()) await resizeTexture(texture, maxTex)
  await document.transform(dedup({
    propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE], keepUniqueNames: true,
  }))

  const buffer = await io.writeBinary(document)
  const after = snapshot(document)
  const report = {
    beforeBytes: before.bytes,
    afterBytes: buffer.byteLength,
    beforeTriangles: before.triangles,
    afterTriangles: after.triangles,
    maxTex,
    texturesBefore: before.textures,
    texturesAfter: after.textures,
    extensions: after.extensions,
    preservedExtensions: before.extensions.filter((name) => after.extensions.includes(name)),
    materials: document.getRoot().listMaterials().map(materialReport),
  }

  if (opts.maxMb !== undefined) {
    report.maxBytes = Math.floor(opts.maxMb * MIB)
    if (report.afterBytes > report.maxBytes) {
      const label = low ? 'LOD GLB' : 'GLB'
      throw Object.assign(new Error(`${label} exceeds byte budget: ${report.afterBytes} bytes > ${report.maxBytes} bytes`), { report })
    }
  }
  return { buffer, report }
}

/** Optimize embedded GLB bytes. The optional low-detail variant has its own buffer and report. */
export async function optimizeGlbBuffer(input, { outputName, maxTex, maxMb, meshopt = true, emitLo = false } = {}) {
  if (!(input instanceof Uint8Array)) throw new TypeError('Expected GLB bytes as a Uint8Array or Buffer')
  if (maxTex !== undefined && (!Number.isSafeInteger(maxTex) || maxTex <= 0)) {
    throw new RangeError('maxTex must be a positive integer')
  }
  if (maxMb !== undefined && (!Number.isFinite(maxMb) || maxMb <= 0 || maxMb * MIB > Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('maxMb must be positive and within the safe byte range')
  }
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
  const io = makeIO()
  const document = await io.readBinary(input)
  const before = { ...snapshot(document), bytes: input.byteLength }
  const opts = { maxMb, meshopt }
  const primary = await optimizeVariant(io, document, before, opts, maxTex ?? textureLimit(outputName), false)
  const lo = emitLo
    ? await optimizeVariant(io, await io.readBinary(input), before, opts, Math.min(maxTex ?? 1024, 1024), true)
    : null
  return { ...primary, lo }
}

/** Optimize and validate all requested variants before writing either file. */
export async function optimizeGlbFile(inPath, outPath, opts = {}) {
  if (!/\.glb$/i.test(outPath)) throw new Error('Output path must end in .glb')
  const result = await optimizeGlbBuffer(await readFile(inPath), { ...opts, outputName: outPath })
  const loPath = result.lo ? outPath.replace(/\.glb$/i, '.lo.glb') : null
  await writeFile(outPath, result.buffer)
  if (result.lo) await writeFile(loPath, result.lo.buffer)
  return { ...result, outputPath: outPath, loPath }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      input: { type: 'string' },
      output: { type: 'string' },
      'max-tex': { type: 'string' },
      'max-mb': { type: 'string' },
      'emit-lo': { type: 'boolean' },
      'no-meshopt': { type: 'boolean' },
      help: { type: 'boolean' },
    },
  })
  const usage = 'Usage: node optimize-glb.mjs --input in.glb --output out.glb [--max-tex px] [--max-mb MiB] [--emit-lo] [--no-meshopt]'
  if (values.help) {
    console.log(usage)
    return
  }
  const [input, output] = values.input || values.output ? [values.input, values.output] : positionals
  if (!input || !output || (values.input || values.output ? positionals.length : positionals.length !== 2)) {
    throw new Error(usage)
  }
  const result = await optimizeGlbFile(input, output, {
    maxTex: values['max-tex'] === undefined ? undefined : Number(values['max-tex']),
    maxMb: values['max-mb'] === undefined ? undefined : Number(values['max-mb']),
    meshopt: !values['no-meshopt'],
    emitLo: values['emit-lo'],
  })
  console.log(`OPTIMIZE_OK ${JSON.stringify({ output, ...result.report, lo: result.lo && { output: result.loPath, ...result.lo.report } })}`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`OPTIMIZE_ERROR ${error.message}`)
    if (error.report) console.error(JSON.stringify(error.report))
    process.exitCode = 1
  })
}
