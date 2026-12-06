// The party’s sparks, paper and petals: each kind one draw of points, every
// point’s path worked out on the graphics chip from the clock it’s given, so
// thousands cost nothing on the main thread and slow motion slows them all.
//
// makeFx({ count, kind, shape, size, from(i, r), color(i, r), additive, ... })
//   → { points, uniforms, fire(at), dispose }
// kinds: 'fountain' (a sparkler fountain at each point’s `from`), 'fall'
//   (confetti, petals, rain or glitter coming down over a box round `from`,
//   for ever), 'rise' (hearts going up from a box), 'burst' (a cannon or a
//   popper: everything out of `from` at once along `dir` when fire(at) is
//   called), 'fireworks' (bursts in the sky, one after another, each group
//   somewhere new each time)
// shapes: 'glow', 'confetti', 'petal', 'streak', 'heart', 'sparkle'
// The clock (`uniforms.time`) and the scale (`uniforms.px`: pixels for a
// metre at a metre away) are set by the scene each frame (setView). A point
// within a metre and a half of the eye fades out, and none is drawn more
// than NEAR_MAX of `px` across (about 6% of the screen's height), so petals
// and paper drifting past a walker never blot the view.

import * as THREE from 'three';

const KINDS = { fountain: 0, fall: 1, rise: 2, burst: 3, fireworks: 4 };
const SHAPES = { glow: 0, confetti: 1, petal: 2, streak: 3, heart: 4, sparkle: 5 };

// the most of the screen's height a point is ever drawn across, as a part of `px`
const NEAR_MAX = 0.06;

const VS = /* glsl */ `
#define NEAR_MAX ${NEAR_MAX.toFixed(3)}
attribute float aSeed;
attribute vec3 aFrom;
attribute vec3 aColor;
uniform float time;
uniform float px;
uniform float size;
uniform float fired;
uniform float life;
uniform int kind;
uniform vec3 box;
uniform vec3 dir;
uniform vec3 wind;
uniform float rate;
uniform float groups;
varying vec3 vColor;
varying float vFade;
varying float vSeed;
float h(float n) { return fract(sin(n * 127.1 + 0.37) * 43758.5453); }
void main() {
  vec3 p = aFrom;
  float fade = 1.0;
  float s = size * (0.7 + 0.6 * h(aSeed + 9.0));
  vColor = aColor;
  vSeed = aSeed;
  if (kind == 0) {
    // up in a narrow cone, falling back: a sparkler fountain
    float l = life * (0.75 + 0.5 * h(aSeed + 3.0));
    float a = fract(time / l + h(aSeed));
    float t = a * l;
    float ang = h(aSeed + 1.0) * 6.2832;
    float spread = 0.15 + h(aSeed + 2.0) * 0.55;
    vec3 v = vec3(cos(ang) * spread, rate * (0.75 + 0.5 * h(aSeed + 4.0)), sin(ang) * spread);
    p += v * t + vec3(0.0, -4.9, 0.0) * t * t + wind * t * t;
    fade = (1.0 - a) * (1.0 - a);
    s *= mix(1.1, 0.35, a);
  } else if (kind == 1 || kind == 2) {
    // coming down (or going up) through a box, round and round
    float speed = rate * (0.7 + 0.6 * h(aSeed + 2.0));
    float a = fract(time * speed / box.y + h(aSeed + 3.0));
    float y = kind == 1 ? box.y * (1.0 - a) : box.y * a;
    float sway = sin(time * (1.2 + h(aSeed + 5.0)) + aSeed * 40.0);
    p += vec3((h(aSeed) - 0.5) * 2.0 * box.x, y, (h(aSeed + 1.0) - 0.5) * 2.0 * box.z);
    p += vec3(sway * 0.35, 0.0, cos(time * 0.9 + aSeed * 17.0) * 0.3);
    p += wind * a * box.y * 0.2;
    fade = smoothstep(0.0, 0.08, a) * smoothstep(1.0, 0.85, a);
  } else if (kind == 3) {
    // out of the cannon along dir, slowed by the air, drifting down
    float t = time - fired - h(aSeed + 6.0) * 0.12;
    if (t < 0.0 || t > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
    vec3 r = normalize(vec3(h(aSeed) - 0.5, h(aSeed + 1.0) - 0.5, h(aSeed + 2.0) - 0.5));
    vec3 v = dir * rate * (0.6 + 0.6 * h(aSeed + 4.0)) + r * rate * 0.35;
    p += v * (1.0 - exp(-1.8 * t)) / 1.8 + vec3(0.0, -1.1 * t, 0.0) + vec3(sin(t * 3.0 + aSeed * 20.0) * 0.25, 0.0, 0.0);
    fade = smoothstep(life, life * 0.6, t);
  } else {
    // fireworks: groups bursting in turn, each somewhere new every time round
    float g = floor(h(aSeed + 7.0) * groups);
    float l = life;
    float k = time / l + g / groups;
    float cyc = floor(k);
    float t = fract(k) * l;
    vec3 c = aFrom + vec3((h(g * 3.1 + cyc) - 0.5) * 2.0 * box.x, box.y * (0.75 + 0.5 * h(g * 7.7 + cyc)), (h(g * 5.3 + cyc) - 0.5) * 2.0 * box.z);
    vec3 r = normalize(vec3(h(aSeed) - 0.5, h(aSeed + 1.0) - 0.5, h(aSeed + 2.0) - 0.5) + 1e-4);
    float go = 0.35;
    if (t < go) {
      // the rocket going up
      p = mix(c - vec3(0.0, box.y * 0.6, 0.0), c, t / go);
      fade = h(aSeed + 8.0) < 0.06 ? 1.0 : 0.0;
    } else {
      float u = t - go;
      p = c + r * rate * (1.0 - exp(-2.4 * u)) / 2.4 + vec3(0.0, -0.9 * u * u, 0.0);
      fade = smoothstep(l - go, (l - go) * 0.35, u);
    }
    float hue = h(g * 13.1 + cyc);
    vColor = aColor * (0.5 + 0.5 * cos(6.2832 * (hue + vec3(0.0, 0.33, 0.67))));
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  // (one drifting into the eye fades out by a metre and a half off, and none is ever more than a
  // few hundredths of the screen across: a walker sees the party through them, not a petal)
  vFade = fade * smoothstep(0.5, 1.5, -mv.z);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(s * px / max(0.1, -mv.z), 0.0, min(96.0, px * NEAR_MAX));
}`;

const FS = /* glsl */ `
uniform int shape;
uniform float time;
uniform float glow;
varying vec3 vColor;
varying float vFade;
varying float vSeed;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a = 0.0;
  if (shape == 0) {
    float d = length(q);
    a = pow(max(0.0, 1.0 - d), 2.0);
  } else if (shape == 1) {
    // a scrap of paper turning over: its width comes and goes
    float w = abs(sin(vSeed * 40.0 + time * (3.0 + fract(vSeed * 7.0) * 6.0)));
    a = step(abs(q.x), 0.12 + 0.5 * w) * step(abs(q.y), 0.42);
  } else if (shape == 2) {
    float c = cos(vSeed * 30.0 + time), s = sin(vSeed * 30.0 + time);
    vec2 r = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
    a = 1.0 - smoothstep(0.75, 0.95, length(r * vec2(1.0, 1.9)));
  } else if (shape == 3) {
    a = (1.0 - smoothstep(0.0, 0.14, abs(q.x))) * (1.0 - smoothstep(0.5, 1.0, abs(q.y))) * 0.7;
  } else if (shape == 4) {
    vec2 p = q * 1.25;
    p.y = -p.y + 0.15;
    float f = pow(p.x * p.x + p.y * p.y - 1.0, 3.0) - p.x * p.x * p.y * p.y * p.y;
    a = 1.0 - smoothstep(-0.02, 0.02, f);
  } else {
    float d = length(q);
    float cross = max(1.0 - smoothstep(0.0, 0.1, abs(q.x)), 1.0 - smoothstep(0.0, 0.1, abs(q.y))) * (1.0 - d);
    a = max(cross, pow(max(0.0, 1.0 - d * 2.2), 2.0));
  }
  a *= vFade;
  if (a < 0.02) discard;
  gl_FragColor = vec4(vColor * glow, a);
}`;

export function makeFx({ count, kind, shape = 'glow', size = 0.1, from, color, additive = false, life = 1.4, rate = 5, box = [1, 1, 1], dir = [0, 1, 0], wind = [0, 0, 0], groups = 4, glow = 1, seed = 1 }) {
  const n = Math.max(0, Math.floor(count));
  const seeds = new Float32Array(n);
  const froms = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const c = new THREE.Color();
  let r = seed * 9301 + 49297;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < n; i++) {
    seeds[i] = i * 0.7381 + rand() * 13.0;
    const f = from(i, rand);
    froms.set(f, i * 3);
    const col = color(i, rand);
    c.set(col);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  // (the points are placed by the shader: the box only has to cover them for the culling)
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute('aFrom', new THREE.BufferAttribute(froms, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  const uniforms = {
    time: { value: 0 },
    px: { value: 600 },
    size: { value: size },
    fired: { value: -1e4 },
    life: { value: life },
    kind: { value: KINDS[kind] ?? 0 },
    shape: { value: SHAPES[shape] ?? 0 },
    box: { value: new THREE.Vector3(...box) },
    dir: { value: new THREE.Vector3(...dir).normalize() },
    wind: { value: new THREE.Vector3(...wind) },
    rate: { value: rate },
    groups: { value: groups },
    glow: { value: glow },
  };
  const material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  return {
    points,
    uniforms,
    fire(at) {
      uniforms.fired.value = at;
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}
