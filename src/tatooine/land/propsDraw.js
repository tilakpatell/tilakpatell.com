// What stands on the land, drawn (props.js places it). Each model is
// instanced twice: the quality's own cut near the camera, the 20k-triangle
// cut further out. Which instances each tier draws is chosen again whenever
// the camera has moved 20 m, so a field of thousands of rocks costs what the
// few in reach cost. Every material gets the light lane's air.

import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { modelFile } from './props.js'

const NEAR = 120 // metres: the quality's cut within this
const FAR = 900 // metres: the light cut out to this; none past it
const SITE_FAR = 6000 // buildings and machines are seen from further
// manifest.json's name for each quality's cut
const TIER = { ultra: 'ultra', high: 'hq', mid: 'mid', low: 'lo' }

export function createProps({ scene, light, placements, ground, quality = 'high', manifest = {}, base = '' }) {
  const group = new THREE.Group()
  group.name = 'tatooine-props'
  scene.add(group)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const byModel = new Map()
  for (const p of placements) (byModel.get(p.model) ?? byModel.set(p.model, []).get(p.model)).push(p)

  // each placement's matrix, its feet on the ground, sunk by the model's sink;
  // Houdini's (instances.js) carry their own lift and axes, tilted to the ground
  const at = [0, 0, 0, 0]
  const matrixOf = (p) => {
    ground.sample(p.x, p.z, at)
    const y = at[0] + (p.lift ?? -(manifest[p.model]?.sink ?? 0) * p.scale)
    const turn = p.basis
      ? new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...p.basis.x), new THREE.Vector3(...p.basis.y), new THREE.Vector3(...p.basis.z)))
      : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.turn)
    return new THREE.Matrix4().compose(new THREE.Vector3(p.x, y, p.z), turn, new THREE.Vector3(p.scale, p.scale, p.scale))
  }

  const tiers = [] // { list, matrices, meshes, lo, hi }
  // a model's meshes often share a material: the air goes into each one once
  const aired = new WeakSet()
  const air = (mat) => {
    if (aired.has(mat)) return
    aired.add(mat)
    light?.applyAir?.(mat)
  }
  const load = (url) => new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject))
  // a cut the bucket holds (manifest.json's url: the Ultra cuts) is asked there
  // first, then the site's copy, then for Ultra the site's next cut down (git
  // keeps no Ultra cut, scripts/tatooine/remote.mjs)
  const urlsOf = (model, q) => {
    const url = manifest[model]?.cuts?.[TIER[q]]?.url
    return [...new Set([url, base + modelFile(model, q), q === 'ultra' ? base + modelFile(model, 'high') : null].filter(Boolean))]
  }
  const loadAny = ([first, ...rest]) => load(first).catch((e) => (rest.length ? loadAny(rest) : Promise.reject(e)))
  const meshesOf = (gltf, count) => {
    const out = []
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((m) => {
      if (!m.isMesh) return
      const im = new THREE.InstancedMesh(m.geometry, m.material, count)
      im.userData.local = m.matrixWorld.clone()
      im.count = 0
      im.castShadow = true
      im.receiveShadow = true
      im.frustumCulled = false
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) air(mat)
      group.add(im)
      out.push(im)
    })
    return out
  }

  for (const [model, list] of byModel) {
    const matrices = list.map(matrixOf)
    const isSite = list.length < 12
    const reach = isSite ? SITE_FAR : FAR
    loadAny(urlsOf(model, quality))
      .then((g) => tiers.push({ list, matrices, meshes: meshesOf(g, list.length), lo: 0, hi: isSite ? reach : NEAR }))
      .catch(() => {})
    if (!isSite && quality !== 'low') {
      loadAny(urlsOf(model, 'low'))
        .then((g) => tiers.push({ list, matrices, meshes: meshesOf(g, list.length), lo: NEAR, hi: reach }))
        .catch(() => {})
    }
  }

  const last = new THREE.Vector3(Infinity, 0, 0)
  const m = new THREE.Matrix4()
  let loaded = 0
  /** Choose the instances each tier draws, when the camera has moved 20 m or a model has come. */
  function update(camera) {
    if (camera.position.distanceTo(last) < 20 && tiers.length === loaded) return
    last.copy(camera.position)
    loaded = tiers.length
    for (const t of tiers) {
      let n = 0
      for (let i = 0; i < t.list.length; i++) {
        const d = Math.hypot(t.list[i].x - camera.position.x, t.list[i].z - camera.position.z)
        if (d < t.lo || d >= t.hi) continue
        for (const im of t.meshes) im.setMatrixAt(n, m.multiplyMatrices(t.matrices[i], im.userData.local))
        n++
      }
      for (const im of t.meshes) {
        im.count = n
        im.instanceMatrix.needsUpdate = true
      }
    }
  }

  function dispose() {
    scene.remove(group)
    group.traverse((o) => o.isInstancedMesh && o.dispose())
  }

  return { group, update, dispose, get count() { return tiers.reduce((s, t) => s + (t.meshes[0]?.count ?? 0), 0) } }
}
