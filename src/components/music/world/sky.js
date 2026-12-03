// The courtyard's sky, and the hour it keeps (./samay.js says which: the
// raga's). One dome draws the whole of it: the sky from horizon to zenith,
// the sun or the moon, the stars and a layer of cloud; the planet's brass
// rings arch over it; and the scene's two lights, its fog and what the
// lacquer, the brass and the pool reflect all follow. A change of raga
// turns the sky to its hour over a few seconds.
//
//   createSky({ scene, renderer, sun, hemi, house, bloom }) →
//     { state, set(time, { now }), update(dt, clock, camera), rings, dispose() }
//
// `state` is the sky as it is this frame: the scene reads `lamps`, `wet` and
// the weather's levels (`rain`, `petals`, `fireflies`, `birds`) from it.
// update() answers true on the frame a change has settled, when the floor's
// baked light wants baking again for the new sun.

import * as THREE from 'three';
import { SKIES, WEATHER, direction, ease, keyOf } from './samay';

// the planet (its radius) and its rings, as seen from the courtyard on top of it
const RING = { planet: 3000, inner: 3700, outer: 5600, lean: 0.36 };
const TURN = 3.4; // seconds for the sky to turn to another hour

const COLOURS = ['zenith', 'mid', 'horizon', 'glow', 'light', 'hemiSky', 'hemiGround', 'fog', 'cloudLit', 'cloudDark'];
const NUMBERS = ['halo', 'disc', 'moon', 'lightK', 'hemiK', 'fogNear', 'fogFar', 'stars', 'rings', 'lamps', 'cloud', 'bloomK', 'bloomAt', 'env', 'wet', 'exposure', ...WEATHER];
const DIRS = ['body', 'key'];

// A sky from ./samay.js as the numbers the drawing reads.
function reading(s) {
  const out = {
    zenith: new THREE.Color(s.zenith),
    mid: new THREE.Color(s.mid),
    horizon: new THREE.Color(s.horizon),
    glow: new THREE.Color(s.glow[0]),
    halo: s.glow[1],
    disc: s.glow[2],
    moon: s.body.kind === 'moon' ? 1 : 0,
    light: new THREE.Color(s.light[0]),
    lightK: s.light[1],
    hemiSky: new THREE.Color(s.hemi[0]),
    hemiGround: new THREE.Color(s.hemi[1]),
    hemiK: s.hemi[2],
    fog: new THREE.Color(s.fog[0]),
    fogNear: s.fog[1],
    fogFar: s.fog[2],
    stars: s.stars,
    rings: s.rings,
    lamps: s.lamps,
    cloud: s.cloud[0],
    cloudLit: new THREE.Color(s.cloud[1]),
    cloudDark: new THREE.Color(s.cloud[2]),
    bloomK: s.bloom[0],
    bloomAt: s.bloom[1],
    env: s.env,
    wet: s.wet,
    exposure: s.exposure,
    body: new THREE.Vector3(...direction(s.body)),
    key: new THREE.Vector3(...keyOf(s)),
  };
  for (const w of WEATHER) out[w] = s.weather.includes(w) ? 1 : 0;
  return out;
}

function copyInto(to, from) {
  for (const k of COLOURS) to[k].copy(from[k]);
  for (const k of DIRS) to[k].copy(from[k]);
  for (const k of NUMBERS) to[k] = from[k];
}

function mixInto(to, a, b, t) {
  for (const k of COLOURS) to[k].copy(a[k]).lerp(b[k], t);
  for (const k of DIRS) to[k].copy(a[k]).lerp(b[k], t).normalize();
  for (const k of NUMBERS) to[k] = a[k] + (b[k] - a[k]) * t;
}

// A cloud's worth of noise that repeats at its edges: three octaves of
// smoothed random values on wrapping grids.
function cloudNoise(size = 256) {
  let a = 2463534242;
  const rnd = () => {
    a ^= a << 13;
    a ^= a >>> 17;
    a ^= a << 5;
    return (a >>> 0) / 4294967296;
  };
  const octave = (cells) => {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    const at = (i, j) => g[((j + cells) % cells) * cells + ((i + cells) % cells)];
    return (x, y) => {
      const i = Math.floor(x);
      const j = Math.floor(y);
      const u = x - i;
      const v = y - j;
      const su = u * u * (3 - 2 * u);
      const sv = v * v * (3 - 2 * v);
      const p = at(i, j) + (at(i + 1, j) - at(i, j)) * su;
      const q = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * su;
      return p + (q - p) * sv;
    };
  };
  const layers = [[4, 0.5], [9, 0.28], [19, 0.14], [41, 0.08]].map(([cells, w]) => [octave(cells), cells, w]);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let n = 0;
      for (const [f, cells, w] of layers) n += f((x / size) * cells, (y / size) * cells) * w;
      const o = (y * size + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = Math.round(Math.min(1, Math.max(0, n)) * 255);
      data[o + 3] = 255;
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function createSky({ scene, renderer, sun, hemi, house, bloom = null }) {
  const cur = reading(SKIES.sunset);
  const from = reading(SKIES.sunset);
  let to = reading(SKIES.sunset);
  let time = 'sunset';
  let k = 1; // how far the change has got
  let settled = false; // a change has finished and nobody has been told yet

  const noise = cloudNoise();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: cur.zenith },
      uMid: { value: cur.mid },
      uHorizon: { value: cur.horizon },
      uSun: { value: cur.glow },
      uSunDir: { value: cur.body },
      uCloudLit: { value: cur.cloudLit },
      uCloudDark: { value: cur.cloudDark },
      uHalo: { value: 1 },
      uDisc: { value: 4 },
      uMoon: { value: 0 },
      uCloud: { value: 0 },
      uStars: { value: 0 },
      uTime: { value: 0 },
      uNoise: { value: noise },
    },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `
      uniform vec3 uZenith, uMid, uHorizon, uSun, uSunDir, uCloudLit, uCloudDark;
      uniform float uHalo, uDisc, uMoon, uCloud, uStars, uTime;
      uniform sampler2D uNoise;
      varying vec3 vDir;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      // the stars: one to a cell or none, on a map of the dome that keeps the cells about even
      float stars(vec3 d) {
        vec2 g = d.xz / (abs(d.x) + abs(d.y) + abs(d.z)) * 80.0;
        vec2 id = floor(g);
        float r = hash(id);
        vec2 at = fract(g) - 0.5 - (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.7;
        float big = hash(id + 1.3);
        float m = smoothstep(0.06 + 0.07 * big, 0.0, length(at)) * step(0.66, r);
        return m * (0.35 + 0.65 * big) * (0.78 + 0.22 * sin(uTime * (1.2 + r * 3.0) + r * 40.0));
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
        c = mix(c, uZenith, smoothstep(0.18, 0.75, h));
        // below the horizon, the far dunes in the haze
        c = mix(c, uHorizon * 0.55, smoothstep(0.0, -0.12, h));
        if (uStars > 0.004 && h > 0.0) c += vec3(1.0, 0.95, 0.88) * stars(d) * uStars * smoothstep(0.03, 0.36, h);
        float s = max(dot(d, uSunDir), 0.0);
        float up = smoothstep(-0.05, 0.05, h);
        // the sun: a wide halo, a glare and a disc; the moon: a faint halo and a crisp face
        vec3 sunC = uSun * ((pow(s, 6.0) * 0.45 + pow(s, 60.0) * 0.6) * uHalo + pow(s, 900.0) * uDisc);
        float face = smoothstep(0.99915, 0.99932, s);
        float seas = texture2D(uNoise, d.xy * 3.0 + 0.37).r;
        vec3 moonC = uSun * ((pow(s, 24.0) * 0.5 + pow(s, 300.0) * 0.9) * uHalo + face * uDisc * (0.62 + 0.5 * seas));
        vec3 body = mix(sunC, moonC, uMoon) * up;
        // a layer of cloud overhead, drifting, lit from where the sun is
        float cover = 0.0;
        if (uCloud > 0.004 && h > -0.02) {
          vec2 p = d.xz / (max(h, 0.0) + 0.2) * 0.085 + vec2(uTime * 0.0021, uTime * 0.0009);
          float n = texture2D(uNoise, p).r * 0.62 + texture2D(uNoise, p * 2.7 + 0.31).r * 0.38;
          float edge = mix(0.74, 0.2, uCloud);
          cover = smoothstep(edge, edge + 0.2, n) * smoothstep(-0.02, 0.1 - 0.08 * uCloud, h);
          float lit = clamp(0.5 + (n - texture2D(uNoise, p + uSunDir.xz * 0.02).r) * 3.0, 0.0, 1.0);
          vec3 cl = mix(uCloudDark, uCloudLit, lit) + uSun * pow(s, 9.0) * 0.3 * uHalo;
          // (thin at their edges, and far off they go the colour of the haze)
          c = mix(c, mix(uHorizon, cl, smoothstep(0.0, 0.3, h) * 0.75 + 0.25), cover * 0.94);
        }
        c += body * (1.0 - cover * 0.9);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(8000, 48, 24), skyMat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  // the planet's rings: bands of brass and saffron, round the planet, arching over the sky
  const ringMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uInner: { value: RING.inner }, uOuter: { value: RING.outer }, uLevel: { value: 1 } },
    vertexShader: 'varying vec2 vP; varying float vY; void main() { vP = position.xy; vY = (modelMatrix * vec4(position, 1.0)).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uInner, uOuter, uLevel;
      varying vec2 vP;
      varying float vY;
      float band(float x, float a, float b, float soft) { return smoothstep(a - soft, a, x) * (1.0 - smoothstep(b, b + soft, x)); }
      void main() {
        float t = (length(vP) - uInner) / (uOuter - uInner);
        // bands and gaps, like the rings in the universe map
        float a = band(t, 0.02, 0.2, 0.02) * 0.55 + band(t, 0.24, 0.31, 0.01) * 0.85 + band(t, 0.36, 0.62, 0.02) * 0.6 + band(t, 0.66, 0.7, 0.008) * 0.9 + band(t, 0.75, 0.97, 0.03) * 0.35;
        float grain = 0.82 + 0.18 * sin(t * 420.0) * sin(t * 97.0 + 1.3);
        vec3 brass = mix(vec3(1.0, 0.5, 0.16), vec3(1.0, 0.76, 0.4), smoothstep(0.3, 0.8, t));
        // where the ring would dip behind the planet, below the horizon, it's gone
        float above = smoothstep(-20.0, 260.0, vY);
        gl_FragColor = vec4(brass * a * grain * 0.3 * uLevel * above, 1.0);
      }`,
  });
  const rings = new THREE.Mesh(new THREE.RingGeometry(RING.inner, RING.outer, 480, 1), ringMat);
  // round the planet's middle, its centre far below the courtyard: the ring's plane holds the
  // east-west line and leans north from the upright, so it arches over the northern sky
  rings.position.set(0, -RING.planet, 0);
  rings.rotation.set(-RING.lean, 0.18, 0, 'YXZ');
  rings.frustumCulled = false;
  rings.renderOrder = -9;
  scene.add(rings);

  // what the lacquer, the brass and the pool reflect: this sky, as it is now
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), skyMat));
  let envTarget = null;
  const reflect = () => {
    const next = pmrem.fromScene(envScene, 0, 1, 100);
    scene.environment = next.texture;
    envTarget?.dispose();
    envTarget = next;
  };

  const fog = scene.fog;
  const exposure = renderer.toneMappingExposure;
  // the stage's bloom as the look set it (./look.js): each hour's is told against it
  const glow = bloom ? { strength: bloom.strength, at: bloom.threshold } : null;
  const apply = () => {
    const u = skyMat.uniforms;
    u.uHalo.value = cur.halo;
    u.uDisc.value = cur.disc;
    u.uMoon.value = cur.moon;
    u.uCloud.value = cur.cloud;
    u.uStars.value = cur.stars;
    ringMat.uniforms.uLevel.value = cur.rings;
    rings.visible = cur.rings > 0.004;
    sun.color.copy(cur.light);
    sun.intensity = cur.lightK;
    sun.position.copy(cur.key).multiplyScalar(60).add(sun.target.position);
    hemi.color.copy(cur.hemiSky);
    hemi.groundColor.copy(cur.hemiGround);
    hemi.intensity = cur.hemiK;
    fog.color.copy(cur.fog);
    fog.near = cur.fogNear;
    fog.far = cur.fogFar;
    scene.environmentIntensity = cur.env;
    renderer.toneMappingExposure = exposure * cur.exposure;
    if (glow) {
      bloom.strength = glow.strength * cur.bloomK;
      bloom.threshold = glow.at + cur.bloomAt;
    }
    // the house look's fog is the sky's own colours along the view
    house.sky({ low: cur.horizon, high: cur.mid, below: 1, sunDir: cur.body });
    house.follow();
  };

  return {
    state: cur,
    rings,
    get time() {
      return time;
    },
    // turn to a time's sky (./samay.js's SKIES); `now` for at once
    set(next, { now = false } = {}) {
      if (!SKIES[next] || (next === time && k >= 1 && !now)) return;
      time = next;
      to = reading(SKIES[next]);
      if (now) {
        copyInto(cur, to);
        k = 1;
        apply();
        reflect();
        settled = true;
        return;
      }
      copyInto(from, cur);
      k = 0;
    },
    update(dt, clock, camera) {
      dome.position.copy(camera.position);
      skyMat.uniforms.uTime.value = clock;
      if (k < 1) {
        k = Math.min(1, k + dt / TURN);
        mixInto(cur, from, to, ease(k));
        apply();
        if (k >= 1) {
          reflect();
          settled = true;
        }
      }
      if (!settled) return false;
      settled = false;
      return true;
    },
    dispose() {
      envTarget?.dispose();
      pmrem.dispose();
      noise.dispose();
      envScene.children[0].geometry.dispose();
    },
  };
}
