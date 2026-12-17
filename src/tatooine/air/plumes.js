// Sand blowing off the dunes: when the wind is up, grains leave each brink
// and stream downwind and upward in thinning plumes, gusting in streaks. A
// volume raymarched in a box round the camera, over the crest mask
// (crests.js), which also tells it where the ground is. Lit by the same suns
// and diffuse light, seen through the same air. Not sprites.
import * as THREE from 'three'
import { AERIAL_GLSL } from './aerialShader.js'

/** How far round the camera plumes are drawn, and how high they reach, metres. */
const REACH = 450
const TOP = 45

const STEPS = { ultra: 64, high: 48, mid: 40, low: 32 }

const VERTEX = /* glsl */ `
varying vec3 vTatWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vTatWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`

const fragment = (steps) => /* glsl */ `
${AERIAL_GLSL}
uniform sampler2D uCrest;   // R brink share, B ground height (scaled), from crests.js
uniform vec2 uOrigin;
uniform float uSize;
uniform float uMinY;
uniform float uRangeY;
uniform float uStrength;    // how hard the sand blows off the crests, 0..1
uniform vec2 tWind;         // the wind over the ground (x, z), shared with the saltation
uniform float uTime;
uniform vec3 uAlbedo;
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), u.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), u.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
vec4 crestAt(vec2 xz) { return texture2D(uCrest, (xz - uOrigin) / uSize); }
float groundAt(vec2 xz) { return uMinY + crestAt(xz).b * uRangeY; }
float plume(vec3 p) {
  float y = p.y - groundAt(p.xz);
  if (y < 0.0 || y > ${TOP.toFixed(1)}) return 0.0;
  // the grains at this height left a brink upwind of here: the wind carries them about 4 m for each metre they rise
  vec2 src = p.xz - tWind * (y * 4.0 + 6.0);
  // the plume fans out as it rises: from the sharp brink at the crest to the blurred one (crests.js's A) above
  vec4 cm = crestAt(src);
  float brink = mix(cm.r, cm.a, smoothstep(0.0, 8.0, y));
  if (brink <= 0.01) return 0.0;
  // gusting streaks racing downwind, finer near the crest
  float a = dot(p.xz, tWind);
  float c = dot(p.xz, vec2(-tWind.y, tWind.x));
  float streak = n3(vec3((a - uTime * 9.0) * 0.06, c * 0.35, y * 0.15)) * 0.65 + n3(vec3((a - uTime * 13.0) * 0.2, c * 1.1, y * 0.4)) * 0.35;
  // a gale lifts them metres high, thinning upward
  return uStrength * brink * exp(-y / 7.0) * smoothstep(0.3, 0.75, streak) * 0.9;
}
void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vTatWorld - ro);
  // the camera is inside the box: march from the eye to its far face, at most ${REACH} m
  float t1 = min(length(vTatWorld - ro), ${REACH.toFixed(1)});
  const int N = ${steps};
  float T = 1.0;
  vec3 L = vec3(0.0);
  float prev = 0.0;
  for (int i = 0; i < N; i++) {
    // steps grow with distance: fine near the eye, where a plume is close and sharp
    float t = t1 * pow((float(i) + 0.5) / float(N), 1.6);
    float dt = t - prev;
    prev = t;
    vec3 p = ro + rd * t;
    if (p.y < groundAt(p.xz)) break;
    float d = plume(p);
    if (d <= 1e-5) continue;
    vec3 lit = tAirSecond;
    for (int s = 0; s < 2; s++) {
      if (tAirSunDir[s].y <= 0.0) continue;
      float cosA = dot(rd, tAirSunDir[s]);
      float g = 0.6;
      float phase = (1.0 - g * g) / (4.0 * 3.141592653589793 * pow(1.0 + g * g - 2.0 * g * cosA, 1.5));
      // thin plumes scatter mostly once: forward-bright against the light
      lit += tAirSunLight[s] * (0.4 + 0.6 * 4.0 * 3.141592653589793 * phase);
    }
    float absorb = 1.0 - exp(-d * dt);
    L += T * absorb * uAlbedo * lit / 3.141592653589793;
    T *= 1.0 - absorb;
    if (T < 0.02) break;
  }
  if (T > 0.997) discard;
  vec3 col = L / max(1.0 - T, 1e-3);
  col = tatooineAir(col, ro + rd * min(t1, 120.0));
  gl_FragColor = vec4(col, 1.0 - T);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/**
 * Plumes off the crests for a scene.
 * @param {THREE.Scene} scene
 * @param {object} aerial the shared air uniforms (light.aerialUniforms)
 * @param {string} quality
 */
export function createPlumes(scene, aerial, quality = 'high') {
  const uniforms = {
    ...aerial,
    uCrest: { value: null },
    uOrigin: { value: new THREE.Vector2() },
    uSize: { value: 1 },
    uMinY: { value: 0 },
    uRangeY: { value: 1 },
    uStrength: { value: 0 },
    uTime: { value: 0 },
    uAlbedo: { value: new THREE.Vector3(0.64, 0.56, 0.45) },
  }
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: fragment(STEPS[quality] ?? STEPS.high),
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.BackSide,
  })
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material)
  mesh.name = 'tatooine-crest-plumes'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 10
  scene.add(mesh)
  let mask = null

  return {
    /**
     * The crests to blow from: a mask from crests.js.
     * @param {ReturnType<typeof import('./crests.js').crestMask>} m
     */
    setCrests(m) {
      uniforms.uCrest.value?.dispose()
      // half floats: linear filtering of full floats is an extension WebGL 2 does not promise
      const half = new Uint16Array(m.data.length)
      for (let i = 0; i < m.data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(m.data[i])
      const t = new THREE.DataTexture(half, m.res, m.res, THREE.RGBAFormat, THREE.HalfFloatType)
      t.minFilter = THREE.LinearFilter
      t.magFilter = THREE.LinearFilter
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
      t.needsUpdate = true
      uniforms.uCrest.value = t
      uniforms.uOrigin.value.set(m.origin[0], m.origin[1])
      uniforms.uSize.value = m.size
      uniforms.uMinY.value = m.minY
      uniforms.uRangeY.value = m.maxY - m.minY
      mask = m
    },
    /**
     * @param {number} strength how hard the sand blows off the crests, 0..1
     * @param {number} tSeconds
     * @param {THREE.Vector3} camPos
     */
    update(strength, tSeconds, camPos) {
      mesh.visible = Boolean(mask) && strength > 0.02
      if (!mesh.visible) return
      uniforms.uStrength.value = strength
      uniforms.uTime.value = tSeconds % 3600
      mesh.position.set(camPos.x, mask.minY + (mask.maxY - mask.minY + TOP) / 2, camPos.z)
      mesh.scale.set(2 * REACH, mask.maxY - mask.minY + TOP + 10, 2 * REACH)
    },
    dispose() {
      scene.remove(mesh)
      mesh.geometry.dispose()
      material.dispose()
      uniforms.uCrest.value?.dispose()
    },
  }
}
