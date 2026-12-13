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
// within THIN metres of the eye is drawn only by chance, the less the nearer
// (a share by its seed, so it doesn't flicker), fainter, and gone by a metre
// and a half; none is drawn more than NEAR_MAX of `px` across (about 3% of
// the screen's height), so petals and paper drifting past a walker never
// blot the view.
//
// createFxPool() → { add(spec) → handle, build(parent), update(t, px), dispose }
// The same for a place with many systems: every one add()ed is drawn in one
// draw for those that blend and one for those that add light, however many
// there are (the party has some forty, a draw each before). A handle is what
// makeFx gives (`points`, `uniforms`, `fire`), but its `points` is a stand-in
// Object3D, never drawn: its position, its turn about y and whether it's
// visible are read at each update(), as are its `uniforms.glow` and the time
// fire(at) gave it; the clock and the scale are the pool's. Each system's
// numbers are a row of a small float picture the shader reads (packStatic,
// packLive: tested).

import * as THREE from 'three';
// (the near field's numbers, NEAR_MAX, SIZE_MOST, THIN and KEEP_FROM: ./partylight.js's, stated,
// tested and proved there)
import { KEEP_FROM, NEAR_MAX, SIZE_MOST, THIN } from './partylight';

const KINDS = { fountain: 0, fall: 1, rise: 2, burst: 3, fireworks: 4 };
const SHAPES = { glow: 0, confetti: 1, petal: 2, streak: 3, heart: 4, sparkle: 5 };

// a system's row in the pool's picture: four texels that stay, two that move
export const ROW = 6;

const VS = /* glsl */ `
#define NEAR_MAX ${NEAR_MAX.toFixed(3)}
#define THIN ${THIN.toFixed(1)}
#define KEEP_FROM ${KEEP_FROM.toFixed(2)}
#define SIZE_MOST ${SIZE_MOST.toFixed(1)}
attribute float aSeed;
attribute vec3 aFrom;
attribute vec3 aColor;
uniform float time;
uniform float px;
#ifdef POOL
attribute float aSys;
uniform sampler2D params;
varying float vShape;
varying float vGlow;
#else
uniform float size;
uniform float fired;
uniform float life;
uniform int kind;
uniform vec3 box;
uniform vec3 dir;
uniform vec3 wind;
uniform float rate;
uniform float groups;
#endif
varying vec3 vColor;
varying float vFade;
varying float vSeed;
float h(float n) { return fract(sin(n * 127.1 + 0.37) * 43758.5453); }
void main() {
#ifdef POOL
  int row = int(aSys + 0.5);
  vec4 t0 = texelFetch(params, ivec2(0, row), 0); // box, rate
  vec4 t1 = texelFetch(params, ivec2(1, row), 0); // dir, life
  vec4 t2 = texelFetch(params, ivec2(2, row), 0); // wind, groups
  vec4 t3 = texelFetch(params, ivec2(3, row), 0); // kind, shape, size
  vec4 t4 = texelFetch(params, ivec2(4, row), 0); // where: x, y, z, turn about y
  vec4 t5 = texelFetch(params, ivec2(5, row), 0); // fired, glow, shown
  vec3 box = t0.xyz;
  float rate = t0.w;
  vec3 dir = t1.xyz;
  float life = t1.w;
  vec3 wind = t2.xyz;
  float groups = t2.w;
  int kind = int(t3.x + 0.5);
  float size = t3.z;
  float fired = t5.x;
  vShape = t3.y;
  vGlow = t5.y;
  if (t5.z < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
#endif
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
#ifdef POOL
  // (placed and turned as the system's stand-in is)
  float c = cos(t4.w), sn = sin(t4.w);
  p = vec3(c * p.x + sn * p.z, p.y, -sn * p.x + c * p.z) + t4.xyz;
#endif
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  // (the near air is thinned, not filled: of the points within THIN metres of the eye only a
  // share is drawn, fewer the nearer, and those fade out by a metre and a half off and are never
  // more than a few hundredths of the screen across, so a walker sees the party through them,
  // not a petal; past THIN every point is there, as before)
  float depth = -mv.z;
  float keep = smoothstep(KEEP_FROM, THIN, depth);
  if (h(aSeed + 11.0) > keep * keep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vFade = fade * smoothstep(0.5, 1.5, depth) * (0.55 + 0.45 * smoothstep(1.5, THIN, depth));
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(s * px / max(0.1, depth), 0.0, min(SIZE_MOST, px * NEAR_MAX));
}`;

const FS = /* glsl */ `
uniform float time;
#ifdef POOL
varying float vShape;
varying float vGlow;
#else
uniform int shape;
uniform float glow;
#endif
varying vec3 vColor;
varying float vFade;
varying float vSeed;
void main() {
#ifdef POOL
  int shape = int(vShape + 0.5);
  float glow = vGlow;
#endif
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

// a system's points: where each starts, its seed and its colour
function pointsOf({ count, from, color, seed = 1 }) {
  const n = Math.max(0, Math.floor(count));
  const seeds = new Float32Array(n);
  const froms = new Float32Array(n * 3);
  const colors = new Float32Array(n * 3);
  const c = new THREE.Color();
  let r = seed * 9301 + 49297;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < n; i++) {
    seeds[i] = i * 0.7381 + rand() * 13.0;
    froms.set(from(i, rand), i * 3);
    c.set(color(i, rand));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  return { n, seeds, froms, colors };
}

export function makeFx({ count, kind, shape = 'glow', size = 0.1, from, color, additive = false, life = 1.4, rate = 5, box = [1, 1, 1], dir = [0, 1, 0], wind = [0, 0, 0], groups = 4, glow = 1, seed = 1 }) {
  const { n, seeds, froms, colors } = pointsOf({ count, from, color, seed });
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

// a system's four texels that stay (pure: tested)
export function packStatic(out, o, { kind, shape = 'glow', size = 0.1, life = 1.4, rate = 5, box = [1, 1, 1], dir = [0, 1, 0], wind = [0, 0, 0], groups = 4 }) {
  const d = Math.hypot(...dir) || 1;
  out.set([box[0], box[1], box[2], rate, dir[0] / d, dir[1] / d, dir[2] / d, life, wind[0], wind[1], wind[2], groups, KINDS[kind] ?? 0, SHAPES[shape] ?? 0, size, 0], o);
}

// and its two that move: where its stand-in is (and its turn about y), when it was fired, its glow, whether it shows
// (→ whether anything changed)
export function packLive(out, o, { points, uniforms }) {
  const p = points.position;
  const v = [p.x, p.y, p.z, points.rotation.y, uniforms.fired.value, uniforms.glow.value, points.visible ? 1 : 0, 0];
  let changed = false;
  for (let i = 0; i < 8; i++) {
    const x = Math.fround(v[i]);
    if (out[o + i] !== x) {
      out[o + i] = x;
      changed = true;
    }
  }
  return changed;
}

export function createFxPool() {
  const specs = [];
  const handles = [];
  const uniforms = { time: { value: 0 }, px: { value: 600 }, params: { value: null } };
  let data = null;
  let tex = null;
  const own = [];
  const pool = {
    objects: [],
    add(spec) {
      const handle = {
        points: new THREE.Object3D(),
        uniforms: { time: { value: 0 }, px: { value: 600 }, glow: { value: spec.glow ?? 1 }, fired: { value: -1e4 } },
        fire(at) {
          handle.uniforms.fired.value = at;
        },
        dispose() {},
      };
      specs.push(spec);
      handles.push(handle);
      return handle;
    },
    // (once every system is in: one draw a blending)
    build(parent) {
      const rows = Math.max(1, specs.length);
      data = new Float32Array(ROW * 4 * rows);
      specs.forEach((s, i) => {
        packStatic(data, i * ROW * 4, s);
        packLive(data, i * ROW * 4 + 16, handles[i]);
      });
      tex = new THREE.DataTexture(data, ROW, rows, THREE.RGBAFormat, THREE.FloatType);
      tex.needsUpdate = true;
      own.push(tex);
      uniforms.params.value = tex;
      for (const additive of [false, true]) {
        const mine = specs.map((s, i) => [s, i]).filter(([s]) => Boolean(s.additive) === additive);
        if (!mine.length) continue;
        const parts = mine.map(([s, i]) => ({ i, ...pointsOf(s) }));
        const n = parts.reduce((a, p) => a + p.n, 0);
        const seeds = new Float32Array(n);
        const froms = new Float32Array(n * 3);
        const colors = new Float32Array(n * 3);
        const sys = new Float32Array(n);
        let k = 0;
        for (const p of parts) {
          seeds.set(p.seeds, k);
          froms.set(p.froms, k * 3);
          colors.set(p.colors, k * 3);
          sys.fill(p.i, k, k + p.n);
          k += p.n;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
        geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
        geo.setAttribute('aFrom', new THREE.BufferAttribute(froms, 3));
        geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
        geo.setAttribute('aSys', new THREE.BufferAttribute(sys, 1));
        const material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms, defines: { POOL: '' }, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
        const points = new THREE.Points(geo, material);
        points.frustumCulled = false;
        points.name = additive ? 'fx (light)' : 'fx';
        own.push(geo, material);
        pool.objects.push(points);
        parent.add(points);
      }
    },
    update(t, px) {
      uniforms.time.value = t;
      if (px !== undefined) uniforms.px.value = px;
      if (!data) return;
      let changed = false;
      for (let i = 0; i < handles.length; i++) changed = packLive(data, i * ROW * 4 + 16, handles[i]) || changed;
      if (changed) tex.needsUpdate = true;
    },
    setView(px) {
      uniforms.px.value = px;
    },
    dispose() {
      for (const x of own) x.dispose();
      for (const o of pool.objects) o.removeFromParent();
      own.length = 0;
      pool.objects.length = 0;
    },
  };
  return pool;
}
