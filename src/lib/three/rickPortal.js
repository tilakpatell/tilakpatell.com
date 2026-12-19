// The Curve Rift's cel-painted face in lip radii. Scenes provide the projection,
// clock and opening. Colour is premultiplied linear RGB until the output surface.
import { FILM_GLSL, exposureOf } from './filmTone';

export const RICK_PORTAL_REACH = 1.95;
const inks = {
  pit: [0.04, 0.30, 0.10],
  arm: [0.13, 0.56, 0.14],
  body: [0.36, 0.80, 0.20],
  lime: [0.62, 0.92, 0.22],
  pale: [0.86, 0.98, 0.42],
  core: [0.97, 1.0, 0.72],
};
export const RICK_PORTAL_COLORS = Object.freeze(Object.fromEntries(
  Object.entries(inks).map(([name, rgb]) => [name, '#' + rgb.map((c) => Math.round(255 * c).toString(16).padStart(2, '0')).join('')]),
));

export const RICK_PORTAL_NOISE = /* glsl */ `
#ifndef OCTAVES
#define OCTAVES 3
#endif

float rf_hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rf_hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float rf_noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rf_hash(i), rf_hash(i + vec2(1.0, 0.0)), f.x), mix(rf_hash(i + vec2(0.0, 1.0)), rf_hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float rf_fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < OCTAVES; i++) { s += a * rf_noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return s;
}
vec2 rf_rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
// smoothstep requires increasing edges in both GLSL and WGSL.
float rf_fall(float outer, float inner, float x) { return 1.0 - smoothstep(inner, outer, x); }
vec3 rf_paint(vec3 c) { return pow(c, vec3(2.2)); }
${Object.entries(inks).map(([name, rgb]) => `const vec3 RF_${name.toUpperCase()} = vec3(${rgb.map((c) => c.toFixed(2)).join(', ')});`).join('\n')}
`;

export const RICK_PORTAL_GLSL = /* glsl */ `
${RICK_PORTAL_NOISE}
#ifndef DROPS
#define DROPS 7
#endif
vec4 rf_face(vec2 o, float t, float seed, float reach, float burp, float spinAngle, float surge, float arc, float strike) {
  float r = length(o);
  float a = r > 0.0 ? atan(o.y, o.x) : 0.0;
  vec2 ring = vec2(cos(a), sin(a));

  // the lip: slow lumps wandering round it, splashes thrown out of it, a quick ripple over both
  // (a surge heaves it: the lumps grow and the whole lip swells)
  float lump = (rf_fbm(ring * 1.35 + vec2(seed * 3.1, t * 0.2)) - 0.5) * 0.2 * (1.0 + surge * 0.7);
  float splash = pow(rf_noise(ring * 3.4 + vec2(seed, t * 0.16)), 4.0) * 0.17;
  float ripple = 0.011 * sin(a * 17.0 + t * 2.3) + 0.006 * sin(a * 29.0 - t * 3.4);
  // (burp: 0 as something comes out of it, 1 once it has settled: the lip swells for it)
  float swell = sin(burp * 3.14159) * 0.06 + surge * 0.045;
  float d = r / (1.0 + lump + splash + ripple + swell); // 0 at the eye, 1 at the lip

  // the swirl: goo going down a plughole. Three arms on a spiral that winds
  // tighter the nearer the eye (a turn of the log of the way in, so it keeps
  // one pitch all the way down), turning as one (and faster in a surge); the
  // goo's own grain is read in the frame that turns with it, so the winding
  // draws it out along the arms
  float wind = -3.5 * log(d + 0.085);
  float spin = spinAngle;
  vec2 w = rf_rot(o, wind + spin);
  vec2 warp = vec2(rf_fbm(w * 1.7 + seed + t * 0.05), rf_fbm(w * 1.7 - seed - t * 0.04)) - 0.5;
  float n1 = rf_fbm((w + warp * 0.22) * 2.2 + seed);
  float n2 = rf_fbm(w * 5.2 - seed);
  float ph = 3.0 * (a + wind + spin) + (n1 - 0.5) * 3.6;
  float arm = 0.5 + 0.5 * sin(ph);
  float s = arm * 0.6 + n1 * 0.24 + n2 * 0.16;

  // painted as a cel: flat tones with hard joins, each arm dark in its crease and pale on its crest
  vec3 c = rf_paint(RF_BODY);
  c = mix(rf_paint(RF_ARM), c, smoothstep(0.38, 0.395, s));
  c = mix(rf_paint(RF_PIT), c, smoothstep(0.25, 0.265, s));
  c = mix(c, rf_paint(RF_LIME), smoothstep(0.64, 0.655, s));
  c = mix(c, rf_paint(RF_PALE), smoothstep(0.76, 0.775, s));
  // and inked: thin strokes along the arms, dark in the creases and pale on
  // the crests, broken off and taken up again as a pen's are
  float pen = rf_noise(w * 3.1 + seed * 1.3);
  float lineK = smoothstep(0.1, 0.3, d) * rf_fall(0.97, 0.86, d);
  float dark = rf_fall(0.075, 0.03, abs(fract(ph / 6.2832 + 0.62 + n2 * 0.12) - 0.5)) * step(0.46, pen);
  float pale = rf_fall(0.06, 0.02, abs(fract(ph / 6.2832 + 0.2 + n2 * 0.1) - 0.5)) * step(pen, 0.5);
  c = mix(c, rf_paint(RF_PIT), dark * lineK * 0.85);
  c = mix(c, rf_paint(RF_CORE), pale * lineK * 0.7);
  // deeper down it the goo is in shade, till the light at the bottom
  c *= 0.56 + 0.44 * smoothstep(0.1, 0.8, d);
  // (the light too in flat steps, the arms' crests reaching into it: a pale pool, a paler one in it, the hot middle)
  // (in a surge the light at the bottom opens up)
  float pool = d * (1.0 - surge * 0.24) - (arm - 0.5) * 0.11 - (n1 - 0.5) * 0.08;
  c = mix(c, rf_paint(RF_LIME), rf_fall(0.27, 0.255, pool) * 0.75);
  c = mix(c, rf_paint(RF_PALE), rf_fall(0.18, 0.165, pool) * 0.9);
  c = mix(c, rf_paint(RF_CORE), rf_fall(0.105, 0.09, pool));
  c = mix(c, rf_paint(RF_CORE) * 1.7, rf_fall(0.05, 0.03, pool));

  // flecks of light riding in with the swirl, drawn out along the way they go
  vec2 g = w * 14.0;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5 - (vec2(rf_hash(id + 3.1), rf_hash(id + 7.7)) - 0.5) * 0.6;
  float along = (r > 0.0 ? atan(g.y, g.x) : 0.0) + 1.5708;
  f = rf_rot(f, -along);
  float fleck = rf_fall(0.2, 0.08, length(f * vec2(0.4, 1.7))) * step(0.78, rf_hash(id + seed)) * smoothstep(0.34, 0.9, d) * rf_fall(1.0, 0.94, d);
  c = mix(c, rf_paint(RF_CORE) * 1.3, fleck);

  // lightning (arc: how bright; strike: which bolt, a new one each strike):
  // three forked threads from near the eye out toward the lip, jagged, leaning
  // along the arms, each reaching its own way out, in a halo of their own light
  float bolt = 0.0;
  float halo = 0.0;
  if (arc > 0.0) {
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float b0 = rf_hash1(strike * 91.7 + fi * 5.3) * 6.2832;
      float jag = (rf_noise(vec2(d * 9.0 + fi * 3.1, strike * 40.0 + fi)) - 0.5) * 0.9 + (rf_noise(vec2(d * 23.0 + fi, strike * 17.0 + fi * 2.0)) - 0.5) * 0.35;
      float da = abs(mod(a + wind * 0.3 - b0 - jag + 3.14159, 6.2832) - 3.14159) * d; // (how far off its line, round the face)
      float boltReach = 0.55 + 0.45 * rf_hash1(strike * 13.1 + fi);
      float on = smoothstep(0.08, 0.16, d) * rf_fall(boltReach, boltReach - 0.1, d);
      bolt = max(bolt, exp(-da * da * 9000.0) * on);
      halo = max(halo, exp(-da * da * 500.0) * on);
    }
    c = mix(c, rf_paint(RF_LIME) * 1.2, halo * 0.35 * arc);
    c = mix(c, rf_paint(RF_CORE) * 1.9, bolt * arc);
  }

  // and a ring of light runs out from the eye with whatever came out, over the lip and off through the glow
  float sd = (d - burp * 1.7) * 13.0; // (squared by a product: GLSL's pow of a negative is undefined)
  float shock = exp(-sd * sd) * (1.0 - burp);
  c = mix(c, rf_paint(RF_CORE) * 1.7, shock * 0.85);

  // the lip itself: a pale band, a hot line on its very edge, a dark one outside to cut it from the glow
  c = mix(c, rf_paint(RF_PALE), smoothstep(0.885, 0.9, d) * 0.92);
  c = mix(c, rf_paint(RF_CORE) * 1.45, smoothstep(0.95, 0.985, d));
  float inside = rf_fall(1.012, 0.994, d);
  float line = rf_fall(1.032, 1.016, d) * (1.0 - inside);

  // what it flings off: drops budding from the lip, shrinking as they go
  float drop = 0.0;
  float shine = 0.0;
  float shade = 0.0;
  for (int i = 0; i < DROPS; i++) {
    float fi = float(i);
    float h1 = rf_hash1(fi * 7.13 + seed);
    float h2 = rf_hash1(fi * 3.71 + seed * 2.0);
    float h3 = rf_hash1(fi * 11.9 + seed);
    float k = fract(h1 + t * (0.035 + 0.05 * h2));
    float aa = h2 * 6.2832 + (h3 - 0.5) * k * 1.1 + t * 0.02;
    float size = (0.028 + 0.055 * h3) * pow(1.0 - k, 0.65);
    vec2 q = o - vec2(cos(aa), sin(aa)) * (1.0 + k * (0.22 + 0.42 * h3));
    float dd = length(q) / size;
    drop = max(drop, rf_fall(1.0, 0.88, dd));
    shade = max(shade, smoothstep(0.75, 1.0, dd) * rf_fall(1.02, 0.98, dd));
    shine = max(shine, rf_fall(0.34, 0.24, length(q - vec2(-0.3, 0.32) * size) / size));
  }
  vec3 goo = mix(rf_paint(RF_LIME), rf_paint(RF_ARM), shade);
  goo = mix(goo, rf_paint(RF_CORE) * 1.3, shine);

  // and the glow it stands in: close, torn into soft rays, never a fog
  float out_ = max(d - 1.0, 0.0);
  float rays = rf_fbm(ring * 5.0 + vec2(t * 0.06, seed));
  float glow = (exp(-out_ * 7.5) * 0.46 + exp(-out_ * 2.6) * 0.1 * (0.4 + 1.2 * rays) + shock * 0.7) * rf_fall(reach, reach * 0.78, r) * (1.0 + surge * 0.9 + arc * 0.4);

  float solid = max(inside, max(drop, line));
  vec3 col = c;
  col = mix(rf_paint(RF_ARM) * 0.6, col, inside);
  col = mix(col, goo, drop * (1.0 - inside));
  return vec4(col * solid + rf_paint(vec3(0.42, 0.95, 0.3)) * glow * (1.0 - solid), max(solid, glow * 0.35));
}
vec4 rickPortalFace(vec2 o, float t, float seed, float reach, float burp, float spinAngle, float surge, float arc, float strike) {
  return length(o) > reach ? vec4(0.0) : rf_face(o, t, seed, reach, burp, spinAngle, surge, arc, strike);
}
vec4 rickPortal(vec2 p, float t) {
  return rickPortalFace(p, t, 2.3, ${RICK_PORTAL_REACH}, 1.0, t * 0.5, 0.0, 0.0, 0.0);
}
// The fired portal winds up as its opening grows from the centre.
vec4 portalLinear(vec2 o, float t, float open, float seed) {
  float spin = t * 0.5 + (1.0 - clamp(open, 0.0, 1.0)) * 5.0;
  return open <= 0.0 ? vec4(0.0) : rickPortalFace(o / max(open, 0.001), t, seed, ${RICK_PORTAL_REACH}, 1.0, spin, 0.0, 0.0, 0.0);
}
// A raw, display-space canvas needs the transfer on straight colour before compositing.
vec4 rickPortalDisplay(vec4 c) {
  vec3 rgb = max(c.rgb / max(c.a, 1e-8), 0.0);
  vec3 srgb = mix(rgb * 12.92, 1.055 * pow(rgb, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, rgb));
  return vec4(srgb * c.a, c.a);
}
`;

// The same portal as light, for where it stands in a photographed space (the
// universe map's Rift, the Curve's gun and traffic portals, the crossing's
// mouth over them): docs/decisions/2026-12-14-rick-portals-are-light-in-space.md.
// The cel above is the show's drawing of it and stays for the worlds drawn
// as the show is. Here the same swirl is hot gas going down a throat: what
// is seen is its own light, by how much gas there is (squared, as glowing
// gas goes) and how far down it is, dull green where it is thin, green,
// then yellow-white where it is dense, to a core far brighter than the
// picture holds; a second, deeper layer turning faster behind the first;
// dark lanes between the arms; a lip of bright threads; lightning and the
// ring that runs out with whatever came through as light too. Nothing is
// inked and nothing is a flat tone. Round it, only a close fall of its own
// light and the embers it throws; the wide glow is the lens's.
//
// The lip is the cel's to the last number, so a ship meets it where it is
// drawn whichever face is worn, and the crossing can take either up.
// Linear light, premultiplied: opaque inside the lip, added outside it.
//
// RICK_PORTAL_LIGHT: the functions alone, for a shader that already has
//   RICK_PORTAL_NOISE (or RICK_PORTAL_GLSL); RICK_PORTAL_LIGHT_GLSL: with it
// vec4 rickPortalLightFace(o, t, seed, reach, burp, spinAngle, surge, arc, strike)
// vec4 rickPortalLight(p, t)
// The most the gas of the light face gives, in scene units: at the maps' exposure the film draws it as a pale
// green that still holds its arms (its test), so the vortex never clips to a white field close to.
export const RICK_PORTAL_CEILING = 1.3;
export const RICK_PORTAL_LIGHT = /* glsl */ `
#ifndef EMBERS
#define EMBERS 7
#endif
#define RF_CEILING ${RICK_PORTAL_CEILING.toFixed(2)}
vec4 rf_light(vec2 o, float t, float seed, float reach, float burp, float spinAngle, float surge, float arc, float strike) {
  float r = length(o);
  float a = r > 0.0 ? atan(o.y, o.x) : 0.0;
  vec2 ring = vec2(cos(a), sin(a));
  // (the cel's lip: rf_face's own lines)
  float lump = (rf_fbm(ring * 1.35 + vec2(seed * 3.1, t * 0.2)) - 0.5) * 0.2 * (1.0 + surge * 0.7);
  float splash = pow(rf_noise(ring * 3.4 + vec2(seed, t * 0.16)), 4.0) * 0.17;
  float ripple = 0.011 * sin(a * 17.0 + t * 2.3) + 0.006 * sin(a * 29.0 - t * 3.4);
  float swell = sin(burp * 3.14159) * 0.06 + surge * 0.045;
  float d = r / (1.0 + lump + splash + ripple + swell); // 0 at the eye, 1 at the lip

  // the gas: three arms on the cel's own spiral, its grain drawn out along them
  float wind = -3.5 * log(d + 0.085);
  vec2 w = rf_rot(o, wind + spinAngle);
  float n1 = rf_fbm(w * 2.2 + seed);
  float n2 = rf_fbm(w * 5.2 - seed + n1 * 1.3);
  float ph = 3.0 * (a + wind + spinAngle) + (n1 - 0.5) * 3.6;
  float arm = 0.5 + 0.5 * sin(ph);
  float gas = arm * 0.52 + n1 * 0.26 + n2 * 0.22;
  float dens = smoothstep(0.3, 0.84, gas);
  // a deeper layer, further down the throat: smaller, wound tighter, turning faster, seen between the arms
  vec2 w2 = rf_rot(o * 1.7, wind * 1.4 + spinAngle * 1.45 + 2.0);
  float deep = smoothstep(0.36, 0.88, rf_fbm(w2 * 2.6 - seed * 2.0));
  // denser and hotter the further down it goes
  float fall = 1.0 - smoothstep(0.12, 1.0, d);
  float heat = dens * dens * (0.3 + 1.5 * fall) + 0.4 * deep * deep * fall * (1.0 - 0.6 * dens);
  // (light, not paint: a green that keeps some of the other two, so it falls off as glowing gas and whitens
  // toward the core, rather than a flat fill of one primary)
  vec3 cool = vec3(0.02, 0.11, 0.035);
  vec3 warm = vec3(0.24, 0.95, 0.2);
  vec3 hot = vec3(0.85, 1.0, 0.7);
  vec3 c = mix(mix(cool, warm, smoothstep(0.0, 0.45, heat)), hot, smoothstep(0.45, 1.5, heat));
  vec3 light = c * (0.03 + 1.45 * heat);
  // the glow of what lies further down, wider in a surge
  light += mix(warm, hot, 0.5) * exp(-d * d / 0.1) * 1.1 * (1.0 + surge);

  // embers riding in with the swirl, drawn out along the way they go
  vec2 g = w * 14.0;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5 - (vec2(rf_hash(id + 3.1), rf_hash(id + 7.7)) - 0.5) * 0.6;
  f = rf_rot(f, -((r > 0.0 ? atan(g.y, g.x) : 0.0) + 1.5708));
  float fl = length(f * vec2(0.4, 1.7));
  light += hot * exp(-fl * fl * 60.0) * step(0.8, rf_hash(id + seed)) * smoothstep(0.3, 0.9, d) * 2.0;

  // lightning (the cel's own bolts): threads of white-green, each in its own light
  float bolt = 0.0;
  if (arc > 0.0) {
    float halo = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float b0 = rf_hash1(strike * 91.7 + fi * 5.3) * 6.2832;
      float jag = (rf_noise(vec2(d * 9.0 + fi * 3.1, strike * 40.0 + fi)) - 0.5) * 0.9 + (rf_noise(vec2(d * 23.0 + fi, strike * 17.0 + fi * 2.0)) - 0.5) * 0.35;
      float da = abs(mod(a + wind * 0.3 - b0 - jag + 3.14159, 6.2832) - 3.14159) * d;
      float boltReach = 0.55 + 0.45 * rf_hash1(strike * 13.1 + fi);
      float on = smoothstep(0.08, 0.16, d) * rf_fall(boltReach, boltReach - 0.1, d);
      bolt = max(bolt, exp(-da * da * 9000.0) * on);
      halo = max(halo, exp(-da * da * 500.0) * on);
    }
    light += warm * halo * 1.4 * arc;
  }

  // a ring of light runs out from the eye with whatever came out, over the lip and off
  float sd = (d - burp * 1.7) * 13.0;
  float shock = exp(-sd * sd) * (1.0 - burp);
  light += vec3(0.8, 1.0, 0.6) * shock * 9.0;

  // the lip: bright threads of the gas where the throat ends, never an outline
  float ld = (d - 0.95) / 0.07;
  float threads = 0.45 + 1.1 * rf_fbm(ring * 9.0 + vec2(t * 0.7, seed)) * rf_fbm(ring * 23.0 - vec2(t * 1.1, seed));
  light += mix(warm, hot, 0.45) * exp(-ld * ld) * 1.2 * threads * (1.0 + surge * 0.8);
  // the gas holds its detail however near the lens comes: all it gives is eased under RICK_PORTAL_CEILING,
  // which the film still draws as green, never as a white field
  float peak = max(light.r, max(light.g, light.b));
  light *= RF_CEILING * (1.0 - exp(-peak / RF_CEILING)) / max(peak, 1e-4);
  // past the ceiling, only what is small enough to be a glare and not a field: the light at the bottom (a point,
  // opening a little in a surge) and the bolts' threads
  float eye = d / (0.05 * (1.0 + surge * 0.55));
  light += vec3(0.8, 1.0, 0.58) * exp(-eye * eye) * 6.0 + vec3(0.85, 1.0, 0.8) * bolt * 8.0 * arc;
  float inside = rf_fall(1.012, 0.994, d);

  // outside it: a close fall of its own light, torn a little, and the embers it throws, cooling as they go
  float out_ = max(d - 1.0, 0.0);
  float rays = rf_fbm(ring * 5.0 + vec2(t * 0.06, seed));
  vec3 round = warm * (exp(-out_ * 5.0) * 0.55 + exp(-out_ * 2.2) * 0.1 * (0.4 + 1.2 * rays) + shock * 1.4) * rf_fall(reach, reach * 0.78, r) * (1.0 + surge * 0.9 + arc * 0.4);
  for (int i = 0; i < EMBERS; i++) {
    float fi = float(i);
    float h1 = rf_hash1(fi * 7.13 + seed);
    float h2 = rf_hash1(fi * 3.71 + seed * 2.0);
    float h3 = rf_hash1(fi * 11.9 + seed);
    float k = fract(h1 + t * (0.035 + 0.05 * h2));
    float aa = h2 * 6.2832 + (h3 - 0.5) * k * 1.1 + t * 0.02;
    float size = (0.012 + 0.02 * h3) * pow(1.0 - k, 0.65);
    vec2 q = o - vec2(cos(aa), sin(aa)) * (1.0 + k * (0.22 + 0.42 * h3));
    float dd = dot(q, q) / (size * size);
    round += mix(hot, warm, k) * exp(-dd) * 5.0 * (1.0 - k);
  }
  return vec4(mix(round, light, inside), inside);
}
vec4 rickPortalLightFace(vec2 o, float t, float seed, float reach, float burp, float spinAngle, float surge, float arc, float strike) {
  return length(o) > reach ? vec4(0.0) : rf_light(o, t, seed, reach, burp, spinAngle, surge, arc, strike);
}
vec4 rickPortalLight(vec2 p, float t) {
  return rickPortalLightFace(p, t, 2.3, ${RICK_PORTAL_REACH}, 1.0, t * 0.5, 0.0, 0.0, 0.0);
}
`;
// For a raw, display-space canvas (the crossing's overlay): the light as the maps it stands in show it, through
// their film at their exposure (lib/three/filmTone.js; the universe map's key and the Curve's are one,
// RICK_PORTAL_KEY, which their tests hold to their own), then the display's transfer. Premultiplied as it came:
// what is outside the lip is added.
export const RICK_PORTAL_KEY = 2.35;
export const RICK_PORTAL_LIGHT_DISPLAY = /* glsl */ `
${FILM_GLSL}
vec4 rickPortalLightDisplay(vec4 c) {
  vec3 x = film(c.rgb * ${exposureOf(RICK_PORTAL_KEY).toFixed(6)});
  return vec4(mix(x * 12.92, 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x)), c.a);
}
`;
export const RICK_PORTAL_LIGHT_GLSL = /* glsl */ `
${RICK_PORTAL_NOISE}
${RICK_PORTAL_LIGHT}
`;

// ShaderMaterial may draw to a linear render target or directly to the display.
// Let Three select the transfer, keeping the transparent rim premultiplied.
export const RICK_PORTAL_OUTPUT = /* glsl */ `
  if (gl_FragColor.a > 0.0) gl_FragColor.rgb /= gl_FragColor.a;
  #include <colorspace_fragment>
  gl_FragColor.rgb *= gl_FragColor.a;
`;
