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
