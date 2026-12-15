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
//   out         the portal at the flume’s far end (riftExit.js has where)
//               rushes up and you fly through it: a ring of goo with
//               thickness, inked and cel-shaded, turned as the flume bends,
//               the map’s own face swirling down a funnel inside it and the
//               Curve glimpsed through its eye; its lip goes out past the
//               corners and blobs of goo fly past the lens
//
// Home (uHome 1), Rick’s portal home, out of the Curve to the map:
//   the pull    the same portal, the same goo
//   inside      the same flume, its realities thinning out as you leave
//               the Curve behind
//   out         the same exit portal, plain starry space through its eye:
//               it rushes up, and splat, you’re through, its lip and its
//               drips going past the edges onto the map
//
// Uniforms as crossingGate.js’s: uView, uTime, uMouth, uJoin, uIn, uOut,
// uHome, uSeed; and uSee (crossing.js’s seeAt): how much of the page’s own
// portal shows through this one’s goo, where the map dived into its own
// (the owner: “just use the map one”), the gulp opening in the map’s goo.
// Premultiplied colour over a clear canvas.

import { RICK_PORTAL_GLSL, RICK_PORTAL_LIGHT, RICK_PORTAL_LIGHT_DISPLAY, RICK_PORTAL_REACH } from '../../lib/three/rickPortal';
import { EXIT_GLSL } from './riftExit';

import { BUBBLE_PALETTES } from '../curve/palettes';

export const REALITIES = Object.freeze(BUBBLE_PALETTES.map(({ a, b, rim }) => [a, b, rim]));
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
${RICK_PORTAL_LIGHT}
${RICK_PORTAL_LIGHT_DISPLAY}
${EXIT_GLSL}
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

// the flume through the Curve, looked down; the exit portal De down it (riftExit.js):
// nothing past it is drawn, and its light lifts the walls' tones the nearer they are to it
vec3 flume(vec2 d, float De, float s) {
  float r = length(d) + 1e-4;
  float a = atan(d.y, d.x);
  float depth = FLUME_LENS / r;
  float z = depth + uTime * 3.0;
  float wind = a + depth * 0.32 + uTime * 0.55;
  vec2 round = vec2(cos(wind), sin(wind));
  float n = rf_fbm(round * 1.6 + vec2(0.0, z * 0.45) + uSeed);
  float lit = depth / De;
  vec3 c = gooBands(n + 0.16 * smoothstep(0.62, 1.05, lit), 0.012 + 0.01 * r);
  // going home, the universe's black shows through the goo's darkest bands, its stars streaming by
  if (uHome > 0.5 && n < 0.39) {
    vec2 sg = vec2((a / (2.0 * PI) + 0.5) * 90.0, z * 6.0);
    vec2 sid = floor(sg);
    float star = step(0.9, rf_hash(sid + 7.0)) * step(length(fract(sg) - 0.5), 0.2);
    vec3 dark = vec3(0.01, 0.012, 0.022) + vec3(1.0, 0.98, 0.9) * star;
    c = mix(c, dark, 1.0 - exp(-s / 1.2));
  }
  // hoops of lime rushing at you, inked: each at its own depth, drawn a
  // width on the screen (a width down the flume grew to fill the view as one went by)
  float flow = uTime * 3.0;
  float k0 = floor((z - 0.5 / 0.22) * 0.22);
  for (int j = 0; j < 2; j++) {
    float hz = (k0 + float(j) + 0.5) / 0.22 - flow;
    if (hz > 0.05 && hz < De) {
      float hr = FLUME_LENS / hz;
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
      // (going home, fewer and fewer: the Curve left behind)
      if (h <= 0.42 + uHome * (0.2 + 0.32 * (1.0 - exp(-s / 1.5)))) continue;
      vec2 jit = (vec2(rf_hash(idw + 2.3), rf_hash(idw + 5.9)) - 0.5) * 0.5;
      float ca = ((id.x + 0.5 + jit.x) / K - 0.5) * 2.0 * PI - depth * 0.0;
      float cz = (id.y + 0.5 + jit.y) / 0.7 - flow;
      if (cz < 0.12 || cz > De * 0.92) continue;
      float cr = FLUME_LENS / cz;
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

// the Curve as its page draws it, glimpsed through the exit going in: flat
// violet space, a band of its aurora, pin stars and a reality or two
vec3 curveSpace(vec2 p) {
  float wave = p.y + 0.18 * sin(p.x * 2.3 + uTime * 0.4) + 0.05;
  vec3 c = mix(vec3(0.07, 0.04, 0.16), vec3(0.15, 0.09, 0.3), step(wave, 0.0));
  float band = step(abs(wave + 0.1), 0.045);
  c = mix(c, vec3(0.22, 0.66, 0.58), band) + (space(p, 0.0) - vec3(0.01, 0.012, 0.022)) * (1.0 - band);
  vec2 g = p * 2.2;
  vec2 id = floor(g);
  float h = rf_hash(id + 3.7);
  vec2 o = (fract(g) - 0.5 - (vec2(rf_hash(id + 1.1), rf_hash(id + 2.2)) - 0.5) * 0.3) / 0.28;
  if (h > 0.55 && dot(o, o) < 1.0) {
    vec4 b = reality(o, floor(fract(h * 9.3) * 4.999), h * 7.0);
    c = c * (1.0 - b.a) + b.rgb;
  }
  return c;
}

// The way out at the flume's far end, d from its vanishing point: a ring
// of goo De down the flume (riftExit.js), its lip R half-heights on the
// screen, turned as the flume bends (bendNow: its axis recedes that way).
// In the lip's own frame: its front a band of goo, cel-shaded in three tones
// and inked; the ring's far side showing past it (its outer side on the way
// it's turned, its inner side the other way); inside, the map's own face
// going down a funnel; in the face's eye, where it's going. Returns the
// colour and how much is cleared for the page under it (its eye, as you go
// through). Outside the lip, the flume.
vec4 exitView(vec2 d, vec2 bendNow, float De, float R, float s) {
  float g = clamp(length(bendNow) / 0.226, 0.0, 1.0);
  vec2 bu = g > 0.001 ? normalize(bendNow) : vec2(1.0, 0.0);
  vec2 bv = vec2(-bu.y, bu.x);
  vec2 q = d / R;
  vec2 qe = vec2(dot(q, bu) / (1.0 - 0.35 * g), dot(q, bv));
  float qa = atan(qe.y, qe.x);
  float wob = 0.03 * sin(qa * 5.0 + uTime * 1.3) + 0.018 * sin(qa * 11.0 - uTime * 2.1);
  float rho = length(qe) / (1.0 + wob);
  vec2 rd = qe / max(length(qe), 1e-4);
  vec2 back = vec2(0.07 + 0.36 * g, 0.0);
  float px = 2.0 / (uView.y * R); // (a pixel, in lip radii)
  float ink = min(4.5 * px, 0.09);
  // (the lip's goo thinner on its far side, the way it's turned)
  float lip = EXIT_LIP * (1.0 - 0.32 * g * rd.x);
  float hole = 1.0 - EXIT_LIP;

  // outside the lip: the flume, and the ring's outer side where it's turned
  if (rho > 1.0 + lip) {
    vec3 c = flume(d, De, s);
    float rb = length(qe - back) / ((1.0 + wob) * 0.95);
    float side = step(rb, 1.0 + EXIT_LIP);
    vec3 sc = mix(BODY, DEEP, step(1.0 + EXIT_LIP - 0.07, rb));
    sc = mix(sc, INK, step(1.0 + EXIT_LIP - ink * 1.3, rb));
    return vec4(mix(c, sc, side), 0.0);
  }

  // the lip's front: a tube of goo, lit from inside and from up left, in flat tones
  if (rho > 1.0 - lip) {
    float x = (rho - 1.0) / lip;
    vec3 nrm = vec3((bu * rd.x + bv * rd.y) * x, sqrt(max(1.0 - x * x, 0.0)));
    float lit = dot(nrm, normalize(vec3(-0.6, 0.65, 0.42))) + 0.25 * max(-x, 0.0);
    vec3 c = lit < 0.12 ? DEEP : lit < 0.5 ? BODY : lit < 0.86 ? LIME : PALE;
    c = mix(c, vec3(0.97, 1.0, 0.8), step(0.99, lit + 0.06 * sin(qa * 3.0 + uTime)));
    c = mix(c, INK, step(1.0 - ink / lip, abs(x)));
    return vec4(c, 0.0);
  }

  // inside: the ring's inner side, then the face over it
  float rb = length(qe - back) / ((1.0 + wob) * 0.8);
  vec3 c = mix(DEEP, BODY, step(rho, 1.0 - lip - 0.07));
  c = mix(c, LIME, step(rb, hole * 1.08));
  // the face, its eye set deeper the way the ring's turned: a funnel
  vec2 o = (qe - back) / (0.8 * hole);
  vec2 e = back * 1.4;
  vec2 exitUV = o - e * (1.0 - clamp(length(o), 0.0, 1.0));
  // (as light, as the map and the Curve draw their own since 2026-12-14: the place you come out into is photographed)
  vec4 face = rickPortalLightDisplay(rickPortalLight(exitUV, uFaceTime));
  c = c * (1.0 - face.a) + face.rgb;
  // rings of its throat going down into it, smaller and thinner the deeper
  float fr = length(exitUV);
  float fpx = px / (0.8 * hole);
  for (int k = 0; k < 3; k++) {
    float ph = fract(uTime * 0.5 + float(k) / 3.0);
    float rk = 0.92 * exp(-ph * 2.6);
    float lw = 0.012 * rk + fpx;
    float on = smoothstep(0.0, 0.12, ph) * (1.0 - ph) * face.a;
    c = mix(c, vec3(0.03, 0.17, 0.06), step(abs(fr - rk), lw) * on * 0.7);
  }
  // where it's going, in its eye; opening up, then all of it, as you go through
  float open = 0.16 + 0.1 * (1.0 - exp(-s / 2.0));
  open = mix(open, 2.4, smoothstep(0.06, 0.7, uOut));
  float ea = atan(exitUV.y, exitUV.x);
  float de = fr / (open * (1.0 + 0.07 * sin(ea * 5.0 - uTime * 2.0)));
  vec3 dest = uHome < 0.5 ? curveSpace(d * 0.7 + 0.3) : space(d * 0.7, 0.0);
  float inEye = step(de, 1.0);
  c = mix(c, dest, inEye);
  c = mix(c, INK, step(abs(de - 1.0), 2.2 * fpx / open) * step(0.0, 1.0 - uOut * 1.6));
  return vec4(c, inEye * smoothstep(0.12, 0.36, uOut));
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
    // (the page's own portal taken up as the page draws it: as light, through the map's film)
    goo = rickPortalLightDisplay(rickPortalLightFace(qf, uFaceTime, uFaceSeed, ${RICK_PORTAL_REACH}, uFaceEffect.x, uFaceSpin, uFaceEffect.y, uFaceEffect.z, uFaceEffect.w));
  }

  // inside it, once you're in: the goo gulps open from the eye
  float gulp = uIn < 0.0 ? 0.0 : corner * 1.4 * smoothstep(0.0, 0.45, uIn);
  // Follow the flume's vanishing point, there and home: it bends as it
  // goes, and straightens as you fly out through the exit at its end
  vec2 bend = 0.16 * vec2(sin(uTime * 0.5 + uSeed), cos(uTime * 0.37 + uSeed));
  vec2 bendNow = bend * (1.0 - uOut);
  vec2 farP = p - bendNow;
  float De = exitDepth(s, uOut, corner);
  float R = FLUME_LENS * EXIT_RING / De;
  vec3 far = vec3(0.0);
  float clear = 0.0;
  if (uIn >= 0.0) {
    vec4 ex = exitView(farP, bendNow, De, R, s);
    far = ex.rgb;
    clear = ex.a;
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
        vec2 at = vec2(cos(ba), sin(ba)) * (min(R, corner) * 0.9 + corner * 1.4 * k);
        float size = (0.06 + 0.05 * rf_hash(vec2(fi, 9.0))) * (1.0 + 4.0 * k) * smoothstep(0.0, 0.06, k);
        vec4 sp = splat(p, at, max(size, 1e-3), fi) * (1.0 - smoothstep(0.7, 0.95, uOut));
        col = col * (1.0 - sp.a) + sp;
      }
    }
  }
  gl_FragColor = col * uJoin;
}
`;
