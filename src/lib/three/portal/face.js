// Rick’s portal face on the classic renderer: Houdini’s fluid (./core.js says
// what its atlases hold) drawn on the funnel (./geometry.js), heaved in 3D
// by its own relief and lit as wet liquid. ./faceNodes.js is its twin on the
// node renderer, line for line.
//
// The vertex stage lifts each point of the funnel by the fluid’s relief (the
// bulging waves, the dimpled bubbles, the meniscus) and a lip wave, eased to
// nothing past the lip so the drops Houdini threw off stay round at a slant.
// The fragment stage steps the flipbook along the fluid’s own optical flow
// (sw_goo: no ghost between frames), bends the normal by the relief’s slope
// for a wet clearcoat glint and an ionised sheen at grazing angles, cuts the
// scalloped silhouette from the mask, and paints the pigment through the
// show’s six colours (core.js’s PORTAL_SOURCE_PALETTE), eased under
// PORTAL_PEAK by a shoulder that keeps the hue, so bloom and film never wash
// the green to cream. Until the atlas has come it draws a procedural fluid of
// the same shape, and fades from one to the other.
//
//   createPortalFaceMaterial({ light, blue, depthWrite, level, radius, depth, seed, aliases, renderer })
//     → { material, uniforms, update(t, open, opts), dispose }
//     uniforms: uTime (s), uOpen (0 … 1, grows it from a point and winds it up),
//     uSeed, uBlue, uSurge, uBurp (0 as something comes through, 1 settled),
//     uSpin (a turn on top of the fluid’s own), uArc and uStrike (lightning),
//     uFade, uFlash (the lip’s light over all of it); `aliases` names more keys
//     for the same uniforms ({ t: 'uTime' }), for a caller that writes its own.
//     `light`: linear light, for a scene drawn through a film; otherwise the
//     output transform is applied here.
//   createPortalFace({ lip, rings, segs, funnel, droplets, ...material’s }) →
//     { mesh, material, uniforms, droplets, update(t, open, opts), dispose }:
//     the face on a funnel whose lip is `lip` across, its drops on it
//   createPortalDroplets(opts) → geometry.js’s, in this face’s goo
//   PORTAL_FACE_GLSL: the shared functions, for a shader of its own; PORTAL_GOO_GLSL
//     (sw_goo, sw_bolts) and PORTAL_FACE_2D_GLSL (portalFace2D: the face flat, for a
//     full-screen pass), or PORTAL_FACE_SAMPLER_GLSL, all of them with the samplers

import * as THREE from 'three';
import { PEAK_KNEE, PORTAL_BLUE_PALETTE, PORTAL_COLS, PORTAL_FLOW_TOP, PORTAL_FPS, PORTAL_FRAMES, PORTAL_HALF, PORTAL_PEAK, PORTAL_ROWS, PORTAL_SOURCE_PALETTE } from './core';
import { atlasRamp, placeholderTexture, portalLevel } from './assets';
import { createPortalDroplets as dropletsOn } from './geometry';
import { faceOn, faceUniforms, portalUpdate, takeAtlas } from './shared';

const f = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const v3 = (c) => `vec3(${c.map(f).join(', ')})`;

// The noise, the flipbook, the fluid and the paint, shared by both stages.
export const PORTAL_FACE_GLSL = /* glsl */ `
#define SW_HALF ${f(PORTAL_HALF)}
#define SW_FRAMES ${f(PORTAL_FRAMES)}
#define SW_COLS ${f(PORTAL_COLS)}
#define SW_ROWS ${f(PORTAL_ROWS)}
#define SW_FPS ${f(PORTAL_FPS)}
#define SW_FLOW ${f(PORTAL_FLOW_TOP / PORTAL_HALF)}
#define SW_KNEE ${f(PEAK_KNEE)}
#define SW_CEIL ${f(PORTAL_PEAK)}
${PORTAL_SOURCE_PALETTE.map((s, i) => `const vec3 SW_G${i} = ${v3(s.linear)};`).join('\n')}
${PORTAL_BLUE_PALETTE.map((s, i) => `const vec3 SW_B${i} = ${v3(s.linear)};`).join('\n')}
// (no sine: a hash of one that stays the same number on every compiler, however large its argument)
float sw_hash(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float sw_hash1(float n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
float sw_noise(vec2 p) {
  vec2 i = floor(p), q = fract(p);
  q = q * q * (3.0 - 2.0 * q);
  return mix(mix(sw_hash(i), sw_hash(i + vec2(1.0, 0.0)), q.x), mix(sw_hash(i + vec2(0.0, 1.0)), sw_hash(i + vec2(1.0, 1.0)), q.x), q.y);
}
float sw_fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) { s += a * sw_noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return s;
}
vec2 sw_rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
// frame i's cell: the atlas's first row is its top
vec2 sw_cell(float i, vec2 luv) {
  luv = clamp(luv, vec2(0.003), vec2(0.997));
  float c = mod(i, SW_COLS);
  float r = floor(i / SW_COLS);
  return vec2((c + luv.x) / SW_COLS, 1.0 - (r + 1.0 - luv.y) / SW_ROWS);
}
// the frames either side of t, and how far between (core.js's flipbookAt, at the door's own phase and pace)
vec3 sw_frame(float t, float seed) {
  float fr = t * SW_FPS * (0.92 + 0.16 * fract(seed * 0.7548777)) + fract(seed * 0.6180339) * SW_FRAMES;
  float a = mod(floor(fr), SW_FRAMES);
  return vec3(a, mod(a + 1.0, SW_FRAMES), fract(fr));
}
// the face's own turn: the door's angle, a caller's spin, and the wind-up as it opens
float sw_turn(float seed, float spin, float open) { return seed * 2.39996 + spin + (1.0 - open) * 5.0; }
// the fluid before its atlas has come: relief, mask, pigment, glint
vec4 sw_proc(vec2 o, float t, float seed) {
  float r = length(o);
  float a = r > 1e-5 ? atan(o.y, o.x) : 0.0;
  vec2 ring = vec2(cos(a), sin(a));
  float lump = (sw_fbm(ring * 1.6 + vec2(seed * 3.1, t * 0.35)) - 0.5) * 0.34 + pow(sw_noise(ring * 3.4 + vec2(seed, t * 0.3)), 4.0) * 0.2;
  float d = r / (1.0 + lump);
  float mask = 1.0 - smoothstep(0.86, 1.04, d);
  float wind = -3.15 * log(d + 0.08);
  vec2 w = sw_rot(o, wind - t * 1.6);
  float n1 = sw_fbm(w * 2.4 + seed);
  float n2 = sw_fbm(w * 6.0 - seed + n1 * 1.5);
  float arm = 0.5 + 0.5 * sin(3.0 * (a + wind - t * 1.6) + (n1 - 0.5) * 4.0);
  float pig = clamp(arm * 0.55 + n1 * 0.3 + n2 * 0.3 - 0.1, 0.0, 1.0);
  pig = max(pig, 1.0 - smoothstep(0.0, 0.2, d));
  return vec4(pow(mask, 0.45) * (0.38 + 0.45 * pig), mask, pig * mask, clamp(pow(n2, 5.0) * 2.0 * mask, 0.0, 1.0));
}
// the show's six colours, eased one into the next (blue: the same stops in blue)
vec3 sw_stop(int i, float blue) {
  if (i == 0) return mix(SW_G0, SW_B0, blue);
  if (i == 1) return mix(SW_G1, SW_B1, blue);
  if (i == 2) return mix(SW_G2, SW_B2, blue);
  if (i == 3) return mix(SW_G3, SW_B3, blue);
  if (i == 4) return mix(SW_G4, SW_B4, blue);
  return mix(SW_G5, SW_B5, blue);
}
vec3 sw_ramp(float x, float blue) {
  vec3 c = mix(sw_stop(0, blue), sw_stop(1, blue), smoothstep(0.0, 0.26, x));
  c = mix(c, sw_stop(2, blue), smoothstep(0.26, 0.5, x));
  c = mix(c, sw_stop(3, blue), smoothstep(0.5, 0.74, x));
  c = mix(c, sw_stop(4, blue), smoothstep(0.74, 0.9, x));
  return mix(c, sw_stop(5, blue), smoothstep(0.9, 1.0, x));
}
// the shoulder (core.js's softPeak): the brightest channel eased under the ceiling, the hue kept
vec3 sw_peak(vec3 c) {
  float peak = max(c.r, max(c.g, c.b));
  if (peak <= SW_KNEE) return c;
  float span = SW_CEIL - SW_KNEE;
  return c * (SW_KNEE + span * (1.0 - exp(-(peak - SW_KNEE) / span))) / peak;
}
`;

const FACE_UNIFORMS = /* glsl */ `
uniform sampler2D uSwirl, uFlow;
uniform float uTime, uOpen, uSeed, uBlue, uSurge, uBurp, uSpin, uArc, uStrike, uFade, uFlash, uRadius, uDepth, uTexel, uHasAtlas;
`;

const FACE_VERT = /* glsl */ `
${FACE_UNIFORMS}
${PORTAL_FACE_GLSL}
varying vec2 vUv;
varying vec3 vView, vNrm, vTx, vTy;
void main() {
  vUv = uv;
  float open = clamp(uOpen, 0.0, 1.0);
  float swell = 1.0 + uSurge * 0.06 + sin(uBurp * 3.14159) * 0.06;
  vec2 o0 = (uv * 2.0 - 1.0) * SW_HALF / swell;
  vec2 o = sw_rot(o0, -sw_turn(uSeed, uSpin, open));
  vec2 luv = o / (2.0 * SW_HALF) + 0.5;
  vec3 fr = sw_frame(uTime, uSeed);
  float ra = mix(texture2D(uSwirl, sw_cell(fr.x, luv)).r, texture2D(uSwirl, sw_cell(fr.y, luv)).r, fr.z);
  float rp = uHasAtlas < 0.999 ? sw_proc(o, uTime, uSeed).r : 0.0;
  float rel = mix(rp, ra, uHasAtlas);
  // the relief, eased to nothing past the lip (the drops stay round at a slant), and a wave round the lip
  float dN = length(o0);
  float taper = 1.0 - smoothstep(0.92, 1.1, dN);
  float ang = dN > 1e-5 ? atan(o0.y, o0.x) : 0.0;
  float wave = (sin(ang * 5.0 + uTime * 3.1) * 0.5 + sin(ang * 9.0 - uTime * 4.3) * 0.25) * exp(-(dN - 1.0) * (dN - 1.0) / 0.012) * (1.0 - smoothstep(1.0, 1.16, dN));
  vec3 p = position;
  p.z += ((rel - 0.45) * uDepth * taper * (1.0 + uSurge * 0.6) + wave * 0.03) * uRadius / SW_HALF;
  p *= open;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vView = mv.xyz;
  vNrm = normalize(normalMatrix * normal);
  vTx = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
  vTy = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
  gl_Position = projectionMatrix * mv;
}`;

// the optical flow between two frames: each sampled where the goo was, or will be
export const PORTAL_GOO_GLSL = /* glsl */ `
vec3 sw_goo(vec2 luv, float fa, float fb, float k, out float glint) {
  vec3 fl = texture2D(uFlow, sw_cell(fa, luv)).rgb;
  vec2 vel = (fl.rg - 0.5) * SW_FLOW;
  vec3 A = texture2D(uSwirl, sw_cell(fa, luv - vel * k)).rgb;
  vec3 B = texture2D(uSwirl, sw_cell(fb, luv + vel * (1.0 - k))).rgb;
  glint = mix(fl.b, texture2D(uFlow, sw_cell(fb, luv)).b, k);
  return mix(A, B, k);
}
// lightning: three forked threads from near the eye toward the lip, a new set each strike
vec2 sw_bolts(vec2 o, float d, float strike) {
  float a = d > 1e-5 ? atan(o.y, o.x) : 0.0;
  float bolt = 0.0, halo = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float b0 = sw_hash1(strike * 91.7 + fi * 5.3) * 6.2832;
    float jag = (sw_noise(vec2(d * 9.0 + fi * 3.1, strike * 40.0 + fi)) - 0.5) * 0.9 + (sw_noise(vec2(d * 23.0 + fi, strike * 17.0 + fi * 2.0)) - 0.5) * 0.35;
    float da = abs(mod(a + d * 1.2 - b0 - jag + 3.14159, 6.2832) - 3.14159) * d;
    float reach = 0.55 + 0.45 * sw_hash1(strike * 13.1 + fi);
    float on = smoothstep(0.08, 0.16, d) * (1.0 - smoothstep(reach - 0.1, reach, d));
    bolt = max(bolt, exp(-da * da * 9000.0) * on);
    halo = max(halo, exp(-da * da * 500.0) * on);
  }
  return vec2(bolt, halo);
}`;

// The face flat, for a full-screen pass or any shader of its own: premultiplied
// linear light, its lip at |o| = 1, opaque inside the liquid and a close glow
// added round it. The host declares `uniform sampler2D uSwirl, uFlow;` (or
// takes PORTAL_FACE_SAMPLER_GLSL whole) and hands the atlas in as the face
// materials do; `hasAtlas` 0 draws the procedural fluid alone.
export const PORTAL_FACE_2D_GLSL = /* glsl */ `
vec4 portalFace2D(vec2 o0, float t, float seed, float spin, float blue, float hasAtlas) {
  float r0 = length(o0);
  if (r0 > SW_HALF) return vec4(0.0);
  vec2 o = sw_rot(o0, -(seed * 2.39996 + spin));
  vec3 fr = sw_frame(t, seed);
  float glint;
  vec3 S = sw_goo(o / (2.0 * SW_HALF) + 0.5, fr.x, fr.y, fr.z, glint);
  if (hasAtlas < 0.999) {
    vec4 P = sw_proc(o, t, seed);
    S = mix(P.rgb, S, hasAtlas);
    glint = mix(P.a, glint, hasAtlas);
  }
  float alpha = smoothstep(0.10, 0.34, S.g);
  float pig = pow(clamp(S.b + 0.16 * glint, 0.0, 1.0), 0.8);
  vec3 hot = sw_stop(5, blue);
  vec3 col = sw_ramp(pig, blue) * (0.62 + 0.5 * smoothstep(0.12, 0.88, S.r)) * 1.15;
  col += mix(sw_stop(3, blue), hot, smoothstep(0.3, 0.8, pig)) * glint * glint * 0.6;
  col += hot * exp(-dot(o0, o0) / 0.014) * 0.9;
  col = sw_peak(col);
  float halo = (smoothstep(0.0, 0.14, S.g) * 0.55 + exp(-max(r0 - 1.0, 0.0) * 6.0) * 0.22) * (1.0 - smoothstep(SW_HALF * 0.82, SW_HALF, r0)) * (1.0 - alpha);
  return vec4(col * alpha + mix(sw_stop(2, blue), sw_stop(3, blue), 0.35) * 0.55 * halo, max(alpha, halo * 0.3));
}`;
export const PORTAL_FACE_SAMPLER_GLSL = /* glsl */ `
uniform sampler2D uSwirl, uFlow;
${PORTAL_FACE_GLSL}
${PORTAL_GOO_GLSL}
${PORTAL_FACE_2D_GLSL}
`;

const OUTPUT = (light) =>
  light
    ? ''
    : /* glsl */ `
  if (gl_FragColor.a > 0.0) gl_FragColor.rgb /= gl_FragColor.a;
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;`;

const FACE_FRAG = (light) => /* glsl */ `
${FACE_UNIFORMS}
${PORTAL_FACE_GLSL}
${PORTAL_GOO_GLSL}
varying vec2 vUv;
varying vec3 vView, vNrm, vTx, vTy;
void main() {
  float open = clamp(uOpen, 0.0, 1.0);
  float swell = 1.0 + uSurge * 0.06 + sin(uBurp * 3.14159) * 0.06;
  vec2 o0 = (vUv * 2.0 - 1.0) * SW_HALF / swell;
  float r0 = length(o0);
  float turn = sw_turn(uSeed, uSpin, open);
  vec2 o = sw_rot(o0, -turn);
  vec2 luv = o / (2.0 * SW_HALF) + 0.5;
  vec3 fr = sw_frame(uTime, uSeed);
  float glint;
  vec3 S = sw_goo(luv, fr.x, fr.y, fr.z, glint);
  // the relief's slope, two and a half texels either way on the nearer frame, for the wet normal
  float e = 2.5 * uTexel;
  vec2 ex = vec2(e, 0.0), ey = vec2(0.0, e);
  vec2 slope = vec2(
    texture2D(uSwirl, sw_cell(fr.x, luv + ex)).r - texture2D(uSwirl, sw_cell(fr.x, luv - ex)).r,
    texture2D(uSwirl, sw_cell(fr.x, luv + ey)).r - texture2D(uSwirl, sw_cell(fr.x, luv - ey)).r
  ) / (2.0 * e) * uHasAtlas;
  if (uHasAtlas < 0.999) {
    vec4 P = sw_proc(o, uTime, uSeed);
    S = mix(P.rgb, S, uHasAtlas);
    glint = mix(P.a, glint, uHasAtlas);
  }
  float relief = S.r;
  float alpha = smoothstep(0.10, 0.34, S.g);
  // (the pigment as Houdini's own look-dev reads it: lifted by the glint, its middle eased up a little so the body is green and the pockets stay dark)
  float pig = pow(clamp(S.b + 0.16 * glint, 0.0, 1.0), 0.8);

  // wet liquid: the funnel's normal bent by the relief, a clearcoat glint off a light over the lens, a sheen at grazing angles
  vec2 g = sw_rot(slope, turn) * uDepth / (2.0 * SW_HALF) * 1.2;
  vec3 N = normalize(vNrm - vTx * g.x - vTy * g.y);
  N = gl_FrontFacing ? N : -N;
  vec3 V = normalize(-vView);
  vec3 H = normalize(normalize(vec3(-0.35, 0.55, 0.76)) + V);
  float ndh = max(dot(N, H), 0.0);
  float spec = pow(ndh, 90.0) * 1.1 + pow(ndh, 16.0) * 0.12;
  float fres = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 4.0);

  vec3 hot = sw_stop(5, uBlue);
  vec3 col = sw_ramp(pig, uBlue) * (0.62 + 0.5 * smoothstep(0.12, 0.88, relief)) * 1.15;
  // (a glint in a pocket is the chartreuse of the goo round it; on a crest, its heat)
  vec3 shine = mix(sw_stop(3, uBlue), mix(hot, vec3(1.0), 0.15), smoothstep(0.3, 0.8, pig));
  col += shine * glint * glint * 0.6;
  col += shine * spec * (0.12 + 0.5 * glint + 0.55 * smoothstep(0.45, 0.85, relief));
  col += sw_stop(3, uBlue) * fres * 0.4;
  col += hot * exp(-dot(o0, o0) / 0.014) * (0.9 + uSurge * 0.8);
  // the ring that runs out with whatever came through, and the lightning
  float sd = (r0 - uBurp * 1.7) * 13.0;
  float shock = exp(-sd * sd) * (1.0 - uBurp);
  col += hot * shock * 1.4;
  if (uArc > 0.0) {
    vec2 b = sw_bolts(o0, r0, uStrike);
    col += (sw_stop(3, uBlue) * b.y * 0.8 + hot * b.x * 2.0) * uArc;
  }
  col = mix(col, hot * 1.2, uFlash);
  col = sw_peak(col);

  // outside the liquid: a close fall of its own light, never a fog, gone by the face's edge
  float out_ = max(r0 - 1.0, 0.0);
  float halo = (smoothstep(0.0, 0.14, S.g) * 0.55 + exp(-out_ * 6.0) * 0.22 * (1.0 + uSurge * 0.9 + uArc * 0.4) + shock * 0.6)
    * (1.0 - smoothstep(SW_HALF * 0.82, SW_HALF, r0 * swell)) * (1.0 - alpha);
  vec3 rgb = col * alpha + mix(sw_stop(2, uBlue), sw_stop(3, uBlue), 0.35) * 0.55 * halo;
  float a = max(alpha, halo * 0.3);
  rgb *= uFade;
  a *= uFade;
  if (a < 0.004) discard;
  gl_FragColor = vec4(rgb, a);
  ${OUTPUT(light)}
}`;

const DROP_VERT = /* glsl */ `
varying vec3 vView, vNrm;
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_INSTANCING
  p = instanceMatrix * p;
  n = mat3(instanceMatrix) * n;
  #endif
  vec4 mv = modelViewMatrix * p;
  vView = mv.xyz;
  vNrm = normalize(normalMatrix * n);
  gl_Position = projectionMatrix * mv;
}`;

// a globule of the goo: its glowing acid-lime heart, a dark emerald rim where it turns away, a wet glint
const DROP_FRAG = (light) => /* glsl */ `
uniform float uBlue, uFade;
${PORTAL_FACE_GLSL}
varying vec3 vView, vNrm;
void main() {
  vec3 N = normalize(vNrm);
  vec3 V = normalize(-vView);
  float fres = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.2);
  vec3 col = mix(mix(sw_stop(3, uBlue), sw_stop(4, uBlue), 0.5) * 1.15, sw_stop(1, uBlue) * 0.7, fres);
  vec3 H = normalize(normalize(vec3(-0.35, 0.55, 0.76)) + V);
  col += sw_stop(5, uBlue) * pow(max(dot(N, H), 0.0), 70.0) * 1.3;
  gl_FragColor = vec4(sw_peak(col) * uFade, uFade);
  ${OUTPUT(light)}
}`;

// the one shader material the portal’s face and its drops are drawn with
const shader = ({ vertexShader, fragmentShader, uniforms, depthWrite = false, side = THREE.DoubleSide }) =>
  new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, premultipliedAlpha: true, depthWrite, side, toneMapped: false });

export function createPortalFaceMaterial({ atlas = true, light = true, blue = false, depthWrite = false, level, radius = 1, depth = 0.16, seed = 0, side, aliases = null, renderer = null } = {}) {
  const lvl = portalLevel(level);
  const ramp = atlasRamp();
  const uniforms = {
    ...faceUniforms((value) => ({ value }), { blue, radius, depth, seed }),
    uSwirl: { value: placeholderTexture() },
    uFlow: { value: placeholderTexture() },
    uTexel: { value: 1 / 512 },
    uHasAtlas: ramp,
  };
  for (const [k, name] of Object.entries(aliases ?? {})) uniforms[k] = uniforms[name];
  const material = shader({ vertexShader: FACE_VERT, fragmentShader: FACE_FRAG(light), uniforms, depthWrite, side });
  const stop = !atlas ? () => {} : takeAtlas(lvl, renderer, (set) => {
    uniforms.uSwirl.value = set.swirl;
    uniforms.uFlow.value = set.flow;
    uniforms.uTexel.value = 1 / set.cell;
  }, ramp);
  return {
    material,
    uniforms,
    update: portalUpdate(uniforms),
    dispose() {
      stop();
      material.dispose();
    },
  };
}

export function createPortalDroplets({ light = true, blue = false, uniforms = null, ...opts } = {}) {
  const u = { uBlue: uniforms?.uBlue ?? { value: blue ? 1 : 0 }, uFade: uniforms?.uFade ?? { value: 1 } };
  const material = shader({ vertexShader: DROP_VERT, fragmentShader: DROP_FRAG(light), uniforms: u, side: THREE.FrontSide });
  const d = dropletsOn({ ...opts, blue, material });
  return { ...d, material, dispose: () => (d.dispose(), material.dispose()) };
}

export const createPortalFace = (opts = {}) => faceOn(createPortalFaceMaterial, createPortalDroplets, opts);
