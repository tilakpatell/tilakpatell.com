// The stand-in's world, until the land lane's ground lands: a hardpan pan
// where the camera stands, asymmetric dunes rising round it (long back
// slopes, slip faces near the angle of repose, sharp crests), soft sandstone
// outcrops, and the assets lane's homestead and vaporators. Every surface is
// a scanned CC0 set from the assets lane (public/textures/tatooine/, Poly
// Haven), blended at two scales so it never tiles. Dev only, never built.
// The textures and models are the assets lane's (claude/tatooine-assets):
// scripts/tatooine-sky-shots.mjs takes them from that branch before it shoots.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// ---- the land ----------------------------------------------------------------

const fract = (x) => x - Math.floor(x)
const hash2 = (i, j) => fract(Math.sin(i * 127.1 + j * 311.7) * 43758.5453)
function noise2(x, z) {
  const i = Math.floor(x)
  const j = Math.floor(z)
  const u = x - i
  const v = z - j
  const su = u * u * (3 - 2 * u)
  const sv = v * v * (3 - 2 * v)
  const a = hash2(i, j)
  const b = hash2(i + 1, j)
  const c = hash2(i, j + 1)
  const d = hash2(i + 1, j + 1)
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv
}
const fbm = (x, z, o = 5) => {
  let s = 0
  let a = 0.5
  let f = 1
  for (let k = 0; k < o; k++) {
    s += a * noise2(x * f, z * f)
    f *= 2.03
    a *= 0.5
  }
  return s
}

/** The wind that built the dunes blows toward +x and a little +z; crests run across it. */
const DUNE_DIR = [Math.cos(0.35), Math.sin(0.35)]
const WAVELENGTH = 260

/** One transverse dune's profile over a phase in [0, 1): a long back slope, then a short slip face. */
function profile(p) {
  const crest = 0.78
  if (p < crest) {
    const t = p / crest
    return t * t * (3 - 2 * t) * (0.25 + 0.75 * t) // steepening toward the brink
  }
  const t = (p - crest) / (1 - crest)
  return Math.pow(1 - t, 1.15)
}

/** How much the dunes stand at a place: none on the pan round the camera, full past 400 m. */
const duneAmount = (x, z) => {
  const d = Math.hypot(x, z * 0.8)
  return Math.min(1, Math.max(0, (d - 140) / 300)) * (0.55 + 0.45 * fbm(x / 900, z / 900, 3))
}

/** The ground's height, metres. */
export function height(x, z) {
  const s = x * DUNE_DIR[0] + z * DUNE_DIR[1]
  const c = -x * DUNE_DIR[1] + z * DUNE_DIR[0]
  // crests wander and break along their length
  const warp = 70 * (fbm(c / 600, s / 1500, 3) - 0.5) + 30 * (fbm(c / 180, s / 400, 2) - 0.5)
  const phase = fract((s + warp) / WAVELENGTH)
  const amp = 38 * (0.6 + 0.6 * fbm(c / 700, s / 900, 3))
  const dunes = amp * profile(phase) * duneAmount(x, z)
  // the pan: flat to a few centimetres, with low berms and a gentle swell
  const pan = 0.6 * fbm(x / 120, z / 120, 4) + 1.5 * fbm(x / 900, z / 900, 2)
  return dunes + pan
}

/** 0 on the pan's hardpan, 1 on loose sand. */
export const sandiness = (x, z) => Math.min(1, Math.max(0, (Math.hypot(x, z * 0.8) - 90) / 120 + 0.6 * (fbm(x / 60, z / 60, 3) - 0.5)))

// ---- the materials ------------------------------------------------------------

const MAP_SUFFIX = { ultra: '', high: '', mid: '.2k', low: '.1k' }

function loadSet(loader, name, quality, renderer, maps = ['color', 'normal', 'arm']) {
  const suffix = MAP_SUFFIX[quality] ?? ''
  const set = {}
  for (const m of maps) {
    const t = loader.load(`/textures/tatooine/${name}/${m}${suffix}.webp`)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.anisotropy = renderer.capabilities.getMaxAnisotropy()
    t.colorSpace = m === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace
    set[m] = t
  }
  return set
}

const COMMON_GLSL = /* glsl */ `
varying vec3 vGW;
varying vec3 vGN;
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1, 0)), u.x), mix(gHash(i + vec2(0, 1)), gHash(i + vec2(1, 1)), u.x), u.y);
}
// a map at two scales, the second turned, mixed by a slow noise: no repeat shows
vec4 twoScale(sampler2D t, vec2 p, float a, float b) {
  float w = smoothstep(0.25, 0.75, gNoise(p / 37.0));
  return mix(texture2D(t, p / a), texture2D(t, rot(p, 1.1) / b), w);
}
`

const VERTEX_PATCH = [
  '#include <common>',
  '#include <common>\nvarying vec3 vGW;\nvarying vec3 vGN;',
  '#include <worldpos_vertex>',
  '#include <worldpos_vertex>\n  vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vGN = normalize(mat3(modelMatrix) * objectNormal);',
]

/** The ground: scanned sand with ripples on loose sand, scanned hardpan on the pan. */
export function groundMaterial(renderer, quality) {
  const loader = new THREE.TextureLoader()
  const sand = loadSet(loader, 'sand', quality, renderer)
  const pan = loadSet(loader, 'hardpan', quality, renderer)
  const ripples = loadSet(loader, 'ripples', quality, renderer, ['normal'])
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      sColor: { value: sand.color },
      sNormal: { value: sand.normal },
      sArm: { value: sand.arm },
      pColor: { value: pan.color },
      pNormal: { value: pan.normal },
      pArm: { value: pan.arm },
      rNormal: { value: ripples.normal },
    })
    shader.vertexShader = shader.vertexShader.replace(VERTEX_PATCH[0], VERTEX_PATCH[1]).replace(VERTEX_PATCH[2], VERTEX_PATCH[3])
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${COMMON_GLSL}
uniform sampler2D sColor; uniform sampler2D sNormal; uniform sampler2D sArm;
uniform sampler2D pColor; uniform sampler2D pNormal; uniform sampler2D pArm;
uniform sampler2D rNormal;
float gFbm(vec2 p) { return 0.5 * gNoise(p) + 0.25 * gNoise(p * 2.03) + 0.125 * gNoise(p * 4.1); }
float tSand; vec3 tNw; float tAO;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  vec2 gp = vGW.xz;
  float panEdge = clamp((length(vec2(gp.x, gp.y * 0.8)) - 90.0) / 120.0 + 0.6 * (gFbm(gp / 60.0) - 0.5), 0.0, 1.0);
  tSand = smoothstep(0.0, 1.0, panEdge);
  vec4 sc = twoScale(sColor, gp, 2.6, 11.0);
  vec4 pc = twoScale(pColor, gp, 3.5, 14.0);
  // the sand's colour drifts over the land: paler on slip faces and crests, warmer in the troughs
  float macro = gFbm(gp / 180.0);
  vec3 sandCol = sc.rgb * mix(vec3(0.92, 0.9, 0.88), vec3(1.08, 1.02, 0.95), macro);
  diffuseColor.rgb = mix(pc.rgb, sandCol, tSand);
  vec4 sa = twoScale(sArm, gp, 2.6, 11.0);
  vec4 pa = twoScale(pArm, gp, 3.5, 14.0);
  vec4 arm = mix(pa, sa, tSand);
  tAO = arm.r;
  // the detail normal in world space, round the geometry's own
  vec3 sn = twoScale(sNormal, gp, 2.6, 11.0).xyz * 2.0 - 1.0;
  vec3 pn = twoScale(pNormal, gp, 3.5, 14.0).xyz * 2.0 - 1.0;
  // ripples run across the wind on gentle loose sand, and fade off the slip faces
  vec2 wind = normalize(vec2(${DUNE_DIR[0].toFixed(5)}, ${DUNE_DIR[1].toFixed(5)}));
  vec2 rp = vec2(dot(gp, wind), dot(gp, vec2(-wind.y, wind.x)));
  vec3 rn = texture2D(rNormal, rp / 1.8).xyz * 2.0 - 1.0;
  float gentle = smoothstep(0.82, 0.97, vGN.y);
  vec3 tn = mix(pn, normalize(sn + vec3(rn.xy * 0.9 * gentle, 0.0)), tSand);
  tNw = normalize(vGN + vec3(tn.x, 0.0, tn.y) * 0.85);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(arm.g, 0.55, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize((viewMatrix * vec4(tNw, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= tAO;\n  reflectedLight.indirectSpecular *= tAO;')
  }
  m.customProgramCacheKey = () => 'tatooine-standin-ground'
  return m
}

/** Sandstone: the scanned outcrop set, projected on three axes so a cliff never stretches. */
export function rockMaterial(renderer, quality) {
  const loader = new THREE.TextureLoader()
  const rock = loadSet(loader, 'outcrop', quality, renderer)
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 })
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { oColor: { value: rock.color }, oNormal: { value: rock.normal }, oArm: { value: rock.arm } })
    shader.vertexShader = shader.vertexShader.replace(VERTEX_PATCH[0], VERTEX_PATCH[1]).replace(VERTEX_PATCH[2], VERTEX_PATCH[3])
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
${COMMON_GLSL}
uniform sampler2D oColor; uniform sampler2D oNormal; uniform sampler2D oArm;
vec3 tNw; float tAO;
vec3 triW(vec3 n) { vec3 w = pow(abs(n), vec3(4.0)); return w / (w.x + w.y + w.z); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  vec3 w = triW(vGN);
  float sc = 4.0;
  vec3 cx = texture2D(oColor, vGW.zy / sc).rgb, cy = texture2D(oColor, vGW.xz / sc).rgb, cz = texture2D(oColor, vGW.xy / sc).rgb;
  diffuseColor.rgb = cx * w.x + cy * w.y + cz * w.z;
  // sand banks into the hollows and settles on the tops
  float up = smoothstep(0.6, 0.9, vGN.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.05, 0.95), up * 0.6);
  vec4 ax = texture2D(oArm, vGW.zy / sc), ay = texture2D(oArm, vGW.xz / sc), az = texture2D(oArm, vGW.xy / sc);
  vec4 arm = ax * w.x + ay * w.y + az * w.z;
  tAO = arm.r;
  vec3 nx = texture2D(oNormal, vGW.zy / sc).xyz * 2.0 - 1.0;
  vec3 ny = texture2D(oNormal, vGW.xz / sc).xyz * 2.0 - 1.0;
  vec3 nz = texture2D(oNormal, vGW.xy / sc).xyz * 2.0 - 1.0;
  // whiteout blend of the three projections round the geometry's normal
  vec3 bx = vec3(0.0, nx.y, nx.x) * w.x;
  vec3 by = vec3(ny.x, 0.0, ny.y) * w.y;
  vec3 bz = vec3(nz.x, nz.y, 0.0) * w.z;
  tNw = normalize(vGN + bx + by + bz);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(arm.g, 0.6, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize((viewMatrix * vec4(tNw, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n  reflectedLight.indirectDiffuse *= tAO;\n  reflectedLight.indirectSpecular *= tAO;')
  }
  m.customProgramCacheKey = () => 'tatooine-standin-rock'
  return m
}

// ---- building it ----------------------------------------------------------------

/** The ground mesh: vertices dense at the camera and sparse at the edge, 12 km across. */
function groundGeometry(segments) {
  const R = 6000
  const geo = new THREE.PlaneGeometry(2, 2, segments, segments)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const warp = (u) => R * u * (0.04 + 0.96 * Math.abs(u) ** 1.6)
  for (let i = 0; i < pos.count; i++) {
    const x = warp(pos.getX(i))
    const z = warp(pos.getZ(i))
    pos.setXYZ(i, x, height(x, z), z)
  }
  geo.computeVertexNormals()
  return geo
}

/** A soft sandstone outcrop: a sphere broken by layered noise, beds cut into it, its top worn flat. */
function outcropGeometry(seed, detail) {
  const geo = new THREE.IcosahedronGeometry(1, detail)
  const pos = geo.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i)
    const n = fbm(v.x * 2.2 + seed, v.z * 2.2 + v.y * 1.3, 5) - 0.5
    const beds = 0.035 * Math.sin(v.y * 26 + 3 * fbm(v.x * 3 + seed, v.z * 3, 2))
    v.multiplyScalar(1 + 0.32 * n + beds)
    // worn rounded tops, not tables
    if (v.y > 0.7) v.y = 0.7 + (v.y - 0.7) * 0.35
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.computeVertexNormals()
  return geo
}

/**
 * Builds the stand-in's world into a scene.
 * @returns {{ height: (x: number, z: number) => number, materials: THREE.Material[], props: Promise<THREE.Material[]> }}
 */
export function buildStandinWorld({ scene, renderer, quality }) {
  const low = quality === 'low' || quality === 'mid'
  const ground = new THREE.Mesh(groundGeometry(low ? 768 : 1400), groundMaterial(renderer, quality))
  ground.receiveShadow = true
  ground.castShadow = true
  scene.add(ground)

  const rockMat = rockMaterial(renderer, quality)
  const rocks = []
  // boulders near the camera, outcrops and buttes farther out
  const place = [
    [7, -15, 2.6, 0],
    [-9, -24, 1.4, 1],
    [14, -31, 1.1, 2],
    [-40, -70, 5.5, 3],
    [60, -110, 9, 4],
    [-260, -520, 38, 5],
    [180, -760, 55, 6],
    [-900, -1500, 120, 7],
    [500, -1800, 160, 8],
    [1400, -1300, 90, 9],
  ]
  for (const [x, z, r, k] of place) {
    const g = outcropGeometry(k * 7.3, r > 20 ? 48 : 32)
    const m = new THREE.Mesh(g, rockMat)
    m.scale.set(r * (1.1 + 0.4 * hash2(k, 1)), r * (0.9 + 0.5 * hash2(k, 2)), r * (1 + 0.5 * hash2(k, 3)))
    m.rotation.y = 6.28 * hash2(k, 4)
    m.position.set(x, height(x, z) - r * 0.15, z)
    m.castShadow = true
    m.receiveShadow = true
    scene.add(m)
    rocks.push(m)
  }

  // the assets lane's homestead and vaporators, stood at their size in metres
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const cut = low ? 'lo' : 'hq'
  const stand = (name, x, z, metres, along, turn) =>
    new Promise((resolve) => {
      loader.load(
        `/models/tatooine/${name}.${cut}.glb`,
        (gltf) => {
          const root = gltf.scene
          const box = new THREE.Box3().setFromObject(root)
          const size = box.getSize(new THREE.Vector3())
          const s = metres / (along === 'h' ? size.y : Math.max(size.x, size.z))
          root.scale.setScalar(s)
          root.position.set(-((box.min.x + box.max.x) / 2) * s, -box.min.y * s, -((box.min.z + box.max.z) / 2) * s)
          const holder = new THREE.Group()
          holder.add(root)
          holder.position.set(x, height(x, z), z)
          holder.rotation.y = turn
          const mats = []
          root.traverse((o) => {
            if (!o.isMesh) return
            o.castShadow = true
            o.receiveShadow = true
            mats.push(o.material)
          })
          scene.add(holder)
          resolve(mats)
        },
        undefined,
        () => resolve([]),
      )
    })
  const props = Promise.all([
    stand('homestead', -70, -125, 9, 'w', 0.6),
    stand('vaporator', -4, -11, 4.6, 'h', 0),
    stand('vaporator', -52, -98, 4.6, 'h', 1),
    stand('vaporator', -88, -104, 4.6, 'h', 2),
  ]).then((all) => all.flat())

  return { height, materials: [ground.material, rockMat], props }
}
