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
// (how many drops of goo it flings off).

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
varying vec2 vUv;
${NOISE}
void main() {
  vec2 o = (vUv * 2.0 - 1.0) * uReach;
  float t = uTime;
  float r = length(o);
  float a = atan(o.y, o.x);
  vec2 ring = vec2(cos(a), sin(a));

  // the lip: slow lumps wandering round it, splashes thrown out of it, a quick ripple over both
  float lump = (rf_fbm(ring * 1.35 + vec2(uSeed * 3.1, t * 0.2)) - 0.5) * 0.2;
  float splash = pow(rf_noise(ring * 3.4 + vec2(uSeed, t * 0.16)), 4.0) * 0.17;
  float ripple = 0.011 * sin(a * 17.0 + t * 2.3) + 0.006 * sin(a * 29.0 - t * 3.4);
  float d = r / (1.0 + lump + splash + ripple); // 0 at the eye, 1 at the lip

  // the swirl: three arms wound down to the eye, and three layers of goo
  // sheared along them, each turning at its own pace, the coarsest pushed
  // about by a slow warp. Wound gently: wound hard, the goo shears into rings
  float in_ = clamp(1.0 - d, 0.0, 1.0);
  float twist = 2.5 * in_ * in_ + 1.2 * in_;
  float spin = t * 0.46;
  vec2 w = rf_rot(o, twist + spin);
  vec2 warp = vec2(rf_fbm(w * 1.9 + uSeed + t * 0.05), rf_fbm(w * 1.9 - uSeed - t * 0.04)) - 0.5;
  float n1 = rf_fbm((w + warp * 0.26) * 2.0 + uSeed);
  float n2 = rf_fbm(rf_rot(o, twist * 1.3 + spin * 1.3) * 4.0 - uSeed);
  float n3 = rf_fbm(rf_rot(o, twist * 0.8 + spin * 0.7) * 7.5 + uSeed * 2.0);
  float arms = sin(3.0 * (a + twist * 1.6 + spin * 1.15) + 5.0 * d + (n1 - 0.5) * 3.0);
  float s = n1 * 0.6 + n2 * 0.26 + n3 * 0.07 + arms * 0.055 * smoothstep(0.0, 0.25, d) + 0.035;

  // painted as a cel: flat tones with hard joins, dark creases to pale crests
  vec3 c = rf_paint(RF_BODY);
  c = mix(rf_paint(RF_ARM), c, smoothstep(0.425, 0.445, s));
  c = mix(rf_paint(RF_PIT), c, smoothstep(0.33, 0.35, s));
  c = mix(c, rf_paint(RF_LIME), smoothstep(0.545, 0.565, s));
  c = mix(c, rf_paint(RF_PALE), smoothstep(0.645, 0.665, s));
  // deeper down it the goo is in shade, till the light at the bottom
  c *= 0.62 + 0.38 * smoothstep(0.12, 0.85, d);
  // (the light too in flat steps: a pale pool, a paler one in it, the hot middle)
  float pool = d - (s - 0.5) * 0.5;
  c = mix(c, rf_paint(RF_PALE), smoothstep(0.36, 0.34, pool) * 0.75);
  c = mix(c, rf_paint(RF_CORE), smoothstep(0.22, 0.2, pool) * 0.9);
  c = mix(c, rf_paint(RF_CORE) * 1.6, smoothstep(0.1, 0.07, pool));

  // flecks of light riding in with the swirl, drawn out along the way they go
  vec2 g = rf_rot(o, twist * 0.7 + spin * 0.6) * vec2(15.0, 15.0);
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5 - (vec2(rf_hash(id + 3.1), rf_hash(id + 7.7)) - 0.5) * 0.6;
  float along = atan(g.y, g.x) + 1.5708;
  f = rf_rot(f, -along);
  float fleck = smoothstep(0.2, 0.08, length(f * vec2(0.42, 1.5))) * step(0.7, rf_hash(id + uSeed)) * smoothstep(0.3, 0.9, d) * smoothstep(1.0, 0.94, d);
  c = mix(c, rf_paint(RF_CORE) * 1.3, fleck);

  // the lip itself: a pale band, a hot line on its very edge, a dark one outside to cut it from the glow
  c = mix(c, rf_paint(RF_PALE), smoothstep(0.84, 0.93, d) * 0.9);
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
  float glow = (exp(-out_ * 7.0) * 0.5 + exp(-out_ * 2.2) * 0.14 * (0.4 + 1.2 * rays)) * smoothstep(uReach, uReach * 0.78, r);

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
varying vec2 vUv;
${NOISE}
void main() {
  vec2 o = vUv * 2.0 - 1.0;
  float r = length(o);
  float a = atan(o.y, o.x) + uTime * 0.02;
  float rays = rf_fbm(vec2(cos(a), sin(a)) * 3.0 + uSeed);
  float k = (exp(-r * r * 7.0) * 0.3 + exp(-r * r * 2.6) * 0.1 * (0.5 + rays)) * (0.9 + 0.1 * sin(uTime * 1.3)) * smoothstep(1.0, 0.7, r);
  gl_FragColor = vec4(rf_paint(vec3(0.3, 0.9, 0.34)) * k, 1.0);
  #include <colorspace_fragment>
}`;

// The goo falling into it: gobs that come in on a tightening spiral, drawn
// out as they speed up, and are gone at the lip. Each is one instance of a
// ball; where it is comes from its seed and the clock, so nothing is moved
// from the script. aSeed: [its start in the cycle, its angle, how far it
// stands off the portal's plane, its size].
export const GOB_VERT = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
varying vec3 vNormal;
void main() {
  float k = fract(aSeed.x + uTime * (0.016 + 0.02 * fract(aSeed.y * 7.3)));
  float fall = pow(k, 1.6);
  float rad = mix(2.2, 0.86, fall);
  float ang = aSeed.y * 6.2832 + fall * 6.5 + uTime * 0.03;
  float size = aSeed.w * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.9, 1.0, k));
  // drawn out along the way it goes (round, and in), more the faster it falls: a ball far out, a streak at the lip
  float pull = fall * fall;
  vec3 p = position * size * vec3(1.0 + pull * 2.4, 1.0 - pull * 0.4, 1.0 - pull * 0.4);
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
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
