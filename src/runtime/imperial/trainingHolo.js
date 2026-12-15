import * as T from 'three'
import { MOVES } from '../../lib/combat/sevenForms.js'
import { loadGltf } from '../../lib/three/gltf'
import { readAnim, toClip } from '../../lib/three/sevenFormsAnim'
import { drill } from './trainingSpar.js'

// The training room's sparring partner: the owner's Seven Forms game's own
// duelist (public/models/seven-forms/duelist.glb), its clips as recorded
// (duelist.anim, "Mixamo animations (Adobe), from the owner's Seven Forms
// duel game"), drawn as light from the emitter ring. The light is the site's
// own design, not a film's hologram: the figure's own maps read as a cold
// blue-white glow, a fine band pattern climbing it in world height, a wider
// sweep passing up every few seconds, a rim brighter at the silhouette, a
// mains flicker, and `breakup` (0…1) dissolving it into falling bands on a hit
// or at the end. It carries a real light at its chest, so it lights the floor
// and whoever fences it.
//
//   hologram({ renderer, level, signal }) → Promise<holo | null>
//     holo: { group, light, play(moveId), drillForm(formIndex), update(dt), set breakup, dispose() }
//   holoLook(map) → the material (a MeshStandardMaterial, skinned, additive)

export const HOLO = Object.freeze({ tint: [0.55, 0.86, 1.25], light: 7, height: 1.8 })

export function holoLook(map) {
  const m = new T.MeshStandardMaterial({
    color: 0x000000, metalness: 0, roughness: 1, emissive: new T.Color(...HOLO.tint), emissiveIntensity: 0.55,
    emissiveMap: map ?? null, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
  })
  const uniforms = { time: { value: 0 }, breakup: { value: 0 } }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 holoWorld;\nvarying vec3 holoNormal;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nholoWorld=(modelMatrix*vec4(transformed,1.)).xyz;\nholoNormal=normalize(mat3(modelMatrix)*objectNormal);')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float time, breakup;
varying vec3 holoWorld;
varying vec3 holoNormal;
float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float y = holoWorld.y;
  // fine bands climbing, a wide sweep passing up, the rim, the flicker
  float bands = .62 + .38*smoothstep(.25, .75, abs(fract(y*38. - time*1.3) - .5)*2.);
  float sweep = exp(-pow((fract(time*.23) * 2.6 - .3) - y*.5, 2.)*60.)*1.4;
  vec3 v = normalize(cameraPosition - holoWorld);
  float rim = pow(1. - abs(dot(normalize(holoNormal), v)), 2.2);
  float flick = .9 + .1*hh(vec2(floor(time*24.), 1.));
  // the figure's own maps kept as a faint relief inside the glow
  float relief = .35 + .65*dot(totalEmissiveRadiance / max(emissive, vec3(1e-3)), vec3(.333));
  totalEmissiveRadiance = emissive * (relief*.5*bands + rim*1.3 + sweep*.8) * flick;
  // breaking up: whole bands drop out from the top, the rest shiver sideways
  float row = floor(y*24.);
  float gone = step(1. - breakup*1.25 + .3*hh(vec2(row, 3.)), y/${HOLO.height.toFixed(2)});
  if (breakup > 0. && (gone > .5 || hh(vec2(row, floor(time*30.))) < breakup*.6)) discard;
}`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = 1.;')
  }
  m.customProgramCacheKey = () => 'training-holo'
  m.userData.holo = uniforms
  return m
}

export async function hologram({ renderer = null, signal } = {}) {
  const [model, bytes] = await Promise.all([
    loadGltf('/models/seven-forms/duelist.glb', { renderer, fresh: true, signal }),
    fetch('/models/seven-forms/duelist.anim', { signal }).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null),
  ])
  if (!model || !bytes || signal?.aborted) return null
  const anim = readAnim(bytes)
  const group = new T.Group()
  const root = model.scene
  let look = null
  root.traverse((o) => {
    if (!o.isMesh) return
    look ??= holoLook(o.material.map)
    o.material = look
    o.castShadow = false
    o.receiveShadow = false
    o.frustumCulled = false
    o.renderOrder = 4
  })
  // the figure stands at the site's height for it (the game's model is in its own units)
  const box = new T.Box3().setFromObject(root)
  const k = HOLO.height / Math.max(box.max.y - box.min.y, 1e-3)
  root.scale.setScalar(k)
  root.position.y = -box.min.y * k
  group.add(root)

  const chest = root.getObjectByName('mixamorigSpine2') ?? root
  const light = new T.PointLight(new T.Color(...HOLO.tint), HOLO.light, 7, 2)
  light.castShadow = false
  group.add(light)

  const mixer = new T.AnimationMixer(root)
  const clips = new Map()
  const clipOf = (name) => {
    if (!clips.has(name)) clips.set(name, toClip(anim, name))
    return clips.get(name)
  }
  let action = null, until = 0, queue = [], t = 0, broken = 0
  const play = (id) => {
    const m = MOVES[id]
    if (!m?.clip) return false
    const next = mixer.clipAction(clipOf(m.clip))
    next.reset()
    next.time = m.t0
    next.setLoop(T.LoopOnce, 1)
    next.clampWhenFinished = true
    next.timeScale = m.rate
    next.play()
    if (action && action !== next) action.crossFadeTo(next, 0.18, false)
    action = next
    until = (m.t1 - m.t0) / m.rate
    return true
  }
  const at = new T.Vector3()
  return {
    group, light, anim,
    play,
    // the console's form fenced through as a drill, round and round
    drillForm(formIndex) {
      queue = drill(formIndex)
      play(queue[0])
      queue.push(queue.shift())
    },
    get breakup() { return broken },
    set breakup(v) { broken = Math.max(0, Math.min(1, v)); look.userData.holo.breakup.value = broken },
    update(dt) {
      t += dt
      mixer.update(dt)
      until -= dt
      if (until <= 0 && queue.length) {
        play(queue[0])
        queue.push(queue.shift())
      }
      look.userData.holo.time.value = t
      chest.getWorldPosition(at)
      group.worldToLocal(at)
      light.position.copy(at)
      light.intensity = HOLO.light * (1 - broken) * (0.9 + 0.1 * Math.sin(t * 47))
    },
    dispose() {
      mixer.stopAllAction()
      look?.dispose()
    },
  }
}
