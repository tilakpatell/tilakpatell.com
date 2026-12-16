// Snow in the air on a snow world the flight draws itself (Hoth): flakes
// falling with depth, and spindrift, the snow the wind lifts off the ground,
// blowing low along it. Rules in ./snowAirRules.js.
//
// Each part is points in a box that rides with the camera, every point
// wrapping round inside it, moved by one integrated wind so a gust never
// moves anything retroactively. Falling snow is three boxes, near (30 m),
// mid (120 m) and far (360 m), each farther box's flakes drawn bigger, so
// the fall has depth from the cockpit and on foot. Spindrift is grains and
// veils (wide, faint puffs that make the sheets read from the chase seat),
// standing on the ground under the camera, streamed along the wind (each an ellipse
// whose long axis is the wind's way across the screen), dense at the surface and thinning
// with height on its scale height, carried at most of the wind's speed.
//
// Lit, not flat white: each flake takes the sun's light by how much it
// throws forward toward the eye (a Henyey-Greenstein lobe, g 0.45: snow in
// the air glows looking toward the sun) and the sky's light (the fog's
// colour, the horizon sky the flight already sets), in linear light through
// the renderer's own tone mapping. No flake is drawn smaller than 1.5 px:
// a smaller one is drawn at 1.5 px with its light spread, so nothing
// shimmers at any size. How hard it snows is how many flakes show, not how
// faint they are.
//
// How hard it snows and blows is the forecast's (./snowAirRules.js's weatherNow), asked every 20 s of
// the wall clock and eased over seconds, so a front comes over and a storm closes in as everyone sees it;
// update() hands back the forecast's cover and visibility for the sky (./snowSky.js).
//
//   createSnowAir(scene, spec, { tier, now }) → { update(t, camera, groundAt, viewportH) → { cover, visibility }, stats(), dispose() } | null
//     (groundAt(x, z): the ground's height under a point in the camera's frame)

import * as THREE from 'three';
import { LEVELS, airOf, driftHeight, driftOf, sizeScale, weatherNow, windNow } from './snowAirRules';

const VERT = /* glsl */ `
attribute vec4 aSeed;
uniform vec3 uBox, uOffset, uCam, uSunDir, uSunCol, uSkyCol;
uniform float uSize, uScale, uShare, uLow, uH0, uGround, uTime, uWobble, uFrom, uStretch;
uniform vec3 uAlong;
varying vec3 vLight;
varying float vAlpha;
varying vec2 vDir;
void main() {
  vec3 p = aSeed.xyz * uBox + uOffset * (0.8 + 0.4 * aSeed.w);
  p.x += sin(uTime * 1.3 + aSeed.z * 50.0) * uWobble;
  p.z += cos(uTime * 1.1 + aSeed.x * 50.0) * uWobble;
  p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
  // (spindrift: its height over the ground on the exponential, dense at the surface)
  if (uLow > 0.5) p.y = uGround - uH0 * log(1.0 - aSeed.y * 0.97);
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  // (the wind's way across the screen, for a streamed puff: its long axis)
  vec4 ahead = projectionMatrix * (mv + viewMatrix * vec4(uAlong, 0.0));
  vec2 sd = ahead.xy / ahead.w - gl_Position.xy / gl_Position.w;
  vDir = length(sd) > 1e-5 ? normalize(vec2(sd.x, -sd.y)) : vec2(1.0, 0.0);
  float px = uSize * uScale / max(0.05, -mv.z);
  float drawn = max(px, 1.5);
  gl_PointSize = drawn;
  // (how hard it snows: how many show)
  float shown = step(aSeed.w, uShare);
  vec3 e = abs(p - uCam) / (uBox * 0.5);
  float edge = uLow > 0.5 ? max(e.x, e.z) : max(max(e.x, e.y), e.z);
  vAlpha = shown * (1.0 - smoothstep(0.7, 1.0, edge)) * (px * px) / (drawn * drawn);
  // (a farther box's bigger flakes only past where the nearer box's end: no blob at the lens)
  vAlpha *= smoothstep(0.15, 0.6, -mv.z) * smoothstep(uFrom * 0.6, uFrom + 1e-3, length(p - cameraPosition));
  // the light: the sun's, thrown forward toward the eye, and the sky's
  vec3 ray = normalize(p - cameraPosition);
  float c = dot(ray, uSunDir);
  float g = 0.45;
  float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5);
  vLight = uSunCol * (0.25 + 0.75 * hg) * 0.55 + uSkyCol;
}`;

const FRAG = /* glsl */ `
uniform float uAlpha, uStretch;
varying vec3 vLight;
varying float vAlpha;
varying vec2 vDir;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  // (streamed along the wind: as long as the sprite, 1/uStretch as wide)
  vec2 r = vec2(dot(q, vDir), dot(q, vec2(-vDir.y, vDir.x)) * uStretch);
  float d = dot(r, r) * 4.0;
  if (d > 1.0) discard;
  gl_FragColor = vec4(vLight, (1.0 - d) * (1.0 - d) * uAlpha * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// each part: its box (m), the flake's drawn size (m), how opaque, its wobble (m), where it starts (m from the
// eye: inside the nearer box's half-width) and whether it lies on the ground
const PARTS = {
  near: { box: [30, 22, 30], size: 0.022, alpha: 1, wobble: 0.25 },
  mid: { box: [120, 70, 120], size: 0.06, alpha: 0.9, wobble: 0.5, from: 13 },
  far: { box: [360, 160, 360], size: 0.2, alpha: 0.7, wobble: 1, from: 52 },
  grains: { box: [70, 1, 70], size: 0.05, alpha: 0.9, wobble: 0.15, low: true, stretch: 3 },
  veils: { box: [110, 1, 110], size: 2.4, alpha: 0.13, wobble: 0.6, low: true, stretch: 5 },
};

function part(name, level, seed) {
  const k = PARTS[name];
  const n = (LEVELS[level] ?? LEVELS.high)[name];
  const seeds = new Float32Array(n * 4);
  let s = seed >>> 0;
  for (let i = 0; i < n * 4; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    seeds[i] = s / 4294967296;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  const uniforms = {
    uBox: { value: new THREE.Vector3(...k.box) },
    uOffset: { value: new THREE.Vector3() },
    uCam: { value: new THREE.Vector3() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color(0, 0, 0) },
    uSkyCol: { value: new THREE.Color(0.5, 0.55, 0.6) },
    uSize: { value: k.size * sizeScale(level, name) },
    uScale: { value: 600 },
    uShare: { value: 0 },
    uLow: { value: k.low ? 1 : 0 },
    uH0: { value: 0.4 },
    uGround: { value: 0 },
    uTime: { value: 0 },
    uWobble: { value: k.wobble },
    uFrom: { value: k.from ?? 0 },
    uStretch: { value: k.stretch ?? 1 },
    uAlong: { value: new THREE.Vector3(1, 0, 0) },
    uAlpha: { value: k.alpha },
  };
  const material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false });
  const points = new THREE.Points(geo, material);
  points.name = `snow-air-${name}`;
  points.frustumCulled = false;
  points.renderOrder = 5;
  return { name, points, uniforms, low: Boolean(k.low), n };
}

export function createSnowAir(scene, spec, { tier = 'high', now: wall = () => Date.now() } = {}) {
  const air = airOf(spec);
  if (!air) return null;
  const group = new THREE.Group();
  group.name = 'snow-air';
  const parts = Object.keys(PARTS).map((name, i) => part(name, tier, 2741 + i * 977));
  for (const p of parts) group.add(p.points);
  scene.add(group);
  const along = new THREE.Vector3(Math.cos(air.heading), 0, Math.sin(air.heading));
  let sun = null;
  let last = null;
  // the wind's run (m) since the start, for the flakes and the spindrift, and the fall's
  const run = { air: 0, low: 0, down: 0 };
  let now = { wind: air.wind, drift: 0 };
  // the forecast's, asked now and then, and what is drawn eased toward it
  let want = weatherNow(spec.id, wall()) ?? { fall: air.fall, wind: air.wind, visibility: Infinity, cover: 0, words: [] };
  const cur = { fall: want.fall, wind: want.wind };
  let asked = 0;
  const sunDir = new THREE.Vector3();
  const findSun = () => {
    let best = null;
    scene.traverse((o) => {
      if (o.isDirectionalLight && (!best || o.intensity > best.intensity)) best = o;
    });
    return best;
  };
  return {
    group,
    update(t, camera, groundAt, viewportH = 800) {
      const dt = last == null ? 0 : Math.max(0, Math.min(0.25, t - last));
      last = t;
      asked += dt;
      if (asked >= 20) {
        asked = 0;
        want = weatherNow(spec.id, wall()) ?? want;
      }
      const k = -Math.expm1(-dt / 6);
      cur.fall += (want.fall - cur.fall) * k;
      cur.wind += (want.wind - cur.wind) * k;
      const wind = windNow({ wind: cur.wind }, t);
      const drift = driftOf(wind);
      now = { wind, drift };
      // (flakes go with the wind; spindrift at about two thirds of it, the wind a metre up)
      run.air += wind * dt;
      run.low += 0.65 * wind * dt;
      run.down += 1.0 * dt;
      if (!sun || !sun.parent) sun = findSun();
      if (sun) {
        sunDir.copy(sun.position);
        if (sun.target) sunDir.sub(sun.target.position);
        sunDir.normalize();
      }
      const scale = viewportH / (2 * Math.tan(THREE.MathUtils.degToRad((camera.fov ?? 60) / 2)));
      const ground = groundAt ? groundAt(camera.position.x, camera.position.z) : 0;
      const sky = scene.fog?.color;
      for (const p of parts) {
        const u = p.uniforms;
        u.uTime.value = t;
        u.uAlong.value.copy(along);
        u.uScale.value = scale;
        u.uCam.value.copy(camera.position);
        if (sun) {
          u.uSunDir.value.copy(sunDir);
          u.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity);
        }
        if (sky) u.uSkyCol.value.copy(sky);
        if (p.low) {
          u.uOffset.value.copy(along).multiplyScalar(run.low);
          u.uGround.value = Number.isFinite(ground) ? ground : camera.position.y - 2;
          u.uH0.value = driftHeight(wind) * (p.name === 'veils' ? 1.8 : 1);
          u.uShare.value = drift;
        } else {
          u.uOffset.value.copy(along).multiplyScalar(run.air);
          u.uOffset.value.y = -run.down;
          u.uShare.value = cur.fall;
        }
        p.points.visible = u.uShare.value > 0.004;
      }
      return { cover: want.cover, visibility: want.visibility };
    },
    stats() {
      return { ...now, fall: cur.fall, cover: want.cover, visibility: want.visibility, words: want.words, parts: Object.fromEntries(parts.map((p) => [p.name, p.n])) };
    },
    dispose() {
      group.removeFromParent();
      for (const p of parts) {
        p.points.geometry.dispose();
        p.points.material.dispose();
      }
    },
  };
}
