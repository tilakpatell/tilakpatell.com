// The ground, drawn: one grid patch instanced over the quadtree's patches
// (lod.js), lifted in the vertex shader by the height field and the detail
// (field.js, noise.js), with the normal found at every pixel from the true
// surface, never from the triangles, so nothing is faceted at any distance.
// The shadow pass lifts the same vertices, so the ground shades itself.

import * as THREE from 'three'
import { ALBEDO, CLASS_ALBEDO } from './albedo.js'
import { FIELD_GLSL, fieldLevels, rimHeight } from './field.js'
import { DETAIL, DETAIL_FINE } from './ground.js'
import { MORPH_START, RANGE, selectPatches } from './lod.js'
import { NOISE_GLSL } from './noise.js'
import { calibrate, CLASS_SET } from './surfaces.js'
import { HORIZON_GLSL } from './horizon.js'

// grid cells along a patch's side, by quality: RTX 5090 Ultra runs 192 (9x vertex
// density = ~0.08 m spacing near camera for razor-sharp ridges/talus at 60+ FPS); lower tiers untouched.
export const PATCH_CELLS = Object.freeze({ ultra: 192, high: 64, mid: 48, low: 32 })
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
  return tfSample(p, foot) + tnFbm(p, ${seed}, ${D.top.toFixed(3)}, ${D.amp.toFixed(4)}, ${D.octaves}, ${D.gain.toFixed(3)}, foot);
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

// The scanned surfaces (surfaceTextures.js): the two strongest classes at a
// pixel, each its scan at its own scale, blended by height so sand settles
// into the hollows of a crust and between stones; each scan brought to its
// class's measured albedo; wind ripples on the sand, 11 cm apart, their steep
// side to the lee, fading where the pixel is coarser than a ripple or the sand
// lies at its angle of repose.
function surfaceGLSL(seed) {
  return /* glsl */ `
float cw[8] = float[8](ca.r, ca.g, ca.b, ca.a, cb.r, cb.g, cb.b, cb.a);
int i1 = 0, i2 = 1;
for (int i = 0; i < 8; i++) if (cw[i] > cw[i1]) i1 = i;
i2 = i1 == 0 ? 1 : 0;
for (int i = 0; i < 8; i++) if (i != i1 && cw[i] > cw[i2]) i2 = i;
float wsum = max(1e-3, cw[i1] + cw[i2]);
vec2 uvA = vGroundXZ / uClassMetres[i1], uvB = vGroundXZ / uClassMetres[i2];
float lA = uClassLayer[i1], lB = uClassLayer[i2];
// No repeat may show: each scan is also read turned 37.5° and at 0.83 of
// its scale, and the two are mixed by a slow noise, so tiles never line up.
float mA = smoothstep(-0.3, 0.3, tnFbm(vGroundXZ / uClassMetres[i1], ${seed + 505}, 2.3, 1.0, 2, 0.5, 0.0).x);
float mB = smoothstep(-0.3, 0.3, tnFbm(vGroundXZ / uClassMetres[i2], ${seed + 506}, 2.3, 1.0, 2, 0.5, 0.0).x);
vec2 uvA2 = TS_TURN * uvA * 0.83 + vec2(0.37, 0.11), uvB2 = TS_TURN * uvB * 0.83 + vec2(0.61, 0.29);
float hA = mix(texture(uSurfHeight, vec3(uvA, lA)).r, texture(uSurfHeight, vec3(uvA2, lA)).r, mA) + 1.5 * cw[i1] / wsum;
float hB = mix(texture(uSurfHeight, vec3(uvB, lB)).r, texture(uSurfHeight, vec3(uvB2, lB)).r, mB) + 1.5 * cw[i2] / wsum;
float top = max(hA, hB) - 0.2;
float kA = max(hA - top, 0.0), kB = max(hB - top, 0.0);
kA /= max(1e-4, kA + kB);
kB = 1.0 - kA;
vec3 scan = mix(texture(uSurfColor, vec3(uvA, lA)).rgb, texture(uSurfColor, vec3(uvA2, lA)).rgb, mA) * uClassTint[i1] * kA
  + mix(texture(uSurfColor, vec3(uvB, lB)).rgb, texture(uSurfColor, vec3(uvB2, lB)).rgb, mB) * uClassTint[i2] * kB;
vec3 tn = tsNormal(uvA, uvA2, lA, mA) * kA + tsNormal(uvB, uvB2, lB, mB) * kB;
vec3 arm = mix(texture(uSurfArm, vec3(uvA, lA)).rgb, texture(uSurfArm, vec3(uvA2, lA)).rgb, mA) * kA
  + mix(texture(uSurfArm, vec3(uvB, lB)).rgb, texture(uSurfArm, vec3(uvB2, lB)).rgb, mB) * kB;
// On a cliff a scan seen from above stretches into streaks down the wall:
// there the stronger class's scan is read from the side as well, on the
// two vertical planes, weighted by how the ground faces (triplanar).
float steepness = smoothstep(0.25, 0.5, 1.0 - groundN.y);
if (steepness > 0.0) {
  bool first = kA >= kB;
  float sideLayer = first ? lA : lB;
  float sideMetres = first ? uClassMetres[i1] : uClassMetres[i2];
  vec3 sideTint = first ? uClassTint[i1] : uClassTint[i2];
  vec3 bw = pow(abs(groundN), vec3(4.0));
  float bs = max(1e-3, bw.x + bw.z);
  vec2 onX = vec2(vGroundXZ.y, gg.x) / sideMetres, onZ = vec2(vGroundXZ.x, gg.x) / sideMetres;
  vec3 side = (texture(uSurfColor, vec3(onX, sideLayer)).rgb * bw.x + texture(uSurfColor, vec3(onZ, sideLayer)).rgb * bw.z) / bs * sideTint;
  vec3 sideArm = (texture(uSurfArm, vec3(onX, sideLayer)).rgb * bw.x + texture(uSurfArm, vec3(onZ, sideLayer)).rgb * bw.z) / bs;
  scan = mix(scan, side, steepness);
  arm = mix(arm, sideArm, steepness);
  tn = normalize(mix(tn, vec3(0.0, 0.0, 1.0), steepness));
}
// From afar a scan's tiles line up into a weave: once a tile spans only a few
// dozen pixels its detail fades to the class's own flat colour, which is what
// the scan averages to anyway (it is calibrated to it), and its relief to flat.
float fadeA = 1.0 - smoothstep(uClassMetres[i1] / 48.0, uClassMetres[i1] / 12.0, foot);
float fadeB = 1.0 - smoothstep(uClassMetres[i2] / 48.0, uClassMetres[i2] / 12.0, foot);
float detail = fadeA * kA + fadeB * kB;
scan = mix(uClassAlbedo[i1] * kA + uClassAlbedo[i2] * kB, scan, detail);
tn = normalize(mix(vec3(0.0, 0.0, 1.0), tn, detail));
// a mid-scale wash, a few tiles across, so a field of one scan is not one tone
scan *= 1.0 + 0.09 * tnFbm(vGroundXZ, ${seed + 507}, 9.0, 1.0, 2, 0.5, foot).x;
// wind ripples on the sand
float sandShare = cw[3] / max(1e-3, dot(ca, vec4(1.0)) + dot(cb, vec4(1.0)));
// Wind ripples as real ones lie: the wind turns a little from metre to metre,
// so the crests curve and their spacing opens and closes (8 to 15 cm); a
// train breaks and two crests merge where the sand is patchy; the troughs,
// where the fine sand lies in shade, are darker than the crests.
float turn = 0.32 * tnFbm(vGroundXZ, ${seed + 403}, 4.5, 1.0, 3, 0.5, foot).x;
vec2 wind = normalize(vec2(cos(0.245 + turn), sin(0.245 + turn)));
float lambda = 0.11 * (1.0 + 0.3 * tnFbm(vGroundXZ, ${seed + 407}, 2.6, 1.0, 2, 0.5, foot).x);
float rs = dot(vGroundXZ, wind) / lambda + 0.8 * tnFbm(vGroundXZ, ${seed + 404}, 1.4, 1.0, 2, 0.5, foot).x;
float rf = fract(rs);
// the profile's slope: a long gentle stoss, a short lee, its corners eased
float rise = mix(4.0 / 3.0, -4.0, smoothstep(0.7, 0.8, rf));
rise = mix(rise, 4.0 / 3.0, smoothstep(0.95, 1.0, rf));
// its height, 0 in a trough to 1 on a crest
float crest = rf < 0.75 ? rf / 0.75 : (1.0 - rf) / 0.25;
float rippleSee = sandShare * (1.0 - smoothstep(0.25 * lambda, 0.5 * lambda, foot)) * (1.0 - smoothstep(0.25, 0.5, 1.0 - groundN.y));
// patches where the train breaks up, and a slower swell in how proud the crests stand
rippleSee *= smoothstep(-0.35, 0.15, tnFbm(vGroundXZ, ${seed + 408}, 0.9, 1.0, 2, 0.5, foot).x);
rippleSee *= 0.55 + 0.45 * tnFbm(vGroundXZ, ${seed + 405}, 5.0, 1.0, 2, 0.5, foot).x;
vec2 rg = wind * rise * (0.006 / lambda) * rippleSee;
float rippleShade = mix(1.0, mix(0.86, 1.03, crest), rippleSee);
// grainflow on a slip face: avalanche tongues streaked down the slope, a
// few centimetres proud, where sand stands near its angle of repose
float faceSee = sandShare * smoothstep(0.42, 0.55, length(gg.yz));
if (faceSee > 0.0) {
  vec2 down = -normalize(gg.yz);
  vec2 across = vec2(-down.y, down.x);
  vec3 tongue = tnNoised(vec2(dot(vGroundXZ, down) / 3.0, dot(vGroundXZ, across) / 0.45), ${seed + 406});
  float fade = 1.0 - smoothstep(0.1, 0.25, foot);
  rg += faceSee * fade * 0.03 * (down * tongue.y / 3.0 + across * tongue.z / 0.45);
}
groundN = normalize(vec3(-(gg.y + rg.x), 1.0, -(gg.z + rg.y)));
// the scan's normal about the ground's (its u along +x, its v along +z)
vec3 gT = normalize(vec3(1.0, 0.0, 0.0) - groundN * groundN.x);
vec3 gB = normalize(vec3(0.0, 0.0, 1.0) - groundN * groundN.z);
groundN = normalize(gT * tn.x + gB * tn.y + groundN * max(tn.z, 0.25));
// occlusion as contrast about the scan's own mean, so the ground's mean stays its measured albedo
float meanAo = uClassOcclusion[i1] * kA + uClassOcclusion[i2] * kB;
albedo = scan * mix(1.0, arm.r / max(0.2, meanAo), 0.7) * rippleShade;
surfRough = arm.g;`
}

const SURFACE_DECLARATIONS = /* glsl */ `
uniform highp sampler2DArray uSurfColor, uSurfNormal, uSurfArm, uSurfHeight;
uniform float uClassLayer[8], uClassMetres[8], uClassOcclusion[8];
uniform vec3 uClassTint[8], uClassAlbedo[8];
const mat2 TS_TURN = mat2(0.7934, 0.6088, -0.6088, 0.7934);
// a scan's normal from its two readings, the turned one turned back
vec3 tsNormal(vec2 uv, vec2 uv2, float layer, float m) {
  vec3 a = texture(uSurfNormal, vec3(uv, layer)).xyz * 2.0 - 1.0;
  vec3 b = texture(uSurfNormal, vec3(uv2, layer)).xyz * 2.0 - 1.0;
  b.xy = transpose(TS_TURN) * b.xy;
  return normalize(mix(a, b, m));
}`

// Houdini's light maps (#3001, 7785197438): the sky's light scaled by how much
// sky each point sees and by its occlusion, and each sun hidden where the
// land's horizon toward it stands higher than it.
const LIGHT_DECLARATIONS = /* glsl */ `
uniform sampler2D uLightMap, uHorizonA, uHorizonB;
${HORIZON_GLSL}`
const SKY_OCCLUSION = /* glsl */ `
vec4 tlLight = texture(uLightMap, classUv);
float ambientOcclusion = tlLight.r * tlLight.g * mix(1.0, tlLight.b, 0.85);
reflectedLight.indirectDiffuse *= ambientOcclusion;
reflectedLight.indirectSpecular *= ambientOcclusion;`

function shadeFragment(shader, seed, names, surfaces, light) {
  const F = DETAIL_FINE
  const uniforms = surfaces ? SURFACE_DECLARATIONS : ''
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nin highp vec2 vGroundXZ;\n${names ? 'uniform sampler2D uClassA, uClassB;' : ''}\n${uniforms}\n${light ? LIGHT_DECLARATIONS : ''}\n${groundGLSL(seed)}`)
    .replace(
      'vec4 diffuseColor = vec4( diffuse, opacity );',
      /* glsl */ `
float foot = max(length(fwidth(vGroundXZ)), 1e-4);
vec3 gg = tgGround(vGroundXZ, foot) + tnFbm(vGroundXZ, ${seed + 101}, ${F.top.toFixed(3)}, ${F.amp.toFixed(4)}, ${F.octaves}, ${F.gain.toFixed(3)}, foot);
vec3 groundN = normalize(vec3(-gg.y, 1.0, -gg.z));
float surfRough = 0.93;
${names ? classAlbedo(names) : DISTANCE_ALBEDO}
${surfaces ? surfaceGLSL(seed) : ''}
${surfaces ? '' : `float rocky = smoothstep(0.35, 0.7, 1.0 - groundN.y);\nalbedo = mix(albedo, ${vec3(ALBEDO.softRock)}, rocky);`}
// patchiness: the pan's crust and the sand's lag, a few percent either way
albedo *= 1.0 + 0.07 * tnFbm(vGroundXZ, ${seed + 202}, 180.0, 1.0, 5, 0.55, foot).x;
vec4 diffuseColor = vec4(albedo, opacity);`,
    )
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = surfRough;')
    .replace('#include <aomap_fragment>', light ? SKY_OCCLUSION : '#include <aomap_fragment>')
    .replace(
      '#include <lights_fragment_begin>',
      light
        ? THREE.ShaderChunk.lights_fragment_begin.replace(
            'getDirectionalLightInfo( directionalLight, directLight );',
            'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= tlSunThrough(normalize((vec4(directLight.direction, 0.0) * viewMatrix).xyz), classUv);',
          )
        : '#include <lights_fragment_begin>',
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
  // the heights and their low-passed levels (field.js's fieldLevels), read by texelFetch at a footprint
  const levels = fieldLevels(field)
  const tex = new THREE.DataTexture(field.data, field.n, field.n, THREE.RedFormat, THREE.FloatType)
  tex.mipmaps = levels
  tex.minFilter = THREE.NearestMipmapNearestFilter
  tex.magFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  const uniforms = {
    uField: { value: tex },
    uFieldInfo: { value: new THREE.Vector4(field.n, field.size, field.skirt, rimHeight(field)) },
    uFieldLevels: { value: levels.length },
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
  // Houdini's light maps, on the class grid
  const light = Boolean(names && ground.light && ground.horizon)
  const lightTextures = []
  if (light) {
    const rgba = (data, m, offset, per) => {
      const texels = new Uint8Array(m * m * 4)
      for (let k = 0; k < m * m; k++) for (let c = 0; c < 4; c++) texels[k * 4 + c] = data[k * per + offset + c]
      const t = new THREE.DataTexture(texels, m, m, THREE.RGBAFormat, THREE.UnsignedByteType)
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.magFilter = THREE.LinearFilter
      t.generateMipmaps = true
      t.needsUpdate = true
      lightTextures.push(t)
      return t
    }
    uniforms.uLightMap = { value: rgba(ground.light.data, ground.light.m, 0, 4) }
    uniforms.uHorizonA = { value: rgba(ground.horizon.data, ground.horizon.m, 0, 8) }
    uniforms.uHorizonB = { value: rgba(ground.horizon.data, ground.horizon.m, 4, 8) }
  }
  let surfaces = null // the scanned surfaces, once loaded (setSurfaces)
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, metalness: 0 })
  material.onBeforeCompile = (shader) => {
    liftVertex(shader, seed, uniforms)
    shadeFragment(shader, seed, names, Boolean(surfaces), light)
  }
  material.customProgramCacheKey = () => `tatooine-ground-${seed}-${names ? 'baked' : 'test'}-${surfaces ? 'scanned' : 'plain'}-${light ? 'lit' : 'unlit'}`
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

  /**
   * Wear the scanned surfaces (surfaceTextures.js's loadSurfaces): each baked
   * class its layer, its scale and the tint that brings its scan to the
   * class's albedo. The ground draws plain until they come.
   */
  function setSurfaces(loaded) {
    if (!names) return
    const per = (f) => names.slice(0, 8).map(f)
    const layerOf = per((c) => loaded.layers.indexOf(CLASS_SET[c] ?? 'hardpan'))
    uniforms.uSurfColor = { value: loaded.textures.color }
    uniforms.uSurfNormal = { value: loaded.textures.normal }
    uniforms.uSurfArm = { value: loaded.textures.arm }
    uniforms.uSurfHeight = { value: loaded.textures.height }
    uniforms.uClassLayer = { value: layerOf.map((l) => Math.max(0, l)) }
    uniforms.uClassMetres = { value: layerOf.map((l) => loaded.metres[Math.max(0, l)]) }
    uniforms.uClassOcclusion = { value: layerOf.map((l) => loaded.occlusion?.[Math.max(0, l)] ?? 1) }
    uniforms.uClassAlbedo = { value: per((c) => new THREE.Vector3(...(CLASS_ALBEDO[c] ?? ALBEDO.hardpan))) }
    uniforms.uClassTint = {
      value: per((c, i) => new THREE.Vector3(...calibrate(loaded.mean[Math.max(0, layerOf[i])], CLASS_ALBEDO[c] ?? ALBEDO.hardpan))),
    }
    surfaces = loaded
    material.needsUpdate = true
  }

  function dispose() {
    geometry.dispose()
    material.dispose()
    depth.dispose()
    tex.dispose()
    for (const t of classTextures) t.dispose()
    for (const t of lightTextures) t.dispose()
    if (surfaces) for (const t of Object.values(surfaces.textures)) t.dispose()
  }

  return { mesh, material, update, dispose, uniforms, setSurfaces }
}
