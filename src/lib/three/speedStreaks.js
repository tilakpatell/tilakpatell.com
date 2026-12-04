// Stars streaming past at speed (moved from the universe map's scene, which
// drew them first, so the galaxy draws the same ones): the caller adds
// `lines` to its camera and says each frame how fast they go and how many
// show (lib/flight/speedFeel.js's look.streaks); nothing here knows what's
// flying. Additive, no textures, one draw.
//
// createSpeedStreaks({ rand, count }) → { lines (the camera's child), setTint(colour), update(dt, speed, amount), busy, dispose() }

import * as THREE from 'three';

const STREAKS = 220;

// Stars streaming past when the ship boosts: thin streaks of light round
// the camera's line of sight (none down the middle, where the ship is),
// riding with the camera, rushing at it out of the distance. Each is a
// sliver that turns its face to the lens, brightest at its head and fading
// to nothing down its tail, faint far off and gone before it reaches you;
// longer, brighter and more of them the harder it boosts, white with a
// touch of the ship's own colour (portal green, hyperspace blue, the
// X-wing's orange). It all moves on the GPU: one draw, no per-frame upload.
const STREAK_VERT = /* glsl */ `
attribute vec4 aStreak; // angle round the line of sight, distance out from it, where along the run, a random
attribute vec2 aCorner; // across (−1, 1), along (0 the tail, 1 the head)
uniform float uTravel;
uniform float uLen;
uniform float uAmount;
varying float vHead;
varying float vSide;
varying float vFade;
void main() {
  float run = fract(aStreak.z + uTravel * (0.8 + 0.4 * aStreak.w) / 17.6); // 0 far ahead … 1 at the camera
  float z = -17.0 + run * 17.6;
  float len = uLen * (0.55 + 0.9 * aStreak.w);
  vec2 dir = vec2(cos(aStreak.x), sin(aStreak.x));
  vec3 p = vec3(dir * aStreak.y * vec2(1.0, 0.72), z - len * (1.0 - aCorner.y));
  // a little wider the closer it is, and the heavier ones a little wider still
  p.xy += vec2(-dir.y, dir.x) * aCorner.x * (0.003 + 0.0035 * aStreak.w * aStreak.w);
  vHead = aCorner.y;
  vSide = aCorner.x;
  // in from the dark ahead, out before the lens; only some show at a low boost
  float shown = smoothstep(aStreak.w * 0.75, aStreak.w * 0.75 + 0.2, uAmount);
  vFade = smoothstep(0.0, 0.25, run) * (1.0 - smoothstep(0.8, 0.97, run)) * shown;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const STREAK_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAmount;
varying float vHead;
varying float vSide;
varying float vFade;
void main() {
  float across = clamp(1.0 - abs(vSide), 0.0, 1.0);
  float head = vHead * vHead;
  gl_FragColor = vec4(uColor * head * across * vFade * (0.3 + 0.4 * uAmount), 1.0);
}`;

export function createSpeedStreaks({ rand = Math.random, count = STREAKS } = {}) {
  const info = new Float32Array(count * 4 * 4);
  const corner = new Float32Array(count * 4 * 2);
  const index = [];
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.6 + rand() ** 0.8 * 2.3;
    const along = rand();
    const weight = rand();
    for (let c = 0; c < 4; c++) {
      info.set([a, r, along, weight], (i * 4 + c) * 4);
      corner.set([c % 2 ? 1 : -1, c < 2 ? 0 : 1], (i * 4 + c) * 2);
    }
    const o = i * 4;
    index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 4 * 3), 3));
  g.setAttribute('aStreak', new THREE.BufferAttribute(info, 4));
  g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
  g.setIndex(index);
  const mat = new THREE.ShaderMaterial({
    vertexShader: STREAK_VERT,
    fragmentShader: STREAK_FRAG,
    uniforms: { uTravel: { value: 0 }, uLen: { value: 1 }, uAmount: { value: 0 }, uColor: { value: new THREE.Color('#dfe9ff') } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const lines = new THREE.Mesh(g, mat);
  lines.frustumCulled = false;
  lines.visible = false;
  lines.renderOrder = 2;
  const tint = new THREE.Color();
  return {
    lines,
    // white, with a touch of the ship's colour (brighter than white at the
    // head, so the nearest catch the bloom)
    setTint(color) {
      tint.set(color);
      mat.uniforms.uColor.value.set('#ffffff').lerp(tint, 0.35).multiplyScalar(1.5);
    },
    // speed: how fast they rush past (the field's units a second); amount 0…1: how many show, how long and bright
    update(dt, speed, amount) {
      lines.visible = amount > 0.01;
      if (!lines.visible) return;
      const u = mat.uniforms;
      u.uAmount.value = amount;
      u.uTravel.value += speed * dt * 2.2;
      u.uLen.value = (0.4 + speed * 0.13) * (0.4 + 0.8 * amount);
    },
    get busy() {
      return lines.visible;
    },
    dispose() {
      g.dispose();
      mat.dispose();
    },
  };
}
