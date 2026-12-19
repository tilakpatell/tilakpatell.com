import { Color, DoubleSide, Mesh, MeshBasicNodeMaterial, MeshPhysicalNodeMaterial, PlaneGeometry, Vector2 } from 'three/webgpu'
import {
  clamp, color as tslColor, dot, exp, float, mix, normalView, normalWorld, positionLocal, smoothstep,
  texture, uv, vec3,
} from 'three/tsl'

export const SKIN_SCATTER = Object.freeze([0.92, 0.28, 0.14])

/** Scatter fades both into the unlit side and into the directly lit diffuse lobe. */
export function wrapSkinScatter(lightDirection, thickness, lightColor, strength = 0.2) {
  const facing = dot(normalView, lightDirection)
  const wrapped = smoothstep(-0.35, 0.45, facing).mul(smoothstep(0.15, 0.75, facing).oneMinus())
  return lightColor.mul(vec3(...SKIN_SCATTER)).mul(wrapped).mul(thickness).mul(strength)
}

class SkinNodeMaterial extends MeshPhysicalNodeMaterial {
  setupLightingModel(builder) {
    const model = super.setupLightingModel(builder)
    const direct = model.direct.bind(model)
    const { scatterThickness, scatterStrength } = this
    model.direct = (input, nodeBuilder) => {
      direct(input, nodeBuilder)
      input.reflectedLight.directDiffuse.addAssign(
        wrapSkinScatter(input.lightDirection, scatterThickness, input.lightColor, scatterStrength),
      )
    }
    return model
  }
}

const lobes = {
  skin: { color: 0xa9735a, roughness: 0.46 },
  eyes: { color: 0x514436, roughness: 0.24, ior: 1.376, clearcoat: 1, clearcoatRoughness: 0.03 },
  armor: { color: 0x221e1d, roughness: 0.28, clearcoat: 0.95, clearcoatRoughness: 0.12 },
  robes: { color: 0xa0784b, roughness: 0.84, sheen: 0.8, sheenRoughness: 0.82, sheenColor: new Color(0xd7aa77) },
}

/** Maps use glTF conventions (sRGB color, tangent normal, linear ORM). */
export function createMultiLobeMaterial(kind, {
  ormMap, thicknessMap, thickness = 0.65, scatterStrength = 0.2, ...parameters
} = {}) {
  if (!Object.hasOwn(lobes, kind)) throw new RangeError(`Unknown character material: ${kind}`)
  const material = kind === 'skin' ? new SkinNodeMaterial() : new MeshPhysicalNodeMaterial()
  material.setValues({ name: `tatooine-cast-${kind}`, ...lobes[kind], ...parameters })
  if (ormMap) {
    material.aoMap = material.roughnessMap = material.metalnessMap = ormMap
    if (kind === 'armor') {
      material.clearcoatRoughnessNode = texture(ormMap).g.mul(0.12).add(0.06)
    }
  }
  if (kind === 'skin') {
    material.scatterThickness = clamp((thicknessMap ? texture(thicknessMap).r : float(1)).mul(thickness), 0, 1)
    material.scatterStrength = scatterStrength
  }
  return material
}

const EYE_HINT = /(eye|cornea|iris|lens|optic|visor)/i
const SKIN_HINT = /(skin|head|face|hand|flesh|twilek|rodian|bith|greedo|gamorrean|dewback|jabba|aqualish)/i
const ARMOR_HINT = /(armor|helmet|trooper|droid|metal|plate|r2|c3po|gonk|treadwell|gx8|mouse|boba|mando|vader|chrome|steel|brass|saddle|equip)/i
const ROBE_HINT = /(robe|cloth|cape|cloak|tunic|hood|wrap|tusken|jawa|bantha|fur|wool|hair|sheets|bandolier|fabric)/i

export function classifyMaterialLobe(materialName = '', meshName = '', archetype = 'townsfolk') {
  const probe = `${materialName} ${meshName}`
  if (EYE_HINT.test(probe)) return 'eyes'
  if (ARMOR_HINT.test(probe)) return 'armor'
  if (ROBE_HINT.test(probe)) return 'robes'
  if (SKIN_HINT.test(probe)) return 'skin'
  if (['droid', 'trooper', 'bounty_hunter', 'vehicle'].includes(archetype)) return 'armor'
  if (['creature', 'bantha', 'jawa', 'tusken', 'townsfolk'].includes(archetype)) return 'robes'
  return 'robes'
}

const COPY_MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']

/**
 * Promotes loaded glTF MeshStandardMaterials on a cast/creature/droid root to
 * physically-based WebGPU MeshPhysicalNodeMaterials (SSS skin, wet IOR 1.376 eyes,
 * clearcoated armor/droids, dusty woven robes/fur sheen, TSL underside ambient occlusion,
 * and desert-sand hoof/hem dust grounding) with +0 raw GLSL.
 */
export function upgradeCastMaterials(root, {
  archetype = 'townsfolk', dustTint = 0xd7b388, clearcoatArmor = 0.72,
  actorHeightM = 1.8, groundDust = true,
} = {}) {
  const sheenTint = new Color(dustTint)
  const cache = new Map()
  let upgraded = 0
  const dustRgb = tslColor(dustTint)
  const dustTopY = Math.max(0.32, actorHeightM * 0.24)

  const convert = (src, obj) => {
    if (!src || src.userData?.tatooineMultiLobe) return src
    const meshName = obj.name ?? ''
    const kind = classifyMaterialLobe(src.name, meshName, archetype)
    const key = `${src.uuid}:${kind}:${obj.geometry?.uuid ?? ''}`
    if (cache.has(key)) return cache.get(key)
    const dst = createMultiLobeMaterial(kind, {
      color: src.color ? src.color.clone() : new Color(0xffffff),
      roughness: Number.isFinite(src.roughness) ? src.roughness : lobes[kind].roughness,
      metalness: Number.isFinite(src.metalness) ? src.metalness : 0.08,
      side: src.side,
      transparent: Boolean(src.transparent),
      opacity: src.opacity ?? 1,
      alphaTest: src.alphaTest ?? 0,
      vertexColors: Boolean(src.vertexColors),
    })
    for (const k of COPY_MAPS) if (src[k]) dst[k] = src[k]
    if (src.normalScale) dst.normalScale.copy(src.normalScale)
    if (src.emissive) dst.emissive.copy(src.emissive)
    if (Number.isFinite(src.emissiveIntensity)) dst.emissiveIntensity = src.emissiveIntensity

    if (kind === 'armor') {
      dst.clearcoat = clearcoatArmor
      dst.clearcoatRoughness = Math.max(0.14, Math.min(0.45, (dst.roughness ?? 0.35) * 0.48))
      if (!dst.metalnessMap) dst.metalness = Math.min(dst.metalness, 0.55)
    } else if (kind === 'robes') {
      // Strip accidental ORM metalnessMap on organic fur/haircards/woven robes so they never render black chrome
      dst.metalnessMap = null
      dst.metalness = 0.0
      dst.roughness = Math.max(dst.roughness ?? 0.82, 0.78)
      dst.sheen = archetype === 'bantha' ? 0.88 : 0.72
      dst.sheenRoughness = 0.78
      dst.sheenColor = sheenTint.clone()
      if (dst.normalMap) dst.normalScale = new Vector2(1.35, 1.35)
      if (dst.aoMap) dst.aoMapIntensity = 1.35
      if (dst.alphaTest > 0) {
        dst.side = DoubleSide
        dst.alphaTest = Math.max(0.35, dst.alphaTest)
      }
    } else if (kind === 'skin') {
      dst.metalnessMap = null
      dst.metalness = 0.0
      dst.roughness = Math.max(0.42, Math.min(0.72, dst.roughness ?? 0.52))
      if (dst.normalMap) dst.normalScale = new Vector2(1.2, 1.2)
    }

    // Scale-invariant pure-TSL native desert grounding: underside belly/limb AO + warm sand dust near hooves/hem
    if (groundDust && dst.map && kind !== 'eyes' && obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox()
      const bb = obj.geometry.boundingBox
      const gMinY = bb && Number.isFinite(bb.min.y) ? bb.min.y : 0
      const gSpanY = bb && Number.isFinite(bb.max.y - gMinY) ? Math.max(1e-4, bb.max.y - gMinY) : Math.max(0.5, dustTopY * 4)
      const hNorm = clamp(positionLocal.y.sub(float(gMinY)).div(float(gSpanY)), 0, 1)
      const baseRgb = texture(dst.map).rgb.mul(tslColor(dst.color))
      const underAo = smoothstep(-0.82, 0.38, normalWorld.y).mul(0.56).add(0.44)
      const nearGround = float(1).sub(smoothstep(0.0, 0.28, hNorm))
      const contactCrease = smoothstep(0.0, 0.16, hNorm).mul(0.38).add(0.62)
      const dusted = mix(baseRgb, dustRgb, nearGround.mul(archetype === 'bantha' ? 0.28 : 0.18))
      dst.colorNode = dusted.mul(underAo).mul(contactCrease)
      if (dst.alphaTest > 0) {
        dst.opacityNode = texture(dst.map).a
      }
    }

    dst.name = src.name ? `${src.name}-multilobe-${kind}` : `tatooine-${kind}`
    dst.userData.tatooineMultiLobe = kind
    cache.set(key, dst)
    upgraded++
    return dst
  }

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return
    if (Array.isArray(obj.material)) obj.material = obj.material.map((m) => convert(m, obj))
    else obj.material = convert(obj.material, obj)
  })
  return { upgraded, materials: [...cache.values()] }
}

let sharedContactShadowGeo = null
const contactShadowMatCache = new Map()

/**
 * Pure-TSL soft elliptical ambient-occlusion contact shadow decal seated flush on desert sand
 * beneath creature bellies/hooves, NPCs, droids, vaporators, and landmarks (+0 raw GLSL).
 */
export function createContactShadowDecal({
  width = 1.6,
  length = 2.0,
  opacity = 0.62,
  tintHex = 0x1a1109,
  yOffset = 0.032,
  name = 'tatooine-contact-shadow',
} = {}) {
  if (!sharedContactShadowGeo) {
    sharedContactShadowGeo = new PlaneGeometry(1, 1)
    sharedContactShadowGeo.rotateX(-Math.PI * 0.5)
  }
  const key = `${opacity.toFixed(2)}:${tintHex}`
  let mat = contactShadowMatCache.get(key)
  if (!mat) {
    const p = uv().sub(0.5).mul(2.0)
    const r2 = dot(p, p)
    // Smooth Gaussian-style core under belly + gentle outer penumbra reaching 0 cleanly at edge r = 1
    const edgeFade = float(1).sub(smoothstep(0.15, 1.0, r2))
    const core = exp(r2.mul(-2.8))
    const alpha = clamp(core.mul(edgeFade).mul(opacity), 0, 0.85)
    mat = new MeshBasicNodeMaterial({
      color: tintHex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
    mat.opacityNode = alpha
    mat.name = `tatooine-contact-ao-${key}`
    contactShadowMatCache.set(key, mat)
  }
  const mesh = new Mesh(sharedContactShadowGeo, mat)
  mesh.name = name
  mesh.scale.set(width, 1, length)
  mesh.position.y = yOffset
  mesh.castShadow = false
  mesh.receiveShadow = false
  mesh.renderOrder = 1
  return mesh
}
