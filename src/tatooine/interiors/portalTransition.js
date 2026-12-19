// Seamless exterior-to-interior portal transitions for Tatooine's flagship hubs:
// Mos Eisley Cantina, Lars Homestead subterranean courtyard, and Jabba's Palace throne alcove.
// Uses real 2K scanned Tatooine PBR maps (adobe, stucco, pavement, paintedmetal, baremetal),
// exact metric box UVs (zero UV stretch), merged static batches, portal occlusion culling
// (anti-flicker straddle guard), SH9 LightProbe cross-fade, and asymmetric exposure adaptation.
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { alignActorToGround } from '../cast/armIk.js'
import { assertFixedModelUrl, normalizeCanonScale } from '../cast/fixedModels.js'
import { upgradeCastMaterials } from '../cast/multiLobeMaterial.js'
import { applyPortalVisibility, createPortalCuller } from './portalCull.js'
import {
  createExposureAdapter, crossFadeSH9, DOORWAY_RAMP_M, evaluateMultiDoorwayBlend,
  EXTERIOR_BINARY_SUN_SH9, INTERIOR_LIGHTING_PROFILES, SH_COEFFICIENTS,
} from './probeCrossFade.js'

export const PORTAL_HUB_SPECS = Object.freeze([
  Object.freeze({
    id: 'cantina',
    label: 'Mos Eisley Cantina',
    x: -84,
    z: 81,
    yaw: 0, // doorway faces -Z (toward Mos Eisley street), +Z leads deeper inside
    width: 11.5,
    depth: 12.0,
    height: 4.8,
    doorWidth: 3.6,
    doorHeight: 3.3,
    wallTint: 0xd2b38c,
    innerTint: 0x997658,
    floorTint: 0x7b634b,
    barTint: 0x4b3a2e,
    accentHex: 0xffa44a,
    props: [
      { id: 'dejarik', url: '/models/galaxy/surface/dejarik.glb', x: -3.2, z: 4.5, yaw: 0.4, heightM: 0.95, archetype: 'droid' },
      { id: 'wuher', url: '/models/galaxy/crew/wuher.glb', x: 0.84, z: 5.88, yaw: Math.PI, heightM: 1.78, archetype: 'townsfolk' },
      { id: 'bith', url: '/models/galaxy/crew/bith.glb', x: 3.8, z: 7.4, yaw: -2.4, heightM: 1.76, archetype: 'townsfolk' },
      { id: 'greedo', url: '/models/galaxy/crew/greedo.glb', x: -3.6, z: 6.4, yaw: 0.9, heightM: 1.73, archetype: 'townsfolk' },
      { id: 'rodian', url: '/models/galaxy/crew/rodian.glb', x: 3.2, z: 4.2, yaw: -1.2, heightM: 1.75, archetype: 'townsfolk' },
      { id: 'aqualish', url: '/models/galaxy/crew/aqualish.glb', x: -2.2, z: 8.6, yaw: 0.2, heightM: 1.82, archetype: 'townsfolk' },
    ],
  }),
  Object.freeze({
    id: 'lars',
    label: 'Lars Homestead Subterranean Vault',
    x: 84,
    z: -62,
    yaw: Math.PI * 0.5,
    width: 9.2,
    depth: 9.5,
    height: 4.0,
    doorWidth: 3.0,
    doorHeight: 2.9,
    wallTint: 0xd4b995,
    innerTint: 0xab8c6b,
    floorTint: 0x866d54,
    barTint: 0x5c4738,
    accentHex: 0xffbe74,
    props: [
      { id: 'lars_r2', url: '/models/galaxy/surface/r2d2.glb', x: 2.1, z: 5.2, yaw: -0.6, heightM: 1.09, archetype: 'droid' },
      { id: 'lars_c3po', url: '/models/galaxy/surface/c3po.glb', x: -1.8, z: 4.8, yaw: 0.5, heightM: 1.71, archetype: 'droid' },
    ],
  }),
  Object.freeze({
    id: 'palace',
    label: "Jabba's Palace Gate & Throne Alcove",
    x: 124,
    z: 106,
    yaw: -Math.PI * 0.42,
    width: 13.0,
    depth: 13.5,
    height: 5.8,
    doorWidth: 4.2,
    doorHeight: 4.0,
    wallTint: 0x9c8266,
    innerTint: 0x624d3d,
    floorTint: 0x524034,
    barTint: 0x3b2f28,
    accentHex: 0xff7b28,
    props: [
      { id: 'jabba', url: '/models/galaxy/crew/jabba.glb', x: 0, z: 8.8, yaw: Math.PI, heightM: 2.2, archetype: 'creature' },
      { id: 'bibfortuna', url: '/models/galaxy/crew/bibfortuna.glb', x: 2.3, z: 7.4, yaw: -2.6, heightM: 1.80, archetype: 'townsfolk' },
      { id: 'twilek', url: '/models/galaxy/crew/twilek.glb', x: -2.4, z: 7.2, yaw: 2.5, heightM: 1.72, archetype: 'townsfolk' },
      { id: 'gamorrean_l', url: '/models/galaxy/crew/gamorrean.glb', x: -2.8, z: 2.6, yaw: Math.PI * 0.85, heightM: 1.88, archetype: 'townsfolk' },
      { id: 'gamorrean_r', url: '/models/galaxy/crew/gamorrean.glb', x: 2.8, z: 2.6, yaw: -Math.PI * 0.85, heightM: 1.88, archetype: 'townsfolk' },
    ],
  }),
])

/** Loads a scanned 2K PBR set (color, normal, arm) from public/textures/tatooine/<name>/. */
function loadPbrSet(texLoader, basePrefix, setName, disposables) {
  const root = `${String(basePrefix).replace(/\/+$/, '')}/textures/tatooine/${setName}`
  const prep = (url, srgb = false) => {
    const t = texLoader.load(url)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
    t.anisotropy = 8
    disposables.push(t)
    return t
  }
  return {
    map: prep(`${root}/color.2k.webp`, true),
    normalMap: prep(`${root}/normal.2k.webp`, false),
    armMap: prep(`${root}/arm.2k.webp`, false),
  }
}

/** Creates a BoxGeometry with exact metric UVs per face so scanned PBR plaster/stone never stretches. */
function makeMetricBox(w, h, d, x, y, z, tilesPerM = 0.32) {
  const g = new THREE.BoxGeometry(w, h, d)
  const uv = g.attributes.uv
  // Three BoxGeometry face order (4 verts each): +X (d,h), -X (d,h), +Y (w,d), -Y (w,d), +Z (w,h), -Z (w,h)
  const scales = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]
  for (let face = 0; face < 6; face++) {
    const [su, sv] = scales[face]
    for (let v = 0; v < 4; v++) {
      const idx = face * 4 + v
      uv.setXY(idx, uv.getX(idx) * su * tilesPerM, uv.getY(idx) * sv * tilesPerM)
    }
  }
  g.translate(x, y, z)
  return g
}

function buildChamberMesh(spec, mats, disposeList) {
  const exteriorShell = new THREE.Group()
  exteriorShell.name = `portal-shell-${spec.id}`
  const interiorRoom = new THREE.Group()
  interiorRoom.name = `portal-room-${spec.id}`

  const buckets = new Map()
  const pushGeo = (bucketKey, parent, mat, geo, cast) => {
    let b = buckets.get(bucketKey)
    if (!b) buckets.set(bucketKey, (b = { parent, mat, cast, geos: [] }))
    b.geos.push(geo)
  }
  const addBox = (parent, matKey, w, h, d, x, y, z, cast = false, tilesPerM = 0.32) => {
    const g = makeMetricBox(w, h, d, x, y, z, tilesPerM)
    pushGeo(`${parent.name}:${matKey}:${cast ? 1 : 0}`, parent, mats[matKey], g, cast)
  }
  const addCyl = (parent, matKey, rt, rb, h, x, y, z, segs = 14) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, segs)
    g.translate(x, y, z)
    pushGeo(`${parent.name}:${matKey}:0`, parent, mats[matKey], g, false)
  }

  const wallT = 0.68
  const { width: W, depth: D, height: H, doorWidth: dW, doorHeight: dH } = spec
  const sideW = (W - dW) * 0.5

  // Exterior weathered adobe portal facade with thick stepped pilasters & recessed brow lintel
  addBox(exteriorShell, 'outer', sideW, H, wallT, -(dW * 0.5 + sideW * 0.5), H * 0.5, 0, true)
  addBox(exteriorShell, 'outer', sideW, H, wallT, dW * 0.5 + sideW * 0.5, H * 0.5, 0, true)
  addBox(exteriorShell, 'outer', dW + 0.4, H - dH, wallT + 0.25, 0, dH + (H - dH) * 0.5, 0, true)
  addBox(exteriorShell, 'trim', 0.72, dH + 0.35, 1.45, -(dW * 0.5 + 0.32), (dH + 0.35) * 0.5, -0.38, true)
  addBox(exteriorShell, 'trim', 0.72, dH + 0.35, 1.45, dW * 0.5 + 0.32, (dH + 0.35) * 0.5, -0.38, true)
  addBox(exteriorShell, 'trim', dW + 1.5, 0.58, 1.65, 0, dH + 0.42, -0.42, true)
  addBox(exteriorShell, 'outer', wallT, H, D, -W * 0.5, H * 0.5, D * 0.5, true)
  addBox(exteriorShell, 'outer', wallT, H, D, W * 0.5, H * 0.5, D * 0.5, true)
  addBox(exteriorShell, 'outer', W + wallT, H, wallT, 0, H * 0.5, D, true)
  addBox(exteriorShell, 'outer', W + wallT, 0.55, D + wallT, 0, H + 0.22, D * 0.5, true)
  addBox(exteriorShell, 'floor', W + 1.4, 0.9, D + 2.4, 0, -0.43, D * 0.5 - 0.6, false, 0.4)
  // Wrought-iron threshold lantern housing + subtle warm amber glass lens
  addBox(exteriorShell, 'metal', 0.38, 0.14, 0.38, 0, dH - 0.04, -0.3, false, 1.0)
  addBox(exteriorShell, 'emissive', 0.24, 0.22, 0.24, 0, dH - 0.22, -0.3, false, 1.0)

  // Interior weathered stucco masonry & worn stone pavement (merged per material, zero shadow bloat)
  addBox(interiorRoom, 'floor', W - 0.8, 0.12, D - 0.4, 0, 0.04, D * 0.5, false, 0.42)
  addBox(interiorRoom, 'inner', 0.28, H - 0.35, D - 0.8, -(W * 0.5 - 0.46), H * 0.5, D * 0.5, false, 0.34)
  addBox(interiorRoom, 'inner', 0.28, H - 0.35, D - 0.8, W * 0.5 - 0.46, H * 0.5, D * 0.5, false, 0.34)
  addBox(interiorRoom, 'inner', W - 0.8, H - 0.35, 0.28, 0, H * 0.5, D - 0.46, false, 0.34)
  addBox(interiorRoom, 'inner', W - 0.8, 0.22, D - 0.8, 0, H - 0.14, D * 0.5, false, 0.32)

  // Vaulted architectural ribs + recessed iron wall sconces with warm amber diffuser glow
  for (let i = 1; i <= 3; i++) {
    const rz = (D * i) / 4
    addBox(interiorRoom, 'trim', W - 1.0, 0.36, 0.46, 0, H - 0.32, rz, false, 0.4)
    addBox(interiorRoom, 'trim', 0.42, H - 0.4, 0.46, -(W * 0.5 - 0.72), H * 0.5, rz, false, 0.4)
    addBox(interiorRoom, 'trim', 0.42, H - 0.4, 0.46, W * 0.5 - 0.72, H * 0.5, rz, false, 0.4)
    // Iron sconce brackets & warm amber glass (moody, not blown-out white)
    addBox(interiorRoom, 'metal', 0.34, 0.46, 0.16, -(W * 0.5 - 0.86), 2.45, rz, false, 1.0)
    addBox(interiorRoom, 'metal', 0.34, 0.46, 0.16, W * 0.5 - 0.86, 2.45, rz, false, 1.0)
    addBox(interiorRoom, 'emissive', 0.18, 0.3, 0.12, -(W * 0.5 - 0.94), 2.45, rz, false, 1.0)
    addBox(interiorRoom, 'emissive', 0.18, 0.3, 0.12, W * 0.5 - 0.94, 2.45, rz, false, 1.0)
  }

  if (spec.id === 'cantina') {
    // Dark weathered painted-metal U-bar counter + recessed top lip & brass footrail
    addBox(interiorRoom, 'trim', 4.5, 1.06, 0.82, 0, 0.53, 4.6, false, 0.55)
    addBox(interiorRoom, 'metal', 4.68, 0.08, 0.96, 0, 1.09, 4.6, false, 0.8)
    addBox(interiorRoom, 'trim', 0.82, 1.06, 3.2, -2.02, 0.53, 6.2, false, 0.55)
    addBox(interiorRoom, 'metal', 0.96, 0.08, 3.3, -2.02, 1.09, 6.2, false, 0.8)
    addBox(interiorRoom, 'trim', 0.82, 1.06, 3.2, 2.02, 0.53, 6.2, false, 0.55)
    addBox(interiorRoom, 'metal', 0.96, 0.08, 3.3, 2.02, 1.09, 6.2, false, 0.8)
    // Iconic weathered brushed-metal IG-88 cantina beverage dispenser (dark metallic core, NO solid white cylinder!)
    addCyl(interiorRoom, 'metal', 0.44, 0.54, 1.05, 0, 0.58, 6.25, 16)
    addCyl(interiorRoom, 'metal', 0.28, 0.36, 1.35, 0, 1.72, 6.25, 16)
    addCyl(interiorRoom, 'trim', 0.34, 0.34, 0.14, 0, 1.35, 6.25, 16)
    addCyl(interiorRoom, 'trim', 0.34, 0.34, 0.14, 0, 2.05, 6.25, 16)
    addCyl(interiorRoom, 'metal', 0.18, 0.24, 0.42, 0, 2.58, 6.25, 14)
    // Four subtle warm amber illuminated liquor gauge tubes mounted around the dispenser column
    for (const [ox, oz] of [[0.32, 0], [-0.32, 0], [0, 0.32], [0, -0.32]]) {
      addCyl(interiorRoom, 'emissive', 0.035, 0.035, 0.48, ox, 1.72, 6.25 + oz, 8)
    }
    // Back wall recessed stucco alcove pilasters, dark bottle shelves & overhead metal pipes
    addBox(interiorRoom, 'trim', 0.65, H - 0.5, 0.65, -3.1, H * 0.5, D - 0.78, false, 0.4)
    addBox(interiorRoom, 'trim', 0.65, H - 0.5, 0.65, 3.1, H * 0.5, D - 0.78, false, 0.4)
    addBox(interiorRoom, 'trim', 5.6, 0.14, 0.45, 0, 1.55, D - 0.8, false, 0.6)
    addBox(interiorRoom, 'trim', 5.6, 0.14, 0.45, 0, 2.35, D - 0.8, false, 0.6)
    addBox(interiorRoom, 'emissive', 4.6, 0.07, 0.08, 0, 2.68, D - 0.84, false, 1.0)
    // Recessed booth banquettes
    addBox(interiorRoom, 'trim', 1.55, 0.54, 2.5, -4.35, 0.27, 5.8, false, 0.5)
    addBox(interiorRoom, 'trim', 1.55, 0.54, 2.5, 4.35, 0.27, 5.8, false, 0.5)
  } else if (spec.id === 'palace') {
    addBox(interiorRoom, 'trim', 6.2, 0.72, 3.8, 0, 0.36, 9.0, false, 0.4)
    addBox(interiorRoom, 'metal', 0.82, 0.78, 0.82, -3.4, 0.39, 5.2, false, 0.8)
    addBox(interiorRoom, 'metal', 0.82, 0.78, 0.82, 3.4, 0.39, 5.2, false, 0.8)
    addBox(interiorRoom, 'emissive', 0.5, 0.18, 0.5, -3.4, 0.84, 5.2, false, 1.0)
    addBox(interiorRoom, 'emissive', 0.5, 0.18, 0.5, 3.4, 0.84, 5.2, false, 1.0)
  } else {
    addBox(interiorRoom, 'trim', 2.6, 0.86, 1.2, 0, 0.43, 5.2, false, 0.5)
    addBox(interiorRoom, 'metal', 1.5, 1.5, 0.55, 0, 1.35, D - 1.0, false, 0.7)
    addBox(interiorRoom, 'emissive', 0.9, 0.4, 0.08, 0, 1.55, D - 1.3, false, 1.0)
  }

  for (const { parent, mat, cast, geos } of buckets.values()) {
    const merged = mergeGeometries(geos, false)
    for (const g of geos) g.dispose()
    disposeList.push(merged)
    const mesh = new THREE.Mesh(merged, mat)
    mesh.castShadow = cast
    mesh.receiveShadow = true
    parent.add(mesh)
  }

  return { exteriorShell, interiorRoom }
}

/**
 * Poses static-skinned Cantina/Palace NPCs naturally out of their bind A-pose in character space
 * using native WebGPU SkinnedMesh deformation (zero quantization/CPU-bake artifacts; portal-culled outside).
 */
function poseStaticSkinnedNpc(obj, propId) {
  const isMusician = propId === 'bith'
  const aimTargets = isMusician
    ? {
        LeftArm: [0.18, -0.78, 0.59],
        LeftForeArm: [-0.46, 0.24, 0.85],
        RightArm: [-0.18, -0.82, 0.54],
        RightForeArm: [0.42, 0.14, 0.89],
      }
    : {
        LeftArm: [0.16, -0.95, 0.24],
        LeftForeArm: [-0.08, -0.84, 0.53],
        RightArm: [-0.16, -0.95, 0.24],
        RightForeArm: [0.08, -0.84, 0.53],
      }
  const bones = new Map()
  obj.traverse((o) => {
    if (o.isBone && o.name) bones.set(o.name, o)
  })
  const pA = new THREE.Vector3(), pB = new THREE.Vector3(), curDir = new THREE.Vector3()
  const dstDir = new THREE.Vector3(), deltaW = new THREE.Quaternion(), parentQ = new THREE.Quaternion()
  const localDelta = new THREE.Quaternion()
  const aimOrder = [
    ['LeftArm', 'LeftForeArm'],
    ['LeftForeArm', 'LeftHand'],
    ['RightArm', 'RightForeArm'],
    ['RightForeArm', 'RightHand'],
  ]
  for (const [boneName, childName] of aimOrder) {
    const bone = bones.get(boneName)
    const child = bones.get(childName)
    const target = aimTargets[boneName]
    if (!bone || !child || !target) continue
    obj.updateMatrixWorld(true)
    bone.getWorldPosition(pA)
    child.getWorldPosition(pB)
    curDir.subVectors(pB, pA)
    if (curDir.lengthSq() < 1e-6) continue
    curDir.normalize()
    dstDir.set(target[0], target[1], target[2]).normalize()
    deltaW.setFromUnitVectors(curDir, dstDir)
    if (bone.parent) {
      bone.parent.getWorldQuaternion(parentQ)
      localDelta.copy(parentQ).invert().multiply(deltaW).multiply(parentQ)
      bone.quaternion.premultiply(localDelta)
    } else {
      bone.quaternion.premultiply(deltaW)
    }
  }
  obj.updateMatrixWorld(true)
  obj.traverse((o) => {
    if (o.isSkinnedMesh) {
      o.skeleton?.update()
      o.frustumCulled = false
    }
  })
}

/**
 * Mounts and drives all live exterior-to-interior portal transitions in `#/tatooine`.
 */
export function createInteriorPortalSystem({
  scene, groundHeight = () => 0, loader = null, basePrefix = '', light = null, portGround = null,
} = {}) {
  let boundPortGround = portGround
  const gl = loader ?? new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const root = new THREE.Group()
  root.name = 'tatooine-interior-portals'
  scene.add(root)

  const probe = new THREE.LightProbe()
  probe.name = 'tatooine-portal-probe'
  probe.intensity = 0.0
  for (let i = 0; i < SH_COEFFICIENTS; i++) probe.sh.coefficients[i].fromArray(EXTERIOR_BINARY_SUN_SH9[i])
  root.add(probe)

  const exposureAdapter = createExposureAdapter({ exteriorExposure: 1.0, interiorExposure: 1.48, tauDark: 0.65, tauLight: 0.35 })
  const shScratch = Array.from({ length: SH_COEFFICIENTS }, () => [0, 0, 0])
  const disposables = []
  const hubs = []
  const loadPromises = []

  // Load real 2K scanned Tatooine PBR texture sets once and share across all 3 portal hubs
  const hasDom = typeof document !== 'undefined'
  const texLoader = hasDom ? new THREE.TextureLoader() : null
  const sets = texLoader ? {
    adobe: loadPbrSet(texLoader, basePrefix, 'adobe', disposables),
    stucco: loadPbrSet(texLoader, basePrefix, 'stucco', disposables),
    pavement: loadPbrSet(texLoader, basePrefix, 'pavement', disposables),
    painted: loadPbrSet(texLoader, basePrefix, 'paintedmetal', disposables),
    metal: loadPbrSet(texLoader, basePrefix, 'baremetal', disposables),
  } : null

  const makeMat = (set, tintHex, roughness, metalness, normalScale = 1.15) => {
    const m = new THREE.MeshStandardNodeMaterial({
      color: tintHex,
      roughness,
      metalness,
      ...(set ? {
        map: set.map,
        normalMap: set.normalMap,
        normalScale: new THREE.Vector2(normalScale, normalScale),
        aoMap: set.armMap,
        roughnessMap: set.armMap,
        metalnessMap: set.armMap,
      } : {}),
    })
    disposables.push(m)
    return m
  }

  for (const spec of PORTAL_HUB_SPECS) {
    const profile = INTERIOR_LIGHTING_PROFILES[spec.id] ?? INTERIOR_LIGHTING_PROFILES.cantina
    const group = new THREE.Group()
    group.name = `portal-hub-${spec.id}`
    const groundInfo = alignActorToGround(group, groundHeight, {
      x: spec.x, z: spec.z, yaw: spec.yaw, lengthM: spec.depth, widthM: spec.width, sinkM: 0.05, mode: 'seat_lowest',
    })
    root.add(group)

    const outerMat = makeMat(sets?.adobe, spec.wallTint, 0.92, 0.02, 1.25)
    const innerMat = makeMat(sets?.stucco, spec.innerTint, 0.9, 0.02, 1.3)
    const floorMat = makeMat(sets?.pavement, spec.floorTint, 0.92, 0.04, 1.2)
    const trimMat = makeMat(sets?.painted, spec.barTint, 0.72, 0.25, 1.0)
    const metalMat = makeMat(sets?.metal, 0x8e867c, 0.44, 0.55, 0.9)
    const emissiveMat = new THREE.MeshStandardNodeMaterial({
      color: spec.accentHex,
      emissive: new THREE.Color(profile.bounceColor),
      emissiveIntensity: 0.85,
      roughness: 0.35,
    })
    disposables.push(emissiveMat)

    const { exteriorShell, interiorRoom } = buildChamberMesh(spec, {
      outer: outerMat, inner: innerMat, floor: floorMat, trim: trimMat, metal: metalMat, emissive: emissiveMat,
    }, disposables)
    group.add(exteriorShell, interiorRoom)

    // Moody warm recessed interior bounce pools (not flat washed-out floodlight)
    const keyBounce = new THREE.PointLight(profile.bounceColor, 10, spec.depth * 1.4, 1.7)
    keyBounce.position.set(0, spec.height - 1.15, spec.depth * 0.48)
    const deepFill = new THREE.PointLight(0xe07b32, 7, spec.depth * 1.1, 1.8)
    deepFill.position.set(0, 2.3, spec.depth * 0.82)
    interiorRoom.add(keyBounce, deepFill)

    const rooms = {
      main_chamber: {
        minXYZ: [-spec.width * 0.5, -0.5, 0],
        maxXYZ: [spec.width * 0.5, spec.height, spec.depth],
      },
    }
    const doorway = {
      from: 'exterior_street',
      to: 'main_chamber',
      centerXYZ: [0, 0, 0],
      normal: [0, 0, 1],
      widthM: spec.doorWidth,
      heightM: spec.doorHeight,
      state: 'OPEN',
      rampM: DOORWAY_RAMP_M,
    }
    const culler = createPortalCuller({ rooms, doorways: [doorway], gradeY: 0 })

    const propsGroup = new THREE.Group()
    propsGroup.name = `portal-props-${spec.id}`
    interiorRoom.add(propsGroup)
    for (const item of spec.props) {
      const fullUrl = assertFixedModelUrl(`${String(basePrefix).replace(/\/+$/, '')}${item.url}`)
      const p = gl.loadAsync(fullUrl).then((gltf) => {
        const obj = gltf.scene
        if (!gltf.animations?.length) {
          poseStaticSkinnedNpc(obj, item.id)
        }
        normalizeCanonScale(obj, { heightM: item.heightM })
        upgradeCastMaterials(obj, { archetype: item.archetype })
        obj.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = false
            o.receiveShadow = true
            o.frustumCulled = !o.isSkinnedMesh
          }
        })
        const holder = new THREE.Group()
        holder.name = `interior-${spec.id}-${item.id}`
        holder.add(obj)
        holder.position.set(item.x, spec.id === 'palace' && item.id === 'jabba' ? 0.72 : 0.1, item.z)
        holder.rotation.y = item.yaw
        propsGroup.add(holder)
      }).catch((e) => {
        console.warn(`tatooine portal prop ${item.id}: ${e?.message ?? e}`)
      })
      loadPromises.push(p)
    }

    hubs.push({
      spec, profile, group, interiorRoom, keyBounce, deepFill, culler, doorway, groundInfo,
      lastTerrainY: groundInfo.centerY,
      lastVisible: null,
      flickerCount: 0,
      transitions: 0,
    })
    boundPortGround?.setInteriorMounted?.(spec.id, true)
  }

  function bindPortGround(port) {
    if (boundPortGround && boundPortGround !== port) {
      for (const hub of hubs) boundPortGround.setInteriorMounted?.(hub.spec.id, false)
    }
    boundPortGround = port ?? null
    if (boundPortGround) {
      for (const hub of hubs) boundPortGround.setInteriorMounted?.(hub.spec.id, true)
    }
  }

  const localEye = new THREE.Vector3()
  const invMat = new THREE.Matrix4()
  let lastState = {
    activeSite: null,
    blendWeight: 0,
    exposure: 1.0,
    visibleRooms: [],
    exteriorVisible: true,
    straddling: false,
    flickerCount: 0,
    transitions: 0,
    hubCount: hubs.length,
  }

  function update(tSeconds, dt, camera) {
    if (!camera) return lastState
    let bestHub = null
    let bestWeight = 0
    let bestCull = null
    let totalFlickers = 0
    let totalTransitions = 0

    for (const hub of hubs) {
      const curY = groundHeight(hub.spec.x, hub.spec.z)
      if (Number.isFinite(curY) && Math.abs(curY - hub.lastTerrainY) > 0.02) {
        hub.groundInfo = alignActorToGround(hub.group, groundHeight, {
          x: hub.spec.x, z: hub.spec.z, yaw: hub.spec.yaw,
          lengthM: hub.spec.depth, widthM: hub.spec.width, sinkM: 0.05, mode: 'seat_lowest',
        })
        hub.lastTerrainY = curY
      }
      hub.group.updateMatrixWorld()
      invMat.copy(hub.group.matrixWorld).invert()
      localEye.copy(camera.position).applyMatrix4(invMat)
      const eyeArr = [localEye.x, localEye.y, localEye.z]
      const cull = hub.culler.update(eyeArr)
      applyPortalVisibility(cull, { rooms: { main_chamber: [hub.interiorRoom] }, exterior: [] })
      const nowVisible = cull.visibleRooms.has('main_chamber')
      if (hub.lastVisible !== null && hub.lastVisible !== nowVisible) {
        hub.transitions++
        if (!nowVisible && (cull.straddlingDoorway || (localEye.z > -1.5 && localEye.z < hub.spec.depth && Math.abs(localEye.x) < hub.spec.width * 0.5))) {
          hub.flickerCount++
        }
      }
      hub.lastVisible = nowVisible
      totalFlickers += hub.flickerCount
      totalTransitions += hub.transitions

      const candle = 1 + 0.04 * Math.sin(tSeconds * 5.2 + hub.spec.x) + 0.02 * Math.cos(tSeconds * 11.7)
      const { weight } = evaluateMultiDoorwayBlend(eyeArr, [hub.doorway], DOORWAY_RAMP_M)
      const inLateral = Math.abs(localEye.x) < hub.spec.width * 0.65 && localEye.z > -DOORWAY_RAMP_M && localEye.z < hub.spec.depth + 1.5
      const effectiveWeight = inLateral ? weight : 0
      hub.keyBounce.intensity = (10 + effectiveWeight * 9) * candle
      hub.deepFill.intensity = (6.5 + effectiveWeight * 5.5) * candle

      if (effectiveWeight > bestWeight || (!bestHub && cull.active)) {
        bestWeight = Math.max(bestWeight, effectiveWeight)
        bestHub = hub
        bestCull = cull
      }
    }

    const activeProfile = bestHub?.profile ?? INTERIOR_LIGHTING_PROFILES.cantina
    const adaptedExposure = exposureAdapter.update(bestWeight, dt, {
      overrideInteriorExposure: activeProfile.targetExposure,
    })
    crossFadeSH9(EXTERIOR_BINARY_SUN_SH9, activeProfile.sh9, bestWeight, shScratch)
    for (let i = 0; i < SH_COEFFICIENTS; i++) probe.sh.coefficients[i].fromArray(shScratch[i])
    probe.intensity = bestWeight * 0.95
    if (light?.exposure && bestWeight > 0.01) {
      const lift = 1 + (adaptedExposure - 1) * bestWeight * 0.3
      probe.intensity = bestWeight * 0.95 * lift
    }

    lastState = {
      activeSite: bestHub?.spec.id ?? null,
      blendWeight: Number(bestWeight.toFixed(4)),
      exposure: Number(adaptedExposure.toFixed(4)),
      visibleRooms: bestCull ? [...bestCull.visibleRooms] : [],
      exteriorVisible: bestCull ? bestCull.exteriorVisible : true,
      straddling: Boolean(bestCull?.straddlingDoorway),
      flickerCount: totalFlickers,
      transitions: totalTransitions,
      hubCount: hubs.length,
    }
    return lastState
  }

  return {
    group: root,
    probe,
    hubs,
    ready: Promise.allSettled(loadPromises),
    update,
    bindPortGround,
    state: () => ({ ...lastState }),
    dispose() {
      if (boundPortGround) {
        for (const hub of hubs) boundPortGround.setInteriorMounted?.(hub.spec.id, false)
      }
      scene.remove(root)
      for (const d of disposables) d.dispose?.()
    },
  }
}
