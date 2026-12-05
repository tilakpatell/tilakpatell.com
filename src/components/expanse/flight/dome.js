// The planet flight's sky dome, as it was drawn before a generated planet had
// a sky of its own (./sky.js): the horizon's colour below and a gradient to
// the zenith above, and over it a galaxy world's own suns (Tatooine's two).
// The fifty roster planets and the named worlds keep this dome, string for
// string: fixtures/skyDome.json holds Hoth's and Cybertron's.
//
//   SKY_R → m: the dome's radius, inside the camera's far plane
//   sunDirOf({ az, el }) → Vector3: a sun's way, as its ground has it
//   skyDome(low, high, look) → Mesh, round the camera: with a `look`, its
//     clouds (SKY_CLOUDS), rings (SKY_RINGS), moons (SKY_MOONS) and suns
//     (SKY_SUNS) over the gradient; with none, the dome as it always was

import * as THREE from 'three';

export const SKY_R = 40000; // m: inside the camera's far plane, round the camera

// the sky: the horizon colour below, a gradient to the zenith above
const SKY_VERT = /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`;
const SKY_FRAG = /* glsl */ `
      uniform vec3 uLow;
      uniform vec3 uHigh;
      varying vec3 vDir;
      void main() {
        float t = smoothstep(-0.02, 0.45, vDir.y);
        gl_FragColor = vec4(mix(uLow, uHigh, t), 1.0);
        #include <colorspace_fragment>
      }`;
// what a generated planet's look adds (./weather.js's skyOf), spliced in only
// when it has one, so the fifty's dome is the string it always was
const LOOK_PARS = /* glsl */ `
      #ifdef SKY_CLOUDS
      uniform float uTime;
      uniform float uCover;
      uniform float uDrift;
      uniform vec3 uCloud;
      float skyHash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float skyNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x), mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      #endif
      #ifdef SKY_RINGS
      uniform vec3 uRingN;
      uniform vec3 uRing;
      #endif
      #ifdef SKY_MOONS
      uniform vec4 uMoons[3];
      uniform vec3 uMoonColours[3];
      uniform int uMoonCount;
      #endif
      #ifdef SKY_SUNS
      uniform vec4 uSuns[3];
      uniform vec3 uSunColours[3];
      uniform int uSunCount;
      #endif`;
const LOOK_MAIN = /* glsl */ `vec3 dir = normalize(vDir);
        vec3 c = mix(uLow, uHigh, t);
        #ifdef SKY_RINGS
        // the rings round the planet's equator, 1.5 to 2.3 of its radii out: where the view
        // meets their plane (uRingN, the planet's axis here; up is 1 radius from its middle),
        // an arc across the sky toward the equator, wide overhead and thin at the horizon
        float dn = dot(dir, uRingN);
        if (dn < -0.001) {
          float rho = length(vec3(0.0, 1.0, 0.0) - dir * (uRingN.y / dn));
          float band = smoothstep(1.45, 1.55, rho) * (1.0 - smoothstep(2.2, 2.3, rho));
          band *= (1.0 - 0.8 * (1.0 - smoothstep(0.02, 0.04, abs(rho - 1.95)))) * (0.72 + 0.28 * sin(rho * 37.0));
          c = mix(c, uRing, band * 0.6 * smoothstep(0.0, 0.1, dir.y));
        }
        #endif
        #ifdef SKY_MOONS
        for (int i = 0; i < 3; i++) {
          if (i >= uMoonCount) break;
          float d = acos(clamp(dot(dir, uMoons[i].xyz), -1.0, 1.0)) / uMoons[i].w;
          c = mix(c, uMoonColours[i] * (0.7 + 0.3 * sqrt(max(0.0, 1.0 - d * d))), 1.0 - smoothstep(0.92, 1.0, d));
        }
        #endif
        #ifdef SKY_SUNS
        // the world's own suns (Tatooine's two): a disc each, white-hot in the
        // middle, and a glow round it that fades into the sky
        for (int i = 0; i < 3; i++) {
          if (i >= uSunCount) break;
          float d = acos(clamp(dot(dir, uSuns[i].xyz), -1.0, 1.0)) / uSuns[i].w;
          c += uSunColours[i] * (smoothstep(1.05, 0.9, d) * 1.6 + exp(-d * 0.55) * 0.22) * smoothstep(-0.05, 0.02, dir.y);
        }
        #endif
        #ifdef SKY_CLOUDS
        // a deck of cloud overhead: four octaves of value noise where the view meets it, drifting
        vec2 q = dir.xz / (dir.y + 0.12) * 1.4 + uTime * uDrift * vec2(1.0, 0.35);
        float n = 0.0;
        float a = 0.5;
        for (int k = 0; k < 4; k++) {
          n += a * skyNoise(q);
          q = q * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        n /= 0.9375;
        float edge = 0.75 - 0.5 * uCover;
        float cloud = smoothstep(edge - 0.08, edge + 0.1, n) * smoothstep(0.0, 0.12, dir.y);
        c = mix(c, uCloud * (0.82 + 0.18 * n), cloud * 0.9);
        #endif
        gl_FragColor = vec4(c, 1.0);`;

// with a `look`, its clouds (SKY_CLOUDS), rings (SKY_RINGS), moons
// (SKY_MOONS) and suns (SKY_SUNS) over the gradient; with none, the dome as it always was
// (a sun's { az, el } in radians, its ground's: skyDome.js's dirOf, x east of north by az, y up)
export const sunDirOf = ({ az, el }) => new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
export function skyDome(low, high, look = null) {
  const uniforms = { uLow: { value: new THREE.Color(low) }, uHigh: { value: new THREE.Color(high) } };
  const defines = {};
  if (look?.clouds) {
    defines.SKY_CLOUDS = '';
    Object.assign(uniforms, { uTime: { value: 0 }, uCover: { value: look.clouds.cover }, uDrift: { value: look.clouds.drift }, uCloud: { value: new THREE.Color(look.clouds.colour) } });
  }
  if (look?.rings) {
    defines.SKY_RINGS = '';
    // (the planet's axis as it leans here: `tilt` the latitude, `yaw` the way north)
    const { tilt, yaw } = look.rings;
    uniforms.uRingN = { value: new THREE.Vector3(Math.cos(yaw) * Math.cos(tilt), Math.sin(tilt), Math.sin(yaw) * Math.cos(tilt)) };
    uniforms.uRing = { value: new THREE.Color(look.rings.colour) };
  }
  if (look?.moons?.length) {
    defines.SKY_MOONS = '';
    const moons = [0, 1, 2].map((i) => look.moons[i]);
    uniforms.uMoons = { value: moons.map((m) => (m ? new THREE.Vector4(...m.dir, m.size) : new THREE.Vector4(0, 1, 0, 1))) };
    uniforms.uMoonColours = { value: moons.map((m) => new THREE.Color(m?.colour ?? '#000000')) };
    uniforms.uMoonCount = { value: Math.min(3, look.moons.length) };
  }
  if (look?.suns?.length) {
    defines.SKY_SUNS = '';
    const suns = [0, 1, 2].map((i) => look.suns[i]);
    uniforms.uSuns = { value: suns.map((u) => (u ? new THREE.Vector4(...sunDirOf(u).toArray(), Math.max(0.006, u.size)) : new THREE.Vector4(0, 1, 0, 1))) };
    uniforms.uSunColours = { value: suns.map((u) => new THREE.Color(u?.color ?? '#000000')) };
    uniforms.uSunCount = { value: Math.min(3, look.suns.length) };
  }
  const fragmentShader = look ? SKY_FRAG.replace('varying vec3 vDir;', `varying vec3 vDir;${LOOK_PARS}`).replace('gl_FragColor = vec4(mix(uLow, uHigh, t), 1.0);', LOOK_MAIN) : SKY_FRAG;
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    ...(look ? { defines } : {}),
    vertexShader: SKY_VERT,
    fragmentShader,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(SKY_R, 32, 16), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
