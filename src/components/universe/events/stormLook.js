// The ion storm front's look (./playSweeps.js plays it, ./sweeps.js has its
// rules). The owner, of the box it was: “the ion storm and stuff sucks”: a
// box of streaks had hard straight edges, flat faces and a flash that
// turned the whole wall white. Now it is a wall of gas lit from inside.
//
// It is one mesh and one draw. FRONT.layers sheets are spread across the
// slab's depth. Each sheet reads the shared noise tile
// (lib/three/noiseTex.js) at two scales, one warped by the other, so the
// gas billows and the sheets part as you fly between them. The noise also
// tears the outline, and the outline fades out past the slab's edge, so no
// straight edge or corner shows. Streaks run along it.
//
// Now and then a strike: a jagged bolt with a fork, on one sheet, drawn at
// least a pixel and a half wide at any distance (fwidth), so it stays sharp
// and never crawls. The gas round it lights up through a few flickers, then
// it goes. The whole wall never flashes. A sheet fades out near the camera,
// so flying through the front is haze, not a pane in your face. For a
// visitor who asks for less motion the gas holds still and nothing strikes.
//
// FRONT = { layers, spread, opacity, scroll, drift, near, strikes, strike,
//   reach, bolt, glow }: how many sheets; how far past the slab's square
//   the gas is drawn (its torn edge straddles where the storm acts); how
//   bright it is; how fast its streaks run and its billows drift (a
//   second, in the sheet's own measure); within how many units of the
//   camera a sheet fades; strikes a second; how long a strike lasts;
//   how far a bolt reaches (a share of the sheet); how wide a bolt is (in
//   units, before the pixel floor); and how much past the bloom's
//   threshold a bolt is lifted
// flickerAt(s) → a strike's light s seconds in: 0 outside it, and its
//   peak (1) on the first of its flickers
// strikeOf(rand) → { x, y, sheet, angle, reach, seed }: where the next
//   strike lands (well inside the square), on which sheet, its bolt's way
// createStormLook({ reduced }) → { mesh, show(front), place(at, presence),
//   step(dt, t, rand?), hide(), dispose(), strike (the one running, or null) }:
//   show makes the sheets the first time (mesh is null till then: the
//   player adds it to the map and warms it), turns them to the front's
//   frame (x along the ship's way, z the way it moves) and puts them at its
//   middle; place moves them; step runs the gas and the strikes

import * as THREE from 'three';
import { noiseTexture } from '../../../lib/three/noiseTex';
import { PALETTE } from '../palette';

export const FRONT = Object.freeze({ layers: 6, spread: 1.25, opacity: 0.3, scroll: 0.035, drift: 0.006, near: 70, strikes: 0.7, strike: 0.42, reach: 0.12, bolt: 2.5, glow: 3 });

// a strike's flickers: when each starts (seconds in) and how bright it is
const FLICKERS = Object.freeze([
  [0, 1],
  [0.11, 0.55],
  [0.22, 0.8],
]);
const FLICK = 0.07; // (how long each flicker takes to die away)

export function flickerAt(s) {
  if (!(s >= 0) || s > FRONT.strike) return 0;
  let k = 0;
  for (const [at, peak] of FLICKERS) if (s >= at) k = Math.max(k, peak * Math.exp(-(s - at) / FLICK));
  return k;
}

export function strikeOf(rand) {
  const inside = (0.5 / FRONT.spread) * 0.7; // (well inside the square the storm acts in)
  const x = (rand() * 2 - 1) * inside;
  const y = (rand() * 2 - 1) * inside;
  const sheet = Math.floor(rand() * FRONT.layers) / (FRONT.layers - 1);
  return { x, y, sheet, angle: rand() * Math.PI, reach: FRONT.reach * (0.7 + 0.6 * rand()), seed: rand() * 7 };
}

const VERT = /* glsl */ `
attribute vec2 aSheet;
uniform float uSize;
varying vec2 vP;
varying vec2 vSheet;
varying vec3 vView;
varying vec3 vNormal;
void main() {
  vP = position.xy / uSize;
  vSheet = aSheet;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  vNormal = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
uniform float uOpacity;
uniform float uPresence;
uniform float uScroll;
uniform float uDrift;
uniform float uNear;
uniform float uEdge;
uniform float uBoltW;
uniform vec3 uDeep;
uniform vec3 uGas;
uniform vec3 uHot;
uniform vec4 uStrike;
uniform vec3 uBolt;
varying vec2 vP;
varying vec2 vSheet;
varying vec3 vView;
varying vec3 vNormal;

// a bolt along its own x from -reach to reach, jagged by the noise: how much of a pixel-true line lights here
float bolt(vec2 d, float angle, float reach, float seed, float w) {
  float c = cos(angle);
  float s = sin(angle);
  vec2 b = vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
  float jag = (texture2D(uNoise, vec2(b.x * 2.2 + seed, seed * 0.37)).g - 0.5) * reach * 0.8
            + (texture2D(uNoise, vec2(b.x * 9.0 + seed, seed * 0.61)).a - 0.5) * reach * 0.18;
  float off = abs(b.y - jag);
  float px = max(fwidth(b.y), 1e-6);
  float drawn = max(w, px * 1.5);
  float line = (1.0 - smoothstep(drawn * 0.35, drawn, off)) * clamp(w / drawn, 0.45, 1.0);
  float halo = exp(-off / (drawn * 5.0)) * 0.3;
  float ends = 1.0 - smoothstep(0.55, 1.0, abs(b.x) / reach);
  return (line + halo) * ends;
}

void main() {
  vec2 p = vP;
  float t = uTime;
  vec2 q = p * 1.7 + vSheet.y;
  // the billows: the coarse channels, and finer ones warped by them
  vec4 a = texture2D(uNoise, q + vec2(t * uDrift, t * uDrift * 0.3));
  vec4 b = texture2D(uNoise, q * 2.3 + (a.gb - 0.5) * 0.4 + vec2(-t * uDrift * 1.8, t * uDrift * 0.7));
  float gas = smoothstep(0.4, 0.82, a.r * 0.55 + b.g * 0.3 + b.b * 0.15);
  // its torn outline: a rounded square where the storm acts, pushed in and out by the noise
  vec2 e = abs(p) / uEdge;
  float r = pow(pow(e.x, 6.0) + pow(e.y, 6.0), 1.0 / 6.0) + (a.a - 0.5) * 0.4 + (b.r - 0.5) * 0.22;
  float edge = 1.0 - smoothstep(0.8, 1.15, r);
  // thicker in the middle of the slab, its two faces soft
  float mid = 1.0 - pow(abs(vSheet.x * 2.0 - 1.0), 3.0) * 0.65;
  // a sheet near the eye fades, and one seen edge-on thins, so its pixels don't crawl
  float near = smoothstep(uNear * 0.25, uNear, length(vView));
  float facing = abs(dot(normalize(vView), vNormal));
  float thin = 0.35 + 0.65 * smoothstep(0.0, 0.05, facing);
  // streaks running along it: the wind seen along the wall (face on, they'd be lines across a screen)
  float st = texture2D(uNoise, vec2(p.x * 0.9 - t * uScroll, p.y * 11.0 + vSheet.y * 7.0)).b;
  float streak = smoothstep(0.56, 0.9, st) * (0.3 + 0.7 * gas) * (1.0 - 0.8 * smoothstep(0.2, 0.7, facing));
  float show = edge * mid * near * thin * uOpacity;
  vec3 col = (uDeep * gas + uGas * (gas * gas * 0.7 + streak * 0.55)) * show;
  // a strike: the gas round it lit, most on its own sheet, and its bolt and a fork on that sheet alone
  if (uStrike.w > 0.001) {
    vec2 d = p - uStrike.xy;
    float sheet = vSheet.x - uStrike.z;
    float lit = exp(-dot(d, d) / (uBolt.y * uBolt.y * 0.5)) * (0.3 + 0.7 * exp(-sheet * sheet * 25.0));
    col += uGas * (lit * 0.6 + 0.12) * gas * uStrike.w * edge * near;
    // (a bolt is drawn on its sheet alone, and not on one seen edge-on, where it would smear into a bar)
    float own = exp(-sheet * sheet * 150.0) * smoothstep(0.04, 0.2, facing);
    float zap = bolt(d, uBolt.x, uBolt.y, uBolt.z, uBoltW);
    float fork = bolt(d - vec2(cos(uBolt.x), sin(uBolt.x)) * uBolt.y * 0.35, uBolt.x + 0.7, uBolt.y * 0.5, uBolt.z + 3.1, uBoltW * 0.7);
    col += uHot * (zap + fork * 0.7) * own * uStrike.w * near;
  }
  gl_FragColor = vec4(col, uPresence);
  #include <colorspace_fragment>
}
`;

// the sheets: each a square across the slab at its depth, its own offset into the noise
function sheets(width, depth) {
  const n = FRONT.layers;
  const pos = new Float32Array(n * 4 * 3);
  const sheet = new Float32Array(n * 4 * 2);
  const index = [];
  const h = (width * FRONT.spread) / 2;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const z = (k - 0.5) * depth;
    [
      [-h, -h],
      [h, -h],
      [h, h],
      [-h, h],
    ].forEach(([x, y], c) => {
      pos.set([x, y, z], (i * 4 + c) * 3);
      sheet.set([k, i * 0.618], (i * 4 + c) * 2);
    });
    const o = i * 4;
    index.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSheet', new THREE.BufferAttribute(sheet, 2));
  geo.setIndex(index);
  geo.computeBoundingSphere();
  return geo;
}

export function createStormLook({ reduced = false } = {}) {
  let mesh = null;
  let made = null; // [width, depth] the sheets were made for
  let strike = null;
  const basis = new THREE.Matrix4();
  const axes = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const uniforms = {
    uNoise: { value: null },
    uTime: { value: 0 },
    uOpacity: { value: FRONT.opacity },
    uPresence: { value: 0 },
    uScroll: { value: FRONT.scroll },
    uDrift: { value: FRONT.drift },
    uNear: { value: FRONT.near },
    uEdge: { value: 0.5 / FRONT.spread },
    uSize: { value: 1 },
    uBoltW: { value: 0.001 },
    uDeep: { value: new THREE.Color('#1d2f8f') },
    uGas: { value: new THREE.Color(PALETTE.engine.hex) },
    uHot: { value: new THREE.Color(PALETTE.star.hex).multiplyScalar(FRONT.glow) },
    uStrike: { value: new THREE.Vector4() },
    uBolt: { value: new THREE.Vector3(0, FRONT.reach, 0) },
  };
  const make = (width, depth) => {
    if (mesh && made[0] === width && made[1] === depth) return mesh;
    if (!mesh) {
      uniforms.uNoise.value = noiseTexture();
      const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      mesh = new THREE.Mesh(sheets(width, depth), mat);
      mesh.name = 'ion storm front';
      mesh.frustumCulled = false; // (round the camera as often as not: its sphere is the whole slab)
      mesh.visible = false;
    } else {
      mesh.geometry.dispose();
      mesh.geometry = sheets(width, depth);
    }
    made = [width, depth];
    uniforms.uSize.value = width * FRONT.spread;
    uniforms.uBoltW.value = FRONT.bolt / (width * FRONT.spread);
    return mesh;
  };
  const light = (s) => {
    uniforms.uStrike.value.set(s.x, s.y, s.sheet, flickerAt(s.age));
    uniforms.uBolt.value.set(s.angle, s.reach, s.seed);
  };
  const dark = () => {
    strike = null;
    uniforms.uStrike.value.w = 0;
  };

  return {
    get mesh() {
      return mesh;
    },
    get strike() {
      return strike;
    },
    show(front) {
      const m = make(front.width, front.depth);
      axes[0].fromArray(front.along);
      axes[2].fromArray(front.n);
      axes[1].crossVectors(axes[2], axes[0]);
      m.quaternion.setFromRotationMatrix(basis.makeBasis(axes[0], axes[1], axes[2]));
      m.position.fromArray(front.at);
      dark();
      uniforms.uPresence.value = 0;
      m.visible = true;
    },
    place(at, presence = 1) {
      mesh?.position.fromArray(at);
      uniforms.uPresence.value = presence;
    },
    step(dt, t, rand = Math.random) {
      if (!mesh?.visible || reduced) return;
      uniforms.uTime.value = t;
      if (strike) {
        strike.age += dt;
        if (strike.age > FRONT.strike) dark();
        else light(strike);
      } else if (rand() < FRONT.strikes * dt) {
        strike = { ...strikeOf(rand), age: 0 };
        light(strike);
      }
    },
    hide() {
      if (mesh) mesh.visible = false;
      dark();
    },
    dispose() {
      mesh?.geometry.dispose();
      mesh?.material.dispose();
      mesh?.removeFromParent();
      mesh = null;
      made = null;
    },
  };
}
