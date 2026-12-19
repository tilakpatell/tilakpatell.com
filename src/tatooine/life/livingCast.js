// Living Tatooine ecosystem & town cast runtime: Bantha herds, Dewback + Sandtrooper
// patrols, Scurrier alley scavengers, Jawa Sandcrawler crews, Tusken ridge lookouts,
// Mos Eisley droids, and townsfolk with multi-lobe PBR, wind-coupled cloth, terrain
// foot/hoof grounding (zero floating feet), skeletal clips, and storm-aware AI reactions.
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { getStormReaction } from '../ai/dailyRoutines.js'
import { alignActorToGround } from '../cast/armIk.js'
import { createWindCapeMesh } from '../cast/clothGpu.js'
import {
  assertFixedModelUrl, FIXED_TATOOINE_ASSETS, loadFixedAssetWithFallback, normalizeCanonScale,
} from '../cast/fixedModels.js'
import { createContactShadowDecal, upgradeCastMaterials } from '../cast/multiLobeMaterial.js'
import { planOpenWorldLife, ULTRA_LIFE_CONFIG } from './herds.js'

const CLIP_PACKS = Object.freeze({
  dewback: '/models/galaxy/bf2017/clips-dewback.glb',
  jawa: '/models/galaxy/bf2017/clips-jawa.glb',
})

function pickClip(clips, pattern) {
  if (!clips?.length) return null
  return clips.find((c) => pattern.test(c.name)) ?? clips[0]
}

/**
 * Converts zero-clip SkinnedMeshes to lightweight static Meshes so Three.js WebGPU
 * never wastes 5-pass bone storage buffer updates on frozen skeletons.
 */
function bakeStaticSkeleton(sceneRoot) {
  sceneRoot.updateMatrixWorld(true)
  const replacements = []
  sceneRoot.traverse((o) => {
    if (!o.isSkinnedMesh) return
    const staticMesh = new THREE.Mesh(o.geometry, o.material)
    staticMesh.name = o.name
    staticMesh.position.copy(o.position)
    staticMesh.quaternion.copy(o.quaternion)
    staticMesh.scale.copy(o.scale)
    staticMesh.castShadow = o.castShadow
    staticMesh.receiveShadow = o.receiveShadow
    staticMesh.frustumCulled = true
    replacements.push([o, staticMesh])
  })
  for (const [oldMesh, newMesh] of replacements) {
    if (oldMesh.parent) oldMesh.parent.add(newMesh)
    oldMesh.parent?.remove(oldMesh)
  }
}

/**
 * Instantiates and animates the central Tatooine living cast at strict 1:1 canon scale.
 */
export function createLivingCast({
  scene, seed = 'tatooine', groundHeight = () => 0, loader = null,
  basePrefix = '', fixedAssetBase = null,
} = {}) {
  const gl = loader ?? new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const group = new THREE.Group()
  group.name = 'tatooine-living-cast'
  scene.add(group)

  const plan = planOpenWorldLife(seed)
  const preferLocal = !fixedAssetBase
  const templateCache = new Map()
  const clipCache = new Map()
  const actors = []

  const loadClips = (assetId) => {
    const rel = CLIP_PACKS[assetId]
    if (!rel) return Promise.resolve([])
    if (!clipCache.has(assetId)) {
      const url = assertFixedModelUrl(`${String(basePrefix).replace(/\/+$/, '')}${rel}`)
      clipCache.set(assetId, gl.loadAsync(url).then((g) => g.animations ?? []).catch(() => []))
    }
    return clipCache.get(assetId)
  }

  // Upgrade multi-lobe PBR materials & bake zero-clip skeletons ONCE per template (shared pipelines!)
  const loadTemplate = (assetId, archetype, category) => {
    const cacheKey = `${assetId}:${archetype}`
    if (!templateCache.has(cacheKey)) {
      templateCache.set(
        cacheKey,
        Promise.all([
          loadFixedAssetWithFallback(gl, assetId, {
            base: fixedAssetBase ?? undefined,
            preferLocal,
            basePrefix,
          }),
          loadClips(assetId),
        ]).then(([{ gltf }, extraClips]) => {
          const clips = [...(gltf.animations ?? []), ...extraClips]
          const tpl = gltf.scene
          if (!clips.length) bakeStaticSkeleton(tpl)
          const canon = FIXED_TATOOINE_ASSETS[assetId] ?? { heightM: 1.8 }
          const axis = category === 'creature' && canon.lengthM ? 'length' : 'auto'
          const norm = normalizeCanonScale(tpl, canon, { axis })
          upgradeCastMaterials(tpl, { archetype, actorHeightM: norm.size[1] })
          return { tpl, clips, norm, hasClips: clips.length > 0 }
        }),
      )
    }
    return templateCache.get(cacheKey)
  }

  const promises = plan.map((spec) =>
    loadTemplate(spec.assetId, spec.archetype, spec.category).then(({ tpl, clips, norm, hasClips }) => {
      const body = hasClips ? cloneSkinned(tpl) : tpl.clone(true)
      const shadowMeshes = []
      const allowsShadow = true
      body.traverse((o) => {
        if (!o.isMesh) return
        o.castShadow = allowsShadow
        o.receiveShadow = true
        o.frustumCulled = !o.isSkinnedMesh
        shadowMeshes.push(o)
      })

      const root = new THREE.Group()
      root.name = `cast-${spec.id}`
      root.add(body)

      // Terrain-conforming soft elliptical belly/hoof ambient-occlusion contact shadow decal
      const isLarge = spec.assetId === 'bantha' || spec.assetId === 'dewback'
      const contactShadow = createContactShadowDecal({
        width: Math.max(1.15, norm.size[0] * (isLarge ? 1.48 : 1.55)),
        length: Math.max(1.25, norm.size[2] * (isLarge ? 1.24 : 1.55)),
        opacity: spec.assetId === 'bantha' ? 0.72 : isLarge ? 0.64 : 0.56,
        yOffset: 0.036,
        name: `ao-shadow-${spec.id}`,
      })
      root.add(contactShadow)

      let cape = null
      if (spec.withCape) {
        const h = norm.size[1]
        cape = createWindCapeMesh({
          width: Math.max(0.45, Math.min(0.85, norm.size[0] * 0.85)),
          height: Math.max(0.55, h * 0.56),
          color: spec.capeColor ?? 0x8b6a48,
          origin: new THREE.Vector3(0, h * 0.78, -Math.max(0.12, norm.size[2] * 0.25)),
          phase: spec.phase,
          name: `cape-${spec.id}`,
        })
        cape.mesh.castShadow = false
        root.add(cape.mesh)
      }

      let mixer = null
      if (hasClips) {
        mixer = new THREE.AnimationMixer(body)
        const clip = pickClip(clips, /^walk$/i) ?? pickClip(clips, /walk|idle/i)
        if (clip) {
          const action = mixer.clipAction(clip)
          action.time = spec.phase * Math.max(0.5, clip.duration)
          action.play()
        }
      }

      const grounding = alignActorToGround(root, groundHeight, {
        x: spec.x,
        z: spec.z,
        yaw: spec.yaw,
        lengthM: Math.max(0.5, norm.size[2]),
        widthM: Math.max(0.45, norm.size[0]),
        sinkM: 0.02,
        mode: spec.mode ?? 'biped',
      })
      group.add(root)

      const drawRangeM = spec.assetId === 'bantha' || spec.assetId === 'dewback' ? 230 : 145
      // Keep crisp CSM shadows ALWAYS on for visible hero herds (Bantha/Dewback) & Tuskens; generous range for town cast
      const shadowRangeM = spec.assetId === 'bantha' || spec.assetId === 'dewback' || spec.archetype === 'tusken'
        ? drawRangeM
        : 95

      actors.push({
        spec,
        root,
        body,
        cape,
        mixer,
        shadowMeshes,
        drawRangeM,
        shadowRangeM,
        casting: allowsShadow,
        size: norm.size,
        ratioToHuman: norm.ratioToHuman,
        posX: spec.x,
        posZ: spec.z,
        lastSampleX: spec.x,
        lastSampleZ: spec.z,
        lastTerrainY: grounding.centerY,
        clothAcc: 0,
        yaw: spec.yaw,
        grounding,
        posture: 'normal',
        sheltered: false,
      })
    }).catch((err) => {
      console.warn(`tatooine living cast ${spec.id}: ${err?.message ?? err}`)
    }),
  )

  let stormOverride = null
  let lastStormStats = { reactingCount: 0, shelteringCount: 0, bracedCount: 0 }

  function update(tSeconds, dt, camera, weather = {}) {
    const elapsed = Math.min(0.1, Math.max(0, dt))
    const camX = camera?.position?.x ?? 0
    const camZ = camera?.position?.z ?? 0
    const haboob = stormOverride ?? weather.haboobIntensity ?? weather.storm ?? 0
    const windSpeed = stormOverride != null ? Math.max(weather.windSpeed ?? 8, stormOverride * 22) : (weather.windSpeed ?? 8)
    const windDir = weather.windDir ?? [0.94, 0.34]
    const weatherCtx = { haboobIntensity: haboob, windSpeed }

    let reactingCount = 0
    let shelteringCount = 0
    let bracedCount = 0

    for (const actor of actors) {
      const { spec } = actor
      const dist = Math.hypot(actor.posX - camX, actor.posZ - camZ)
      const inRange = dist <= actor.drawRangeM
      actor.root.visible = inRange
      if (actor.shadowMeshes.length) {
        const wantShadow = inRange && dist <= actor.shadowRangeM
        if (wantShadow !== actor.casting) {
          actor.casting = wantShadow
          for (const m of actor.shadowMeshes) m.castShadow = wantShadow
        }
      }
      if (!inRange) {
        const curY = groundHeight(actor.posX, actor.posZ)
        if (Number.isFinite(curY) && Math.abs(curY - actor.lastTerrainY) > 0.05) {
          actor.grounding = alignActorToGround(actor.root, groundHeight, {
            x: actor.posX, z: actor.posZ, yaw: actor.yaw,
            lengthM: Math.max(0.5, actor.size[2]), widthM: Math.max(0.45, actor.size[0]),
            sinkM: 0.02, mode: spec.mode ?? 'biped',
          })
          actor.lastTerrainY = curY
        }
        if (haboob > 0.55 || windSpeed >= 14) {
          const r = spec.routineArchetype
            ? getStormReaction(spec.routineArchetype, weatherCtx)
            : { reacting: true, seeksShelter: spec.category === 'creature', posture: spec.category === 'creature' ? 'hunched_shelter_run' : 'braced_wind_stance' }
          if (r.reacting) reactingCount++
          if (r.seeksShelter) shelteringCount++
          if (r.posture === 'braced_wind_stance') bracedCount++
        }
        continue
      }
      const reaction = spec.routineArchetype
        ? getStormReaction(spec.routineArchetype, weatherCtx)
        : (haboob > 0.55 || windSpeed >= 14
          ? { reacting: true, seeksShelter: spec.category === 'creature', posture: spec.category === 'creature' ? 'hunched_shelter_run' : 'braced_wind_stance', speedFactor: spec.category === 'creature' ? 1.25 : 0.78 }
          : { reacting: false, seeksShelter: false, posture: 'normal', speedFactor: 1.0 })

      actor.posture = reaction.posture
      if (reaction.reacting) reactingCount++
      if (reaction.posture === 'braced_wind_stance') bracedCount++

      let targetX = spec.x
      let targetZ = spec.z
      if (reaction.seeksShelter && spec.shelter) {
        targetX = spec.shelter[0] + Math.cos(spec.phase * 6.283) * 3.5
        targetZ = spec.shelter[1] + Math.sin(spec.phase * 6.283) * 3.5
        const dx = targetX - actor.posX
        const dz = targetZ - actor.posZ
        const d = Math.hypot(dx, dz)
        if (d > 1.2) {
          const step = Math.min(d, spec.speed * reaction.speedFactor * elapsed)
          actor.posX += (dx / d) * step
          actor.posZ += (dz / d) * step
          actor.yaw = Math.atan2(dx, dz)
          actor.sheltered = false
        } else {
          actor.sheltered = true
        }
        shelteringCount++
      } else {
        actor.sheltered = false
        // Smooth deterministic figure-8 / loop patrol around home anchor
        const omega = (spec.speed * reaction.speedFactor) / Math.max(2.0, spec.patrolRadius)
        const ang = tSeconds * omega + spec.phase * Math.PI * 2
        const nextX = spec.x + Math.sin(ang) * spec.patrolRadius
        const nextZ = spec.z + Math.sin(ang * 0.5) * Math.cos(ang) * spec.patrolRadius * 0.75
        const dx = nextX - actor.posX
        const dz = nextZ - actor.posZ
        if (Math.hypot(dx, dz) > 1e-4) actor.yaw = Math.atan2(dx, dz)
        actor.posX = nextX
        actor.posZ = nextZ
      }

      const curY = groundHeight(actor.posX, actor.posZ)
      const movedDist = Math.hypot(actor.posX - actor.lastSampleX, actor.posZ - actor.lastSampleZ)
      if (actor.spec.mode === 'biped' || movedDist > 0.25 || !Number.isFinite(actor.lastTerrainY) || Math.abs(curY - actor.lastTerrainY) > 0.03) {
        actor.grounding = alignActorToGround(actor.root, groundHeight, {
          x: actor.posX,
          z: actor.posZ,
          yaw: actor.yaw,
          lengthM: Math.max(0.5, actor.size[2]),
          widthM: Math.max(0.45, actor.size[0]),
          sinkM: 0.02,
          mode: spec.mode ?? 'biped',
        })
        actor.lastSampleX = actor.posX
        actor.lastSampleZ = actor.posZ
        actor.lastTerrainY = curY
      } else {
        actor.root.position.set(actor.posX, actor.grounding.groundedY, actor.posZ)
        actor.root.rotation.y = actor.yaw
      }

      if (dist <= ULTRA_LIFE_CONFIG.animUpdateRadiusM) {
        if (actor.mixer) {
          actor.mixer.update(elapsed * reaction.speedFactor)
        } else {
          // Subtle living gait sway / droid chassis vibration with feet pinned to ground (never floating)
          const cadence = spec.category === 'droid' ? 3.2 : spec.archetype === 'bantha' ? 1.8 : 5.4
          const phase = tSeconds * cadence + spec.phase * 12.0
          const sway = actor.sheltered ? 0.01 : spec.archetype === 'bantha' ? 0.022 : 0.045
          actor.body.rotation.z = Math.sin(phase) * sway
          actor.body.rotation.x = reaction.posture === 'hunched_shelter_run' ? 0.16
            : reaction.posture === 'braced_wind_stance' ? 0.10
              : Math.sin(phase * 0.5) * 0.02
        }
      }

      if (actor.cape && dist <= Math.min(55, ULTRA_LIFE_CONFIG.clothSimRadiusM)) {
        actor.clothAcc += elapsed
        if (actor.clothAcc >= 1 / 30) {
          actor.cape.update(Math.min(1 / 30, actor.clothAcc), {
            time: tSeconds,
            windDir,
            windSpeed,
            haboobIntensity: haboob,
            sheltered: actor.sheltered,
            actorYaw: actor.yaw,
          })
          actor.clothAcc = 0
        }
      }
    }

    lastStormStats = { reactingCount, shelteringCount, bracedCount }
  }

  function groundingAudit() {
    let floatingCount = 0
    let maxAirGapM = 0
    for (const a of actors) {
      const gap = a.grounding?.airGapM ?? 0
      if (gap > maxAirGapM) maxAirGapM = gap
      if (a.grounding?.floating) floatingCount++
    }
    return {
      total: actors.length,
      floatingCount,
      maxAirGapM: Number(maxAirGapM.toFixed(4)),
      clothCount: actors.filter((a) => a.cape).length,
      animatedClipsCount: actors.filter((a) => a.mixer).length,
      storm: { ...lastStormStats },
    }
  }

  return {
    group,
    actors,
    ready: Promise.allSettled(promises),
    update,
    groundingAudit,
    setStormOverride(intensity) {
      stormOverride = intensity == null ? null : Math.max(0, Math.min(1, Number(intensity)))
    },
    dispose() {
      scene.remove(group)
      for (const a of actors) {
        a.mixer?.stopAllAction()
        a.cape?.dispose()
      }
    },
  }
}
