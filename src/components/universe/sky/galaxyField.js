// The far galaxies, drawn: ./galaxies.js's rows as one set of quads on the
// sky. Each galaxy is a disc in its own plane, a small model of the real one
// set where it lies (so it is seen as it is turned to you: face on a wheel
// of arms, edge on a line), and a round light for its heart that faces the
// ship (so an edge-on one is still there). Its arms wind as its own numbers
// say, its two colours are its own, and the nearer it is the more of it
// there is to see. It is drawn at ./galaxies.js's `drawn` size, bigger than
// it is when far off, and its light spread out over its disc, so it reads as
// a galaxy and not as a star; the farther, the fainter (`light`). No picture
// is stored: the look is worked out a pixel.
//
// They follow the ship: the rows are made again every STEP it flies (a
// galaxy is far, and a short flight moves none of them a pixel), and at
// once after a leap.
//
// createGalaxyField({ small, level }) → { mesh, count, setPlace([x, y, z]), setTime(t, live = true) (live false: nothing beats),
//   rows() → ./galaxies.js's, as last made, targets() → its galaxyTargets of them, nameOf(id) → the galaxy a
//   target's id is the way into, focus(id | null) (the one aimed at or gone to: it beats), dispose() }

import * as THREE from 'three';
import { skyMaterial } from './shaders';
import { galaxyMost, galaxySky, galaxyTargets } from './galaxies';

const SKY_R = 5200 * 0.985; // (between the band's sphere and the stars')
const STEP = 4000; // how far the ship flies before the rows are made again
const KIND = { spiral: 0, barred: 1, elliptical: 2, ring: 3 };
// a heart's round light, as a share of its disc's radius
const HEART = { spiral: 0.3, barred: 0.26, elliptical: 0.85, ring: 0.2 };

export const GALAXY_VERT = /* glsl */ `
attribute vec3 aCentre; // the way to it, at the sky's radius
attribute vec3 aU;      // its disc's two ways, as long as its radius is there (a heart: x, its radius)
attribute vec3 aV;
attribute vec4 aShape;  // kind, arms, wind, its own number
attribute vec3 aOld;
attribute vec3 aYoung;
attribute vec4 aShow;   // how much of it shows, 1 for a heart, its lift edge on, 1 when it is the aim
uniform float uTime;
uniform float uLive;
varying vec2 vUv;
varying vec4 vShape;
varying vec3 vOld;
varying vec3 vYoung;
varying vec3 vShow;
void main() {
  vUv = position.xy;
  vShape = aShape;
  vOld = aOld;
  vYoung = aYoung;
  float beat = aShow.w * (0.75 + 0.25 * sin(uTime * 6.0) * uLive);
  vShow = vec3(aShow.x * aShow.z * (1.0 + 0.7 * beat), aShow.y, aShow.w);
  vec4 mv;
  if (aShow.y > 0.5) {
    mv = modelViewMatrix * vec4(aCentre, 1.0);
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
varying vec2 vUv;
varying vec4 vShape;
varying vec3 vOld;
varying vec3 vYoung;
varying vec3 vShow;
float hash2(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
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
void main() {
  vec2 q = vUv;
  float r = length(q);
  if (r >= 1.0) discard;
  float kind = vShape.x;
  float seed = vShape.w;
  vec3 col;
  if (vShow.y > 0.5) {
    // its heart: old light, bright at the middle and soft a long way out
    float cloud = step(1.5, kind) * step(kind, 2.5);
    col = vOld * (exp(-r * r * mix(22.0, 9.0, cloud)) * 0.7 + exp(-r * 4.2) * mix(0.16, 0.3, cloud)) * (1.0 - smoothstep(0.6, 1.0, r));
  } else {
    float th = atan(q.y, q.x);
    float lr = log(r + 0.04);
    vec2 s = q + seed * 37.0;
    float n = fbm2(s * 5.0);
    float n2 = fbm2(s * 8.0 + 5.3);
    float edge = 1.0 - smoothstep(0.7, 1.0, r);
    float disc = exp(-r * 2.7);
    if (kind > 2.5) {
      // a ring: its young stars in one bright round, a gap inside it
      float rr = (r - 0.58) / 0.1; // (squared by a product: GLSL's pow of a negative is undefined)
      float ring = exp(-rr * rr) * (0.5 + 0.9 * n2);
      col = vOld * disc * 0.2 + vYoung * ring * 0.55 + vec3(1.0, 0.45, 0.55) * ring * smoothstep(0.6, 0.8, n) * 0.3;
    } else if (kind > 1.5) {
      // a cloud of old stars: no arms, no dust
      col = vOld * exp(-r * 3.4) * 0.3;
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
      float phase = arms * (th - turn - vShape.z * lr) + (n - 0.5) * 1.8;
      float arm = pow(0.5 + 0.5 * cos(phase), 2.4);
      // (its dust rides the inside of each arm)
      float lane = pow(0.5 + 0.5 * cos(phase + 0.95), 4.0);
      col = vOld * (disc * 0.3 * (1.0 - 0.45 * inner) + bar * 0.5);
      col += vYoung * arm * inner * exp(-r * 1.6) * (0.45 + 1.0 * n2) * 0.8;
      // (and its red knots, where stars are being made)
      col += vec3(1.0, 0.42, 0.52) * pow(arm, 3.0) * inner * smoothstep(0.62, 0.82, n2) * exp(-r * 1.8) * 0.35;
      col *= 1.0 - 0.62 * lane * inner * exp(-r * 1.4);
    }
    col *= edge;
  }
  gl_FragColor = vec4(col * vShow.x * uGain, 1.0);
  #include <colorspace_fragment>
}`;

export function createGalaxyField({ small = false, level = null } = {}) {
  const most = galaxyMost({ small, level });
  const count = most * 2; // (a disc and a heart each)
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(2, 2);
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.getAttribute('position'));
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
    vertexShader: GALAXY_VERT,
    fragmentShader: GALAXY_FRAG,
    uniforms: { uTime: { value: 0 }, uLive: { value: 1 }, uGain: { value: 0.8 } },
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -19.5;
  let gone = false;
  let madeAt = null;
  let list = [];
  let aims = null;
  let focused = null;

  const write = () => {
    const { centre, u, v, shape, old, young, show } = attrs;
    show.array.fill(0);
    const hit = focused ? (aims ??= galaxyTargets(list)).find((t) => t.id === focused)?.galaxy : null;
    list.forEach((g, n) => {
      const size = Math.tan(g.drawn ?? g.span) * SKY_R;
      for (const heart of [0, 1]) {
        const i = n * 2 + heart;
        for (let j = 0; j < 3; j++) {
          centre.array[i * 3 + j] = g.dir[j] * SKY_R;
          u.array[i * 3 + j] = heart ? (j ? 0 : size * HEART[g.kind]) : g.u[j] * size;
          v.array[i * 3 + j] = heart ? 0 : g.v[j] * size;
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
      plane.dispose();
      material.dispose();
    },
  };
}
