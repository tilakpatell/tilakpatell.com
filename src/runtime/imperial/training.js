import * as T from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { detailLevel } from '../../lib/detail'
import { glow, panelMaps, roomPost } from './trainingLook'
import { TRAINING, destination } from './rules'

// The training room off the corridor’s access panel: a room of the site’s own
// design. An eight-sided chamber 18 m across and 11 m high, dark ribbed
// plate between tall light slots, a gallery ring at 6 m and a ceiling well.
// The floor is polished deck plate that mirrors the room (a Reflector, its
// wear from the corridor’s scan), with the holo-emitter ring set into it at
// the centre and its console on the north side.
//
// The light is the room’s own: the slots and the ceiling well are baked into
// an equirectangular radiance map (`radiance`), so every PBR surface is lit
// by the panels it faces; the emitter ring and two key lights are real lights
// with shadows, which the fight’s blades and hologram join as moving lights.
//
//   training(texture, { renderer, loadDuel, reduced }) → { scene, camera, spots, bounds, walkable, emitter,
//     nearby, enter, fight, fighting, note, dispose }
//     emitter: { position, radius, light } where the hologram stands and its light
//
// The fight: at the console the prompt is “Spar” (`nearby` → 'spar'); E starts the Seven Forms duel,
// which the page lends (`loadDuel`: components/universe/duel/roomDuel.js, as it lends the galaxy's
// fleet, since the runtime imports no world). While it runs, `fight(key, dt, stick)` steps it and
// draws the room from its camera; it hands the walker's eye back as it was when the fight ends.
// While a bout is on the room dims (BOUT: the share each light loses, over about `ease` s), so the
// blades are the light that reads on the two fighters and the floor.

const { radius: R, height: H, door: DOOR, ring: RING } = TRAINING
export const BOUT = Object.freeze({ ease: 0.35, key: 0.6, ring: 0.5, fill: 0.5, slots: 0.45 })

// The slots’ light as radiance: eight tall warm-white columns round the
// horizon, the ceiling well overhead and the ring’s cold glow below.
export function radiance(width = 256, height = 128) {
  const data = new Uint16Array(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const v = y / (height - 1) // 0 at the top (up), 1 at the bottom
    const u = x / width
    const slot = Math.abs(((u * 8) % 1) - 0.5) < 0.045 && v > 0.2 && v < 0.62
    const well = v < 0.08
    const ring = v > 0.82 && v < 0.9
    const l = slot ? 5.2 : well ? 3.4 : ring ? 1.1 : v > 0.6 ? 0.05 : 0.022
    const tint = ring ? [0.55, 0.8, 1.25] : slot ? [1.02, 0.97, 0.9] : [0.82, 0.9, 1.05]
    const i = (y * width + x) * 4
    tint.forEach((c, j) => { data[i + j] = T.DataUtils.toHalfFloat(l * c) })
    data[i + 3] = T.DataUtils.toHalfFloat(1)
  }
  const env = new T.DataTexture(data, width, height, T.RGBAFormat, T.HalfFloatType)
  env.mapping = T.EquirectangularReflectionMapping
  env.needsUpdate = true
  return env
}

function floor(scene, wear, high) {
  const shader = {
    ...Reflector.ReflectorShader,
    uniforms: {
      ...Reflector.ReflectorShader.uniforms, wear: { value: wear },
      // a duel's blades as line lights on the plate (each from a to b, its colour × how far out it is), and the bout's dimming
      bladeA: { value: [new T.Vector3(0, -9, 0), new T.Vector3(0, -9, 0)] }, bladeB: { value: [new T.Vector3(0, -9, 0), new T.Vector3(0, -9, 0)] },
      bladeC: { value: [new T.Color(0, 0, 0), new T.Color(0, 0, 0)] }, dim: { value: 0 },
    },
    vertexShader: Reflector.ReflectorShader.vertexShader.replace('void main() {', 'varying vec2 pos; void main() { pos=position.xy;'),
    fragmentShader: `
      varying vec4 vUv;
      varying vec2 pos;
      uniform sampler2D tDiffuse, wear;
      uniform vec3 bladeA[2], bladeB[2], bladeC[2];
      uniform float dim;
      float seg(vec3 p, vec3 a, vec3 b){ vec3 ab=b-a; float t=clamp(dot(p-a,ab)/max(dot(ab,ab),1e-5),0.,1.); return length(p-a-ab*t); }
      void main(){
        float a=texture2D(wear,pos*.21).g;
        float b=texture2D(wear,pos*.33+vec2(.37,.61)).g;
        vec2 t=vUv.xy/vUv.w;
        vec2 uv=t+vec2(a-.45,b-.45)*.009;
        vec2 d=vec2(.0009,.0017)*(.5+2.2*a);
        vec3 c=texture2D(tDiffuse,uv).rgb*2.;
        c+=texture2D(tDiffuse,uv+d).rgb+texture2D(tDiffuse,uv-d).rgb;
        c+=texture2D(tDiffuse,uv+d*vec2(-1.,1.)).rgb+texture2D(tDiffuse,uv+d*vec2(1.,-1.)).rgb;
        float r=length(pos);
        // plate seams: radial spokes every 22.5 degrees and rings every 1.5 m
        float ang=atan(pos.y,pos.x)/6.2831853*16.;
        float spoke=smoothstep(.012,0.,abs(fract(ang)-.5)-.488)*step(${RING.toFixed(2)}+.4,r);
        float band=smoothstep(.02,0.,abs(fract(r/1.5)-.5)-.48);
        float seam=max(spoke,band);
        float fresnel=pow(clamp(1.-1.4/vUv.w,0.,1.),3.);
        // the deck plate lit as the room lights it (baked): the key's pool from the well,
        // the ring's cold bounce just round it, and the slots' warm skirt at the walls
        float pool=exp(-r*r/22.)*1.25;
        float bounce=exp(-abs(r-${RING.toFixed(2)})*2.6)*.55;
        float skirt=smoothstep(${(R - 3).toFixed(2)},${(R - 0.4).toFixed(2)},r)*(.35+.65*pow(abs(cos(atan(pos.y,pos.x)*4.)),24.));
        vec3 lit=(vec3(.86,.9,1.)*pool+vec3(.45,.7,1.1)*bounce+vec3(1.,.93,.82)*skirt*.7)*(1.-.55*dim);
        // a blade's light on the plate: a line light, falling off with the distance to the blade
        vec3 at=vec3(pos.x,0.,-pos.y);
        for(int i=0;i<2;i++){ float d=seg(at,bladeA[i],bladeB[i]); lit+=bladeC[i]*(1.1/(d*d+.12))*smoothstep(3.2,.4,d); }
        vec3 base=vec3(.05,.056,.064)*(.6+1.1*b)*(.35+lit);
        // a worn tread line along each seam catches the light
        base+=vec3(.09,.095,.1)*band*(.2+lit)*.6;
        c=base*(1.-.55*seam)+c*(.09+fresnel*.38)*(.55+.45*a)*(1.-.7*seam)/6.;
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }
  const size = high ? 1536 : 896
  const mirror = new Reflector(new T.CircleGeometry(R, 96), { shader, textureWidth: size, textureHeight: size, multisample: 0, clipBias: 0.001 })
  mirror.rotation.x = -Math.PI / 2
  scene.add(mirror)
  return mirror
}

export function training(texture, { renderer, level = renderer ? detailLevel() : 'low', loadDuel = null, reduced = false } = {}) {
  const high = level === 'high' || level === 'ultra'
  const scene = new T.Scene()
  scene.background = new T.Color(0x020306)
  scene.fog = new T.FogExp2(0x070a10, 0.0075)
  const env = radiance()
  scene.environment = env
  scene.environmentIntensity = 1.05
  const camera = new T.PerspectiveCamera(64, 1, 0.05, 80)
  const spots = [
    { name: 'Entrance', position: [0, 1.7, DOOR.z - 1.2], target: [0, 1.4, 0] },
    { name: 'Emitter ring', position: [3.6, 1.7, 3.4], target: [0, 1.2, 0] },
    { name: 'Console', position: [-1.3, 1.7, -RING - 2.4], target: [0, 1.3, 2] },
    { name: 'Gallery view', position: [-6.4, 1.7, 2.6], target: [0, 1.5, 0] },
  ]

  const wear = texture('corridor-wear')
  wear.wrapS = wear.wrapT = T.RepeatWrapping
  wear.repeat.set(2, 3)
  const mirror = floor(scene, wear, high)

  // the wall plate: painted gunmetal with its own normal, occlusion, roughness and metal maps
  const panel = panelMaps(level === 'ultra' ? 1024 : level === 'low' ? 256 : 512)
  const plate = new T.MeshPhysicalMaterial({
    color: 0x4a515b, metalness: 1, roughness: 1, normalMap: panel.normal, normalScale: new T.Vector2(1.1, 1.1),
    aoMap: panel.arm, aoMapIntensity: 1, roughnessMap: panel.arm, metalnessMap: panel.arm,
    clearcoat: 0.25, clearcoatRoughness: 0.35, envMapIntensity: 1.15,
  })
  const dark = new T.MeshStandardMaterial({ color: 0x14171c, metalness: 0.85, roughness: 0.55, roughnessMap: wear, normalMap: panel.normal, normalScale: new T.Vector2(0.4, 0.4) })
  const trim = new T.MeshPhysicalMaterial({ color: 0x8a919b, metalness: 1, roughness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.08 })
  const slotLight = new T.MeshStandardMaterial({ color: 0x000000, emissive: new T.Color(1, 0.95, 0.86), emissiveIntensity: 3.6 })
  const cold = new T.MeshStandardMaterial({ color: 0x000000, emissive: new T.Color(0.5, 0.78, 1.25), emissiveIntensity: 2.6 })
  const screen = new T.MeshStandardMaterial({ color: 0x05080c, roughness: 0.15, metalness: 0, emissive: new T.Color(0.18, 0.42, 0.7), emissiveIntensity: 1.1 })
  const red = new T.MeshStandardMaterial({ color: 0x000000, emissive: new T.Color(2.4, 0.03, 0.01), emissiveIntensity: 2 })
  const parts = { plate: [], dark: [], trim: [], slotLight: [], cold: [], red: [], screen: [] }
  const add = (kind, geometry, x, y, z, ry = 0) => {
    const g = geometry.clone()
    g.rotateY(ry)
    g.translate(x, y, z)
    parts[kind].push(g)
  }
  const box = (w, h, d) => new T.BoxGeometry(w, h, d)

  // Eight walls, each a bay of three ribbed panels; a light slot at each corner.
  const apothem = R * Math.cos(Math.PI / 8)
  const side = 2 * R * Math.sin(Math.PI / 8)
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) * (Math.PI / 4) // wall facing; k = 1.5 → the door wall (south, +z) at a = π/2
    const nx = Math.cos(a), nz = Math.sin(a), ry = -a + Math.PI / 2
    const at = (r, y, along = 0) => [nx * r - nz * along, y, nz * r + nx * along]
    const isDoor = k === 1
    for (let p = -1; p <= 1; p++) {
      const along = p * side / 3
      if (isDoor && p === 0) {
        add('plate', box(side / 3 - 0.06, H - DOOR.h, 0.4), ...at(apothem + 0.2, DOOR.h + (H - DOOR.h) / 2, along), ry)
        add('red', box(DOOR.w, 0.05, 0.05), ...at(apothem - 0.02, DOOR.h + 0.12, along), ry)
        continue
      }
      add('plate', box(side / 3 - 0.06, H, 0.4), ...at(apothem + 0.2, H / 2, along), ry)
      for (let r = 0; r < 7; r++) add('dark', box(side / 3 - 0.5, 0.05, 0.08), ...at(apothem - 0.02, 1.3 + r * 0.62, along), ry)
      add('trim', box(side / 3 - 0.2, 0.08, 0.12), ...at(apothem - 0.06, 0.38, along), ry)
    }
    add('dark', box(side, 0.6, 0.7), ...at(apothem - 0.1, 0.3, 0), ry)
    // the gallery ring and its rail at 6 m
    add('dark', box(side, 0.25, 1.4), ...at(apothem - 0.7, 6, 0), ry)
    add('trim', box(side, 0.05, 0.05), ...at(apothem - 1.35, 7.05, 0), ry)
    add('cold', box(side - 0.4, 0.035, 0.035), ...at(apothem - 1.36, 5.86, 0), ry)
    // the corner slot, a tall diffuser in a deep frame
    const c = (k + 1) * (Math.PI / 4)
    const cx = Math.cos(c) * (R - 0.25), cz = Math.sin(c) * (R - 0.25), cr = -c + Math.PI / 2
    add('slotLight', box(0.18, H - 3.4, 0.06), cx, 1.6 + (H - 3.4) / 2, cz, cr)
    add('dark', box(0.62, H, 0.3), cx * 1.02, H / 2, cz * 1.02, cr)
  }
  // ceiling: a dark lid with a lit well over the ring
  const lid = new T.RingGeometry(2.6, R + 0.6, 8, 1)
  lid.rotateX(Math.PI / 2)
  lid.rotateY(Math.PI / 8)
  lid.translate(0, H, 0)
  parts.dark.push(lid)
  const well = new T.CylinderGeometry(2.6, 2.6, 0.12, 48, 1, true)
  well.translate(0, H - 0.06, 0)
  parts.trim.push(well)
  const disc = new T.CircleGeometry(2.4, 48)
  disc.rotateX(Math.PI / 2)
  disc.translate(0, H + 0.4, 0)
  parts.slotLight.push(disc)

  // the emitter ring set into the floor, and its console to the north
  const ringBase = new T.TorusGeometry(RING, 0.12, 12, 96)
  ringBase.rotateX(Math.PI / 2)
  ringBase.translate(0, 0.02, 0)
  parts.trim.push(ringBase)
  const ringGlow = new T.TorusGeometry(RING, 0.035, 8, 128)
  ringGlow.rotateX(Math.PI / 2)
  ringGlow.translate(0, 0.11, 0)
  const ringRun = glow('ring', { strength: 5.5 })
  const ringMesh = new T.Mesh(ringGlow, ringRun)
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2
    add('dark', box(0.3, 0.09, 0.42), Math.cos(a) * RING, 0.045, Math.sin(a) * RING, -a)
    add('cold', box(0.16, 0.02, 0.08), Math.cos(a) * RING, 0.1, Math.sin(a) * RING, -a)
  }
  const cz = -(RING + 1.3)
  add('dark', box(1.4, 1.0, 0.6), 0, 0.5, cz)
  add('plate', box(1.5, 0.08, 0.72), 0, 1.04, cz + 0.05)
  add('screen', box(1.1, 0.02, 0.4), 0, 1.09, cz + 0.08)
  add('red', box(0.1, 0.02, 0.06), 0.6, 1.09, cz - 0.18)

  const group = new T.Group()
  const materials = { plate, dark, trim, slotLight, cold, red, screen }
  for (const [kind, list] of Object.entries(parts)) {
    if (!list.length) continue
    const mesh = new T.Mesh(mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))), materials[kind])
    mesh.castShadow = kind === 'plate' || kind === 'dark'
    mesh.receiveShadow = true
    group.add(mesh)
    list.forEach((g) => g.dispose())
  }
  scene.add(group, ringMesh)

  // light in the air: a soft shaft from the well to the ring, and dust hanging in it
  const shaftGeo = new T.CylinderGeometry(2.3, 3.3, H - 0.2, 48, 1, true)
  shaftGeo.translate(0, (H - 0.2) / 2, 0)
  const shaftLook = glow('shaft', { tint: new T.Color(0.72, 0.82, 1), strength: 0.1 })
  const shaft = new T.Mesh(shaftGeo, shaftLook)
  shaft.renderOrder = 2
  const motes = level === 'low' ? 500 : level === 'ultra' ? 2400 : 1400
  const dustGeo = new T.BufferGeometry()
  const pos = new Float32Array(motes * 3), seeds = new Float32Array(motes)
  for (let i = 0; i < motes; i++) {
    const a = (i * 2.399963) % (Math.PI * 2), r = Math.sqrt(((i * 0.618034) % 1)) * (R - 1.5)
    pos.set([Math.cos(a) * r, ((i * 0.381966) % 1) * 10, Math.sin(a) * r], i * 3)
    seeds[i] = (i * 0.7548776) % 1
  }
  dustGeo.setAttribute('position', new T.BufferAttribute(pos, 3))
  dustGeo.setAttribute('seed', new T.BufferAttribute(seeds, 1))
  const dustLook = glow('dust', { tint: new T.Color(1, 0.97, 0.92), strength: 0.9, radius: RING, size: 26 })
  const dust = new T.Points(dustGeo, dustLook)
  dust.frustumCulled = false
  dust.renderOrder = 3
  scene.add(shaft, dust)
  const live = [ringRun, shaftLook, dustLook]

  // real light: a cool key from the well and the ring’s glow; the fill is the room’s own radiance (no
  // hemisphere: GRAPHICS.md), and in a duel the blades are the light that moves
  const keyLight = new T.SpotLight(0xdfe8ff, 260, 26, 0.62, 0.6, 2)
  keyLight.position.set(1.2, H - 0.2, -0.8)
  keyLight.target.position.set(0, 0, 0)
  keyLight.castShadow = Boolean(renderer)
  keyLight.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024)
  keyLight.shadow.bias = -0.0004
  keyLight.shadow.radius = 4
  scene.add(keyLight, keyLight.target)
  const ringLight = new T.PointLight(0x9fd0ff, 14, 9, 2)
  ringLight.castShadow = Boolean(renderer) && high
  ringLight.shadow.mapSize.set(512, 512)
  ringLight.shadow.bias = -0.002
  ringLight.position.set(0, 0.6, 0)
  scene.add(ringLight)
  if (renderer) {
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
  }

  let composer = null, t = 0
  // the duel at the console (./rules.js's TRAINING: the console stands north of the ring)
  let duel = null, starting = null, eye = null, gone = false, bout = 0
  // (the checks' hold: frames drawn still, and stepped 1/60 s at a time when asked, for strips of frames)
  let held = false, owed = 0
  const size = new T.Vector2()
  const atConsole = () => Math.hypot(camera.position.x, camera.position.z - cz) < 2.2
  function end() {
    for (const c of mirror.material.uniforms.bladeC.value) c.setRGB(0, 0, 0)
    duel?.dispose()
    duel = null
    if (!eye) return
    camera.position.copy(eye.position)
    camera.rotation.copy(eye.rotation)
    camera.fov = eye.fov
    camera.updateProjectionMatrix()
    eye = null
  }
  function spar(options = {}) {
    if (duel || starting || !loadDuel) return starting
    starting = loadDuel()
      .then((m) => m.createRoomDuel({ scene, camera, canvas: renderer?.domElement ?? null, level, reduced, onStop: () => end(), ...options }))
      .then((made) => {
        starting = null
        if (gone || !made) return made?.dispose()
        eye = { position: camera.position.clone(), rotation: camera.rotation.clone(), fov: camera.fov }
        duel = made
        return made
      }, (err) => {
        starting = null
        if (import.meta.env.DEV) console.error('The duel could not start', err)
      })
    return starting
  }
  if (import.meta.env.DEV && typeof window !== 'undefined') {
    window.__trainingDuel = { spar, end, duel: () => duel, hold: (on) => { held = on; owed = 0 }, advance: (n = 1) => { owed += n }, owed: () => owed }
  }
  const walkable = (x, z) => Math.hypot(x, z) < R - 1.05 || (Math.abs(x) < DOOR.w / 2 - 0.2 && z > 0 && z < DOOR.z)
  return {
    scene, camera, spots,
    bounds: [-R, R, -R, DOOR.z],
    walkable,
    emitter: { position: new T.Vector3(0, 0, 0), radius: RING, light: ringLight },
    // its door, the opening in the wall that faces 3π/8 (./shipWalk.js's TRAINING_DOOR): the passage's
    // C6 hatch, whose leaves the passage draws; the passage is drawn through it (./doorView.js)
    doors: { 'training-hatch': { leaves: [], half: (2 * R * Math.sin(Math.PI / 8)) / 6 - 0.03, height: DOOR.h } },
    live: true,
    // (the console offers the fight; elsewhere the door is the room's one way out, as ./rules.js says)
    nearby: () => (duel ? null : loadDuel && atConsole() ? 'spar' : destination('training', camera.position.x, camera.position.z, camera.rotation.y)),
    // (E at the console: the fight starts, and the tour changes no room)
    enter() {
      if (atConsole()) spar()
      return false
    },
    fighting: () => Boolean(duel),
    note: () => duel?.note() ?? null,
    duelHud: () => duel?.hud?.() ?? null,
    setDuelForm: (i) => duel?.setForm?.(i),
    toggleDuelDrill: () => duel?.toggleDrill?.(),
    restartDuel: (opts = {}) => {
      if (!loadDuel) return null
      end()
      return spar(opts)
    },
    // a frame of the fight, the room drawn from its camera; undefined while there is none (the tour walks)
    fight(key, dt, stick) {
      if (!duel || !renderer) return undefined
      if (held) dt = owed > 0 ? (owed--, 1 / 60) : 0
      const { over } = duel.step(Math.min(dt, 0.1), { key, stick })
      this.update(dt)
      // the blades' light on the deck plate (its own shader: a Reflector takes no scene light)
      const deck = mirror.material.uniforms
      duel.blades.forEach((b, i) => {
        deck.bladeA.value[i].copy(b.seg.a)
        deck.bladeB.value[i].copy(b.seg.b)
        deck.bladeC.value[i].copy(b.color).multiplyScalar(b.on ? b.length / b.full : 0)
      })
      renderer.getSize(size)
      this.post(renderer, size.x, size.y)
      if (over) end()
      return true
    },
    // the room's light moves (the ring's run, the dust): the tour keeps drawing it
    update(dt) {
      t += dt
      for (const m of live) m.uniforms.time.value = t
      // a bout dims the room (over about a second), so the blades are the light that reads on the two
      bout += ((duel ? 1 : 0) - bout) * (1 - Math.exp(-dt / BOUT.ease))
      ringLight.intensity = 14 * (0.96 + 0.04 * Math.sin(t * 2.6)) * (1 - BOUT.ring * bout)
      keyLight.intensity = 260 * (1 - BOUT.key * bout)
      scene.environmentIntensity = 1.05 * (1 - BOUT.fill * bout)
      slotLight.emissiveIntensity = 3.6 * (1 - BOUT.slots * bout)
      mirror.material.uniforms.dim.value = bout
    },
    // drawn through its post: occlusion, the house bloom, the tone map
    post(r, w, h) {
      if (!composer) composer = roomPost(r, scene, camera, { level })
      if (composer.w !== w || composer.h !== h || composer.ratio !== r.getPixelRatio()) {
        composer.setSize(w, h)
        Object.assign(composer, { w, h, ratio: r.getPixelRatio() })
      }
      composer.render()
    },
    dispose() {
      gone = true
      end()
      mirror.dispose()
      env.dispose()
      panel.dispose()
      composer?.dispose()
      live.forEach((m) => m.dispose())
      shaftGeo.dispose()
      dustGeo.dispose()
    },
  }
}
