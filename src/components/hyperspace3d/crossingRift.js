// The Rick and Morty crossings, as one picture (crossing.js has their
// numbers, scene.js draws it full screen behind the ship and the traffic).
// The portal is light in a photographed space (the decision of 2026-12-14),
// and so is all of the ride between its two mouths: nothing here is a flat
// tone and nothing is inked. Everything is summed as linear light and shown
// through the map’s film (lib/three/rickPortal.js’s rickPortalLightDisplay),
// the way both mouths are, so the flume meets them with no join.
//
// In (uHome 0), the Curve Rift to the Central Finite Curve:
//   the pull    the map’s own portal (lib/three/rickPortal.js) swells over
//               the screen, the page round it going dark green, streaks of
//               its light drawn in toward it, and the gas fills the view
//   inside      the gas opens from the eye onto a flume through the Curve:
//               a vortex of glowing gas wound round its walls (dense arms,
//               bright filaments on their crests, a deeper layer turning
//               between them in dark emerald pockets), a hoop of light
//               rushing at you now and then, and the walled-off realities
//               (curve/bubbles.js’s palettes: Cronenberg pink, pizza,
//               mustard, blue and the void) going by as lit glass bubbles;
//               the flume bends as it goes, the Curve being a curve
//   out         the portal at the flume’s far end (riftExit.js has where)
//               rushes up and you fly through it: a ring of the same gas,
//               bright threads along its lip, its light on the walls round
//               it, turned as the flume bends, the map’s own face down a
//               throat inside it and the Curve glimpsed through its eye;
//               its lip goes out past the corners and drops of goo fly past
//               the lens
//
// Home (uHome 1), Rick’s portal home, out of the Curve to the map:
//   the pull    the same portal, the same gas
//   inside      the same flume, its realities thinning out as you leave
//               the Curve behind, the stars showing where the gas is thin
//   out         the same exit portal, plain starry space through its eye:
//               it rushes up, and splat, you’re through, its lip and its
//               drops going past the edges onto the map
//
// Uniforms as crossingGate.js’s: uView, uTime, uMouth, uJoin, uIn, uOut,
// uHome, uSeed; and uSee (crossing.js’s seeAt): how much of the page’s own
// portal shows through this one’s gas, where the map dived into its own
// (the owner: “just use the map one”), the way in opening in the map’s gas.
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
// the gas’s own light, linear: the mouths’ (rf_light’s cool, warm and hot), with the dark emerald of its
// pockets and the chartreuse of its crests between them
const vec3 GAS_POCKET = vec3(0.008, 0.06, 0.016);
const vec3 GAS_EMERALD = vec3(0.07, 0.22, 0.03);
const vec3 GAS_WARM = vec3(0.24, 0.95, 0.2);
const vec3 GAS_CREST = vec3(0.6, 1.0, 0.06);
const vec3 GAS_HOT = vec3(0.85, 1.0, 0.7);
// (the page round the portal as it swells, display)
const vec3 DEEP = vec3(0.06, 0.23, 0.07);

// linear light as the map’s film shows it
vec3 shown(vec3 c) { return rickPortalLightDisplay(vec4(c, 1.0)).rgb; }
// (the gas eased under the mouths' own ceiling, RF_CEILING: near the lens it is still green, never a white field)
vec3 eased(vec3 c) {
  float peak = max(c.r, max(c.g, c.b));
  return c * RF_CEILING * (1.0 - exp(-peak / RF_CEILING)) / max(peak, 1e-4);
}
vec4 shownOver(vec4 b) { return vec4(shown(b.rgb / max(b.a, 1e-4)) * b.a, b.a); }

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

// A reality on the Curve's wall: a bubble of glass with another dimension
// inside it. Its swirl is seen through the glass (drawn in toward the
// middle, as a ball of it bends what is behind), lit from within in its own
// two colours; the glass gives back the flume's light at its rim, a glint
// up left and the caustic of it low on the far side. o: in its radii.
// Linear light, premultiplied.
vec4 reality(vec2 o, float i, float seed) {
  float r = length(o);
  float h = sqrt(max(1.0 - r * r, 0.0)); // (how far it bulges toward the eye)
  vec2 in_ = o * (0.62 + 0.38 * r * r);
  float sw = rf_fbm(rf_rot(in_, uTime * 0.7 + seed * 6.0 + r * 2.5) * 2.2 + seed * 10.0);
  float sw2 = rf_fbm(rf_rot(in_, -uTime * 0.4 + seed * 3.0) * 4.6 - seed * 7.0);
  vec3 c = mix(rf_paint(shade(i)), rf_paint(tone(i)), smoothstep(0.34, 0.62, sw)) * (0.55 + 0.75 * sw2);
  c *= 0.35 + 0.85 * h;
  float graze = pow(1.0 - h, 3.0);
  c += (rf_paint(rimOf(i)) * 1.25 + GAS_WARM * 0.45) * graze;
  vec2 gl = o - vec2(-0.36, 0.4);
  vec2 ca = o - vec2(0.3, -0.36);
  c += vec3(1.0, 1.0, 0.94) * exp(-dot(gl, gl) / 0.02) * 1.3;
  c += rf_paint(rimOf(i)) * exp(-dot(ca, ca) / 0.05) * 0.5;
  float a = 1.0 - smoothstep(0.92, 1.0, r);
  return vec4(c * a, a);
}

// the gas's light by how much of it there is and how hot: its dark emerald
// pockets where it is thin, green, then the pale heat of the mouth
vec3 gooLight(float heat) {
  vec3 c = mix(GAS_POCKET, GAS_EMERALD, smoothstep(0.0, 0.16, heat));
  c = mix(c, GAS_WARM, smoothstep(0.12, 0.58, heat));
  c = mix(c, GAS_HOT, smoothstep(0.75, 1.7, heat));
  return c * (0.5 + 1.2 * heat);
}

// the flume through the Curve, looked down; the exit portal De down it (riftExit.js):
// nothing past it is drawn, and the gas is hotter the nearer it is to that mouth. Linear light.
vec3 flume(vec2 d, float De, float s) {
  float r = length(d) + 1e-4;
  float a = atan(d.y, d.x);
  float depth = FLUME_LENS / r;
  if (depth > De * 2.3) return vec3(0.0); // (well inside the exit's lip, however it is turned: its throat's, exitView)
  float z = depth + uTime * 3.0;
  float wind = a + depth * 0.32 + uTime * 0.55;
  vec2 round = vec2(cos(wind), sin(wind));
  // the gas on the walls: three arms wound down it, its grain drawn out
  // along them and folded by its own turning
  vec2 q = round * 1.6 + vec2(0.0, z * 1.1) + uSeed;
  float n1 = rf_fbm(q);
  float n2 = rf_fbm(q * 2.6 + vec2(n1 * 1.6, -uTime * 0.2));
  float arm = 0.5 + 0.5 * sin(3.0 * wind + z * 0.9 + (n1 - 0.5) * 3.6);
  float gas = arm * 0.5 + n1 * 0.28 + n2 * 0.22;
  float dens = smoothstep(0.3, 0.84, gas);
  // a deeper layer between the arms, going by slower: further off
  float deep = smoothstep(0.36, 0.88, rf_fbm(rf_rot(round, 2.0) * 2.4 + vec2(uTime * 0.3, z * 0.2) - uSeed * 2.0));
  float lit = depth / De;
  float near = smoothstep(0.3, 1.05, lit);
  float heat = dens * dens * (0.42 + 0.7 * near) + 0.34 * deep * deep * (1.0 - 0.6 * dens);
  vec3 c = gooLight(heat);
  // bright filaments on the arms' crests, and a finer thread of them in the grain
  float crest = (gas - 0.74) / 0.05;
  float thread = pow(1.0 - abs(2.0 * n2 - 1.0), 7.0);
  c += GAS_CREST * (exp(-crest * crest) * 0.5 + thread * dens * 0.5) * (0.5 + 0.6 * near);
  // going home, the universe's stars show where the gas is thin, streaming by
  if (uHome > 0.5) {
    vec2 sg = vec2((a / (2.0 * PI) + 0.5) * 90.0, z * 6.0);
    vec2 sf = fract(sg) - 0.5;
    float star = step(0.9, rf_hash(floor(sg) + 7.0)) * exp(-dot(sf, sf) * 40.0);
    float thin = (1.0 - dens) * (1.0 - dens) * (1.0 - exp(-s / 1.2));
    c = c * (1.0 - 0.55 * thin) + vec3(1.0, 0.98, 0.9) * star * thin * 1.6;
  }
  // hoops of light rushing at you: each at its own depth, a bright band in
  // a soft fall of its own light, gone as it goes by the lens
  float flow = uTime * 3.0;
  float k0 = floor((z - 0.5 / 0.22) * 0.22);
  for (int j = 0; j < 2; j++) {
    float hz = (k0 + float(j) + 0.5) / 0.22 - flow;
    if (hz > 0.05 && hz < De) {
      float hr = FLUME_LENS / hz;
      float w = 0.012 + 0.03 * min(hr, 1.5);
      float dist = abs(r - hr);
      float on = smoothstep(De, De * 0.8, hz) * (1.0 - smoothstep(1.3, 2.6, hr)) * (0.75 + 0.5 * n1);
      c += mix(GAS_WARM, GAS_CREST, 0.5) * (exp(-dist * dist / (w * w)) * 0.8 + exp(-dist / (w * 5.0)) * 0.14) * on;
    }
  }
  // the realities going by: one in some cells round the flume and down it,
  // each a round bubble facing you, its size by how near it is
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
      float ca = ((id.x + 0.5 + jit.x) / K - 0.5) * 2.0 * PI;
      float cz = (id.y + 0.5 + jit.y) / 0.7 - flow;
      if (cz < 0.12 || cz > De * 0.92) continue;
      float cr = FLUME_LENS / cz;
      vec2 cp = vec2(cos(ca), sin(ca)) * cr;
      float size = 0.3 * min(cr, 1.6) * (0.75 + 0.5 * rf_hash(idw + 8.1));
      vec2 o = (d - cp) / size;
      float oo = dot(o, o);
      // (and the light it throws on the gas round it)
      if (oo > 2.6) continue;
      vec4 b = reality(o, floor(fract(h * 7.7) * 4.999), h * 13.0);
      c += rf_paint(rimOf(floor(fract(h * 7.7) * 4.999))) * exp(-max(oo - 1.0, 0.0) * 3.2) * 0.16 * (1.0 - b.a);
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

// a drop of goo, o in its radii: a bead of the gas's own green, lit from
// up left, the light through its thin edge, a glint on it. Display, premultiplied.
vec4 droplet(vec2 o) {
  float r = length(o);
  float h = sqrt(max(1.0 - r * r, 0.0));
  float lit = max(dot(vec3(o, h), normalize(vec3(-0.5, 0.6, 0.62))), 0.0);
  vec2 gl = o - vec2(-0.32, 0.34);
  vec3 c = mix(GAS_EMERALD, GAS_WARM, 0.25 + 0.75 * lit) * (0.35 + 0.8 * lit);
  c += GAS_CREST * pow(1.0 - h, 2.5) * 0.9 + vec3(1.0, 1.0, 0.9) * exp(-dot(gl, gl) / 0.03) * 1.4;
  float a = 1.0 - smoothstep(0.88, 1.0, r);
  return vec4(shown(c) * a, a);
}

// a splat of goo on the lens: a lumpy drop; i its number
vec4 splat(vec2 p, vec2 at, float size, float i) {
  vec2 o = (p - at) / size;
  float a = atan(o.y, o.x);
  float edge = 1.0 + 0.26 * (rf_noise(vec2(cos(a), sin(a)) * 1.6 + i * 3.3) - 0.5) + 0.04 * sin(a * 3.0 + i);
  return droplet(o / edge);
}

// the Curve as its page draws it, glimpsed through the exit going in:
// violet space, a band of its aurora, pin stars and a reality or two
vec3 curveSpace(vec2 p) {
  float wave = p.y + 0.18 * sin(p.x * 2.3 + uTime * 0.4) + 0.05;
  vec3 c = mix(vec3(0.07, 0.04, 0.16), vec3(0.15, 0.09, 0.3), smoothstep(0.12, -0.12, wave));
  float band = exp(-pow((wave + 0.1) / 0.06, 2.0));
  c = mix(c, vec3(0.22, 0.66, 0.58), band * 0.85) + (space(p, 0.0) - vec3(0.01, 0.012, 0.022)) * (1.0 - band);
  vec2 g = p * 2.2;
  vec2 id = floor(g);
  float h = rf_hash(id + 3.7);
  vec2 o = (fract(g) - 0.5 - (vec2(rf_hash(id + 1.1), rf_hash(id + 2.2)) - 0.5) * 0.3) / 0.28;
  if (h > 0.55 && dot(o, o) < 1.0) {
    vec4 b = shownOver(reality(o, floor(fract(h * 9.3) * 4.999), h * 7.0));
    c = c * (1.0 - b.a) + b.rgb;
  }
  return c;
}

// The way out at the flume's far end, d from its vanishing point: a ring
// of the gas De down the flume (riftExit.js), its lip R half-heights on the
// screen, turned as the flume bends (bendNow: its axis recedes that way).
// In the lip's own frame: bright threads of gas along the lip, falling off
// either side of it and onto the walls round it; the ring's far side
// showing past it the way it's turned; inside, a throat of gas going down
// to the map's own face; in the face's eye, where it's going. Returns the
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
  // (the lip's gas thinner on its far side, the way it's turned)
  float lip = EXIT_LIP * (1.0 - 0.32 * g * rd.x);
  float hole = 1.0 - EXIT_LIP;

  // the flume's walls, up to the lip
  vec3 c = flume(d, De, s);
  // inside it, the throat: the gas going down to the face, darker on the side it's turned from
  float rb = length(qe - back) / ((1.0 + wob) * 0.8);
  vec2 ring = vec2(cos(qa), sin(qa));
  float grain = rf_fbm(ring * 3.0 + vec2(rho * 4.0 - uTime * 1.6, uSeed));
  vec3 throat = gooLight(0.1 + 0.55 * smoothstep(hole * 1.35, hole * 0.85, rb) * (0.6 + 0.8 * grain));
  c = mix(c, throat, 1.0 - smoothstep(1.0 - lip, 1.0 + 0.4 * lip, rho));
  // the ring's far side, seen past the lip where it's turned
  float far = (length(qe - back) / ((1.0 + wob) * 0.95) - 1.0) / EXIT_LIP;
  c += GAS_WARM * exp(-far * far * 5.0) * 0.4 * g;
  // the lip: threads of the gas along it, in a fall of their own light, and that light on the walls
  float x = (rho - 1.0) / lip;
  float threads = 0.45 + 1.1 * rf_fbm(ring * 9.0 + vec2(uTime * 0.7, uSeed)) * rf_fbm(ring * 23.0 - vec2(uTime * 1.1, uSeed));
  c += mix(GAS_WARM, GAS_HOT, 0.45) * exp(-x * x * 2.4) * 0.9 * threads;
  c += GAS_WARM * exp(-max(rho - 1.0, 0.0) * EXIT_HALO) * 0.3;
  vec3 cd = shown(eased(c));

  // the face, its eye set deeper the way the ring's turned: a throat
  vec2 o = (qe - back) / (0.8 * hole);
  vec2 e = back * 1.4;
  vec2 exitUV = o - e * (1.0 - clamp(length(o), 0.0, 1.0));
  // (as light, as the map and the Curve draw their own since 2026-12-14: the place you come out into is
  // photographed. What it throws outside its own lip is added, over the ring's)
  vec4 face = rickPortalLightDisplay(rickPortalLight(exitUV, uFaceTime));
  cd = cd * (1.0 - face.a) + face.rgb;
  // rings of shade going down its throat, smaller and fainter the deeper
  float fr = length(exitUV);
  float fpx = px / (0.8 * hole);
  for (int k = 0; k < 3; k++) {
    float ph = fract(uTime * 0.5 + float(k) / 3.0);
    float rk = 0.92 * exp(-ph * 2.6);
    float lw = 0.03 * rk + fpx;
    float on = smoothstep(0.0, 0.12, ph) * (1.0 - ph) * face.a;
    float off = (fr - rk) / lw;
    cd *= 1.0 - 0.4 * exp(-off * off) * on;
  }
  // where it's going, in its eye; opening up, then all of it, as you go through
  float open = 0.16 + 0.1 * (1.0 - exp(-s / 2.0));
  open = mix(open, 2.4, smoothstep(0.06, 0.7, uOut));
  float ea = atan(exitUV.y, exitUV.x);
  float de = fr / (open * (1.0 + 0.07 * sin(ea * 5.0 - uTime * 2.0)));
  vec3 dest = uHome < 0.5 ? curveSpace(d * 0.7 + 0.3) : space(d * 0.7, 0.0);
  float soft = max(0.05, 3.0 * fpx / open);
  float inEye = 1.0 - smoothstep(1.0 - soft, 1.0, de);
  cd = mix(cd, dest, inEye);
  // (the eye's edge: the gas's light, thinning out as you go through)
  float brim = (de - 1.0) / (soft * 1.4);
  cd += shown(GAS_HOT) * exp(-brim * brim) * 0.55 * clamp(1.0 - uOut * 1.6, 0.0, 1.0);
  return vec4(cd, inEye * smoothstep(0.12, 0.36, uOut));
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uView) / (0.5 * uView.y) - uEye;
  float r = length(p);
  float a = atan(p.y, p.x);
  float corner = length(vec2(uView.x / uView.y, 1.0));
  float s = max(uIn, 0.0);

  // The projected lip and its live gas continue from the page, where and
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

  // inside it, once you're in: the gas opens from the eye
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
  // the way in's own edge: the mouth's gas thinning into the flume's over a
  // lumpy width, its torn edge bright with the light coming up through it
  float lump = (rf_fbm(vec2(cos(a), sin(a)) * 1.8 + vec2(uTime * 0.6, uSeed)) - 0.5) * 0.25 * gulp;
  float width = 0.02 + 0.16 * min(gulp, 1.0);
  float hole = smoothstep(gulp - width, gulp, r - lump);
  float tear = (r - lump - gulp + 0.4 * width) / (0.5 * width);
  // (the gas round the way in, or the page's own showing through it, uSee)
  vec4 col = vec4(far, 1.0) * (1.0 - goo.a * hole) + goo * hole * (1.0 - uSee);
  col.rgb += shown(mix(GAS_WARM, GAS_HOT, 0.5)) * exp(-tear * tear) * 0.5 * step(0.001, gulp) * goo.a;
  // before you're in, only the gas: round it the page
  col = uIn < 0.0 ? goo * (1.0 - uSee) : col;

  // round the portal while it swells: dark green over the page, and streaks
  // of its light drawn in toward it, coming on as it swells from where it
  // joined (uShot), so none are there that the page’s own portal hadn’t
  float pull = clamp((uMouth - max(0.6, uShot)) / 1.4, 0.0, 1.0);
  float outside = 1.0 - goo.a;
  float K = 46.0;
  float ang = (a / (2.0 * PI) + 0.5) * K;
  float cell = floor(ang);
  float h = rf_hash(vec2(cell, 9.0) + uSeed);
  float seg = fract(log(r) * 1.4 + uTime * (1.2 + 2.6 * pull) + h * 7.0);
  float wedge = abs(fract(ang) - 0.5) * 2.0 / (0.25 + 0.75 * seg);
  // (each a streak: bright at its head, toward the portal, trailing off behind and to its sides)
  float line = (1.0 - smoothstep(0.1, 0.7, wedge)) * smoothstep(0.0, 0.5, seg) * (1.0 - smoothstep(0.5, 0.66, seg)) * step(0.45, h);
  vec4 suck = vec4(DEEP * 0.4, 0.55) * pull * smoothstep(uMouth * 0.9, uMouth + 0.6, r);
  vec4 lines = vec4(shown(mix(GAS_WARM, GAS_HOT, 0.6)), 0.35) * line * 0.7;
  lines *= pull * smoothstep(uMouth * 1.0, uMouth * 1.25, r);
  vec4 round = suck * (1.0 - lines.a) + lines;
  col = uIn < 0.0 ? col + round * outside : col;

  // the way out
  if (uOut > 0.0) {
    col *= 1.0 - clear;
    if (uHome < 0.5) {
      // the drops flung out past the lens
      for (int i = 0; i < 12; i++) {
        float fi = float(i);
        float ba = rf_hash(vec2(fi, 1.0) + uSeed) * 2.0 * PI;
        float br = (0.15 + 2.6 * pow(uOut, 1.2)) * (0.6 + 0.6 * rf_hash(vec2(fi, 2.0)));
        vec2 bc = vec2(cos(ba), sin(ba)) * br;
        float bs = (0.03 + 0.11 * uOut) * (0.6 + 0.8 * rf_hash(vec2(fi, 3.0)));
        // (drawn out along the way it flies)
        vec2 bo = rf_rot(p - bc, -ba) / (bs * vec2(1.0 + 0.9 * uOut, 1.0));
        if (dot(bo, bo) > 1.0) continue;
        vec4 blob = droplet(bo) * (1.0 - smoothstep(0.8, 1.0, uOut));
        col = col * (1.0 - blob.a) + blob;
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
