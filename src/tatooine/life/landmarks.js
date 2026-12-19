// Iconic Tatooine landmarks, horizon "weanies", and parked canon starships/vehicles.
// Every structure, ship, droid tower, and vaporator is normalized to strict 1:1 canon
// metre scale (verified against a 1.80 m human) and grounded via 4-corner footprint
// terrain sampling (`alignActorToGround`) so ZERO bases float above desert slopes.
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { alignActorToGround } from '../cast/armIk.js'
import {
  assertFixedModelUrl, FIXED_TATOOINE_ASSETS, HUMAN_SCALE_M, loadFixedAssetWithFallback,
  normalizeCanonScale,
} from '../cast/fixedModels.js'
import { createContactShadowDecal } from '../cast/multiLobeMaterial.js'
import { ULTRA_LOD_CONFIG } from '../models/lod.js'

/**
 * Authoritative placement table for Tatooine's central living basin landmarks & horizon weanies.
 * Coordinates align cleanly with ecology/desertGeology.js cleared pads and portalTransition.js hubs.
 */
export const LANDMARK_PLACEMENTS = Object.freeze([
  // --- Mos Eisley Spaceport & Living Street (-98, 90) ---
  { id: 'bay94_enclosure', assetId: 'dockingbay_94_pad', x: -126, z: 118, yaw: 0.35, sinkM: 0.35, mode: 'seat_lowest', lengthM: 42.0 },
  { id: 'millennium_falcon_bay94', assetId: 'millennium_falcon', x: -126, z: 118, yaw: 0.62, sinkM: 0.06, mode: 'seat_lowest', lengthM: 34.75 },
  { id: 'mos_eisley_cantina_dome', assetId: 'cantina_exterior', x: -84, z: 111, yaw: 0.0, sinkM: 0.25, mode: 'seat_lowest', lengthM: 24.0 },
  { id: 'mos_eisley_street_arch', url: '/models/tatooine/eisleyarch.glb', x: -104, z: 58, yaw: 0.55, sinkM: 0.22, mode: 'seat_lowest', lengthM: 14.0 },
  { id: 'mos_eisley_west_dome', url: '/models/tatooine/eisleydome.glb', x: -134, z: 62, yaw: 0.25, sinkM: 0.28, mode: 'seat_lowest', lengthM: 22.0 },
  { id: 'mos_eisley_spire_west', url: '/models/tatooine/eisleytower.glb', x: -118, z: 76, yaw: 0.1, sinkM: 0.3, mode: 'seat_lowest', heightM: 20.0, axis: 'height' },
  // Use verified sunlit golden sandstone eisleytower (replaces dark-albedo galaxy/surface/mostower.glb)
  { id: 'mos_eisley_spire_east', url: '/models/tatooine/eisleytower.glb', x: -67, z: 76, yaw: 2.4, sinkM: 0.3, mode: 'seat_lowest', heightM: 19.5, axis: 'height' },
  { id: 'mos_eisley_house_sw', url: '/models/galaxy/surface/moshouse.glb', x: -120, z: 42, yaw: 0.4, sinkM: 0.22, mode: 'seat_lowest', lengthM: 14.0 },
  { id: 'mos_eisley_house_se', url: '/models/galaxy/surface/moshouse.glb', x: -72, z: 48, yaw: -0.9, sinkM: 0.22, mode: 'seat_lowest', lengthM: 13.5 },
  { id: 'mos_eisley_stall_1', url: '/models/tatooine/stall.glb', x: -97, z: 59, yaw: 0.5, sinkM: 0.08, mode: 'seat_lowest', lengthM: 5.0 },
  { id: 'mos_eisley_stall_2', url: '/models/tatooine/stall.glb', x: -87, z: 55, yaw: -0.65, sinkM: 0.08, mode: 'seat_lowest', lengthM: 5.0 },
  { id: 'mos_eisley_tanks', url: '/models/tatooine/tanks.glb', x: -112, z: 70, yaw: 0.9, sinkM: 0.12, mode: 'seat_lowest', lengthM: 5.0 },
  { id: 'mos_eisley_junk', url: '/models/tatooine/junk.glb', x: -92, z: 47, yaw: 1.4, sinkM: 0.08, mode: 'seat_lowest', lengthM: 4.0 },
  { id: 'x34_cantina_parked', assetId: 'x34_landspeeder', x: -92, z: 74, yaw: 0.85, hoverM: 0.38, mode: 'slope_align', lengthM: 3.4 },
  { id: 'speeder_bike_74z_post', assetId: 'speeder_bike_74z', x: -63, z: 66, yaw: -0.5, hoverM: 0.35, mode: 'slope_align', lengthM: 3.3 },

  // --- Imperial Garrison Outpost (strict 1:1 canon sizing vs 1.80 m human!) ---
  { id: 'imperial_atst_garrison', assetId: 'at_st', x: -54, z: 72, yaw: -0.8, sinkM: 0.05, mode: 'slope_align', heightM: 8.6, axis: 'height' },
  { id: 'imperial_lambda_pad', assetId: 'imperial_lambda', x: -42, z: 94, yaw: -0.65, sinkM: 0.08, mode: 'seat_lowest', lengthM: 20.0 },
  { id: 'imperial_tie_ln_pad', assetId: 'imperial_tie_ln', x: -58, z: 99, yaw: -0.7, sinkM: 0.05, mode: 'seat_lowest', heightM: 7.5, lengthM: 6.4, widthM: 6.4, axis: 'height' },

  // --- Lars Homestead & Moisture Vaporator Farm (96, -64) ---
  { id: 'lars_homestead_dome', assetId: 'lars_homestead', x: 105, z: -55, yaw: 0.4, sinkM: 0.22, mode: 'seat_lowest', lengthM: 9.0 },
  { id: 'lars_sunken_courtyard', assetId: 'lars_courtyard', x: 98, z: -69, yaw: 0.4, sinkM: 1.6, mode: 'seat_lowest', lengthM: 20.5 },
  { id: 'vaporator_lars_1', assetId: 'vaporator', x: 76, z: -50, yaw: 0.2, sinkM: 0.08, mode: 'seat_lowest', heightM: 4.2, axis: 'height' },
  { id: 'vaporator_lars_2', assetId: 'vaporator', x: 88, z: -44, yaw: 1.1, sinkM: 0.08, mode: 'seat_lowest', heightM: 4.2, axis: 'height' },
  { id: 'vaporator_lars_3', assetId: 'vaporator', x: 116, z: -48, yaw: 2.3, sinkM: 0.08, mode: 'seat_lowest', heightM: 4.2, axis: 'height' },
  { id: 'vaporator_lars_4', assetId: 'vaporator', x: 120, z: -66, yaw: 3.1, sinkM: 0.08, mode: 'seat_lowest', heightM: 4.2, axis: 'height' },
  { id: 'vaporator_lars_5', assetId: 'vaporator', x: 110, z: -84, yaw: 4.2, sinkM: 0.08, mode: 'seat_lowest', heightM: 4.2, axis: 'height' },
  { id: 'vaporator_lars_6', assetId: 'vaporator', x: 84, z: -82, yaw: 5.1, sinkM: 0.08, mode: 'seat_lowest', heightM: 4.2, axis: 'height' },

  // --- Mos Espa / Anakin's Home Quarter (-84, -96) ---
  { id: 'anakin_home_quarter', assetId: 'anakin_home', x: -84, z: -96, yaw: 0.25, sinkM: 0.22, mode: 'seat_lowest', lengthM: 14.0 },
  { id: 'mos_espa_block', url: '/models/galaxy/surface/mosespa.glb', x: -104, z: -105, yaw: 1.35, sinkM: 0.26, mode: 'seat_lowest', lengthM: 18.0 },
  { id: 'mos_espa_podracer', url: '/models/galaxy/surface/podracer.glb', x: -72, z: -88, yaw: 0.65, sinkM: 0.05, mode: 'slope_align', lengthM: 10.5 },
  { id: 'mos_espa_podengine', assetId: 'podengine', x: -78, z: -108, yaw: 2.2, sinkM: 0.16, mode: 'seat_lowest', lengthM: 8.0 },
  { id: 'mos_espa_stall', url: '/models/tatooine/stall.glb', x: -91, z: -86, yaw: -0.4, sinkM: 0.08, mode: 'seat_lowest', lengthM: 5.0 },
  { id: 'vaporator_espa_1', assetId: 'vaporator', x: -66, z: -104, yaw: 0.7, sinkM: 0.08, mode: 'seat_lowest', heightM: 4.2, axis: 'height' },

  // --- Jabba's Palace & Great Pit of Carkoon / Sarlacc (136, 112 .. 198, 162) ---
  { id: 'jabba_palace_fortress', assetId: 'jabba_palace_tower', x: 148, z: 124, yaw: -0.65, sinkM: 0.6, mode: 'seat_lowest', lengthM: 42.0 },
  { id: 'khetanna_sailbarge', assetId: 'sailbarge', x: 216, z: 148, yaw: -2.2, hoverM: 2.2, mode: 'slope_align', lengthM: 30.0 },
  { id: 'bantha_ii_skiff_pit', assetId: 'skiff', x: 185, z: 152, yaw: 0.85, hoverM: 1.8, mode: 'slope_align', lengthM: 9.1 },

  // --- Jawa Sandcrawler, Scrapyard & Krayt Dragon Skeleton (168, -138) ---
  { id: 'jawa_sandcrawler_hero', assetId: 'sandcrawler', x: 168, z: -138, yaw: -0.68, sinkM: 0.25, mode: 'slope_align', lengthM: 36.8 },
  { id: 'scrapyard_wreckhull', assetId: 'wreckhull', x: 148, z: -124, yaw: 0.9, sinkM: 0.28, mode: 'seat_lowest', lengthM: 14.0 },
  { id: 'scrapyard_podengine', assetId: 'podengine', x: 154, z: -148, yaw: -1.4, sinkM: 0.18, mode: 'seat_lowest', lengthM: 8.0 },
  { id: 'scrapyard_junk', url: '/models/tatooine/junk.glb', x: 158, z: -128, yaw: 0.4, sinkM: 0.08, mode: 'seat_lowest', lengthM: 4.2 },
  { id: 'krayt_dragon_bones', assetId: 'krayt', x: 126, z: -108, yaw: 0.55, sinkM: 0.65, mode: 'seat_lowest', lengthM: 46.0 },

  // --- Tusken Raider Ridge Camp (-178, -128) & Kenobi Hut (-185, 148) ---
  { id: 'tusken_tent_main', assetId: 'tusktent', x: -178, z: -128, yaw: 0.5, sinkM: 0.12, mode: 'seat_lowest', lengthM: 5.5 },
  { id: 'tusken_tent_north', assetId: 'tusktent', x: -187, z: -121, yaw: 1.6, sinkM: 0.12, mode: 'seat_lowest', lengthM: 5.2 },
  { id: 'tusken_shelter_ridge', assetId: 'tuskshelter', x: -171, z: -137, yaw: -0.7, sinkM: 0.12, mode: 'seat_lowest', lengthM: 6.0 },
  { id: 'kenobi_ridge_hut', assetId: 'kenobi_hut', x: -185, z: 148, yaw: 2.3, sinkM: 0.24, mode: 'seat_lowest', lengthM: 10.5 },
])

/** Builds the sculpted Great Pit of Carkoon (Sarlacc crater rim, gullet, and organic chitinous beak/teeth). */
function buildSarlaccPit(disposables) {
  const group = new THREE.Group()
  group.name = 'landmark-sarlacc-pit'
  const sandMat = new THREE.MeshStandardNodeMaterial({ color: 0xc99c66, roughness: 0.94, metalness: 0.02 })
  const gulletMat = new THREE.MeshStandardNodeMaterial({ color: 0x3b1f18, roughness: 0.78, metalness: 0.05 })
  const toothMat = new THREE.MeshStandardNodeMaterial({ color: 0xd9c8a6, roughness: 0.58, metalness: 0.04 })
  disposables.push(sandMat, gulletMat, toothMat)

  // Raised wind-blown dune crater berm (18 m diameter) with deep skirt so edges never float
  const rimG = new THREE.TorusGeometry(8.6, 1.55, 14, 36)
  rimG.rotateX(Math.PI * 0.5)
  rimG.scale(1, 0.55, 1)
  disposables.push(rimG)
  const rim = new THREE.Mesh(rimG, sandMat)
  rim.position.y = 0.2
  rim.castShadow = rim.receiveShadow = true
  group.add(rim)

  // Recessed shadowed sand funnel & dark maw throat
  const mawG = new THREE.CylinderGeometry(7.2, 1.8, 2.2, 28, 1, true)
  disposables.push(mawG)
  const maw = new THREE.Mesh(mawG, gulletMat)
  maw.position.y = -0.35
  maw.receiveShadow = true
  group.add(maw)

  const throatG = new THREE.CircleGeometry(2.2, 20)
  throatG.rotateX(-Math.PI * 0.5)
  disposables.push(throatG)
  const throat = new THREE.Mesh(throatG, gulletMat)
  throat.position.y = -1.25
  group.add(throat)

  // Inward-curving concentric rings of organic chitinous Sarlacc fangs
  const toothG = new THREE.ConeGeometry(0.24, 1.45, 7)
  disposables.push(toothG)
  for (const [ringR, count, yOff, tilt] of [[5.6, 18, 0.15, 0.62], [3.6, 14, -0.3, 0.78]]) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ringR
      const tooth = new THREE.Mesh(toothG, toothMat)
      tooth.position.set(Math.cos(a) * ringR, yOff, Math.sin(a) * ringR)
      tooth.rotation.order = 'YXZ'
      tooth.rotation.y = -a + Math.PI * 0.5
      tooth.rotation.x = tilt
      tooth.castShadow = tooth.receiveShadow = true
      group.add(tooth)
    }
  }
  return group
}

/**
 * Mounts, normalizes to strict 1:1 canon scale, and grounds all Tatooine landmarks & horizon weanies.
 */
export function createTatooineLandmarks({
  scene, groundHeight = () => 0, loader = null, basePrefix = '', fixedAssetBase = null,
} = {}) {
  const gl = loader ?? new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const group = new THREE.Group()
  group.name = 'tatooine-landmarks'
  scene.add(group)

  const disposables = []
  const placed = []
  const templateCache = new Map()
  const preferLocal = !fixedAssetBase

  const loadTemplate = (spec) => {
    const key = spec.assetId ? `asset:${spec.assetId}` : `url:${spec.url}`
    if (!templateCache.has(key)) {
      const promise = spec.assetId
        ? loadFixedAssetWithFallback(gl, spec.assetId, {
          base: fixedAssetBase ?? undefined,
          preferLocal,
          basePrefix,
        }).then(({ gltf }) => gltf.scene)
        : gl.loadAsync(assertFixedModelUrl(`${String(basePrefix).replace(/\/+$/, '')}${spec.url}`))
          .then((gltf) => gltf.scene)
      templateCache.set(key, promise)
    }
    return templateCache.get(key)
  }

  // Mount sculpted Sarlacc Pit immediately at (198, 162)
  const sarlacc = buildSarlaccPit(disposables)
  const sarlaccGround = alignActorToGround(sarlacc, groundHeight, {
    x: 198, z: 162, yaw: 0.3, lengthM: 18.0, widthM: 18.0, sinkM: 0.18, mode: 'seat_lowest',
  })
  group.add(sarlacc)
  placed.push({
    id: 'sarlacc_pit_carkoon',
    assetId: 'sarlacc',
    object: sarlacc,
    x: 198, z: 162, yaw: 0.3,
    fpLen: 18.0, fpWid: 18.0, sinkM: 0.18, mode: 'seat_lowest',
    size: [18, 2.2, 18],
    ratioToHuman: 18 / HUMAN_SCALE_M,
    grounding: sarlaccGround,
    lastTerrainY: sarlaccGround.centerY,
    hoverM: 0,
  })

  const promises = LANDMARK_PLACEMENTS.map((spec) =>
    loadTemplate(spec).then((tpl) => {
      const instance = tpl.clone(true)
      const assetMeta = spec.assetId ? FIXED_TATOOINE_ASSETS[spec.assetId] : null
      const canonSpec = {
        lengthM: spec.lengthM ?? assetMeta?.lengthM,
        heightM: spec.heightM ?? assetMeta?.heightM,
        widthM: spec.widthM ?? assetMeta?.widthM,
      }
      const norm = normalizeCanonScale(instance, canonSpec, { axis: spec.axis ?? 'auto' })
      const shadowMeshes = []
      const isSandcrawler = spec.assetId === 'sandcrawler'
      instance.traverse((o) => {
        if (!o.isMesh) return
        o.castShadow = true
        o.receiveShadow = true
        o.frustumCulled = true
        shadowMeshes.push(o)
        const mats = Array.isArray(o.material) ? o.material : [o.material]
        for (const m of mats) {
          if (!m) continue
          if (isSandcrawler) {
            const isGlass = /window/i.test(m.name ?? '')
            m.side = THREE.DoubleSide
            if (!isGlass) {
              m.transparent = false
              m.alphaTest = 0
              if (m.normalMap) m.normalScale?.set(1.25, 1.25)
              if (m.aoMap) m.aoMapIntensity = 1.25
              if (typeof m.roughness === 'number' && !m.roughnessMap) m.roughness = Math.max(m.roughness, 0.62)
            }
          } else if (typeof m.metalness === 'number' && m.metalness > 0.65 && !m.metalnessMap) {
            m.metalness = 0.35
            m.roughness = Math.max(m.roughness ?? 0.5, 0.45)
          }
        }
      })
      const holder = new THREE.Group()
      holder.name = `landmark-${spec.id}`
      holder.add(instance)
      const fpLen = Math.max(1.2, norm.size[2])
      const fpWid = Math.max(1.2, norm.size[0])
      // Soft grounded AO contact shadow beneath hero ships, walkers, Sandcrawler treads, and vaporators
      if (['sandcrawler', 'vaporator', 'at_st', 'imperial_lambda', 'imperial_tie_ln', 'tusktent', 'tuskshelter', 'wreckhull', 'podengine'].includes(spec.assetId)) {
        const aoDecal = createContactShadowDecal({
          width: Math.max(1.8, fpWid * (isSandcrawler ? 1.28 : 1.45)),
          length: Math.max(1.8, fpLen * (isSandcrawler ? 1.15 : 1.45)),
          opacity: isSandcrawler ? 0.72 : spec.assetId === 'vaporator' ? 0.58 : 0.62,
          yOffset: (spec.sinkM ?? 0.08) + 0.035,
          name: `ao-landmark-${spec.id}`,
        })
        holder.add(aoDecal)
      }
      const sinkM = spec.sinkM ?? 0.1
      const mode = spec.mode ?? 'seat_lowest'
      const yaw = spec.yaw ?? 0
      const hoverM = spec.hoverM ?? 0
      // Keep vaporators & hero landmarks casting real CSM shadows across full view range
      const shadowRangeM = spec.assetId === 'vaporator' || Math.max(fpLen, fpWid) >= 14 ? 360 : 180
      const grounding = alignActorToGround(holder, groundHeight, {
        x: spec.x, z: spec.z, yaw, lengthM: fpLen, widthM: fpWid, sinkM, hoverM, mode,
      })
      group.add(holder)
      placed.push({
        id: spec.id,
        assetId: spec.assetId ?? null,
        object: holder,
        shadowMeshes,
        shadowRangeM,
        casting: true,
        x: spec.x, z: spec.z, yaw, fpLen, fpWid, sinkM, mode, hoverM,
        size: norm.size,
        ratioToHuman: norm.ratioToHuman,
        grounding,
        lastTerrainY: grounding.centerY,
      })
    }).catch((err) => {
      console.warn(`tatooine landmark ${spec.id}: ${err?.message ?? err}`)
    }),
  )

  function update(tSeconds, camera) {
    if (!camera) return
    const cx = camera.position.x
    const cz = camera.position.z
    for (const item of placed) {
      // Re-seat automatically once async port terrain tiles stream in (prevents y=0 burial or LOD float)
      const curY = groundHeight(item.x, item.z)
      if (Number.isFinite(curY) && Math.abs(curY - item.lastTerrainY) > 0.02) {
        item.grounding = alignActorToGround(item.object, groundHeight, {
          x: item.x, z: item.z, yaw: item.yaw,
          lengthM: item.fpLen, widthM: item.fpWid, sinkM: item.sinkM,
          hoverM: item.hoverM, mode: item.mode,
        })
        item.lastTerrainY = curY
      }
      const dist = Math.hypot(item.x - cx, item.z - cz)
      item.object.visible = dist <= ULTRA_LOD_CONFIG.landmarkHorizonMaxM
      // Distance-gate CSM shadow submission so off-hub landmarks don't multiply 4-cascade CPU draw cost
      if (item.shadowMeshes) {
        const wantShadow = dist <= item.shadowRangeM
        if (wantShadow !== item.casting) {
          item.casting = wantShadow
          for (const m of item.shadowMeshes) m.castShadow = wantShadow
        }
      }
      // Gentle repulsor bob for hovering Sail Barge, Bantha-II Skiff, X-34 and 74-Z speeder bike
      if (item.hoverM > 0) {
        item.object.position.y = item.grounding.groundedY + Math.sin(tSeconds * 1.6 + item.x * 0.1) * 0.09
      }
    }
  }

  function groundingAudit() {
    let floatingCount = 0
    let maxAirGapM = 0
    let worstId = null
    let hovering = 0
    for (const item of placed) {
      if (item.hoverM > 0) { hovering++; continue }
      const gap = item.grounding?.airGapM ?? 0
      if (gap > maxAirGapM) { maxAirGapM = gap; worstId = item.id }
      if (item.grounding?.floating) floatingCount++
    }
    return {
      total: placed.length,
      grounded: placed.length - hovering,
      hovering,
      floatingCount,
      maxAirGapM: Number(maxAirGapM.toFixed(4)),
      worstId,
      canonSample: placed.slice(0, 12).map((p) => ({
        id: p.id,
        sizeM: p.size.map((v) => Number(v.toFixed(2))),
        ratioToHuman: Number(p.ratioToHuman.toFixed(2)),
      })),
    }
  }

  return {
    group,
    placed,
    ready: Promise.allSettled(promises),
    update,
    groundingAudit,
    dispose() {
      scene.remove(group)
      for (const d of disposables) d.dispose?.()
    },
  }
}
