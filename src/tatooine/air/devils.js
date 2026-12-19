// The dust devils drawn: each a column of dust raymarched inside a proxy
// cylinder, a hollow funnel that widens upward, its walls torn into spiralling
// streaks that turn with its spin, lit by the same suns and diffuse light as
// the air and dimmed by the same air beyond it. No sprites: the dust has depth,
// self-shadow and a silhouette that breaks up as it thins.
import * as THREE from 'three'
import { AERIAL_GLSL } from './aerialShader.js'

/** How many devils can be drawn at once. */
export const MAX_DEVILS = 6

/** How much of a devil a local 10 m wind leaves standing, 0..1 (dust.js deals them by the region's wind; a canyon's gap wind tears one apart). */
export const devilShear = (u10) => Math.max(0, Math.min(1, 1 - (u10 - 3) / 7))

/** The sand's dust: a little paler than the bed it came from. */
const DUST_ALBEDO = [0.62, 0.5, 0.37]

const VERTEX = /* glsl */ `
varying vec3 vTatWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vTatWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

const FRAGMENT = /* glsl */ `
${AERIAL_GLSL}
uniform vec3 uBase;       // the devil's foot on the ground
uniform float uRadius;    // its radius at the ground
uniform float uHeight;
uniform float uStrength;
uniform float uSpin;
uniform float uTime;
uniform vec3 uAlbedo;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), u.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), u.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
// the funnel's radius at a height: it widens and frays upward
float funnel(float y) { return uRadius * (1.0 + 2.2 * pow(clamp(y / uHeight, 0.0, 1.0), 1.4)); }
float density(vec3 p) {
  vec3 q = p - uBase;
  float y = q.y;
  if (y < 0.0 || y > uHeight) return 0.0;
  float R = funnel(y);
  float r = length(q.xz);
  // a hollow wall near 0.7 R, a dense skirt of sand at the foot
  float wall = exp(-pow((r / R - 0.65) / 0.38, 2.0));
  float skirt = exp(-y / 2.5) * exp(-pow(r / (R * 1.6), 2.0)) * 1.8;
  float fade = (1.0 - smoothstep(0.35, 0.8, y / uHeight)) * exp(-y / (0.6 * uHeight));
  // spiralling streaks: the angle advances with the spin and twists with height
  float ang = atan(q.z, q.x) - uSpin * (uTime * 2.5 + y * 0.06);
  float big = n3(vec3(cos(ang) * 1.3, sin(ang) * 1.3, y * 0.035 - uTime * 0.5));
  float fine = n3(vec3(cos(ang) * 3.0, sin(ang) * 3.0, y * 0.09 - uTime * 1.1));
  float streaks = 0.7 * big + 0.3 * fine;
  return uStrength * (wall * fade + skirt) * smoothstep(0.2, 0.7, streaks) * 0.12;
}
void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vTatWorld - ro);
  // the ray through the bounding cylinder (radius at the top), from the camera or its entry
  float Rmax = funnel(uHeight) * 1.1;
  vec2 o = ro.xz - uBase.xz;
  float a = dot(rd.xz, rd.xz);
  float b = dot(o, rd.xz);
  float c = dot(o, o) - Rmax * Rmax;
  float disc = b * b - a * c;
  if (disc <= 0.0) discard;
  float t0 = max((-b - sqrt(disc)) / a, 0.0);
  float t1 = (-b + sqrt(disc)) / a;
  if (t1 <= t0) discard;
  const int N = 32;
  float dt = (t1 - t0) / float(N);
  float T = 1.0;
  vec3 L = vec3(0.0);
  // light: each sun with a crude self-shadow toward it, and the diffuse field
  for (int i = 0; i < N; i++) {
    vec3 p = ro + rd * (t0 + (float(i) + 0.5) * dt);
    float d = density(p);
    if (d <= 1e-4) continue;
    vec3 lit = tAirSecond;
    for (int s = 0; s < 2; s++) {
      if (tAirSunDir[s].y <= 0.0) continue;
      float shadow = exp(-density(p + tAirSunDir[s] * uRadius * 0.5) * uRadius * 0.5);
      float c = dot(rd, tAirSunDir[s]);
      float g = 0.6;
      float phase = (1.0 - g * g) / (4.0 * 3.141592653589793 * pow(1.0 + g * g - 2.0 * g * c, 1.5));
      // thick dust scatters many times: mostly like a matte surface, with the dust's forward glow on top
      lit += tAirSunLight[s] * shadow * (0.75 + 0.25 * 4.0 * 3.141592653589793 * phase);
    }
    float absorb = 1.0 - exp(-d * dt);
    L += T * absorb * uAlbedo * lit / 3.141592653589793;
    T *= 1.0 - absorb;
    if (T < 0.01) break;
  }
  if (T > 0.995) discard;
  // the air between the camera and the devil
  vec3 col = tatooineAir(L / max(1.0 - T, 1e-3), uBase + vec3(0.0, uHeight * 0.25, 0.0));
  gl_FragColor = vec4(col, 1.0 - T);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/**
 * A pool of devils for a scene. Each frame: devils.update(list, time) with dustDevils()'s list
 * (nearest first) and the ground's height at each foot.
 * @param {THREE.Scene} scene
 * @param {object} aerial the shared air uniforms (light.aerialUniforms)
 */
export function createDevils(scene, aerial) {
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true)
  geometry.translate(0, 0.5, 0)
  const pool = []
  for (let i = 0; i < MAX_DEVILS; i++) {
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        ...aerial,
        uBase: { value: new THREE.Vector3() },
        uRadius: { value: 5 },
        uHeight: { value: 100 },
        uStrength: { value: 0 },
        uSpin: { value: 1 },
        uTime: { value: 0 },
        uAlbedo: { value: new THREE.Vector3(...DUST_ALBEDO) },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = 'tatooine-dust-devil'
    mesh.visible = false
    mesh.frustumCulled = true
    scene.add(mesh)
    pool.push(mesh)
  }
  return {
    /**
     * @param {{ x: number, z: number, radius: number, height: number, strength: number, spin: number }[]} list
     * @param {number} time seconds
     * @param {(x: number, z: number) => number} groundHeight
     * @param {(x: number, y: number, z: number) => { u10: number }} [windAt] the local wind (physics/windField.js)
     */
    update(list, time, groundHeight = () => 0, windAt = null) {
      pool.forEach((mesh, i) => {
        const d = list[i]
        // a devil lives in still air: where the land funnels the wind past ~3 m/s it is sheared thin, gone by ~10
        const shear = windAt ? devilShear(windAt(d?.x ?? 0, 10, d?.z ?? 0).u10) : 1
        mesh.visible = Boolean(d && d.strength * shear > 0.01)
        if (!mesh.visible) return
        const u = mesh.material.uniforms
        const y = groundHeight(d.x, d.z)
        u.uBase.value.set(d.x, y, d.z)
        u.uRadius.value = d.radius
        u.uHeight.value = d.height
        u.uStrength.value = d.strength * shear
        u.uSpin.value = d.spin
        u.uTime.value = time
        const top = d.radius * 3.2 * 1.1
        mesh.position.set(d.x, y, d.z)
        // taller than the dust reaches, so no ray leaves through the open top
        mesh.scale.set(top, d.height * 1.5, top)
      })
    },
    dispose() {
      for (const m of pool) {
        scene.remove(m)
        m.material.dispose()
      }
      geometry.dispose()
    },
  }
}
