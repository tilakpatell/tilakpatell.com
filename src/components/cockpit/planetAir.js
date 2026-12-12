// A world seen from orbit, out of the Falcon’s and the X-wing’s glass: its
// ground lit by a far sun through a soft terminator that reddens where the
// light comes in low, clouds that drift over it and cast their shadows on
// it, and an air that is a real shell round it, marched through for each
// pixel, so the limb glows brightest just above the ground and thins out
// into space, the disc takes a little haze towards its edge, and the sun
// behind the planet lights a ring. space.js’s planet() (a rim glow, kept
// for its node twin) is what this replaces in those two cockpits; it keeps
// that call’s shape: { group, body, spin(dt) }, its lights in the group so
// the rest of the scene is lit as before, and a `uStrength` on each of its
// materials so ./dim.js fades it with the jump.
//
// world({ map, radius, sun, … }) → { group, body, clouds, air, spin(dt) }
//   map: the ground’s colour (sRGB); without one, `ground`’s two colours
//   mottled. clouds: 0 none … 1 overcast. limb: how much the edge darkens
//   (a gas giant’s deep air). steps: samples through the air (fewer on low).
//   lights: false leaves out the sun and ambient lights it brings for the rest.
//
// The rules the shaders keep are mirrored here in JS and tested
// (planetAir.test.js): dayOf (how lit the ground is at the sun’s height
// `mu`), duskOf (where it reddens), throughAir (where a ray enters and
// leaves a sphere) and airPath (how far a ray runs through the air).

import * as THREE from 'three';

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// how lit the ground is, 0…1, with the sun at `mu` (the cosine of its
// angle from overhead): Lambert’s fall, and a little light wrapped past the
// terminator by the air, so day doesn’t end on a knife’s edge
export const dayOf = (mu) => Math.max(mu, 0) * 0.85 + 0.15 * smoothstep(-0.15, 0.2, mu);
// how much the sunlight reddens, 0…1: a band round the terminator, on its lit side
export const duskOf = (mu) => Math.exp((-mu * mu) / 0.02) * smoothstep(-0.25, 0.05, mu);

// where a ray from `o` along unit `d` enters and leaves the sphere at `c` of
// radius `r`: [near, far], or null if it misses
export function throughAir(o, d, c, r) {
  const ox = o[0] - c[0];
  const oy = o[1] - c[1];
  const oz = o[2] - c[2];
  const b = ox * d[0] + oy * d[1] + oz * d[2];
  const h = b * b - (ox * ox + oy * oy + oz * oz - r * r);
  if (h < 0) return null;
  const s = Math.sqrt(h);
  return [-b - s, -b + s];
}

// how far a ray runs through the air (between the ground at `r` and the
// air’s top at `ra`), from the eye on: 0 when it misses
export function airPath(o, d, c, r, ra) {
  const top = throughAir(o, d, c, ra);
  if (!top || top[1] <= 0) return 0;
  const ground = throughAir(o, d, c, r);
  const from = Math.max(top[0], 0);
  const to = ground && ground[0] > 0 ? Math.min(top[1], ground[0]) : top[1];
  return Math.max(0, to - from);
}

const NOISE = /* glsl */ `
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
  return v;
}
// the clouds at a point of the unit sphere (in the clouds’ own frame): long
// in longitude, as winds pull them, warped so they curl
uniform float uCover;
uniform float uCloudT;
float cloud(vec3 p) {
  vec3 w = vec3(fbm(p * 3.0 + vec3(0.0, 0.0, uCloudT)), fbm(p * 3.0 + 5.2), fbm(p * 3.0 + 9.1));
  float n = fbm(p * vec3(4.0, 9.0, 4.0) + w * 1.7);
  float th = mix(0.72, 0.38, uCover);
  return smoothstep(th, th + 0.16, n);
}
float dayOf(float mu) { return max(mu, 0.0) * 0.85 + 0.15 * smoothstep(-0.15, 0.2, mu); }
float duskOf(float mu) { return exp(-mu * mu / 0.02) * smoothstep(-0.25, 0.05, mu); }
`;

const SURFACE_VERT = /* glsl */ `
varying vec3 vN;
varying vec3 vP;
varying vec3 vO;
varying vec2 vUv;
void main() {
  vUv = uv;
  vO = normalize(position);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const GROUND_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uHasMap;
uniform vec3 uTint;
uniform vec3 uGroundA;
uniform vec3 uGroundB;
uniform vec3 uSun;
uniform vec3 uSunColor;
uniform vec3 uDusk;
uniform float uLight;
uniform float uAmbient;
uniform float uLimb;
uniform float uStrength;
uniform float uShade;
uniform mat3 uCloudFrame;
varying vec3 vN;
varying vec3 vP;
varying vec3 vO;
varying vec2 vUv;
${NOISE}
void main() {
  vec3 n = normalize(vN);
  vec3 L = normalize(uSun);
  vec3 V = normalize(cameraPosition - vP);
  vec3 alb;
  if (uHasMap > 0.5) alb = texture2D(uMap, vUv).rgb;
  else {
    // a moon with no map: two colours mottled, coarse and fine
    float g = fbm(vO * 5.0 + fbm(vO * 2.5) * 2.0);
    alb = mix(uGroundA, uGroundB, smoothstep(0.35, 0.68, g)) * (0.8 + 0.4 * fbm(vO * 26.0));
  }
  alb *= uTint;
  float mu = dot(n, L);
  // the sun comes in redder near the terminator, through more air
  vec3 sun = uSunColor * mix(vec3(1.0), uDusk, duskOf(mu) * 0.85);
  // a deep air darkens the edge (the light leaves it from higher, cooler air)
  float vn = max(dot(n, V), 0.0);
  float limb = mix(1.0 - uLimb, 1.0, sqrt(vn));
  // the clouds’ shadow: the cloud a little way towards the sun from here
  float shade = 1.0;
  if (uShade > 0.0) shade = 1.0 - uShade * cloud(normalize(uCloudFrame * normalize(n + L * 0.018)));
  vec3 col = alb * (sun * dayOf(mu) * uLight * limb * shade + uAmbient) * uStrength;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const CLOUD_FRAG = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uSunColor;
uniform vec3 uDusk;
uniform float uLight;
uniform float uStrength;
varying vec3 vN;
varying vec3 vP;
varying vec3 vO;
varying vec2 vUv;
${NOISE}
void main() {
  vec3 n = normalize(vN);
  vec3 L = normalize(uSun);
  float mu = dot(n, L);
  float c = cloud(normalize(vO));
  vec3 sun = uSunColor * mix(vec3(1.0), uDusk, duskOf(mu));
  // a cloud is brighter than the ground under it, and as dark at night
  vec3 col = sun * dayOf(mu) * uLight * 1.25 * uStrength;
  gl_FragColor = vec4(col, c * min(uStrength, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const AIR_VERT = /* glsl */ `
varying vec3 vP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

// Single scattering through the shell: the ray from the eye through this
// pixel, from where it enters the air to where it leaves it or meets the
// ground, sampled STEPS times; each sample’s air thins with height, is lit
// if the sun is up over it (reddened as it sets there), and scatters the
// light towards the eye a little more towards and away from the sun
// (Rayleigh’s phase) and a lot more just round the sun (a forward lobe, for
// the ring when the sun is behind). 1 − e^(−x) keeps it short of white.
const AIR_FRAG = /* glsl */ `
uniform vec3 uCentre;
uniform float uR;
uniform float uTop;
uniform vec3 uSun;
uniform vec3 uAir;
uniform vec3 uDusk;
uniform float uFall;
uniform float uForward;
uniform float uStrength;
varying vec3 vP;
vec2 through(vec3 o, vec3 d, float r) {
  vec3 oc = o - uCentre;
  float b = dot(oc, d);
  float h = b * b - (dot(oc, oc) - r * r);
  if (h < 0.0) return vec2(1e9, -1e9);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}
void main() {
  vec3 o = cameraPosition;
  vec3 d = normalize(vP - o);
  vec2 top = through(o, d, uTop);
  if (top.y <= 0.0 || top.x > top.y) discard;
  float t0 = max(top.x, 0.0);
  float t1 = top.y;
  vec2 ground = through(o, d, uR);
  if (ground.x < ground.y && ground.x > 0.0) t1 = min(t1, ground.x);
  float H = uTop - uR;
  float dt = (t1 - t0) / float(STEPS);
  vec3 L = normalize(uSun);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < STEPS; i++) {
    vec3 r = o + d * (t0 + (float(i) + 0.5) * dt) - uCentre;
    float len = length(r);
    float h = clamp((len - uR) / H, 0.0, 1.0);
    float mu = dot(r / len, L);
    float lit = smoothstep(-0.2, 0.1, mu);
    sum += mix(uDusk, uAir, smoothstep(-0.05, 0.35, mu)) * exp(-h * uFall) * lit;
  }
  sum *= dt / H;
  float c = dot(d, L);
  float g = 0.76;
  float forward = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.06 * uForward;
  vec3 col = 1.0 - exp(-sum * uStrength * (0.75 * (1.0 + c * c) + forward));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function world({
  map = null,
  radius = 100,
  sun = [1, 0.3, 0.4],
  sunColor = '#fff4e6',
  light = 2.6 / Math.PI,
  atmosphere = '#9fc2ff',
  dusk = '#ff7a3a',
  strength = 1.2,
  thick = 0.05,
  fall = 4,
  forward = 1,
  tint = 0xffffff,
  ground = ['#3a4a2a', '#6e7a48'],
  ambient = 0.03,
  limb = 0,
  clouds = 0,
  steps = 8,
  lights = true,
} = {}) {
  const group = new THREE.Group();
  const sunDir = new THREE.Vector3(...sun).normalize();
  const sunCol = new THREE.Color(sunColor);
  const duskCol = new THREE.Color(dusk);
  // (the clouds’ uniforms, shared by the ground for their shadow)
  const cloudU = { uCover: { value: clouds }, uCloudT: { value: 0 } };
  const frame = new THREE.Matrix3();
  const groundU = {
    ...cloudU,
    uMap: { value: map },
    uHasMap: { value: map ? 1 : 0 },
    uTint: { value: new THREE.Color(tint) },
    uGroundA: { value: new THREE.Color(ground[0]) },
    uGroundB: { value: new THREE.Color(ground[1]) },
    uSun: { value: sunDir },
    uSunColor: { value: sunCol },
    uDusk: { value: duskCol },
    uLight: { value: light },
    uAmbient: { value: ambient },
    uLimb: { value: limb },
    uStrength: { value: 1 },
    uShade: { value: clouds > 0 ? 0.55 : 0 },
    uCloudFrame: { value: frame },
  };
  const body = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), new THREE.ShaderMaterial({ vertexShader: SURFACE_VERT, fragmentShader: GROUND_FRAG, uniforms: groundU }));
  group.add(body);

  let cover = null;
  if (clouds > 0) {
    const cloudMat = new THREE.ShaderMaterial({
      vertexShader: SURFACE_VERT,
      fragmentShader: CLOUD_FRAG,
      uniforms: { ...cloudU, uSun: { value: sunDir }, uSunColor: { value: sunCol }, uDusk: { value: duskCol }, uLight: { value: light }, uStrength: { value: 1 } },
      transparent: true,
      depthWrite: false,
    });
    cover = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.008, 96, 64), cloudMat);
    cover.renderOrder = 1;
    body.add(cover);
  }

  const centre = new THREE.Vector3();
  const airU = {
    uCentre: { value: centre },
    uR: { value: radius },
    uTop: { value: radius * (1 + thick) },
    uSun: { value: sunDir },
    uAir: { value: new THREE.Color(atmosphere) },
    uDusk: { value: duskCol },
    uFall: { value: fall },
    uForward: { value: forward },
    uStrength: { value: strength },
  };
  const air = new THREE.Mesh(
    new THREE.SphereGeometry(radius * (1 + thick), 96, 64),
    new THREE.ShaderMaterial({
      vertexShader: AIR_VERT,
      fragmentShader: AIR_FRAG,
      uniforms: airU,
      defines: { STEPS: Math.max(2, Math.round(steps)) },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  air.renderOrder = 2;
  group.add(air);

  // its own light, so the rest of the scene is lit as it was by space.js’s
  // planet (`lights: false` for a second world in the same sky, which
  // would light everything twice)
  if (lights) {
    const sunLight = new THREE.DirectionalLight(0xfff4e6, 2.6);
    sunLight.position.copy(sunDir).multiplyScalar(radius * 10);
    sunLight.target = body;
    group.add(sunLight, sunLight.target);
    group.add(new THREE.AmbientLight(0x8090b0, ambient));
  }

  // (where it is and how its clouds are turned, read as each is drawn, so
  // the first frame and the live probe’s takes have them right)
  air.onBeforeRender = () => centre.setFromMatrixPosition(group.matrixWorld);
  const inverse = new THREE.Matrix4();
  if (cover) body.onBeforeRender = () => frame.setFromMatrix4(inverse.copy(cover.matrixWorld).invert());
  return {
    group,
    body,
    clouds: cover,
    air,
    spin(dt) {
      body.rotation.y += dt * 0.004;
      if (cover) {
        // the clouds run a little ahead of the ground, and change as they go
        cover.rotation.y += dt * 0.003;
        cloudU.uCloudT.value += dt * 0.02;
      }
    },
  };
}
