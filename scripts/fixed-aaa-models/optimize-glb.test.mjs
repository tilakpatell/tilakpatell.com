import { Document, NodeIO } from '@gltf-transform/core'
import {
  ALL_EXTENSIONS,
  KHRMaterialsClearcoat,
  KHRMaterialsEmissiveStrength,
  KHRMaterialsIOR,
  KHRMaterialsSheen,
  KHRMaterialsSpecular,
  KHRMaterialsUnlit,
  KHRTextureTransform,
} from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import { beforeAll, expect, test } from 'vitest'
import { optimizeGlbBuffer } from './optimize-glb.mjs'

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder })

beforeAll(async () => {
  await MeshoptDecoder.ready
})

function fixture() {
  const doc = new Document()
  return { doc, buffer: doc.createBuffer(), scene: doc.createScene() }
}

function addGrid({ doc, buffer, scene }, material, side = 2) {
  const positions = []
  const normals = []
  const uvs = []
  const indices = []
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      positions.push(x, y, 0)
      normals.push(0, 0, 1)
      uvs.push(x / (side - 1), y / (side - 1))
      if (x < side - 1 && y < side - 1) {
        const vertex = x + side * y
        indices.push(vertex, vertex + 1, vertex + side, vertex + 1, vertex + side + 1, vertex + side)
      }
    }
  }
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  const primitive = doc.createPrimitive()
    .setAttribute('POSITION', accessor('VEC3', new Float32Array(positions)))
    .setAttribute('NORMAL', accessor('VEC3', new Float32Array(normals)))
    .setAttribute('TEXCOORD_0', accessor('VEC2', new Float32Array(uvs)))
    .setIndices(accessor('SCALAR', new Uint16Array(indices)))
    .setMaterial(material)
  scene.addChild(doc.createNode(material.getName()).setMesh(doc.createMesh().addPrimitive(primitive)))
}

async function texture(doc, name, rgb, format = 'png', [width, height] = [32, 16]) {
  const pixels = Buffer.alloc(width * height * 3)
  for (let offset = 0; offset < pixels.length; offset += 3) pixels.set(rgb, offset)
  const image = await sharp(pixels, { raw: { width, height, channels: 3 } })
    .toFormat(format, { lossless: true })
    .toBuffer()
  return doc.createTexture(name).setImage(image).setMimeType(`image/${format}`)
}

function readMaterials(buffer) {
  return io.readBinary(buffer).then((doc) =>
    Object.fromEntries(doc.getRoot().listMaterials().map((material) => [material.getName(), material])))
}

async function firstPixel(texture) {
  const pixels = await sharp(texture.getImage()).removeAlpha().toColourspace('srgb').raw().toBuffer()
  return [...pixels.subarray(0, 3)]
}

test('preserves authored PBR extensions, factors, and embedded maps through resize', async () => {
  const source = fixture()
  const { doc } = source
  const base = await texture(doc, 'paint_albedo', [210, 18, 23], 'webp')
  const normal = await texture(doc, 'paint_normal', [128, 140, 245], 'webp')
  const orm = await texture(doc, 'paint_orm', [204, 90, 31])
  const emissive = await texture(doc, 'paint_emissive', [121, 38, 7])
  const material = doc.createMaterial('Royal Guard lacquer')
    .setBaseColorTexture(base)
    .setNormalTexture(normal)
    .setNormalScale(0.7)
    .setOcclusionTexture(orm)
    .setOcclusionStrength(0.8)
    .setMetallicRoughnessTexture(orm)
    .setMetallicFactor(0.75)
    .setRoughnessFactor(0.6)
    .setEmissiveTexture(emissive)
    .setEmissiveFactor([0.4, 0.2, 0.1])
  const preserved = [
    [KHRMaterialsClearcoat, 'createClearcoat', 'setClearcoatFactor', 'getClearcoatFactor', 0.77],
    [KHRMaterialsSheen, 'createSheen', 'setSheenRoughnessFactor', 'getSheenRoughnessFactor', 0.53],
    [KHRMaterialsIOR, 'createIOR', 'setIOR', 'getIOR', 1.42],
    [KHRMaterialsSpecular, 'createSpecular', 'setSpecularFactor', 'getSpecularFactor', 0.56],
    [KHRMaterialsEmissiveStrength, 'createEmissiveStrength', 'setEmissiveStrength', 'getEmissiveStrength', 2.5],
  ]
  for (const [Extension, create, set, , value] of preserved) {
    material.setExtension(Extension.EXTENSION_NAME, doc.createExtension(Extension)[create]()[set](value))
  }
  addGrid(source, material)

  const input = await io.writeBinary(doc)
  const result = await optimizeGlbBuffer(input, { maxTex: 8 })
  const output = (await readMaterials(result.buffer))[material.getName()]

  for (const [Extension, , , get, value] of preserved) {
    expect(output.getExtension(Extension.EXTENSION_NAME)[get]()).toBeCloseTo(value)
    expect(result.report.preservedExtensions).toContain(Extension.EXTENSION_NAME)
  }
  expect(output.getEmissiveFactor()).toEqual([0.4, 0.2, 0.1])
  expect(output.getNormalScale()).toBeCloseTo(0.7)
  expect(output.getOcclusionStrength()).toBeCloseTo(0.8)
  expect(output.getMetallicFactor()).toBeCloseTo(0.75)
  expect(output.getRoughnessFactor()).toBeCloseTo(0.6)
  expect(output.getMetallicRoughnessTexture()).toBe(output.getOcclusionTexture())
  const maps = [
    [output.getBaseColorTexture(), 'image/webp'],
    [output.getNormalTexture(), 'image/webp', [128, 140, 245]],
    [output.getMetallicRoughnessTexture(), 'image/png', [204, 90, 31]],
    [output.getEmissiveTexture(), 'image/png', [121, 38, 7]],
  ]
  for (const [map, mime, pixel] of maps) {
    expect(map.getSize()).toEqual([8, 4])
    expect(map.getMimeType()).toBe(mime)
    if (pixel) expect(await firstPixel(map)).toEqual(pixel)
  }
  expect(result.report.beforeBytes).toBe(input.byteLength)
  expect(result.report.afterBytes).toBe(result.buffer.byteLength)
  expect(result.report.beforeTriangles).toBe(2)
  expect(result.report.afterTriangles).toBe(2)
})

test('repairs chrome accidents and applies physical defaults by material name', async () => {
  const source = fixture()
  const { doc } = source
  const armor = doc.createMaterial('plastoid armor').setMetallicFactor(1).setRoughnessFactor(0)
  const chrome = doc.createMaterial('Phasma chrome').setMetallicFactor(1).setRoughnessFactor(0)
  const robe = doc.createMaterial('Jedi linen robe')
  const canopy = doc.createMaterial('tinted cockpit canopy')
  const textured = doc.createMaterial('paint with sourced ORM').setMetallicFactor(1).setRoughnessFactor(0)
    .setMetallicRoughnessTexture(await texture(doc, 'paint_orm', [255, 70, 44]))
  robe.setExtension('KHR_materials_unlit', doc.createExtension(KHRMaterialsUnlit).createUnlit())
  for (const material of [armor, chrome, robe, canopy, textured]) addGrid(source, material)

  const result = await optimizeGlbBuffer(await io.writeBinary(doc), { meshopt: false })
  const output = await readMaterials(result.buffer)
  const paint = output[armor.getName()]
  const mirror = output[chrome.getName()]
  const wool = output[robe.getName()]
  const sourcedOrm = output[textured.getName()]
  expect(paint.getMetallicFactor()).toBeCloseTo(0.15)
  expect(paint.getRoughnessFactor()).toBeCloseTo(0.48)
  expect(paint.getExtension('KHR_materials_clearcoat').getClearcoatFactor()).toBeGreaterThan(0)
  expect(mirror.getMetallicFactor()).toBe(1)
  expect(mirror.getRoughnessFactor()).toBeCloseTo(0.06)
  expect(wool.getExtension('KHR_materials_sheen').getSheenColorFactor().some((value) => value > 0)).toBe(true)
  expect(wool.getExtension('KHR_materials_unlit')).toBeNull()
  expect(output[canopy.getName()].getExtension('KHR_materials_ior').getIOR()).toBeCloseTo(1.376, 4)
  expect(sourcedOrm.getRoughnessFactor()).toBe(0)
  expect(sourcedOrm.getOcclusionTexture()).toBe(sourcedOrm.getMetallicRoughnessTexture())
  expect(await firstPixel(sourcedOrm.getOcclusionTexture())).toEqual([255, 70, 44])
  expect(result.report.extensions).not.toContain('EXT_meshopt_compression')
})

test('packs separate AO and metallic-roughness while preserving per-slot sampling', async () => {
  const source = fixture()
  const { doc } = source
  const ao = await texture(doc, 'ao', [196, 27, 32])
  const mr = await texture(doc, 'mr', [35, 82, 143])
  const packed = doc.createMaterial('same sampler').setOcclusionTexture(ao).setMetallicRoughnessTexture(mr)
  const separate = doc.createMaterial('different sampler').setOcclusionTexture(ao).setMetallicRoughnessTexture(mr)
  const transform = doc.createExtension(KHRTextureTransform).createTransform().setOffset([0.25, 0.5])
  separate.getOcclusionTextureInfo().setWrapS(33071).setExtension('KHR_texture_transform', transform)
  addGrid(source, packed)
  addGrid(source, separate)

  const result = await optimizeGlbBuffer(await io.writeBinary(doc), { maxTex: 16 })
  const output = await readMaterials(result.buffer)
  const shared = output[packed.getName()]
  const distinct = output[separate.getName()]
  expect(shared.getOcclusionTexture()).toBe(shared.getMetallicRoughnessTexture())
  expect(await firstPixel(shared.getOcclusionTexture())).toEqual([196, 82, 143])
  expect(distinct.getOcclusionTexture()).toBe(distinct.getMetallicRoughnessTexture())
  expect(distinct.getOcclusionTextureInfo().getWrapS()).toBe(33071)
  expect(distinct.getMetallicRoughnessTextureInfo().getWrapS()).toBe(10497)
  expect(distinct.getOcclusionTextureInfo().getExtension('KHR_texture_transform').getOffset()).toEqual([0.25, 0.5])
  expect(distinct.getMetallicRoughnessTextureInfo().getExtension('KHR_texture_transform')).toBeNull()
  expect(await firstPixel(distinct.getOcclusionTexture())).toEqual([196, 82, 143])
})

test('flips only the DirectX normal green channel and avoids a second flip on reoptimization', async () => {
  const source = fixture()
  const { doc } = source
  const original = await texture(doc, 'panel_normal_dx', [124, 50, 240])
  const material = doc.createMaterial('panel').setBaseColorTexture(original).setNormalTexture(original)
  addGrid(source, material)

  const input = await io.writeBinary(doc)
  const optimized = await optimizeGlbBuffer(input, { maxTex: 16 })
  const repeated = await optimizeGlbBuffer(optimized.buffer, { maxTex: 16 })
  for (const buffer of [optimized.buffer, repeated.buffer]) {
    const panel = (await readMaterials(buffer)).panel
    expect(await firstPixel(panel.getBaseColorTexture())).toEqual([124, 50, 240])
    expect(await firstPixel(panel.getNormalTexture())).toEqual([124, 205, 240])
  }
})

test('encodes JPEG normal and ORM data losslessly even when the textures fit', async () => {
  const source = fixture()
  const { doc } = source
  const normal = await texture(doc, 'panel_normal', [128, 130, 250], 'jpeg')
  const orm = await texture(doc, 'panel_orm', [193, 108, 31], 'jpeg')
  addGrid(source, doc.createMaterial('panel').setNormalTexture(normal)
    .setMetallicRoughnessTexture(orm).setOcclusionTexture(orm))

  const result = await optimizeGlbBuffer(await io.writeBinary(doc))
  const { panel } = await readMaterials(result.buffer)
  for (const [output, input] of [[panel.getNormalTexture(), normal], [panel.getMetallicRoughnessTexture(), orm]]) {
    expect(output.getMimeType()).toBe('image/png')
    expect(output.getSize()).toEqual([32, 16])
    expect(await firstPixel(output)).toEqual(await firstPixel(input))
  }
})

test('writes decodable Meshopt geometry for hero and lower LOD and checks the byte budget', async () => {
  const source = fixture()
  addGrid(source, source.doc.createMaterial('grid'), 16)
  const input = await io.writeBinary(source.doc)
  const result = await optimizeGlbBuffer(input, { emitLo: true })
  expect(result.report.afterTriangles).toBe(450)
  expect(result.lo.report.afterTriangles).toBeGreaterThan(0)
  expect(result.lo.report.afterTriangles).toBeLessThan(450)
  expect(result.lo.report.afterBytes).toBe(result.lo.buffer.byteLength)
  for (const variant of [result, result.lo]) {
    const doc = await io.readBinary(variant.buffer)
    expect(variant.report.extensions).toContain('EXT_meshopt_compression')
    expect(doc.getRoot().listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3)
      .toBe(variant.report.afterTriangles)
  }
  await expect(optimizeGlbBuffer(input, { maxMb: 0.0001 })).rejects.toThrow(/\bbytes\b/i)
})

test('uses tier-specific default texture limits for hero, lo, and far assets', async () => {
  const source = fixture()
  const base = await texture(source.doc, 'paint', [190, 45, 20], 'png', [2400, 24])
  addGrid(source, source.doc.createMaterial('paint').setBaseColorTexture(base))
  const input = await io.writeBinary(source.doc)

  for (const [outputName, width] of [['asset.glb', 2048], ['asset.lo.glb', 1024], ['asset.far.glb', 512]]) {
    const { buffer } = await optimizeGlbBuffer(input, { outputName, meshopt: false })
    const material = (await readMaterials(buffer)).paint
    expect(material.getBaseColorTexture().getSize()[0]).toBe(width)
  }
})
