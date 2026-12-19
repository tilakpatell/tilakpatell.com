import { Color, MeshPhysicalNodeMaterial } from 'three/webgpu'
import { clamp, dot, float, normalView, smoothstep, texture, vec3 } from 'three/tsl'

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
const ARMOR_HINT = /(armor|helmet|trooper|droid|metal|plate|r2|c3po|gonk|treadwell|gx8|mouse|boba|mando|vader|chrome|steel|brass)/i
const ROBE_HINT = /(robe|cloth|cape|cloak|tunic|hood|wrap|tusken|jawa|bantha|fur|wool|bandolier|fabric|cloth)/i

export function classifyMaterialLobe(materialName = '', meshName = '', archetype = 'townsfolk') {
  const probe = `${materialName} ${meshName}`
  if (EYE_HINT.test(probe)) return 'eyes'
  if (SKIN_HINT.test(probe)) return 'skin'
  if (ARMOR_HINT.test(probe)) return 'armor'
  if (ROBE_HINT.test(probe)) return 'robes'
  if (['droid', 'trooper', 'bounty_hunter', 'vehicle'].includes(archetype)) return 'armor'
  if (['creature', 'bantha', 'jawa', 'tusken', 'townsfolk'].includes(archetype)) return 'robes'
  return 'robes'
}

const COPY_MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']

/**
 * Promotes loaded glTF MeshStandardMaterials on a cast/creature/droid root to
 * physically-based WebGPU MeshPhysicalNodeMaterials (SSS skin, wet IOR 1.376 eyes,
 * clearcoated armor/droids, dusty woven robes/fur sheen) with +0 raw GLSL.
 */
export function upgradeCastMaterials(root, { archetype = 'townsfolk', dustTint = 0xd7b388, clearcoatArmor = 0.72 } = {}) {
  const sheenTint = new Color(dustTint)
  const cache = new Map()
  let upgraded = 0
  const convert = (src, meshName) => {
    if (!src || src.userData?.tatooineMultiLobe) return src
    const kind = classifyMaterialLobe(src.name, meshName, archetype)
    const key = `${src.uuid}:${kind}`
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
      dst.metalness = Math.min(dst.metalness, 0.55)
    } else if (kind === 'robes') {
      dst.sheen = archetype === 'bantha' ? 0.85 : 0.72
      dst.sheenRoughness = 0.84
      dst.sheenColor = sheenTint.clone()
      dst.metalness = Math.min(dst.metalness, 0.06)
      dst.roughness = Math.max(dst.roughness ?? 0.78, 0.74)
    } else if (kind === 'skin') {
      dst.metalness = Math.min(dst.metalness, 0.05)
      dst.roughness = Math.max(0.38, Math.min(0.68, dst.roughness ?? 0.48))
    }
    dst.name = src.name ? `${src.name}-multilobe-${kind}` : `tatooine-${kind}`
    dst.userData.tatooineMultiLobe = kind
    cache.set(key, dst)
    upgraded++
    return dst
  }

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return
    if (Array.isArray(obj.material)) obj.material = obj.material.map((m) => convert(m, obj.name))
    else obj.material = convert(obj.material, obj.name)
  })
  return { upgraded, materials: [...cache.values()] }
}
