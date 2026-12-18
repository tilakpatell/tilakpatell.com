// A stand-in for the ground's material on the node renderer, until
// site-terrain's TSL ground (src/tatooine/land/) lands: the land lane's patch
// mesh keeps its geometry and its quadtree (groundMesh.js's update), and this
// lifts each vertex by the baked height field and shades it plain sand, with
// Houdini's baked sky occlusion when the land carries its light maps. No
// detail, no scans, no morph: the renderer and the light can be judged on it.

import * as THREE from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import { attribute, clamp, float, Fn, int, ivec2, mix, normalize, positionLocal, texture, textureLoad, transformNormalToView, varying, vec3 } from 'three/tsl'
import { SAND_ALBEDO } from '../sky/state.js'

export function standInGround(ground) {
  const { field } = ground
  const heights = new THREE.DataTexture(field.data, field.n, field.n, THREE.RedFormat, THREE.FloatType)
  heights.minFilter = heights.magFilter = THREE.NearestFilter
  heights.generateMipmaps = false
  heights.needsUpdate = true
  const n = field.n, size = field.size, cell = size / (n - 1)

  const at = (q) => textureLoad(heights, clamp(q, ivec2(0, 0), ivec2(n - 1, n - 1))).r
  // bilinear height and its slope at a point in metres
  const sample = Fn(([p]) => {
    const g = p.add(size / 2).div(cell)
    const i = g.floor()
    const f = g.sub(i)
    const q = ivec2(int(i.x), int(i.y))
    const h00 = at(q), h10 = at(q.add(ivec2(1, 0))), h01 = at(q.add(ivec2(0, 1))), h11 = at(q.add(ivec2(1, 1)))
    const h = mix(mix(h00, h10, f.x), mix(h01, h11, f.x), f.y)
    const dx = mix(h10.sub(h00), h11.sub(h01), f.y).div(cell)
    const dz = mix(h01.sub(h00), h11.sub(h10), f.x).div(cell)
    return vec3(h, dx, dz)
  })

  const patch = attribute('aPatch', 'vec4')
  const xz = patch.xy.add(positionLocal.xz.mul(patch.z))
  const s = sample(xz)
  const material = new MeshStandardNodeMaterial({ roughness: 0.93, metalness: 0 })
  material.positionNode = vec3(xz.x, s.x, xz.y)
  const normal = varying(normalize(vec3(s.y.negate(), 1, s.z.negate())))
  material.normalNode = transformNormalToView(normal)
  const ground_ = varying(xz)
  material.colorNode = vec3(...SAND_ALBEDO)
  if (ground.light) {
    const m = ground.light.m
    const t = new THREE.DataTexture(ground.light.data, m, m, THREE.RGBAFormat, THREE.UnsignedByteType)
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.generateMipmaps = true
    t.needsUpdate = true
    const l = texture(t, ground_.add(size / 2).div(size))
    material.aoNode = l.r.mul(l.g).mul(mix(float(1), l.b, 0.85))
  }
  return material
}
