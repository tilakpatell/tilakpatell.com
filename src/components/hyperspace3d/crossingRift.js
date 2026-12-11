// The Rick and Morty crossings, as one picture (crossing.js has their
// numbers, scene.js draws it full screen behind the ship and the traffic).
// The show’s art, as the Curve draws it (curve/look.js): flat colour in a
// few tones, black ink round things, no glow but the goo’s own lime.
//
// In (uHome 0), the Curve Rift to the Central Finite Curve:
//   the pull    the show’s portal (lib/three/swirl.js’s goo, the map’s own
//               Rick portals’) swells over the screen, the page round it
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

import { SWIRL_GLSL } from '../../lib/three/swirl';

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
${SWIRL_GLSL}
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
  float sw = sw_fbm(sw_rot(o, uTime * 0.7 + seed * 6.0 + r * 2.5) * 2.2 + seed * 10.0);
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
vec3 flume(vec2 p, float s, float leave) {
  // its far end goes round in a slow arc: the Curve curves
  vec2 bend = 0.16 * vec2(sin(uTime * 0.5 + uSeed), cos(uTime * 0.37 + uSeed));
  vec2 d = p - bend * (1.0 - leave);
  float r = length(d) + 1e-4;
  float a = atan(d.y, d.x);
  float depth = 0.42 / r;
  float z = depth + uTime * 3.0;
  float wind = a + depth * 0.32 + uTime * 0.55;
  vec2 round = vec2(cos(wind), sin(wind));
  float n = sw_fbm(round * 1.6 + vec2(0.0, z * 0.45) + uSeed);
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
      float h = sw_hash(idw + uSeed * 1.7);
      if (h <= 0.42) continue;
      vec2 jit = (vec2(sw_hash(idw + 2.3), sw_hash(idw + 5.9)) - 0.5) * 0.5;
      float ca = ((id.x + 0.5 + jit.x) / K - 0.5) * 2.0 * PI - depth * 0.0;
      float cz = (id.y + 0.5 + jit.y) / 0.7 - flow;
      if (cz < 0.12) continue;
      float cr = 0.42 / cz;
      vec2 cp = vec2(cos(ca), sin(ca)) * cr;
      float size = 0.3 * min(cr, 1.6) * (0.75 + 0.5 * sw_hash(idw + 8.1));
      vec2 o = (d - cp) / size;
      if (dot(o, o) > 1.0) continue;
      vec4 b = reality(o, floor(fract(h * 7.7) * 4.999), h * 13.0);
      c = c * (1.0 - b.a) + b.rgb;
    }
  }
  // the far end: the pale eye of the next portal, inked round
  float eye = 0.07 + 0.05 * sin(uTime * 2.0);
  c = mix(c, PALE, step(r, eye));
  c = mix(c, INK, smoothstep(0.01, 0.0, abs(r - eye)));
  return c;
}

// the plain black of the universe outside the Curve, its crisp stars
vec3 space(vec2 p, float s) {
  vec3 c = vec3(0.01, 0.012, 0.022);
  vec2 g = p * 48.0;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float star = step(0.93, sw_hash(id + 4.0)) * step(length(f), 0.08 + 0.06 * sw_hash(id));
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
        float h = sw_hash(id + l * 17.0 + round * 3.1);
        if (h > 0.5 * thin + 0.06) continue;
        vec2 at = id + 0.5 + (vec2(sw_hash(id + 1.3 + round), sw_hash(id + 4.1 + round)) - 0.5) * 0.8;
        float size = 0.18 + 0.22 * sw_hash(id + 6.7 + l);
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
  float edge = 1.0 + 0.2 * (sw_noise(vec2(cos(a), sin(a)) * 2.0 + i * 3.3) - 0.5) + 0.07 * sin(a * 6.0 + i);
  float d = length(o) / edge;
  vec3 c = mix(BODY, LIME, step(0.5, sw_noise(o * 2.0 + i)));
  c = mix(c, PALE, step(length(o - vec2(-0.32, 0.32)), 0.2));
  c = mix(c, INK, step(0.88, d));
  return vec4(c, 1.0) * step(d, 1.0);
}

// Rick’s portal as the Curve draws it (curve/portalDraw.js: the show’s two
// flat greens swirling, a bright lip, a white eye, its edge wobbling), for
// the way home, so the mouth that takes up the Curve’s own is the same
// portal. q is in mouths (its mean edge at 1); premultiplied.
vec4 curvePortal(vec2 q, float t) {
  vec2 uv = q * 0.9;
  float r = length(uv);
  float th = atan(uv.y, uv.x);
  float edge = 0.9 + 0.05 * sin(th * 7.0 + t * 4.0) + 0.03 * sin(th * 13.0 - t * 6.0);
  float w = fwidth(r);
  float disc = 1.0 - smoothstep(edge - w, edge + w, r);
  float swirl = sin(th * 2.0 + r * 10.0 - t * 5.0);
  float ws = fwidth(swirl);
  vec3 col = mix(${vec3Of('#1fae4e')}, ${vec3Of('#7dff9a')}, smoothstep(-ws, ws, swirl));
  col = mix(col, ${vec3Of('#e8ffd8')}, smoothstep(edge - 0.12 - w, edge - 0.12 + w, r));
  col = mix(col, vec3(1.0), (1.0 - smoothstep(0.1 - w, 0.1 + w, r)) * 0.7);
  return vec4(col * disc, disc);
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uView) / (0.5 * uView.y) - uEye;
  float r = length(p);
  float a = atan(p.y, p.x);
  float corner = length(vec2(uView.x / uView.y, 1.0));
  float s = max(uIn, 0.0);

  // the portal swelling over the screen: the show's goo, opaque, where and
  // as the page's own portal shows (uFrameX and uFrameY the screen into its
  // own frame, crossing.js’s frameOf: the map's Rift, lopsided and turned to
  // the camera, sectorPortals.js's onScreen; going home, the Curve’s own
  // portal, uninked, as it draws it); handed none, an upright oval
  // (crossingScene.js's RIFT_OVAL)
  vec2 qh = p / uMouth;
  vec2 qf = vec2(dot(uFrameX, qh), dot(uFrameY, qh));
  vec4 goo = uHome > 0.5 ? curvePortal(qf, uTime) : portal(qf, uTime * 1.2, 1.0, uSeed);
  // ink round its lip
  float lipD = length(qf);
  goo.rgb = mix(goo.rgb, INK, smoothstep(0.03, 0.0, abs(lipD - 1.0)) * goo.a * (1.0 - uHome));

  // inside it, once you're in: the goo gulps open from the eye
  float gulp = uIn < 0.0 ? 0.0 : corner * 1.4 * smoothstep(0.0, 0.45, uIn);
  vec3 far = uHome < 0.5 ? flume(p, s, uOut) : space(p, s);
  if (uHome > 0.5) {
    vec4 w = wallPast(p, s);
    // Rick's portal on the map, small in the middle, coming on (and on the way out over the whole view)
    float m = (0.07 + 0.05 * (1.0 - exp(-s / 2.5))) * pow(5.0 / 0.12, pow(uOut, 1.3));
    float wob = 1.0 + 0.2 * sin(uOut * 16.0) * (1.0 - uOut) * step(0.001, uOut);
    vec4 home = portal(p / (m * vec2(0.86 * wob, 1.0 / wob)), uTime * 1.3, 1.0, uSeed + 2.0);
    float hd = length(p / (m * vec2(0.86 * wob, 1.0 / wob)));
    home.rgb = mix(home.rgb, INK, smoothstep(0.04, 0.0, abs(hd - 1.0)) * home.a);
    far = far * (1.0 - w.a) + w.rgb;
    far = far * (1.0 - home.a) + home.rgb;
  }
  float hole = smoothstep(gulp - 0.02, gulp, r);
  // the gulp's own edge: a lumpy lip of goo, inked
  float lump = (sw_fbm(vec2(cos(a), sin(a)) * 1.8 + vec2(uTime * 0.6, uSeed)) - 0.5) * 0.25 * gulp;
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
  float h = sw_hash(vec2(cell, 9.0) + uSeed);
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
    if (uHome < 0.5) {
      // spat out of the portal in the far end: its lip of goo out past the corners, inked, goo flying past the lens
      float k = pow(uOut, 1.4);
      float edge = corner * 1.5 * k;
      float lp = (sw_fbm(vec2(cos(a), sin(a)) * 1.7 + vec2(uSeed, uTime)) - 0.5) * 0.3;
      float e = edge * (1.0 + lp);
      float open = step(e, r);
      float lip = step(e, r) * step(r, e + 0.06 + 0.1 * k);
      vec3 lipC = mix(LIME, PALE, step(0.5, sw_noise(vec2(a * 3.0, r * 9.0))));
      col *= open;
      col.rgb = mix(col.rgb, lipC, lip);
      col.rgb = mix(col.rgb, INK, smoothstep(0.012, 0.0, abs(r - e)) + smoothstep(0.012, 0.0, abs(r - e - 0.06 - 0.1 * k)) * lip);
      col.a = max(col.a, lip);
      // the blobs flung out past the lens
      for (int i = 0; i < 12; i++) {
        float fi = float(i);
        float ba = sw_hash(vec2(fi, 1.0) + uSeed) * 2.0 * PI;
        float br = (0.15 + 2.6 * pow(uOut, 1.2)) * (0.6 + 0.6 * sw_hash(vec2(fi, 2.0)));
        vec2 bc = vec2(cos(ba), sin(ba)) * br;
        float bs = (0.03 + 0.11 * uOut) * (0.6 + 0.8 * sw_hash(vec2(fi, 3.0)));
        float bd = length(p - bc) / bs;
        float blob = step(bd, 1.0) * (1.0 - smoothstep(0.8, 1.0, uOut));
        vec3 bcol = mix(LIME, PALE, step(length(p - bc - vec2(-0.3, 0.3) * bs), 0.3 * bs));
        bcol = mix(bcol, INK, step(0.8, bd));
        col = col * (1.0 - blob) + vec4(bcol, 1.0) * blob;
      }
    } else {
      // splat: through Rick's portal, the map inside its lip (the portal there is the map's own)
      float m = (0.07 + 0.05 * (1.0 - exp(-s / 2.5))) * pow(5.0 / 0.12, pow(uOut, 1.3));
      float wob = 1.0 + 0.2 * sin(uOut * 16.0) * (1.0 - uOut);
      float hd = length(p / (m * vec2(0.86 * wob, 1.0 / wob)));
      float clear = smoothstep(0.82, 0.78, hd) * smoothstep(0.05, 0.3, uOut);
      col *= 1.0 - clear;
      // splat: through its lip, goo off it flung past the lens on every side
      for (int i = 0; i < 7; i++) {
        float fi = float(i);
        float k = uOut - 0.25 - 0.04 * fi;
        if (k < 0.0) continue;
        float ba = (fi + 0.5 * sw_hash(vec2(fi, 7.0) + uSeed)) * 2.0 * PI / 7.0;
        vec2 at = vec2(cos(ba), sin(ba)) * (min(m, corner) * 0.9 + corner * 1.4 * k);
        float size = (0.06 + 0.05 * sw_hash(vec2(fi, 9.0))) * (1.0 + 4.0 * k) * smoothstep(0.0, 0.06, k);
        vec4 sp = splat(p, at, max(size, 1e-3), fi) * (1.0 - smoothstep(0.7, 0.95, uOut));
        col = col * (1.0 - sp.a) + sp;
      }
    }
  }
  gl_FragColor = col * uJoin;
}
`;
