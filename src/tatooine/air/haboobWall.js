// The haboob seen coming: a wall of dust a few hundred metres to a kilometre
// and a half tall, raymarched inside a box that rides with its front (from
// sky/haboob.js, the same front for every player). Its leading edge bulges in
// lobes and leans forward at its head; it billows as it rolls, is densest low
// down, is lit by the suns with its own shadow and by the diffuse light, and is
// seen through the same air as everything else. Inside the storm it fades: the
// air's storm layer (aerialShader.js) is the storm there.
import * as THREE from 'three'
import { AERIAL_GLSL } from './aerialShader.js'
import { frontAt } from '../sky/haboob.js'

/** How far behind its front the wall is drawn, and how far to each side, metres. */
const DEPTH = 7000
const SPAN = 26000

const STEPS = { ultra: 64, high: 48, mid: 32, low: 24 }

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
uniform vec2 uDir;        // the way the front travels (x, z)
uniform float uFrontS;    // where its front stands along uDir
uniform float uHeight;    // the wall's height, metres
uniform float uGround;    // the ground's height round it
uniform float uFade;      // 1 outside the storm, 0 inside
uniform float uTime;
uniform vec3 uAlbedo;
uniform float uInsideBox; // 1 when the camera is inside the box: march from the camera, not the face
float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), u.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), u.x), u.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), u.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
float fbm3(vec3 p) { return 0.55 * n3(p) + 0.28 * n3(p * 2.07) + 0.17 * n3(p * 4.13); }
// the front's own frame: b, metres behind the front; c, across it; y, above the ground
vec3 frontFrame(vec3 p) {
  float s = dot(p.xz, uDir);
  float c = dot(p.xz, vec2(-uDir.y, uDir.x));
  return vec3(uFrontS - s, c, p.y - uGround);
}
float wallDensity(vec3 p) {
  vec3 q = frontFrame(p);
  float b = q.x, c = q.y, y = q.z;
  if (y < 0.0) return 0.0;
  // the head's height: rising behind the leading edge, its top in towers and lobes
  float lobes = fbm3(vec3(c / 1400.0, b / 900.0, uTime * 0.004));
  // towers: tall cauliflower heads over a steep face, lower saddles between them
  float towers = smoothstep(0.35, 0.75, fbm3(vec3(c / 2200.0, 0.0, uTime * 0.002)));
  float top = uHeight * (0.55 + 0.45 * (1.0 - exp(-max(b, 0.0) / 400.0))) * (0.55 + 0.45 * lobes + 0.35 * towers);
  if (y > top) return 0.0;
  // the leading edge bulges in lobes along the front and leans forward at mid-height, as the head rolls
  float lead = 260.0 * (fbm3(vec3(c / 800.0, y / 500.0, uTime * 0.006)) - 0.5) + 180.0 * sin(3.14159 * clamp(y / top, 0.0, 1.0));
  float bb = b + lead;
  if (bb < 0.0) return 0.0;
  // billows rolling forward and up
  vec3 r = vec3(c, y, b) / 320.0 + vec3(0.0, -uTime * 0.02, uTime * 0.03);
  // cauliflower billows: round heads with sharp tops, rolling forward and up
  float billow = smoothstep(0.38, 0.7, fbm3(r) + 0.25 * (1.0 - y / top));
  float edge = smoothstep(0.0, 90.0, bb) * (1.0 - smoothstep(top * 0.88, top, y));
  return 0.03 * edge * (0.35 + 0.65 * billow) * exp(-y / (0.7 * uHeight)) * uFade;
}
void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vTatWorld - ro);
  // the front face of the box is where the march begins; it ends where the ray leaves the dust or meets the ground
  float t0 = uInsideBox > 0.5 ? 0.0 : length(vTatWorld - ro);
  float t1 = uInsideBox > 0.5 ? length(vTatWorld - ro) : t0 + ${DEPTH.toFixed(1)} * 1.3;
  if (rd.y < 0.0) t1 = min(t1, (uGround - ro.y) / rd.y);
  if (t1 <= t0) discard;
  const int N = ${steps};
  float dt = (t1 - t0) / float(N);
  float T = 1.0;
  vec3 L = vec3(0.0);
  for (int i = 0; i < N; i++) {
    vec3 p = ro + rd * (t0 + (float(i) + 0.5) * dt);
    float d = wallDensity(p);
    if (d <= 1e-6) continue;
    vec3 lit = tAirSecond * 1.2;
    for (int s = 0; s < 2; s++) {
      if (tAirSunDir[s].y <= 0.0) continue;
      // the wall's own shadow toward each sun, in three steps
      float od = 0.0;
      for (int k = 1; k <= 3; k++) od += wallDensity(p + tAirSunDir[s] * float(k) * 140.0) * 140.0;
      float cosA = dot(rd, tAirSunDir[s]);
      float g = 0.55;
      float phase = (1.0 - g * g) / (4.0 * 3.141592653589793 * pow(1.0 + g * g - 2.0 * g * cosA, 1.5));
      // thick dust scatters many times: mostly like a matte surface, with a forward glow
      lit += tAirSunLight[s] * exp(-od) * (0.7 + 0.3 * 4.0 * 3.141592653589793 * phase);
    }
    float absorb = 1.0 - exp(-d * dt);
    L += T * absorb * uAlbedo * lit / 3.141592653589793;
    T *= 1.0 - absorb;
    if (T < 0.01) break;
  }
  if (T > 0.995) discard;
  vec3 col = L / max(1.0 - T, 1e-3);
  // the air between the camera and the wall's face
  col = tatooineAir(col, ro + rd * t0);
  gl_FragColor = vec4(col, 1.0 - T);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`

/**
 * The haboob's wall for a scene.
 * @param {THREE.Scene} scene
 * @param {object} aerial the shared air uniforms (light.aerialUniforms)
 * @param {string} quality
 */
export function createHaboobWall(scene, aerial, quality = 'high') {
  const uniforms = {
    ...aerial,
    uDir: { value: new THREE.Vector2(1, 0) },
    uFrontS: { value: 0 },
    uHeight: { value: 1000 },
    uGround: { value: 0 },
    uFade: { value: 1 },
    uTime: { value: 0 },
    uAlbedo: { value: new THREE.Vector3(0.66, 0.53, 0.39) },
    uInsideBox: { value: 0 },
  }
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: fragment(STEPS[quality] ?? STEPS.high),
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  })
  // a box: x along the front's travel (its front face at the leading edge), z across it
  const geometry = new THREE.BoxGeometry(1, 1, 1)
  geometry.translate(-0.5, 0.5, 0)
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = 'tatooine-haboob'
  mesh.frustumCulled = false
  mesh.visible = false
  scene.add(mesh)
  // the billows' own clock: wall-clock time, or run at the local storm wind's pace when one is given
  let churn = 0, lastT = null

  return {
    /**
     * @param {{ haboob: object|null, weather: { storm: number } }} sky from tatooineSky
     * @param {number} tSeconds the shared instant
     * @param {number} groundY the ground's height round the camera
     * @param {THREE.Vector3} camPos the camera's position
     * @param {{ u10: number }} [wind] the local wind at the camera (physics/windField.js): the head churns faster in a harder outflow
     */
    update(sky, tSeconds, groundY, camPos, wind = null) {
      churn = wind && lastT !== null ? churn + Math.max(0, Math.min(1, tSeconds - lastT)) * Math.max(0.5, wind.u10 / 16) : tSeconds
      lastT = tSeconds
      const f = sky.haboob
      // inside the storm the wall gives way to the air's own storm layer
      const fade = 1 - Math.min(1, sky.weather.storm * 1.5)
      mesh.visible = Boolean(f) && fade > 0.01 && tSeconds >= f.tStart && tSeconds <= f.tEnd
      if (!mesh.visible) return
      const s = frontAt(f, tSeconds)
      uniforms.uDir.value.set(f.dir[0], f.dir[1])
      uniforms.uFrontS.value = s
      uniforms.uHeight.value = f.height
      uniforms.uGround.value = groundY
      uniforms.uFade.value = fade
      uniforms.uTime.value = churn % 7200
      // the box: its front face 400 m ahead of the leading edge (the lobes reach out), reaching DEPTH behind
      mesh.scale.set(DEPTH + 400, f.height * 1.6, SPAN * 2)
      mesh.rotation.set(0, -Math.atan2(f.dir[1], f.dir[0]), 0)
      mesh.position.set(f.dir[0] * (s + 400), groundY - 30, f.dir[1] * (s + 400))
      // the camera inside the box (just ahead of the front, or under the wall): its back faces, marched from the eye
      const sc = camPos.x * f.dir[0] + camPos.z * f.dir[1]
      const cc = -camPos.x * f.dir[1] + camPos.z * f.dir[0]
      const inside = sc <= s + 400 && sc >= s - DEPTH && Math.abs(cc) < SPAN && camPos.y < groundY + f.height * 1.6
      uniforms.uInsideBox.value = inside ? 1 : 0
      material.side = inside ? THREE.BackSide : THREE.FrontSide
    },
    dispose() {
      scene.remove(mesh)
      geometry.dispose()
      material.dispose()
    },
  }
}
