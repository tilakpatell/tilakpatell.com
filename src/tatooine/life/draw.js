// Tatooine's life drawn: each kind's model (made with Meshy, cut by
// scripts/tatooine-life.mjs) stood on the ground at its real size, one copy
// an animal, placed by herds.js from the shared clock. Lit by the scene's
// suns and sky like everything else, and given the same air.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { lifeNear } from './herds.js'

/** Each kind's length nose to tail (a bird: wingspan), metres. */
export const LENGTH = Object.freeze({ bantha: 5.2, dewback: 4.2, 'womp-rat': 2.0, 'carrion-bird': 2.8 })

/**
 * The model file for a kind at a quality level (the cuts scripts/gen3d/web.mjs makes: .ultra 300k
 * triangles, .hq 120k, the plain file 60k, .lo 20k). Animals stand 90 m off or more, so Ultra takes
 * the 120k cut and Low the 20k one: the same animal, lighter.
 */
export const modelUrl = (kind, quality) => `/models/gen3d/tatooine-${kind}${{ ultra: '.hq', high: '', mid: '.lo', low: '.lo' }[quality] ?? ''}.glb`

/**
 * @param {{ scene: THREE.Scene, light: ReturnType<typeof import('../sky/light.js').createTatooineLight>,
 *   seed?: number|string, quality?: string, groundHeight?: (x: number, z: number) => number,
 *   allowed?: (kind: string, x: number, z: number) => boolean }} o
 */
export function createLife({ scene, light, seed = 'tatooine', quality = 'high', groundHeight = () => 0, allowed }) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const templates = {}
  const live = new Map()
  const group = new THREE.Group()
  group.name = 'tatooine-life'
  scene.add(group)

  for (const kind of Object.keys(LENGTH)) {
    loader.load(
      modelUrl(kind, quality),
      (gltf) => {
        const root = gltf.scene
        // its real size: the longest horizontal side to the kind's length, its feet on y = 0
        const box = new THREE.Box3().setFromObject(root)
        const size = box.getSize(new THREE.Vector3())
        const s = LENGTH[kind] / Math.max(size.x, size.z)
        root.scale.setScalar(s)
        root.position.set(-((box.min.x + box.max.x) / 2) * s, -box.min.y * s, -((box.min.z + box.max.z) / 2) * s)
        root.traverse((m) => {
          if (!m.isMesh) return
          m.castShadow = true
          m.receiveShadow = true
          light.applyAir(m.material)
        })
        const holder = new THREE.Group()
        holder.add(root)
        templates[kind] = holder
      },
      undefined,
      () => {
        // a model not yet made is left out; nothing else stands in for it
      },
    )
  }

  let age = Infinity
  let list = []
  return {
    /** Each frame, with the shared instant and the sky's state. */
    update(tSeconds, dt, camera, sky, heat) {
      age += dt
      if (age >= 0.5) {
        list = lifeNear(tSeconds, seed, [camera.position.x, camera.position.z], { hour: sky.time.hour, shimmer: heat?.shimmer, storm: sky.weather.storm, allowed })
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
        o.position.set(a.x, groundHeight(a.x, a.z) + (a.y ?? 0), a.z)
        // a soaring bird banks into its turn
        o.rotation.set(0, a.heading, a.bank ?? 0, 'YXZ')
        o.scale.setScalar(a.scale)
      }
      for (const [id, o] of live) {
        if (seen.has(id)) continue
        group.remove(o)
        live.delete(id)
      }
    },
    get count() {
      return live.size
    },
    dispose() {
      scene.remove(group)
      live.clear()
    },
  }
}
