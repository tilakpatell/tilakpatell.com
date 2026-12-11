// The Rick and Morty crossings, as one picture (crossing.js has their
// numbers, scene.js draws it full screen behind the ship and the traffic).
// The show’s art, as the Curve draws it (curve/look.js): flat colour in a
// few tones, black ink round things, no glow but the goo’s own lime.
//
// In (uHome 0), the Curve Rift to the Central Finite Curve:
//   the pull    the map’s own portal (lib/three/rickPortal.js) swells over
//               the screen, the page round it
//               going dark green, lines of suction drawn in toward it as a
//               cartoon draws them, and the goo fills the view
//   inside      the goo gulps open from the eye onto a flume through the
//               Curve: walls of goo wound round in flat bands and inked, a
//               hoop of lime rushing at you now and then, and the walled-off
//               realities (curve/bubbles.js’s palettes: Cronenberg pink,
//               pizza, mustard, blue and the void) going by on the walls;
//               the flume bends as it goes, the Curve being a curve
//   out         a portal opens in the far end and spits you out: its lip of
//               goo goes out past the corners, inked, and blobs of goo fly
//               past the lens
//
// Home (uHome 1), Rick’s portal home, out of the Curve to the map:
//   the pull    the same portal, the same goo
//   inside      out through the Curve’s wall: its bubbles rush past you and
//               thin out into the plain black of the universe, crisp stars
//               in it, and in the middle Rick’s portal on the map, small,
//               coming on
//   out         splat: the portal stretches, snaps and you’re through, its
//               lip and its drips going past the edges onto the map
//
// Uniforms as crossingGate.js’s: uView, uTime, uMouth, uJoin, uIn, uOut,
// uHome, uSeed; and uSee (crossing.js’s seeAt): how much of the page’s own
// portal shows through this one’s goo, where the map dived into its own
// (the owner: “just use the map one”), the gulp opening in the map’s goo.
// Premultiplied colour over a clear canvas.

import { RICK_PORTAL_GLSL, RICK_PORTAL_REACH } from '../../lib/three/rickPortal';

// the realities on the Curve’s wall, as curve/bubbles.js paints them (sRGB:
// its two tones and its rim each); crossing.test.js holds them to that table
export const REALITIES = Object.freeze([
  ['#e0708a', '#9c2f52', '#ffd0dc'],
  ['#f29a38', '#c8432a', '#ffe2a8'],
  ['#f2d24a', '#a8862a', '#fff4b8'],
  ['#5ab8f0', '#2a5fae', '#d0f0ff'],
  ['#2a2440', '#08060f', '#ffffff'],
]);
const vec3Of = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return `vec3(${(((n >> 16) & 255) / 255).toFixed(3)}, ${(((n >> 8) & 255) / 255).toFixed(3)}, ${((n & 255) / 255).toFixed(3)})`;
};
const pick = (k) => REALITIES.map((p, i) => `${i ? '  else ' : '  '}if (i < ${i}.5) return ${vec3Of(p[k])};`).join('\n');

export const RIFT_FRAG = /* glsl */ `
uniform vec2 uView;
uniform float uTime;
uniform float uMouth;
uniform vec2 uEye;
uniform float uShot;
uniform vec2 uFrameX;
uniform vec2 uFrameY;
uniform float uJoin;
uniform float uSee;
uniform float uIn;
uniform float uOut;
uniform float uHome;
uniform float uSeed;
uniform float uFaceTime;
uniform float uFaceSeed;
uniform float uFaceSpin;
uniform vec4 uFaceEffect;
${RICK_PORTAL_GLSL}
const float PI = 3.14159265;
const vec3 INK = vec3(0.02, 0.035, 0.02);
const vec3 DEEP = vec3(0.06, 0.23, 0.07);
const vec3 BODY = vec3(0.36, 0.74, 0.14);
const vec3 LIME = vec3(0.64, 0.92, 0.24);
const vec3 PALE = vec3(0.86, 1.0, 0.46);

vec3 tone(float i) {
${pick(0)}
  return vec3(1.0);
}
vec3 shade(float i) {
${pick(1)}
  return vec3(0.0);
}
vec3 rimOf(float i) {
${pick(2)}
  return vec3(1.0);
}

// A reality on the Curve's wall: a disc of another dimension's swirl in two
// flat tones, a pale rim, a highlight, and an ink line round it. o: in its
// radii. Premultiplied.
vec4 reality(vec2 o, float i, float seed) {
  float r = length(o);
  float sw = rf_fbm(rf_rot(o, uTime * 0.7 + seed * 6.0 + r * 2.5) * 2.2 + seed * 10.0);
  vec3 c = mix(shade(i), tone(i), step(0.47, sw));
  c = mix(c, rimOf(i), step(0.78, r));
  c = mix(c, vec3(1.0), step(length(o - vec2(-0.36, 0.4)), 0.17) * 0.9);
  c = mix(c, INK, step(0.9, r));
  float a = step(r, 1.0);
  return vec4(c * a, a);
}

// the show's goo in flat bands, n a noise in 0 … 1: three tones and the ink between them
vec3 gooBands(float n, float inkW) {
  vec3 c = n < 0.42 ? DEEP : n < 0.56 ? BODY : n < 0.68 ? LIME : PALE;
  float line = max(max(smoothstep(inkW, 0.0, abs(n - 0.42)), smoothstep(inkW, 0.0, abs(n - 0.56))), smoothstep(inkW, 0.0, abs(n - 0.68)));
  return mix(c, INK, line);
}

// the flume through the Curve, looked down
vec3 flume(vec2 d) {
  float r = length(d) + 1e-4;
  float a = atan(d.y, d.x);
  float depth = 0.42 / r;
  float z = depth + uTime * 3.0;
  float wind = a + depth * 0.32 + uTime * 0.55;
  vec2 round = vec2(cos(wind), sin(wind));
  float n = rf_fbm(round * 1.6 + vec2(0.0, z * 0.45) + uSeed);
  vec3 c = gooBands(n, 0.012 + 0.01 * r);
  // hoops of lime rushing at you, inked: each at its own depth, drawn a
  // width on the screen (a width down the flume grew to fill the view as one went by)
  float flow = uTime * 3.0;
  float k0 = floor((z - 0.5 / 0.22) * 0.22);
  for (int j = 0; j < 2; j++) {
    float hz = (k0 + float(j) + 0.5) / 0.22 - flow;
    if (hz > 0.05) {
      float hr = 0.42 / hz;
      float w = 0.01 + 0.025 * min(hr, 1.5);
      float dist = abs(r - hr);
      c = mix(c, LIME, step(dist, w));
      c = mix(c, INK, step(w, dist) * step(dist, w + 0.006 + 0.005 * min(hr, 1.5)));
    }
  }
  // the realities going by: one in some cells round the flume and down it,
  // each a round disc facing you, its size by how near it is
  float K = 7.0;
  vec2 g = vec2((a / (2.0 * PI) + 0.5) * K, z * 0.7);
  vec2 cellId = floor(g);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 id = cellId + vec2(float(i), float(j));
      vec2 idw = vec2(mod(id.x, K), id.y);
      float h = rf_hash(idw + uSeed * 1.7);
      if (h <= 0.42) continue;
      vec2 jit = (vec2(rf_hash(idw + 2.3), rf_hash(idw + 5.9)) - 0.5) * 0.5;
      float ca = ((id.x + 0.5 + jit.x) / K - 0.5) * 2.0 * PI - depth * 0.0;
      float cz = (id.y + 0.5 + jit.y) / 0.7 - flow;
      if (cz < 0.12) continue;
      float cr = 0.42 / cz;
      vec2 cp = vec2(cos(ca), sin(ca)) * cr;
      float size = 0.3 * min(cr, 1.6) * (0.75 + 0.5 * rf_hash(idw + 8.1));
      vec2 o = (d - cp) / size;
      if (dot(o, o) > 1.0) continue;
      vec4 b = reality(o, floor(fract(h * 7.7) * 4.999), h * 13.0);
      c = c * (1.0 - b.a) + b.rgb;
    }
  }
  return c;
}

// the plain black of the universe outside the Curve, its crisp stars
vec3 space(vec2 p, float s) {
  vec3 c = vec3(0.01, 0.012, 0.022);
  vec2 g = p * 48.0;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float star = step(0.93, rf_hash(id + 4.0)) * step(length(f), 0.08 + 0.06 * rf_hash(id));
  return c + vec3(1.0, 0.98, 0.9) * star;
}

// out through the Curve's wall: its realities rushing past, thinning out
// into the plain black (three layers at their own depths, each coming on and
// gone past the lens, its bubbles scattered, fewer the further out you are)
vec4 wallPast(vec2 p, float s) {
  vec4 col = vec4(0.0);
  float thin = exp(-s / 1.4);
  for (int L = 0; L < 3; L++) {
    float l = float(L);
    float k = fract(s * 0.42 + l / 3.0);
    float round = floor(s * 0.42 + l / 3.0);
    float zoom = exp(k * 2.8) * 0.4;
    vec2 q = p / zoom * 2.0 + vec2(l * 3.7, l * 1.9);
    vec2 cellId = floor(q);
    float fade = smoothstep(0.0, 0.2, k) * smoothstep(1.0, 0.8, k);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 id = cellId + vec2(float(i), float(j));
        float h = rf_hash(id + l * 17.0 + round * 3.1);
        if (h > 0.5 * thin + 0.06) continue;
        vec2 at = id + 0.5 + (vec2(rf_hash(id + 1.3 + round), rf_hash(id + 4.1 + round)) - 0.5) * 0.8;
        float size = 0.18 + 0.22 * rf_hash(id + 6.7 + l);
        vec2 o = (q - at) / size;
        if (dot(o, o) > 1.0) continue;
        vec4 b = reality(o, floor(fract(h * 13.7) * 4.999), h * 11.0) * fade;
        col = col * (1.0 - b.a) + b;
      }
    }
  }
  return col;
}

// a splat of goo on the lens: a lumpy blob, inked, a highlight on it; i its number
vec4 splat(vec2 p, vec2 at, float size, float i) {
  vec2 o = (p - at) / size;
  float a = atan(o.y, o.x);
  float edge = 1.0 + 0.2 * (rf_noise(vec2(cos(a), sin(a)) * 2.0 + i * 3.3) - 0.5) + 0.07 * sin(a * 6.0 + i);
  float d = length(o) / edge;
  vec3 c = mix(BODY, LIME, step(0.5, rf_noise(o * 2.0 + i)));
  c = mix(c, PALE, step(length(o - vec2(-0.32, 0.32)), 0.2));
  c = mix(c, INK, step(0.88, d));
  return vec4(c, 1.0) * step(d, 1.0);
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uView) / (0.5 * uView.y) - uEye;
  float r = length(p);
  float a = atan(p.y, p.x);
  float corner = length(vec2(uView.x / uView.y, 1.0));
  float s = max(uIn, 0.0);

  // The projected lip and its live paint continue from the page, where and
  // as the page's own portal shows (uFrameX and uFrameY the screen into its
  // own frame, crossing.js’s frameOf: the map's Rift, lopsided and turned to
  // the camera, sectorPortals.js's onScreen; going home, the Curve’s own
  // portal as it draws it); handed none, an upright oval
  // (crossingScene.js's RIFT_OVAL)
  vec2 qh = p / uMouth;
  vec2 qf = vec2(dot(uFrameX, qh), dot(uFrameY, qh));
  vec4 goo = vec4(0.0);
  if (uIn < 0.45 && dot(qf, qf) < ${RICK_PORTAL_REACH} * ${RICK_PORTAL_REACH}) {
    goo = rickPortalDisplay(rickPortalFace(qf, uFaceTime, uFaceSeed, ${RICK_PORTAL_REACH}, uFaceEffect.x, uFaceSpin, uFaceEffect.y, uFaceEffect.z, uFaceEffect.w));
  }

  // inside it, once you're in: the goo gulps open from the eye
  float gulp = uIn < 0.0 ? 0.0 : corner * 1.4 * smoothstep(0.0, 0.45, uIn);
  // Follow the flume's vanishing point. The exit is the same painted face
  // in the Curve and in space; its middle opens as we fly through it.
  vec2 bend = 0.16 * vec2(sin(uTime * 0.5 + uSeed), cos(uTime * 0.37 + uSeed));
  vec2 farP = p - bend * (1.0 - uOut) * (1.0 - uHome);
  float eye = 0.07 + 0.05 * (1.0 - exp(-s / 2.5));
  float m = eye * pow((corner * 1.9) / eye, pow(uOut, 1.3));
  vec2 exitUV = farP / (m * vec2(0.86, 1.0));
  vec3 far = vec3(0.0);
  if (uIn >= 0.0) {
    far = uHome < 0.5 ? flume(farP) : space(p, s);
    if (uHome > 0.5) {
      vec4 w = wallPast(p, s);
      far = far * (1.0 - w.a) + w.rgb;
    }
    if (dot(exitUV, exitUV) < ${RICK_PORTAL_REACH} * ${RICK_PORTAL_REACH}) {
      vec4 face = rickPortalDisplay(rickPortal(exitUV, uFaceTime));
      far = far * (1.0 - face.a) + face.rgb;
    }
  }
  float hole = smoothstep(gulp - 0.02, gulp, r);
  // the gulp's own edge: a lumpy lip of goo, inked
  float lump = (rf_fbm(vec2(cos(a), sin(a)) * 1.8 + vec2(uTime * 0.6, uSeed)) - 0.5) * 0.25 * gulp;
  float gEdge = smoothstep(0.035, 0.0, abs(r - gulp - lump));
  // (the goo round the gulp, or the page's own showing through it, uSee; its inked edge either way)
  vec4 col = vec4(far, 1.0) * (1.0 - goo.a * hole) + goo * hole * (1.0 - uSee);
  float gInk = gEdge * step(0.001, gulp) * goo.a;
  col = col * (1.0 - gInk) + vec4(INK, 1.0) * gInk;
  // before you're in, only the goo: round it the page
  col = uIn < 0.0 ? goo * (1.0 - uSee) : col;

  // round the portal while it swells: dark green over the page, and lines of
  // suction drawn in toward it, coming on as it swells from where it joined
  // (uShot), so none are there that the page’s own portal hadn’t
  float pull = clamp((uMouth - max(0.6, uShot)) / 1.4, 0.0, 1.0);
  float outside = 1.0 - goo.a;
  float K = 46.0;
  float ang = (a / (2.0 * PI) + 0.5) * K;
  float cell = floor(ang);
  float h = rf_hash(vec2(cell, 9.0) + uSeed);
  float seg = fract(log(r) * 1.4 + uTime * (1.2 + 2.6 * pull) + h * 7.0);
  float wedge = abs(fract(ang) - 0.5) * 2.0 / (0.25 + 0.75 * seg);
  float line = step(wedge, 0.5) * step(seg, 0.6) * step(0.45, h);
  float lineInk = step(wedge, 0.75) * step(seg, 0.65) * step(0.45, h) * (1.0 - line);
  vec4 suck = vec4(DEEP * 0.4, 0.55) * pull * smoothstep(uMouth * 0.9, uMouth + 0.6, r);
  vec4 lines = vec4(PALE, 1.0) * line + vec4(INK, 1.0) * lineInk;
  lines *= pull * step(uMouth * 1.05, r);
  vec4 round = suck * (1.0 - lines.a) + lines;
  col = uIn < 0.0 ? col + round * outside : col;

  // the way out
  if (uOut > 0.0) {
    float clear = (1.0 - smoothstep(0.76, 0.84, length(exitUV))) * smoothstep(0.0, 0.22, uOut);
    col *= 1.0 - clear;
    if (uHome < 0.5) {
      // the blobs flung out past the lens
      for (int i = 0; i < 12; i++) {
        float fi = float(i);
        float ba = rf_hash(vec2(fi, 1.0) + uSeed) * 2.0 * PI;
        float br = (0.15 + 2.6 * pow(uOut, 1.2)) * (0.6 + 0.6 * rf_hash(vec2(fi, 2.0)));
        vec2 bc = vec2(cos(ba), sin(ba)) * br;
        float bs = (0.03 + 0.11 * uOut) * (0.6 + 0.8 * rf_hash(vec2(fi, 3.0)));
        float bd = length(p - bc) / bs;
        float blob = step(bd, 1.0) * (1.0 - smoothstep(0.8, 1.0, uOut));
        vec3 bcol = mix(LIME, PALE, step(length(p - bc - vec2(-0.3, 0.3) * bs), 0.3 * bs));
        bcol = mix(bcol, INK, step(0.8, bd));
        col = col * (1.0 - blob) + vec4(bcol, 1.0) * blob;
      }
    } else {
      // splat: through its lip, goo off it flung past the lens on every side
      for (int i = 0; i < 7; i++) {
        float fi = float(i);
        float k = uOut - 0.25 - 0.04 * fi;
        if (k < 0.0) continue;
        float ba = (fi + 0.5 * rf_hash(vec2(fi, 7.0) + uSeed)) * 2.0 * PI / 7.0;
        vec2 at = vec2(cos(ba), sin(ba)) * (min(m, corner) * 0.9 + corner * 1.4 * k);
        float size = (0.06 + 0.05 * rf_hash(vec2(fi, 9.0))) * (1.0 + 4.0 * k) * smoothstep(0.0, 0.06, k);
        vec4 sp = splat(p, at, max(size, 1e-3), fi) * (1.0 - smoothstep(0.7, 0.95, uOut));
        col = col * (1.0 - sp.a) + sp;
      }
    }
  }
  gl_FragColor = col * uJoin;
}
`;
