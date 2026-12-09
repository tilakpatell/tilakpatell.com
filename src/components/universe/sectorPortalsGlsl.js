// The sector portals' shaders (sectorPortals.js draws with them): a Rick
// portal at the size of a moon. The site's small portals share one swirl
// (lib/three/swirl.js), made for a card or a doorway; blown up to fill the
// sky it goes soft and pale, so the great ones have their own: the show's
// portal as a cel, in the show's own greens, with goo enough to hold up when
// it fills the screen.
//
// Colours are written as they look (sRGB) and turned to light before they are
// mixed, so the greens come out the show's and not a wash of lime. Each
// shader that reads noise wants an OCTAVES define, and the face a DROPS one
// (how many drops of goo it flings off). What each portal does over time is
// its show (portalShow.js), handed in worked out: how far it has turned
// (uSpin), how much it is surging (uSurge), its lightning (uArc, uBolt) and
// its goo's own clock (uGoo).

const NOISE = /* glsl */ `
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
vec3 rf_paint(vec3 c) { return pow(c, vec3(2.2)); }
// the show's greens, darkest first
const vec3 RF_PIT = vec3(0.04, 0.30, 0.10);
const vec3 RF_ARM = vec3(0.13, 0.56, 0.14);
const vec3 RF_BODY = vec3(0.36, 0.80, 0.20);
const vec3 RF_LIME = vec3(0.62, 0.92, 0.22);
const vec3 RF_PALE = vec3(0.86, 0.98, 0.42);
const vec3 RF_CORE = vec3(0.97, 1.0, 0.72);
`;

export const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// The face. o: the point in portal space, the lip near length 1; the quad
// reaches uReach of those, room for what the lip flings off. Premultiplied.
export const FACE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uReach;
uniform float uBurp;
uniform float uSpin;
uniform float uSurge;
uniform float uArc;
uniform float uBolt;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 o = (vUv * 2.0 - 1.0) * uReach;
  float t = uTime;
  float r = length(o);
  float a = atan(o.y, o.x);
  vec2 ring = vec2(cos(a), sin(a));

  // the lip: slow lumps wandering round it, splashes thrown out of it, a quick ripple over both
  // (a surge heaves it: the lumps grow and the whole lip swells)
  float lump = (rf_fbm(ring * 1.35 + vec2(uSeed * 3.1, t * 0.2)) - 0.5) * 0.2 * (1.0 + uSurge * 0.7);
  float splash = pow(rf_noise(ring * 3.4 + vec2(uSeed, t * 0.16)), 4.0) * 0.17;
  float ripple = 0.011 * sin(a * 17.0 + t * 2.3) + 0.006 * sin(a * 29.0 - t * 3.4);
  // (uBurp: 0 as something comes out of it, 1 once it has settled: the lip swells for it)
  float swell = sin(uBurp * 3.14159) * 0.06 + uSurge * 0.045;
  float d = r / (1.0 + lump + splash + ripple + swell); // 0 at the eye, 1 at the lip

  // the swirl: goo going down a plughole. Three arms on a spiral that winds
  // tighter the nearer the eye (a turn of the log of the way in, so it keeps
  // one pitch all the way down), turning as one (and faster in a surge); the
  // goo's own grain is read in the frame that turns with it, so the winding
  // draws it out along the arms
  float wind = -3.5 * log(d + 0.085);
  float spin = uSpin;
  vec2 w = rf_rot(o, wind + spin);
  vec2 warp = vec2(rf_fbm(w * 1.7 + uSeed + t * 0.05), rf_fbm(w * 1.7 - uSeed - t * 0.04)) - 0.5;
  float n1 = rf_fbm((w + warp * 0.22) * 2.2 + uSeed);
  float n2 = rf_fbm(w * 5.2 - uSeed);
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
  float pen = rf_noise(w * 3.1 + uSeed * 1.3);
  float lineK = smoothstep(0.1, 0.3, d) * smoothstep(0.97, 0.86, d);
  float dark = smoothstep(0.075, 0.03, abs(fract(ph / 6.2832 + 0.62 + n2 * 0.12) - 0.5)) * step(0.46, pen);
  float pale = smoothstep(0.06, 0.02, abs(fract(ph / 6.2832 + 0.2 + n2 * 0.1) - 0.5)) * step(pen, 0.5);
  c = mix(c, rf_paint(RF_PIT), dark * lineK * 0.85);
  c = mix(c, rf_paint(RF_CORE), pale * lineK * 0.7);
  // deeper down it the goo is in shade, till the light at the bottom
  c *= 0.56 + 0.44 * smoothstep(0.1, 0.8, d);
  // (the light too in flat steps, the arms' crests reaching into it: a pale pool, a paler one in it, the hot middle)
  // (in a surge the light at the bottom opens up)
  float pool = d * (1.0 - uSurge * 0.24) - (arm - 0.5) * 0.11 - (n1 - 0.5) * 0.08;
  c = mix(c, rf_paint(RF_LIME), smoothstep(0.27, 0.255, pool) * 0.75);
  c = mix(c, rf_paint(RF_PALE), smoothstep(0.18, 0.165, pool) * 0.9);
  c = mix(c, rf_paint(RF_CORE), smoothstep(0.105, 0.09, pool));
  c = mix(c, rf_paint(RF_CORE) * 1.7, smoothstep(0.05, 0.03, pool));

  // flecks of light riding in with the swirl, drawn out along the way they go
  vec2 g = w * 14.0;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5 - (vec2(rf_hash(id + 3.1), rf_hash(id + 7.7)) - 0.5) * 0.6;
  float along = atan(g.y, g.x) + 1.5708;
  f = rf_rot(f, -along);
  float fleck = smoothstep(0.2, 0.08, length(f * vec2(0.4, 1.7))) * step(0.78, rf_hash(id + uSeed)) * smoothstep(0.34, 0.9, d) * smoothstep(1.0, 0.94, d);
  c = mix(c, rf_paint(RF_CORE) * 1.3, fleck);

  // lightning (uArc: how bright; uBolt: which bolt, a new one each strike):
  // three forked threads from near the eye out toward the lip, jagged, leaning
  // along the arms, each reaching its own way out, in a halo of their own light
  float bolt = 0.0;
  float halo = 0.0;
  if (uArc > 0.0) {
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float b0 = rf_hash1(uBolt * 91.7 + fi * 5.3) * 6.2832;
      float jag = (rf_noise(vec2(d * 9.0 + fi * 3.1, uBolt * 40.0 + fi)) - 0.5) * 0.9 + (rf_noise(vec2(d * 23.0 + fi, uBolt * 17.0 + fi * 2.0)) - 0.5) * 0.35;
      float da = abs(mod(a + wind * 0.3 - b0 - jag + 3.14159, 6.2832) - 3.14159) * d; // (how far off its line, round the face)
      float reach = 0.55 + 0.45 * rf_hash1(uBolt * 13.1 + fi);
      float on = smoothstep(0.08, 0.16, d) * smoothstep(reach, reach - 0.1, d);
      bolt = max(bolt, exp(-da * da * 9000.0) * on);
      halo = max(halo, exp(-da * da * 500.0) * on);
    }
    c = mix(c, rf_paint(RF_LIME) * 1.2, halo * 0.35 * uArc);
    c = mix(c, rf_paint(RF_CORE) * 1.9, bolt * uArc);
  }

  // and a ring of light runs out from the eye with whatever came out, over the lip and off through the glow
  float sd = (d - uBurp * 1.7) * 13.0; // (squared by a product: GLSL's pow of a negative is undefined)
  float shock = exp(-sd * sd) * (1.0 - uBurp);
  c = mix(c, rf_paint(RF_CORE) * 1.7, shock * 0.85);

  // the lip itself: a pale band, a hot line on its very edge, a dark one outside to cut it from the glow
  c = mix(c, rf_paint(RF_PALE), smoothstep(0.885, 0.9, d) * 0.92);
  c = mix(c, rf_paint(RF_CORE) * 1.45, smoothstep(0.95, 0.985, d));
  float inside = smoothstep(1.012, 0.994, d);
  float line = smoothstep(1.032, 1.016, d) * (1.0 - inside);

  // what it flings off: drops budding from the lip, shrinking as they go
  float drop = 0.0;
  float shine = 0.0;
  float shade = 0.0;
  for (int i = 0; i < DROPS; i++) {
    float fi = float(i);
    float h1 = rf_hash1(fi * 7.13 + uSeed);
    float h2 = rf_hash1(fi * 3.71 + uSeed * 2.0);
    float h3 = rf_hash1(fi * 11.9 + uSeed);
    float k = fract(h1 + t * (0.035 + 0.05 * h2));
    float aa = h2 * 6.2832 + (h3 - 0.5) * k * 1.1 + t * 0.02;
    float size = (0.028 + 0.055 * h3) * pow(1.0 - k, 0.65);
    vec2 q = o - vec2(cos(aa), sin(aa)) * (1.0 + k * (0.22 + 0.42 * h3));
    float dd = length(q) / size;
    drop = max(drop, smoothstep(1.0, 0.88, dd));
    shade = max(shade, smoothstep(0.75, 1.0, dd) * smoothstep(1.02, 0.98, dd));
    shine = max(shine, smoothstep(0.34, 0.24, length(q - vec2(-0.3, 0.32) * size) / size));
  }
  vec3 goo = mix(rf_paint(RF_LIME), rf_paint(RF_ARM), shade);
  goo = mix(goo, rf_paint(RF_CORE) * 1.3, shine);

  // and the glow it stands in: close, torn into soft rays, never a fog
  float out_ = max(d - 1.0, 0.0);
  float rays = rf_fbm(ring * 5.0 + vec2(t * 0.06, uSeed));
  float glow = (exp(-out_ * 7.5) * 0.46 + exp(-out_ * 2.6) * 0.1 * (0.4 + 1.2 * rays) + shock * 0.7) * smoothstep(uReach, uReach * 0.78, r) * (1.0 + uSurge * 0.9 + uArc * 0.4);

  float solid = max(inside, max(drop, line));
  vec3 col = c;
  col = mix(rf_paint(RF_ARM) * 0.6, col, inside);
  col = mix(col, goo, drop * (1.0 - inside));
  gl_FragColor = vec4(col * solid + rf_paint(vec3(0.42, 0.95, 0.3)) * glow * (1.0 - solid), max(solid, glow * 0.35));
  #include <colorspace_fragment>
}`;

// The haze: wide and faint, so the portal is found from far off, with a
// slow turn of rays in it. Added light.
export const HAZE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uSeed;
uniform float uSurge;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 o = vUv * 2.0 - 1.0;
  float r = length(o);
  float a = atan(o.y, o.x) + uTime * 0.02;
  float rays = rf_fbm(vec2(cos(a), sin(a)) * 3.0 + uSeed);
  float k = (exp(-r * r * 8.0) * 0.22 + exp(-r * r * 2.8) * 0.07 * (0.5 + rays)) * (0.9 + 0.1 * sin(uTime * 1.3)) * smoothstep(1.0, 0.7, r) * (1.0 + uSurge * 0.8);
  gl_FragColor = vec4(rf_paint(vec3(0.3, 0.9, 0.34)) * k, 1.0);
  #include <colorspace_fragment>
}`;

// The goo falling into it: gobs that come in on a tightening spiral, each a
// drop with its tail behind it, drawn out as it speeds up, and gone at the lip. Each is one instance of a
// ball; where it is comes from its seed and the clock, so nothing is moved
// from the script. aSeed: [its start in the cycle, its angle, how far it
// stands off the portal's plane, its size]. uGoo: its clock, quicker in a surge.
export const GOB_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uGoo;
varying vec3 vNormal;
void main() {
  float k = fract(aSeed.x + uGoo * (0.016 + 0.02 * fract(aSeed.y * 7.3)));
  float fall = pow(k, 1.6);
  float rad = mix(1.9, 0.88, fall);
  float ang = aSeed.y * 6.2832 + fall * 6.5 + uGoo * 0.03;
  float size = aSeed.w * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.9, 1.0, k));
  // drawn out along the way it goes (round, and in), more the faster it
  // falls: a drop far out, a streak at the lip. Its back half is its tail:
  // longer, and brought to a point
  float pull = fall * fall;
  float tail = smoothstep(0.1, -1.0, position.x);
  vec3 p = position * size * vec3(1.0 + pull * 2.2 + tail * (1.1 + pull * 1.6), (1.0 - pull * 0.35) * (1.0 - tail * 0.72), (1.0 - pull * 0.35) * (1.0 - tail * 0.72));
  float lean = ang + 1.5708 + 0.5 * fall;
  float c = cos(lean), s = sin(lean);
  vec3 at = vec3(cos(ang) * rad, sin(ang) * rad, (aSeed.z - 0.5) * 1.4 * (1.0 - fall));
  vec3 local = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z) + at;
  vNormal = normalize(normalMatrix * vec3(c * normal.x - s * normal.y, s * normal.x + c * normal.y, normal.z));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(local, 1.0);
}`;
export const GOB_FRAG = /* glsl */ `
varying vec3 vNormal;
${NOISE}
void main() {
  // three flat tones by how it faces a light up and to the left, and a hot spot
  float l = dot(normalize(vNormal), normalize(vec3(-0.45, 0.6, 0.66)));
  vec3 c = mix(rf_paint(RF_ARM), rf_paint(RF_BODY), smoothstep(-0.12, -0.06, l));
  c = mix(c, rf_paint(RF_LIME), smoothstep(0.34, 0.4, l));
  c = mix(c, rf_paint(RF_CORE) * 1.3, smoothstep(0.86, 0.9, l));
  // (and its outline, where it turns away from the eye)
  c = mix(rf_paint(RF_PIT), c, smoothstep(0.2, 0.3, normalize(vNormal).z));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
