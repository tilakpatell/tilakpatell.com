// Tatooine's living world drawn: distant roaming wildlife herds (herds.js),
// iconic grounded 1:1 canon landmarks & horizon weanies (landmarks.js),
// living ecosystem cast with multi-lobe PBR, wind-coupled cloth & storm-aware AI (livingCast.js),
// and seamless exterior-to-interior portal transitions (interiors/portalTransition.js).
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { alignActorToGround } from '../cast/armIk.js'
import { getFallbackAudit } from '../cast/fixedModels.js'
import { createContactShadowDecal } from '../cast/multiLobeMaterial.js'
import { createInteriorPortalSystem } from '../interiors/portalTransition.js'
import { lifeNear } from './herds.js'
import { createTatooineLandmarks } from './landmarks.js'
import { createLivingCast } from './livingCast.js'

/** Each kind's length nose to tail (a bird: wingspan), metres (strict 1:1 canon). */
export const LENGTH = Object.freeze({ bantha: 5.2, dewback: 4.2, 'womp-rat': 2.0, 'carrion-bird': 2.8 })

/**
 * The model file for a kind at a quality level (the cuts scripts/gen3d/web.mjs makes: .ultra 300k
 * triangles, .hq 120k, the plain file 60k, .lo 20k). RTX 5090 Ultra streams full .ultra 300k cuts.
 */
export const modelUrl = (kind, quality) => `/models/gen3d/tatooine-${kind}${{ ultra: '.hq', high: '', mid: '.lo', low: '.lo' }[quality] ?? ''}.glb`

/**
 * @param {{ scene: THREE.Scene, light: ReturnType<typeof import('../sky/light.js').createTatooineLight>,
 *   seed?: number|string, quality?: string, groundHeight?: (x: number, z: number) => number,
 *   allowed?: (kind: string, x: number, z: number) => boolean }} o
 */
export function createLife({ scene, light, seed = 'tatooine', quality = 'high', groundHeight = () => 0, allowed, portGround = null }) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const basePrefix = (import.meta.env?.BASE_URL ?? '/').replace(/\/$/, '')
  const fixedAssetBase = import.meta.env?.VITE_TATOOINE_FIXED_BASE ?? null
  const templates = {}
  const live = new Map()
  const group = new THREE.Group()
  group.name = 'tatooine-life'
  scene.add(group)

  for (const kind of Object.keys(LENGTH)) {
    loader.load(
      `${basePrefix}${modelUrl(kind, quality)}`,
      (gltf) => {
        const root = gltf.scene
        // its real size: the longest horizontal side to the kind's length, its feet on y = 0
        const box = new THREE.Box3().setFromObject(root)
        const size = box.getSize(new THREE.Vector3())
        const s = LENGTH[kind] / Math.max(size.x, size.z, 1e-4)
        root.scale.setScalar(s)
        root.position.set(-((box.min.x + box.max.x) / 2) * s, -box.min.y * s, -((box.min.z + box.max.z) / 2) * s)
        root.traverse((m) => {
          if (!m.isMesh) return
          m.castShadow = true
          m.receiveShadow = true
          light?.applyAir?.(m.material)
        })
        const holder = new THREE.Group()
        holder.add(root)
        if (kind !== 'carrion-bird') {
          const len = LENGTH[kind]
          holder.add(createContactShadowDecal({ width: len * 0.68, length: len * 1.15, opacity: 0.62, yOffset: 0.04 }))
        }
        templates[kind] = holder
      },
      undefined,
      () => {
        // a model not yet made is left out; nothing else stands in for it
      },
    )
  }

  // Mount RTX 5090 Ultra landmarks, living ecosystem cast & seamless interior portals
  const landmarks = createTatooineLandmarks({ scene: group, groundHeight, loader, basePrefix, fixedAssetBase })
  const livingCast = createLivingCast({ scene: group, seed, groundHeight, loader, basePrefix, fixedAssetBase })
  const portals = createInteriorPortalSystem({ scene: group, groundHeight, loader, basePrefix, light, portGround })
  let allReady = false
  const readyPromise = Promise.all([landmarks.ready, livingCast.ready, portals.ready]).then(() => {
    allReady = true
    return true
  })

  let lastLifeMs = 0
  const lifeHook = {
    get ready() { return allReady },
    readyPromise,
    landmarks,
    livingCast,
    portals,
    get updateMs() { return lastLifeMs },
    stats: () => ({
      distantHerds: live.size,
      landmarks: landmarks.placed.length,
      livingCast: livingCast.actors.length,
      portalHubs: portals.hubs.length,
      updateMs: Number(lastLifeMs.toFixed(3)),
    }),
    groundingAudit: () => ({
      landmarks: landmarks.groundingAudit(),
      livingCast: livingCast.groundingAudit(),
    }),
    portalState: () => portals.state(),
    fallbackAudit: () => getFallbackAudit(),
    setStormOverride: (v) => livingCast.setStormOverride(v),
  }
  if (typeof window !== 'undefined' && (import.meta.env?.DEV || /[?&]proof\b/.test(location.hash))) {
    window.__tatooineLife__ = lifeHook
  }

  let age = Infinity
  let list = []
  return {
    /** Each frame, with the shared instant and the sky's state. */
    update(tSeconds, dt, camera, sky, heat) {
      const t0 = performance.now()
      const hour = sky?.time?.hour ?? 12
      const weather = sky?.weather ?? {}
      age += dt
      if (age >= 0.5) {
        list = lifeNear(tSeconds, seed, [camera.position.x, camera.position.z], {
          hour, shimmer: heat?.shimmer, storm: weather.storm, allowed,
        })
        age = 0
      }
      const seen = new Set()
      for (const a of list) {
        const t = templates[a.kind]
        if (!t) continue
        seen.add(a.id)
        let o = live.get(a.id)
        if (!o) {
          o = t.clone()
          live.set(a.id, o)
          group.add(o)
        }
        if (a.kind === 'carrion-bird') {
          o.position.set(a.x, groundHeight(a.x, a.z) + (a.y ?? 0), a.z)
          o.rotation.set(0, a.heading, a.bank ?? 0, 'YXZ')
        } else {
          // Ground-snapped quadrupeds with dune slope alignment (zero floating hooves)
          const len = LENGTH[a.kind] * a.scale
          alignActorToGround(o, groundHeight, {
            x: a.x, z: a.z, yaw: a.heading, lengthM: len, widthM: len * 0.5, sinkM: 0.03, mode: 'slope_align',
          })
        }
        o.scale.setScalar(a.scale)
      }
      for (const [id, o] of live) {
        if (seen.has(id)) continue
        group.remove(o)
        live.delete(id)
      }

      landmarks.update(tSeconds, camera)
      livingCast.update(tSeconds, dt, camera, weather)
      portals.update(tSeconds, dt, camera)
      lastLifeMs = performance.now() - t0
    },
    get count() {
      return live.size + livingCast.actors.length
    },
    ready: readyPromise,
    groundingAudit: lifeHook.groundingAudit,
    portalState: lifeHook.portalState,
    bindPortGround: portals.bindPortGround,
    dispose() {
      landmarks.dispose()
      livingCast.dispose()
      portals.dispose()
      scene.remove(group)
      live.clear()
      if (typeof window !== 'undefined' && window.__tatooineLife__ === lifeHook) {
        delete window.__tatooineLife__
      }
    },
  }
}
