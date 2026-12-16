// The ground, drawn: one grid patch instanced over the quadtree's patches
// (lod.js), lifted in the vertex shader by the height field and the detail
// (field.js, noise.js), with the normal found at every pixel from the true
// surface, never from the triangles, so nothing is faceted at any distance.
// The shadow pass lifts the same vertices, so the ground shades itself.

import * as THREE from 'three'
import { ALBEDO, CLASS_ALBEDO } from './albedo.js'
import { FIELD_GLSL, rimHeight } from './field.js'
import { DETAIL, DETAIL_FINE } from './ground.js'
import { MORPH_START, RANGE, selectPatches } from './lod.js'
import { NOISE_GLSL } from './noise.js'

// grid cells along a patch's side, by quality: Ultra's patch puts its
// level-0 vertices 0.25 m apart
export const PATCH_CELLS = Object.freeze({ ultra: 64, high: 64, mid: 48, low: 32 })
const ROOT = 262144 // metres across the quadtree: the ground reaches the horizon at any eye height the views use
const MAX_PATCHES = 4096

const vec3 = (c) => `vec3(${c.map((v) => v.toFixed(4)).join(', ')})`

function groundGLSL(seed) {
  const D = DETAIL
  return /* glsl */ `
${FIELD_GLSL}
${NOISE_GLSL}
uniform vec3 uEye;
uniform float uRange;
uniform float uMorphStart;
uniform float uGrid;
// height and gradient: the field and the detail the vertices carry
vec3 tgGround(vec2 p, float foot) {
  return tfSample(p) + tnFbm(p, ${seed}, ${D.top.toFixed(3)}, ${D.amp.toFixed(4)}, ${D.octaves}, ${D.gain.toFixed(3)}, foot);
}
`
}

const VERTEX = /* glsl */ `
vec2 grid = position.xz * uGrid;
float patchSize = aPatch.z;
float cell = patchSize / uGrid;
vec2 p0 = aPatch.xy + position.xz * patchSize;
float h0 = tgGround(p0, cell).x;
float reachEnd = uRange * exp2(aPatch.w);
float k = clamp((distance(uEye, vec3(p0.x, h0, p0.y)) - uMorphStart * reachEnd) / ((1.0 - uMorphStart) * reachEnd), 0.0, 1.0);
grid -= fract(grid * 0.5) * 2.0 * k;
vec2 p = aPatch.xy + grid / uGrid * patchSize;
vec3 transformed = vec3(p.x, tgGround(p, cell * (1.0 + k)).x, p.y);
vGroundXZ = p;
`

function liftVertex(shader, seed, uniforms) {
  Object.assign(shader.uniforms, uniforms)
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nattribute vec4 aPatch;\nout highp vec2 vGroundXZ;\n${groundGLSL(seed)}`)
    .replace('#include <begin_vertex>', VERTEX)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
}

// the albedo from the baked classes: two RGBA8 textures of four shares each
function classAlbedo(names) {
  const term = (i) => {
    const c = CLASS_ALBEDO[names[i]] ?? ALBEDO.hardpan
    return `${i < 4 ? 'ca' : 'cb'}.${'rgba'[i & 3]} * ${vec3(c)}`
  }
  return `
vec2 classUv = (vGroundXZ + 0.5 * uFieldInfo.y) / uFieldInfo.y;
vec4 ca = texture(uClassA, classUv), cb = texture(uClassB, classUv);
vec3 albedo = (${names.slice(0, 8).map((_, i) => term(i)).join(' + ')}) / max(1e-3, dot(ca, vec4(1.0)) + dot(cb, vec4(1.0)));`
}

const DISTANCE_ALBEDO = `
float far = length(vGroundXZ);
float sandy = smoothstep(5000.0, 7000.0, far);
vec3 albedo = mix(${vec3(ALBEDO.hardpan)}, ${vec3(ALBEDO.sand)}, sandy);
albedo = mix(albedo, ${vec3(ALBEDO.oldSand)}, sandy * smoothstep(9000.0, 12000.0, far) * 0.6);`

function shadeFragment(shader, seed, names) {
  const F = DETAIL_FINE
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nin highp vec2 vGroundXZ;\n${names ? 'uniform sampler2D uClassA, uClassB;' : ''}\n${groundGLSL(seed)}`)
    .replace(
      'vec4 diffuseColor = vec4( diffuse, opacity );',
      /* glsl */ `
float foot = max(length(fwidth(vGroundXZ)), 1e-4);
vec3 gg = tgGround(vGroundXZ, foot) + tnFbm(vGroundXZ, ${seed + 101}, ${F.top.toFixed(3)}, ${F.amp.toFixed(4)}, ${F.octaves}, ${F.gain.toFixed(3)}, foot);
vec3 groundN = normalize(vec3(-gg.y, 1.0, -gg.z));
${names ? classAlbedo(names) : DISTANCE_ALBEDO}
float rocky = smoothstep(0.35, 0.7, 1.0 - groundN.y);
albedo = mix(albedo, ${vec3(ALBEDO.softRock)}, rocky);
// patchiness: the pan's crust and the sand's lag, a few percent either way
albedo *= 1.0 + 0.07 * tnFbm(vGroundXZ, ${seed + 202}, 180.0, 1.0, 5, 0.55, foot).x;
vec4 diffuseColor = vec4(albedo, opacity);`,
    )
    .replace(
      '#include <normal_fragment_begin>',
      /* glsl */ `
float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
vec3 normal = normalize((viewMatrix * vec4(groundN, 0.0)).xyz);
vec3 nonPerturbedNormal = normal;`,
    )
}

/** The patch: a grid of cells×cells on [0, 1]², its vertices' x and z only. */
export function patchGeometry(cells) {
  const g = new THREE.InstancedBufferGeometry()
  const n = cells + 1
  const pos = new Float32Array(n * n * 3)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.set([i / cells, 0, j / cells], (j * n + i) * 3)
  const index = new Uint32Array(cells * cells * 6)
  let o = 0
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1
      // alternate the diagonal, so no long straight runs of edges line up
      if ((i + j) & 1) index.set([a, c, b, b, c, d], o)
      else index.set([a, c, d, a, d, b], o)
      o += 6
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  const patches = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PATCHES * 4), 4)
  patches.setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('aPatch', patches)
  g.instanceCount = 0
  return g
}

export function createGroundMesh(ground, { quality = 'high' } = {}) {
  const { field, seed } = ground
  const cells = PATCH_CELLS[quality] ?? PATCH_CELLS.high
  const tex = new THREE.DataTexture(field.data, field.n, field.n, THREE.RedFormat, THREE.FloatType)
  tex.minFilter = tex.magFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  const uniforms = {
    uField: { value: tex },
    uFieldInfo: { value: new THREE.Vector4(field.n, field.size, field.skirt, rimHeight(field)) },
    uEye: { value: new THREE.Vector3() },
    uRange: { value: RANGE },
    uMorphStart: { value: MORPH_START },
    uGrid: { value: cells },
  }
  const names = ground.classes?.names ?? null
  const classTextures = []
  if (names) {
    const { m, data } = ground.classes
    for (const half of [0, 1]) {
      const texels = new Uint8Array(m * m * 4)
      for (let k = 0; k < m * m; k++) for (let c = 0; c < 4; c++) texels[k * 4 + c] = data[k * 8 + half * 4 + c]
      const t = new THREE.DataTexture(texels, m, m, THREE.RGBAFormat, THREE.UnsignedByteType)
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.magFilter = THREE.LinearFilter
      t.generateMipmaps = true
      t.needsUpdate = true
      classTextures.push(t)
    }
    uniforms.uClassA = { value: classTextures[0] }
    uniforms.uClassB = { value: classTextures[1] }
  }
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0 })
  material.onBeforeCompile = (shader) => {
    liftVertex(shader, seed, uniforms)
    shadeFragment(shader, seed, names)
  }
  material.customProgramCacheKey = () => `tatooine-ground-${seed}-${names ? 'baked' : 'test'}`
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  depth.onBeforeCompile = (shader) => liftVertex(shader, seed, uniforms)
  depth.customProgramCacheKey = () => `tatooine-ground-depth-${seed}`

  const geometry = patchGeometry(cells)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.customDepthMaterial = depth
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.castShadow = true
  mesh.name = 'tatooine-ground'

  // the ground's height bounds, for the quadtree's distances
  let lo = Infinity, hi = -Infinity
  for (const v of field.data) (lo = Math.min(lo, v)), (hi = Math.max(hi, v))
  const heights = [lo - 1, hi + 1]
  const frustum = new THREE.Frustum(), box = new THREE.Box3(), m = new THREE.Matrix4()
  const chosen = []

  /** Choose and upload the patches for this camera; returns how many are drawn. */
  function update(camera) {
    camera.updateMatrixWorld()
    uniforms.uEye.value.copy(camera.position)
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), THREE.WebGLCoordinateSystem, camera.reversedDepth)
    const p = camera.position
    selectPatches([p.x, p.y, p.z], ROOT, heights, chosen)
    const arr = geometry.attributes.aPatch.array
    let n = 0
    for (const [x, z, size, l] of chosen) {
      if (n >= MAX_PATCHES) break
      box.min.set(x, heights[0], z)
      box.max.set(x + size, heights[1], z + size)
      if (!frustum.intersectsBox(box)) continue
      arr.set([x, z, size, l], n * 4)
      n++
    }
    geometry.instanceCount = n
    geometry.attributes.aPatch.needsUpdate = true
    return n
  }

  function dispose() {
    geometry.dispose()
    material.dispose()
    depth.dispose()
    tex.dispose()
    for (const t of classTextures) t.dispose()
  }

  return { mesh, material, update, dispose, uniforms }
}
