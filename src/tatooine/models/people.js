// The person for scale in every shot (tat-people's person_farmer, as in the
// Houdini frames): a skinned model at 1.8 m playing its walk clip, walking to
// and fro along a short path from where the Houdini stage stands its figure
// before each shot camera (the `life/scale/figure_neutral` instances of the
// models export). Until the person is published, the figures stay as drawn
// by draw.js.
//
//   createPeople({ scene, url, spots, heightAt, origin, height, clip })
//     -> { ready, update(dt), dispose() }
//
// `spots` are { p: [x, y, z], yaw } in the stage frame (spotsFrom(index, cells)
// reads them from the export); `heightAt(x, z)` is the land's height (site-terrain's),
// else the spot's own height is kept.

import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js'

export const PERSON_HEIGHT = 1.8
const WALK_SPEED = 1.35 // metres a second, an easy walk
const PATH = 8 // metres each way

/** A walk to and fro: where along an out-and-back path of `length` metres a walker is after `s` metres walked. */
export function toAndFro(s, length = PATH) {
  const t = ((s % (2 * length)) + 2 * length) % (2 * length)
  return t <= length ? { along: t, back: false } : { along: 2 * length - t, back: true }
}

export function createPeople({ scene, url, spots, heightAt = null, origin = () => [0, 0, 0], height = PERSON_HEIGHT, clip = /walk/i, loader = null }) {
  const group = new THREE.Group()
  group.name = 'tatooine-people'
  scene.add(group)
  const walkers = []
  const gl = loader ?? new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

  const ready = gl.loadAsync(url).then((gltf) => {
    // measured in the bind pose: a skinned mesh's own bounds read bones not yet posed (a giant or a speck)
    const box = new THREE.Box3()
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return
      o.geometry.computeBoundingBox()
      box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))
    })
    const scale = height / Math.max(1e-3, box.max.y - box.min.y)
    const found = gltf.animations.find((a) => clip.test(a.name)) ?? null
    // the clip turns the joints; only the hips move (the clips' sockets sit elsewhere on this body)
    const walk = found && clip.test(found.name) && new THREE.AnimationClip(found.name, found.duration, found.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name === 'Hips.position'))
    for (const [i, spot] of spots.entries()) {
      const body = cloneSkinned(gltf.scene)
      body.scale.setScalar(scale)
      body.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true
          o.receiveShadow = true
          o.frustumCulled = false
        }
      })
      group.add(body)
      const mixer = new THREE.AnimationMixer(body)
      if (walk) mixer.clipAction(walk).play()
      // spread the walkers along their paths so no two step together
      walkers.push({ body, mixer, spot, s: (i * 3.7) % (2 * PATH), feet: -box.min.y * scale })
    }
    return walkers.length
  })

  const fwd = new THREE.Vector3()
  function update(dt) {
    const [ox, oy, oz] = origin()
    for (const w of walkers) {
      w.s += WALK_SPEED * dt
      w.mixer.update(dt)
      const { along, back } = toAndFro(w.s)
      fwd.set(Math.sin(w.spot.yaw), 0, Math.cos(w.spot.yaw))
      const x = w.spot.p[0] + fwd.x * along
      const z = w.spot.p[2] + fwd.z * along
      const y = heightAt ? heightAt(x, z) : w.spot.p[1]
      w.body.position.set(x - ox, y - oy + w.feet, z - oz)
      w.body.rotation.y = w.spot.yaw + (back ? Math.PI : 0)
    }
  }

  function dispose() {
    scene.remove(group)
    for (const w of walkers) w.mixer.stopAllAction()
  }

  return { ready, update, dispose, group }
}
