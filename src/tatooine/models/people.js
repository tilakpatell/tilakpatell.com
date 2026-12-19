// Living Tatooine town walkers at 1:1 human scale (1.80 m reference).
// Strictly refuses legacy unfixed / forbidden placeholder models via assertFixedModelUrl,
// upgrades loaded materials to multi-lobe PBR, snaps feet to terrain with zero floating,
// and reacts to haboob wind peaks by seeking shelter or hunching into the storm.
//
//   createPeople({ scene, url, spots, heightAt, origin, height, clip, archetype, shelters })
//     -> { ready, update(dt, weather), dispose(), group }

import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'
import { assertFixedModelUrl, HUMAN_SCALE_M } from '../cast/fixedModels.js'
import { upgradeCastMaterials } from '../cast/multiLobeMaterial.js'
import { alignActorToGround } from '../cast/armIk.js'
import { createWindCapeMesh } from '../cast/clothGpu.js'

export const PERSON_HEIGHT = HUMAN_SCALE_M
const WALK_SPEED = 1.35 // metres a second, an easy walk
const PATH = 8 // metres each way

/** A walk to and fro: where along an out-and-back path of `length` metres a walker is after `s` metres walked. */
export function toAndFro(s, length = PATH) {
  const t = ((s % (2 * length)) + 2 * length) % (2 * length)
  return t <= length ? { along: t, back: false } : { along: 2 * length - t, back: true }
}

export function createPeople({
  scene, url, spots, heightAt = null, origin = () => [0, 0, 0], height = PERSON_HEIGHT,
  clip = /walk/i, loader = null, archetype = 'townsfolk', withCape = false, capeColor = 0x8d6947,
  shelters = [],
}) {
  assertFixedModelUrl(url)
  const group = new THREE.Group()
  group.name = 'tatooine-people'
  scene.add(group)
  const walkers = []
  const gl = loader ?? new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

  const ready = gl.loadAsync(url).then((gltf) => {
    const box = new THREE.Box3().setFromObject(gltf.scene)
    const scale = height / Math.max(1e-3, box.max.y - box.min.y)
    const walk = gltf.animations.find((a) => clip.test(a.name)) ?? gltf.animations[0] ?? null
    for (const [i, spot] of spots.entries()) {
      const root = new THREE.Group()
      const body = cloneSkinned(gltf.scene)
      body.scale.setScalar(scale)
      body.position.y = -box.min.y * scale
      upgradeCastMaterials(body, { archetype })
      body.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true
          o.receiveShadow = true
          o.frustumCulled = false
        }
      })
      root.add(body)
      const cape = withCape
        ? createWindCapeMesh({ width: 0.62, height: height * 0.56, color: capeColor, phase: i * 0.37 })
        : null
      if (cape) root.add(cape.mesh)
      group.add(root)
      const mixer = new THREE.AnimationMixer(body)
      if (walk) mixer.clipAction(walk).play()
      // spread the walkers along their paths so no two step together
      walkers.push({ root, body, cape, mixer, spot, s: (i * 3.7) % (2 * PATH) })
    }
    return walkers.length
  })

  const fwd = new THREE.Vector3()
  let elapsed = 0
  function update(dt, weather = {}) {
    elapsed += Math.max(0, dt)
    const [ox, oy, oz] = origin()
    const haboob = weather.haboobIntensity ?? weather.storm ?? 0
    const windSpeed = weather.windSpeed ?? 8
    const windDir = weather.windDir ?? [0.94, 0.34]
    const stormSeek = haboob > 0.55 || windSpeed >= 14
    for (const w of walkers) {
      const speedMul = stormSeek ? 1.32 : 1.0
      w.s += WALK_SPEED * speedMul * dt
      w.mixer.update(dt * speedMul)
      let x = w.spot.p[0]
      let z = w.spot.p[2]
      let yaw = w.spot.yaw
      if (stormSeek && shelters.length) {
        const ref = shelters[0]
        const dx = ref[0] - x
        const dz = ref[2] - z
        const d = Math.hypot(dx, dz) || 1
        const progress = Math.min(1, (w.s * 0.15) % 1)
        x += (dx / d) * Math.min(d, progress * PATH)
        z += (dz / d) * Math.min(d, progress * PATH)
        yaw = Math.atan2(dx, dz)
      } else {
        const { along, back } = toAndFro(w.s)
        fwd.set(Math.sin(w.spot.yaw), 0, Math.cos(w.spot.yaw))
        x = w.spot.p[0] + fwd.x * along
        z = w.spot.p[2] + fwd.z * along
        yaw = w.spot.yaw + (back ? Math.PI : 0)
      }
      if (heightAt) {
        alignActorToGround(w.root, heightAt, { x, z, yaw, lengthM: 0.65, widthM: 0.55, sinkM: 0.02, mode: 'biped' })
        w.root.position.x -= ox
        w.root.position.y -= oy
        w.root.position.z -= oz
      } else {
        w.root.position.set(x - ox, w.spot.p[1] - oy, z - oz)
        w.root.rotation.y = yaw
      }
      if (stormSeek) w.body.rotation.x = 0.14
      else w.body.rotation.x = 0
      w.cape?.update(dt, { time: elapsed, windDir, windSpeed, haboobIntensity: haboob, actorYaw: yaw })
    }
  }

  function dispose() {
    scene.remove(group)
    for (const w of walkers) {
      w.mixer.stopAllAction()
      w.cape?.dispose()
    }
  }

  return { ready, update, dispose, group }
}
