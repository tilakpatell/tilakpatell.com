// The far galaxies, drawn: ./galaxies.js's rows as one instanced draw on the
// sky. Mid and higher integrate Astra’s stellar emission and dust extinction
// through each galaxy’s volume (./galaxyVolume.js). On low each galaxy is
// a disc in its own plane, a small model of the real one
// set where it lies (so it is seen as it is turned to you: face on a wheel
// of arms, edge on a line), and a round light for its heart that faces the
// ship (so an edge-on one is still there). Its arms wind as its own numbers
// say, its two colours are its own, and the nearer it is the more of it
// there is to see. It is drawn at ./galaxies.js's `drawn` size, bigger than
// it is when far off, and its light spread out over its disc, so it reads as
// a galaxy and not as a star; the farther, the fainter (`light`). No picture
// is stored: the look is worked out a pixel. Its arms are clumped and fray
// into spurs, strung with blue clusters and red knots where stars are being
// made, and their dust is broken up; the finest of it shows only where a
// pixel is a small part of the galaxy, so a small one never shimmers. Seen
// edge on, its dust is a dark lane across its heart. Behind the band's own
// plane it is dimmed, as the deep field's are (./deep.js's avoidance).
//
// They follow the ship: the rows are made again every STEP it flies (a
// galaxy is far, and a short flight moves none of them a pixel), and at
// once after a leap.
//
// createGalaxyField({ small, level }) → { mesh, count, ahead() → Promise, setPlace([x, y, z]), setTime(t, live = true) (live false: nothing beats),
//   setBand({ axis, band, near }) (the band's plane, how much band and how wide: what dims a galaxy behind it),
//   rows() → ./galaxies.js's, as last made, targets() → its galaxyTargets of them, nameOf(id) → the galaxy a
//   target's id is the way into, focus(id | null) (the one aimed at or gone to: it beats), dispose() }
//
// Behind `?galaxies=baked` (mode 'baked', ./bakedGalaxies.js; off by default) every level draws the baked family
// instead: the same box and vertex shader as the volume, ./bakedGalaxyShader.js marching the member's simulated
// disc, fewer steps on the lower levels but the same picture, and no resolved stars (theirs follow main's arms).

import * as THREE from 'three';
import { DEEP_GLSL, bandWidth } from './deep';
import { SEEN_GLSL, seenUniforms } from './seen';
import { skyMaterial } from './shaders';
import { galaxyMost, galaxySky, galaxyTargets } from './galaxies';
import { GALAXY_VOLUME_FRAG, GALAXY_VOLUME_VERT, createGalaxyTurbulence } from './galaxyVolume';
import { createGalaxyStars } from './galaxyStars';
import { bakedGalaxyMode, bakedSteps } from './bakedGalaxies';
import { BAKED_GALAXY_FRAG } from './bakedGalaxyShader';
import { createBakedGalaxyMaps } from './bakedGalaxyMaps';

const SKY_R = 5200 * 0.985; // (between the band's sphere and the stars')
const STEP = 4000; // how far the ship flies before the rows are made again
const KIND = { spiral: 0, barred: 1, elliptical: 2, ring: 3 };
// a heart's round light, as a share of its disc's radius
const HEART = { spiral: 0.3, barred: 0.26, elliptical: 0.85, ring: 0.2 };
const VOLUME_STEPS = { mid: 32, high: 64, ultra: 98 };

export const GALAXY_VERT = /* glsl */ `
attribute vec3 aCentre; // the way to it, at the sky's radius
attribute vec3 aU;      // its disc's two ways, as long as its radius is there (a heart: x, its radius)
attribute vec3 aV;      // (a heart: its disc's axis, unit, for the dust lane across it edge on)
attribute vec4 aShape;  // kind, arms, wind, its own number
attribute vec3 aOld;
attribute vec3 aYoung;
attribute vec4 aShow;   // how much of it shows, 1 for a heart, its lift edge on, 1 when it is the aim
uniform float uTime;
uniform float uLive;
uniform vec3 uAxis;     // the band's plane, how much band there is and how wide it is (./deep.js's avoidance)
uniform float uBand;
uniform float uWidth;
varying vec2 vUv;
varying vec4 vShape;
varying vec3 vOld;
varying vec3 vYoung;
varying vec3 vShow;
varying vec3 vLane;     // a heart's: its disc's axis on the screen, and how face on it is
${DEEP_GLSL}
void main() {
  vUv = position.xy;
  vShape = aShape;
  vOld = aOld;
  vYoung = aYoung;
  float beat = aShow.w * (0.75 + 0.25 * sin(uTime * 6.0) * uLive);
  float avoid = avoidance(dot(normalize(aCentre), uAxis), uWidth, uBand);
  vShow = vec3(aShow.x * aShow.z * (1.0 + 0.7 * beat) * avoid, aShow.y, aShow.w);
  vec4 mv;
  vLane = vec3(0.0, 1.0, 1.0);
  if (aShow.y > 0.5) {
    mv = modelViewMatrix * vec4(aCentre, 1.0);
    vec3 n = normalize((modelViewMatrix * vec4(aV, 0.0)).xyz);
    vec3 c = normalize(mv.xyz);
    vec2 across = n.xy - c.xy * dot(n, c);
    vLane = vec3(dot(across, across) > 1e-8 ? normalize(across) : vec2(0.0, 1.0), abs(dot(n, c)));
    mv.xy += position.xy * aU.x;
  } else {
    mv = modelViewMatrix * vec4(aCentre + aU * position.x + aV * position.y, 1.0);
  }
  vec4 p = projectionMatrix * mv;
  // (on the far plane, as the stars are; one with nothing to show is not drawn)
  gl_Position = aShow.x > 0.0 ? vec4(p.xy, p.w * 0.99999, p.w) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

export const GALAXY_FRAG = /* glsl */ `
uniform float uGain;
${SEEN_GLSL}
varying vec2 vUv;
varying vec4 vShape;
varying vec3 vOld;
varying vec3 vYoung;
varying vec3 vShow;
varying vec3 vLane;
float hash2(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
vec3 hash32(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm2(vec2 p) {
  return noise2(p) * 0.5 + noise2(p * 2.07 + 7.1) * 0.3 + noise2(p * 4.3 + 3.7) * 0.2;
}
// its clusters: a bright knot in some cells of a grid over its disc, each at its own spot, as bright as its hash
float knots(vec2 q, float cells, float seed) {
  vec2 g = q * cells;
  vec3 h = hash32(floor(g) + seed * 91.0 + cells);
  vec2 o = fract(g) - (0.2 + 0.6 * h.xy);
  // (few cells have one, each as bright as its own hash, so they never read as a grid)
  return exp(-dot(o, o) * 110.0) * smoothstep(0.78, 1.0, h.z) * (0.4 + 1.2 * h.x * h.y);
}
void main() {
  vec2 q = vUv;
  float r = length(q);
  if (r >= 1.0) discard;
  float kind = vShape.x;
  float seed = vShape.w;
  // (how much of it a pixel is: its finest grain only where a pixel is a small part of it, or it would shimmer)
  float px = fwidth(r);
  float fine = 1.0 - smoothstep(0.025, 0.07, px);
  float finest = 1.0 - smoothstep(0.012, 0.035, px);
  vec3 col;
  if (vShow.y > 0.5) {
    // its heart: old light, bright at the middle and soft a long way out
    float cloud = step(1.5, kind) * step(kind, 2.5);
    col = vOld * (exp(-r * r * mix(22.0, 9.0, cloud)) * 0.7 + exp(-r * 4.2) * mix(0.16, 0.3, cloud)) * (1.0 - smoothstep(0.6, 1.0, r));
    // (and a whiter glint at its very middle, where the old stars crowd)
    col += mix(vOld, vec3(1.0), 0.5) * exp(-r * r * 90.0) * 0.35;
    // seen edge on, its disc's dust is a dark lane across it, a little off the middle and ragged
    float h = dot(q, vLane.xy) - 0.035;
    float w = mix(0.08, 0.22, vLane.z);
    float rag = 0.75 + 0.5 * noise2(vec2(dot(q, vec2(-vLane.y, vLane.x)) * 9.0, seed * 17.0));
    float lane = exp(-h * h / (w * w)) * (1.0 - smoothstep(0.12, 0.55, vLane.z)) * (1.0 - cloud) * rag;
    col *= 1.0 - 0.85 * clamp(lane, 0.0, 1.0);
  } else {
    float th = atan(q.y, q.x);
    float lr = log(r + 0.04);
    vec2 s = q + seed * 37.0;
    float n = fbm2(s * 5.0);
    float n2 = fbm2(s * 8.0 + 5.3);
    float n3 = fbm2(s * 17.0 + 11.9);
    float edge = 1.0 - smoothstep(0.55, 1.0, r);
    float disc = exp(-r * 3.0);
    if (kind > 2.5) {
      // a ring: its young stars in one bright round, clumped, a gap inside it
      float rr = (r - 0.58) / 0.1; // (squared by a product: GLSL's pow of a negative is undefined)
      float ring = exp(-rr * rr) * (0.5 + 0.9 * n2) * mix(1.0, 0.5 + n3, fine);
      col = vOld * disc * 0.2 + vYoung * ring * 0.55 + vec3(1.0, 0.45, 0.55) * ring * smoothstep(0.6, 0.8, n) * 0.3;
      col += mix(vYoung, vec3(1.0), 0.5) * (knots(q, 26.0, seed) + knots(q, 41.0, seed + 3.1) * 0.7) * exp(-rr * rr * 0.5) * finest * 1.1;
    } else if (kind > 1.5) {
      // a cloud of old stars: no arms, no dust; redder in, bluer at its thin edge
      col = mix(vOld, vOld * vec3(0.92, 0.96, 1.08), smoothstep(0.2, 0.9, r)) * (exp(-r * 3.4) * 0.3 + exp(-r * r * 14.0) * 0.08);
    } else {
      float bar = 0.0;
      float turn = seed * 6.2832;
      float arms = vShape.y;
      float inner = smoothstep(0.1, 0.3, r);
      if (kind > 0.5) {
        // a bar through its heart, its two arms from the bar's ends
        vec2 b = vec2(q.x * cos(turn) + q.y * sin(turn), q.y * cos(turn) - q.x * sin(turn));
        bar = exp(-(b.x * b.x * 16.0 + b.y * b.y * 190.0));
        inner = smoothstep(0.2, 0.34, r);
      }
      float phase = arms * (th - turn - vShape.z * lr) + (n - 0.5) * 2.2;
      float arm = pow(0.5 + 0.5 * cos(phase), 3.0);
      // (each arm in clumps, and fraying into spurs: a finer pattern wound across it, as real arms feather)
      float clump = mix(1.0, 0.45 + 1.1 * n3, fine);
      float spur = pow(0.5 + 0.5 * cos(phase * 2.0 + 1.3 + (n3 - 0.5) * 3.2), 5.0) * smoothstep(0.1, 0.6, arm) * fine;
      // (its dust rides the inside of each arm, broken up)
      float lane = pow(0.5 + 0.5 * cos(phase + 0.95), 4.0) * mix(1.0, 0.55 + 0.9 * n3, fine);
      col = vOld * (disc * 0.3 * (1.0 - 0.45 * inner) + bar * 0.5);
      vec3 young = mix(vYoung, vec3(1.0), 0.3);
      // (an arm comes and goes along its length, and close to is grainy with its own stars)
      float run = 0.35 + 0.9 * smoothstep(0.3, 0.72, n2);
      float grain = mix(1.0, 0.55 + 0.9 * noise2(q * 70.0 + seed * 13.0), finest);
      col += young * (arm * clump * run + spur * 0.4) * grain * inner * exp(-r * 2.0) * 1.05;
      // (and the disc between its arms is not empty: a faint light of the young and the old together)
      col += mix(young, vOld, 0.5) * inner * exp(-r * 2.4) * 0.07;
      // (its young clusters strung along the crests of its arms, blue-white, two sizes of them)
      float k = knots(q, 21.0, seed) + knots(q, 37.0, seed + 3.1) * 0.7;
      col += mix(vYoung, vec3(1.0), 0.5) * k * arm * arm * inner * exp(-r * 1.2) * finest * 1.3;
      // (and its red knots, where stars are being made)
      col += vec3(1.0, 0.42, 0.52) * pow(arm, 3.0) * inner * smoothstep(0.62, 0.82, mix(n2, n2 * 0.6 + n3 * 0.4, fine)) * exp(-r * 1.8) * 0.4;
      col *= 1.0 - 0.66 * clamp(lane, 0.0, 1.0) * inner * exp(-r * 1.4);
    }
    col *= edge;
  }
  gl_FragColor = vec4(col * vShow.x * uGain * seenDiffuse(), 1.0);
  #include <colorspace_fragment>
}`;

export function createGalaxyField({ small = false, level = null, mode = bakedGalaxyMode() } = {}) {
  const most = galaxyMost({ small, level });
  const baked = mode === 'baked' ? createBakedGalaxyMaps({ small, level }) : null;
  const steps = baked ? bakedSteps({ small, level }) : small ? 0 : VOLUME_STEPS[level];
  const turbulence = steps && !baked ? createGalaxyTurbulence() : null;
  const copies = steps ? 1 : 2; // a volume, or a disc with its separate heart
  const count = most * copies;
  const geometry = new THREE.InstancedBufferGeometry();
  const shapeGeometry = steps ? new THREE.BoxGeometry(2.24, 2.24, 2.24) : new THREE.PlaneGeometry(2, 2);
  geometry.index = shapeGeometry.index;
  geometry.setAttribute('position', shapeGeometry.getAttribute('position'));
  geometry.instanceCount = count;
  const make = (name, size) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  };
  const attrs = { centre: make('aCentre', 3), u: make('aU', 3), v: make('aV', 3), shape: make('aShape', 4), old: make('aOld', 3), young: make('aYoung', 3), show: make('aShow', 4) };
  const material = skyMaterial({
    name: 'sky.galaxies',
    vertexShader: steps ? GALAXY_VOLUME_VERT : GALAXY_VERT,
    fragmentShader: baked ? BAKED_GALAXY_FRAG : steps ? GALAXY_VOLUME_FRAG : GALAXY_FRAG,
    defines: baked ? { BAKED_STEPS: steps } : steps ? { GALAXY_STEPS: steps } : {},
    uniforms: { ...seenUniforms(), uTime: { value: 0 }, uLive: { value: 1 }, uGain: { value: 0.8 }, uAxis: { value: new THREE.Vector3(0, 1, 0) }, uBand: { value: 0 }, uWidth: { value: bandWidth(0) }, ...(turbulence && { turbulence: turbulence.uniform }), ...baked?.uniforms },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: true,
    side: steps ? THREE.BackSide : THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -19.5;
  const stars = steps && !baked ? createGalaxyStars(level, material.uniforms) : null;
  if (stars) mesh.add(stars.points);
  let gone = false;
  let madeAt = null;
  let list = [];
  let aims = null;
  let focused = null;

  const write = () => {
    const { centre, u, v, shape, old, young, show } = attrs;
    show.array.fill(0);
    const hit = focused ? (aims ??= galaxyTargets(list)).find((t) => t.id === focused)?.galaxy : null;
    const nearest = list[0];
    stars?.update(nearest, nearest?.id === hit, SKY_R, KIND[nearest?.kind]);
    list.forEach((g, n) => {
      const size = Math.tan(g.drawn ?? g.span) * SKY_R;
      // (its axis, across its disc's two ways: a heart's dust lane edge on)
      const axis = [g.u[1] * g.v[2] - g.u[2] * g.v[1], g.u[2] * g.v[0] - g.u[0] * g.v[2], g.u[0] * g.v[1] - g.u[1] * g.v[0]];
      for (let heart = 0; heart < copies; heart++) {
        const i = n * copies + heart;
        for (let j = 0; j < 3; j++) {
          centre.array[i * 3 + j] = g.dir[j] * SKY_R;
          u.array[i * 3 + j] = heart ? (j ? 0 : size * HEART[g.kind]) : g.u[j] * size;
          v.array[i * 3 + j] = heart ? axis[j] : g.v[j] * size;
          old.array[i * 3 + j] = g.old[j];
          young.array[i * 3 + j] = g.young[j];
        }
        shape.array.set([KIND[g.kind] ?? 0, g.arms, g.wind, g.seed], i * 4);
        // (a disc seen edge on is as much light in less sky: lifted, to a point)
        show.array.set([g.fade * (g.light ?? 1), heart, heart ? 1 : 1 / Math.max(g.face, 0.45), g.id === hit ? 1 : 0], i * 4);
      }
    });
    for (const a of Object.values(attrs)) a.needsUpdate = true;
  };

  return {
    mesh,
    count,
    mode: baked ? 'baked' : 'off',
    ahead: () => Promise.all([turbulence?.load(), baked?.load()]).then(() => {}),
    setPlace(point) {
      if (gone || ![0, 1, 2].every((i) => Number.isFinite(point?.[i]))) return;
      if (madeAt && Math.hypot(point[0] - madeAt[0], point[1] - madeAt[1], point[2] - madeAt[2]) < STEP) return;
      madeAt = [point[0], point[1], point[2]];
      list = galaxySky(madeAt, { most });
      aims = null;
      write();
    },
    setTime(t, live = true) {
      material.uniforms.uTime.value = t;
      material.uniforms.uLive.value = live ? 1 : 0;
    },
    setBand({ axis = null, band = 1, near = 0 } = {}) {
      if (gone) return;
      if (axis) material.uniforms.uAxis.value.set(axis[0], axis[1], axis[2]).normalize();
      material.uniforms.uBand.value = band;
      material.uniforms.uWidth.value = bandWidth(near);
    },
    rows: () => list,
    targets: () => (gone ? [] : (aims ??= galaxyTargets(list))),
    nameOf: (id) => (gone ? null : ((aims ??= galaxyTargets(list)).find((t) => t.id === id)?.name ?? null)),
    focus(id) {
      if (gone || id === focused) return;
      focused = id ?? null;
      write();
    },
    dispose() {
      if (gone) return;
      gone = true;
      geometry.dispose();
      shapeGeometry.dispose();
      material.dispose();
      stars?.dispose();
      turbulence?.dispose();
      baked?.dispose();
    },
  };
}
