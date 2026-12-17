import * as T from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { HouseBloomPass } from '../../lib/three/bloomPass'
import { occludes } from '../../lib/three/stageOcclusion'

// The training room's look, beside its shape (training.js): the PBR maps its
// wall plate is painted with, the one shader its light in the air is drawn
// with (the shaft from the well, the dust in it and the emitter ring's
// running glow), and its post: ambient occlusion, the house bloom, the tone
// map. The room's own design: nothing here copies a set.
//
//   panelMaps(size) → { normal, arm, dispose }   one wall panel, tiling: seams, ribs, rivets, scuffs
//     arm: R occlusion, G roughness, B metalness (three's aoMap / roughnessMap / metalnessMap)
//   panelHeight(u, v) → 0..1   the panel's relief (tested)
//   glow(kind, uniforms) → ShaderMaterial   kind 'shaft' | 'dust' | 'ring', additive
//   roomPost(renderer, scene, camera, { level }) → { render(), setSize(w, h), dispose() }
//   RoomAOPass: three's GTAOPass drawing only what blocks light into its depth and normals
//     level 'low' | 'mid' | 'high' | 'ultra': the same passes, cheaper (no occlusion on Low)

const fract = (x) => x - Math.floor(x)
const hash = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453)
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}
const fbm = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3) * 0.15 + noise(x * 8.7, y * 8.7) * 0.08

// A panel: a bevelled frame round an inset field with seven horizontal ribs,
// four rivets in each corner and a service hatch low down.
export function panelHeight(u, v) {
  const edge = Math.min(u, 1 - u, v, 1 - v)
  let h = Math.min(1, edge / 0.035) * 0.55 // the bevel into the seam
  if (edge > 0.06) h = 0.45 // the inset field
  if (edge > 0.035 && edge <= 0.06) h = 0.55 + (0.06 - edge) * 6 // the frame's lip
  if (edge > 0.08 && v > 0.18 && v < 0.92) {
    const rib = Math.abs(fract(v * 8) - 0.5)
    if (rib < 0.07 && u > 0.12 && u < 0.88) h = 0.62 - rib * 1.2
  }
  if (u > 0.3 && u < 0.7 && v > 0.04 && v < 0.15) h = Math.abs(v - 0.095) < 0.048 && Math.abs(u - 0.5) < 0.19 ? 0.38 : h
  for (const [ru, rv] of [[0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]]) {
    const d = Math.hypot(u - ru, v - rv)
    if (d < 0.012) h = 0.7 - d * 10
  }
  return h
}

export function panelMaps(size = 512) {
  const H = new Float32Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size
    H[y * size + x] = panelHeight(u, v) + (fbm(u * 24, v * 24) - 0.5) * 0.012
  }
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)]
  const normal = new Uint8Array(size * size * 4)
  const arm = new Uint8Array(size * size * 4)
  const k = size / 24
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4
    const dx = (at(x + 1, y) - at(x - 1, y)) * k, dy = (at(x, y + 1) - at(x, y - 1)) * k
    const l = Math.hypot(dx, dy, 1)
    normal[i] = (-dx / l * 0.5 + 0.5) * 255
    normal[i + 1] = (dy / l * 0.5 + 0.5) * 255
    normal[i + 2] = (1 / l * 0.5 + 0.5) * 255
    normal[i + 3] = 255
    // occlusion: how far the texel sits below its neighbourhood
    let around = 0
    for (const [ox, oy] of [[-4, 0], [4, 0], [0, -4], [0, 4], [-3, -3], [3, 3], [-3, 3], [3, -3]]) around += at(x + ox, y + oy)
    const cavity = Math.max(0, around / 8 - at(x, y))
    const u = x / size, v = y / size
    // wear: soft scuffs, a little rougher, and fine vertical streaks
    const scuff = Math.max(0, fbm(u * 6 + 3.1, v * 6) - 0.55) * 0.5
    const streak = fbm(u * 40, v * 3) * 0.12
    arm[i] = Math.max(0, 1 - cavity * 9) * 255
    arm[i + 1] = Math.min(1, 0.4 + streak + (fbm(u * 14, v * 14) - 0.5) * 0.12 + scuff) * 255
    arm[i + 2] = (0.82 - scuff * 0.4) * 255
    arm[i + 3] = 255
  }
  const map = (data, srgb = false) => {
    const t = new T.DataTexture(data, size, size, T.RGBAFormat)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.magFilter = T.LinearFilter
    t.minFilter = T.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    if (srgb) t.colorSpace = T.SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  const n = map(normal), a = map(arm)
  return { normal: n, arm: a, dispose() { n.dispose(); a.dispose() } }
}

const VERTEX = /* glsl */ `
uniform float time;
attribute float seed;
varying vec3 world, nrm;
varying vec2 vuv;
varying float vseed;
void main(){
  vec3 p = position;
  vseed = seed;
  #ifdef DUST
    // each mote drifts on its own slow loop and rises through the shaft
    p += vec3(sin(time*.11+seed*40.), fract(time*.012+seed)*9., cos(time*.09+seed*23.))*vec3(.6,1.,.6);
    p.y = mod(p.y, 10.);
  #endif
  vec4 w = modelMatrix*vec4(p,1.);
  world = w.xyz;
  nrm = normalize(mat3(modelMatrix)*normal);
  vuv = uv;
  vec4 mv = viewMatrix*w;
  #ifdef DUST
    gl_PointSize = clamp(size*(1.+seed)/-mv.z, 1., 6.);
  #endif
  gl_Position = projectionMatrix*mv;
}`

const FRAGMENT = /* glsl */ `
uniform float time, strength, radius;
uniform vec3 tint;
varying vec3 world, nrm;
varying vec2 vuv;
varying float vseed;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec3 c = vec3(0.);
  float a = 1.;
  #ifdef SHAFT
    // a soft cone: brightest along its axis, fading at its rim, at the floor and
    // into the well, broken by slow drifting haze
    vec3 view = normalize(cameraPosition-world);
    float rim = pow(abs(dot(normalize(nrm), view)), 1.6);
    float y = vuv.y;
    float haze = .55+.45*n(vec2(atan(world.z,world.x)*3., world.y*.6-time*.05));
    c = tint*strength*rim*smoothstep(0.,.25,y)*smoothstep(1.,.7,y)*haze;
  #endif
  #ifdef DUST
    vec2 q = gl_PointCoord-.5;
    float d = dot(q,q);
    if (d > .25) discard;
    // lit only where it hangs in the shaft or near the ring
    float r = length(world.xz);
    float lit = smoothstep(radius+1.2, radius*.4, r)*(.4+.6*smoothstep(0.,8.,world.y)) + .35*exp(-abs(r-radius)*2.)*exp(-world.y*.8);
    c = tint*strength*lit*exp(-d*14.)*(.6+.4*sin(time*2.+vseed*90.));
  #endif
  #ifdef RING
    // the emitter's light runs round it in twelve pulses, with a faint mains flicker
    float ang = atan(world.z, world.x);
    float run = .72+.28*pow(.5+.5*sin(ang*12.-time*2.6), 6.);
    float flick = .94+.06*n(vec2(time*31., 0.));
    c = tint*strength*run*flick;
  #endif
  gl_FragColor = vec4(c, a);
}`

export function glow(kind, { tint = new T.Color(0.55, 0.78, 1.2), strength = 1, radius = 2.4, size = 22 } = {}) {
  return new T.ShaderMaterial({
    defines: { [kind.toUpperCase()]: '' },
    uniforms: { time: { value: 0 }, strength: { value: strength }, tint: { value: tint }, radius: { value: radius }, size: { value: size } },
    vertexShader: kind === 'dust' ? 'uniform float size;\n' + VERTEX : VERTEX,
    fragmentShader: FRAGMENT,
    transparent: kind !== 'ring',
    blending: kind === 'ring' ? T.NormalBlending : T.AdditiveBlending,
    depthWrite: kind === 'ring',
    side: kind === 'shaft' ? T.DoubleSide : T.FrontSide,
    toneMapped: true,
  })
}

// The bloom: only what is brighter than lit paint glows (the slots, the
// ring, the blades to come), in a tight halo round each light rather than a
// veil over the walls; the same on every level, drawn smaller below High.
export const BLOOM_LOOK = { strength: 0.2, radius: 0.18, threshold: 2.4, knee: 0.4, peak: 6 }

// How each level draws the same picture, cheaper.
export const POST = {
  low: { ao: false, bloom: 0.5, samples: 0 },
  mid: { ao: true, aoScale: 0.5, bloom: 0.5, samples: 0 },
  high: { ao: true, aoScale: 1, bloom: 1, samples: 4 },
  ultra: { ao: true, aoScale: 1, bloom: 1, samples: 4 },
}

// Three's GTAOPass draws every mesh into its depth and normals with one solid material and leaves out only points
// and lines, so a blade's glow quad and its trail, sparks and anything else see-through were solid there: a black
// sheet of shade behind each blade on every level with the pass (High, Ultra, Mid). Here only what blocks light is
// drawn into them (lib/three/stageOcclusion's `occludes`, the rule the stage and the runtime keep).
export class RoomAOPass extends GTAOPass {
  _overrideVisibility() {
    const cache = this._visibilityCache
    this.scene.traverse((o) => {
      if (o.visible && (o.isMesh || o.isPoints || o.isLine || o.isLine2 || o.isSprite) && !occludes(o)) {
        o.visible = false
        cache.push(o)
      }
    })
  }
}

export function roomPost(renderer, scene, camera, { level = 'high' } = {}) {
  const look = POST[level] ?? POST.high
  const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: look.samples })
  const composer = new EffectComposer(renderer, target)
  composer.addPass(new RenderPass(scene, camera))
  let ao = null
  if (look.ao) {
    ao = new RoomAOPass(scene, camera, 1, 1)
    ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: level === 'ultra' ? 16 : 8 })
    ao.blendIntensity = 0.85
    composer.addPass(ao)
  }
  const bloom = new HouseBloomPass(new T.Vector2(1, 1), BLOOM_LOOK.strength, BLOOM_LOOK.radius, BLOOM_LOOK.threshold, { knee: BLOOM_LOOK.knee, peak: BLOOM_LOOK.peak })
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  return {
    composer,
    setSize(w, h) {
      composer.setPixelRatio(renderer.getPixelRatio())
      composer.setSize(w, h)
      const r = renderer.getPixelRatio()
      ao?.setSize(Math.round(w * r * look.aoScale), Math.round(h * r * look.aoScale))
      bloom.setSize(Math.round(w * r * look.bloom), Math.round(h * r * look.bloom))
    },
    render() { composer.render() },
    dispose() { composer.dispose(); target.dispose(); ao?.dispose(); bloom.dispose() },
  }
}
