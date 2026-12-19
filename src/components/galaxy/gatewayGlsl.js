// The hyperspace gate's shaders (gateway.js draws with them): the little
// galaxy's stars and the gas between them, and the field the gate's ring
// holds, a sheet of hyperspace you look down into its tunnel through, with
// the crackle between the ring's emitters. Each that reads noise wants an
// OCTAVES define (how many layers of it: the material's `defines`, fewer on a
// small device), and the field's and the crackle's want their colours as
// defines too (hues(): HYPERSPACE's blue on the universe map, Home's gold on
// the gate home, homeGateDraw.js).

const NOISE = /* glsl */ `
float gw_hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gw_hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float gw_noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gw_hash(i), gw_hash(i + vec2(1.0, 0.0)), f.x), mix(gw_hash(i + vec2(0.0, 1.0)), gw_hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float gw_fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < OCTAVES; i++) { s += a * gw_noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return s;
}
// noise in a volume, for the tunnel: round its wall and down it, with no seam
float gw_noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n = dot(i, vec3(1.0, 57.0, 113.0));
  return mix(
    mix(mix(gw_hash1(n), gw_hash1(n + 1.0), f.x), mix(gw_hash1(n + 57.0), gw_hash1(n + 58.0), f.x), f.y),
    mix(mix(gw_hash1(n + 113.0), gw_hash1(n + 114.0), f.x), mix(gw_hash1(n + 170.0), gw_hash1(n + 171.0), f.x), f.y),
    f.z);
}
float gw_fbm3(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < OCTAVES; i++) { s += a * gw_noise3(p); p = p * 2.03 + vec3(11.3, 5.1, 7.7); a *= 0.5; }
  return s;
}`;

export const PLAIN_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vView;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

// A star: a hard point with a breath of halo, no bigger than a few pixels
// however near (a galaxy's stars are far too many and too small to be discs).
// The lane ships come in by is kept clear of them: the way out from the
// gate's front (uGate its middle and uLane the way, both as the camera sees
// them), uClear wide, so the mouth and its fleet are not seen through a drift of stars.
export const STAR_VERT = /* glsl */ `
attribute float aSize;
attribute vec3 aColor;
uniform float uScale;
uniform float uMost;
uniform vec3 uGate;
uniform vec3 uLane;
uniform float uClear;
varying vec3 vColor;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float px = aSize * uScale / -mv.z;
  gl_PointSize = clamp(px, 1.5, uMost);
  vec3 q = mv.xyz - uGate;
  float along = dot(q, uLane);
  float off = length(q - uLane * along);
  float keep = mix(1.0, smoothstep(uClear, uClear * 1.3, off), smoothstep(0.0, uClear * 0.25, along));
  // (a star smaller than the least point is the same light, spread thinner)
  vColor = aColor * min(1.0, px / 1.5) * keep;
  gl_Position = projectionMatrix * mv;
}`;
export const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-d * d * 7.0) + 0.16 * smoothstep(1.0, 0.0, d);
  gl_FragColor = vec4(vColor * a * smoothstep(1.0, 0.85, d), 1.0);
  #include <colorspace_fragment>
}`;

// The gas between the stars: two bright arms and two faint ones wound out
// from a warm bar, ragged with turbulence, dust lanes dark along each arm's
// inner edge, and knots of pink where stars are being made. Faint: it is a
// wide thing, and the bloom would wash the whole view out. uHole: the radius
// (of the disc's 1) it is clear inside, where the gate stands.
export const DISC_FRAG = /* glsl */ `
uniform float uGain;
uniform float uHole;
uniform vec3 uGate;
uniform vec3 uLane;
uniform float uClear;
varying vec3 vView;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float a = atan(p.y, p.x);
  // the gas is ragged: the arms' phase is pushed about by slow noise
  float warp = gw_fbm(p * 3.2 + 4.0);
  float fine = gw_fbm(p * 11.0 - 2.0);
  float ph = a - log(r + 0.04) * 2.6 + (warp - 0.5) * 1.5 + (fine - 0.5) * 0.35;
  float major = pow(0.5 + 0.5 * cos(2.0 * ph), 2.6);
  float minor = pow(0.5 + 0.5 * cos(2.0 * ph + 3.14159), 5.0) * 0.4;
  float reach = smoothstep(1.0, 0.28, r) * smoothstep(0.03, 0.2, r);
  float arms = (major + minor) * reach * (0.45 + 1.1 * fine);
  // dust: dark threads just ahead of each arm, thicker toward the middle
  float lane = pow(0.5 + 0.5 * cos(2.0 * ph + 1.05), 7.0) * smoothstep(0.3, 0.75, gw_fbm(p * 17.0 + 9.0) + 0.25);
  // where stars are born: pink knots strung along the bright arms
  float knots = smoothstep(0.62, 0.82, gw_fbm(p * 26.0 + 1.7)) * major * reach;
  float core = exp(-r * r * 14.0);
  // (the bar: the bulge drawn out along one line, as the galaxy's is)
  vec2 b = vec2(p.x * 0.8 + p.y * 0.6, (p.y * 0.8 - p.x * 0.6) * 2.3);
  float bar = exp(-dot(b, b) * 26.0);
  float glow = exp(-r * 3.2);
  vec3 col = vec3(1.0, 0.8, 0.52) * (core * 0.5 + bar * 0.3)
    + vec3(0.36, 0.52, 1.0) * arms * 0.26
    + vec3(0.9, 0.86, 0.8) * arms * arms * 0.07
    + vec3(1.0, 0.36, 0.58) * knots * 0.3
    + vec3(0.42, 0.5, 0.95) * glow * 0.045;
  col *= 1.0 - 0.8 * lane * smoothstep(0.05, 0.22, r) * smoothstep(1.0, 0.5, r);
  // (and none in the lane out from the gate's front: the stars keep it clear too)
  vec3 q = vView - uGate;
  float along = dot(q, uLane);
  float keep = mix(1.0, smoothstep(uClear, uClear * 1.3, length(q - uLane * along)), smoothstep(0.0, uClear * 0.25, along));
  gl_FragColor = vec4(col * uGain * keep * smoothstep(1.0, 0.8, r) * smoothstep(uHole * 0.8, uHole * 1.25, r), 1.0);
  #include <colorspace_fragment>
}`;

// Hyperspace's colours, in linear light: the tunnel's dark, its cloud and
// its pale light; the crests of the cloud and what's in its hollows; the
// light at the far end and the glow round it; the starlight streaking down
// it; the field's edge where the ring's emitters hold it; the crackle run
// between them; and the emitters themselves (gateRing.js's nodes and the
// pylons' heads, over the bloom). Blue is the way in (the universe map's gate).
export const HYPERSPACE = Object.freeze({
  DEEP: [0.006, 0.01, 0.045],
  MID: [0.06, 0.14, 0.56],
  HOT: [0.18, 0.44, 0.98],
  CREST: [0.42, 0.62, 0.98],
  HOLLOW: [0.12, 0.08, 0.36],
  END: [0.82, 0.91, 1.0],
  END_GLOW: [0.18, 0.44, 0.98],
  STREAK: [0.18, 0.44, 0.98],
  EDGE_GLOW: [0.16, 0.4, 0.95],
  ARC: [0.48, 0.76, 1.28],
  NODE: [0.72, 1.0, 1.3],
});
// a set of them as a material's defines (HUE_DEEP …), any left out as hyperspace's own
export const hues = (set = HYPERSPACE) => Object.fromEntries(Object.keys(HYPERSPACE).map((k) => [`HUE_${k}`, `vec3(${(set[k] ?? HYPERSPACE[k]).map((v) => v.toFixed(4)).join(', ')})`]));

// Hyperspace's mouth as a lensed wormhole is filmed: a black throat with a
// few far stars drawn out round it, a hair-thin photon ring (brighter on the
// side turning toward you), and faint dust shearing in from the rim. `r` runs
// 0 at the far end to 1 at the mouth's edge.
const TUNNEL = /* glsl */ `
vec3 gw_tunnel(vec2 p, float r, float t, float pulse) {
  float a = atan(p.y, p.x + 1e-6);
  float boost = max(pulse - 0.5, 0.0);
  vec3 col = HUE_DEEP * (0.15 + 0.85 * smoothstep(0.42, 0.75, r));
  // the far stars the throat's edge bends into short arcs, only a handful
  vec2 at = vec2(a * 14.3239, r * 70.0);
  vec2 cell = floor(at);
  vec2 f = fract(at) - 0.5;
  float star = smoothstep(0.992, 0.999, gw_hash(cell)) * exp(-f.x * f.x * 7.0 - f.y * f.y * 40.0);
  col += mix(HUE_STREAK, HUE_END, gw_hash(cell + 7.3)) * star * smoothstep(0.16, 0.3, r) * (1.0 - smoothstep(0.46, 0.52, r)) * 0.55;
  // two sheets of dust spiralling in, sheared against each other
  float a1 = a + r * 4.2 + t * 0.11;
  float a2 = a - r * 2.6 - t * 0.07;
  float n1 = gw_fbm3(vec3(cos(a1) * 1.9, sin(a1) * 1.9, r * 6.5 + t * 0.32));
  float n2 = gw_fbm3(vec3(cos(a2) * 3.4, sin(a2) * 3.4, r * 11.0 + t * 0.47) + 3.7);
  float gap = gw_fbm3(vec3(cos(a1) * 2.7, sin(a1) * 2.7, r * 3.0) + 9.1);
  float thread = pow(1.0 - abs(2.0 * n1 - 1.0), 6.0) + 0.7 * pow(1.0 - abs(2.0 * n2 - 1.0), 8.0);
  thread *= 1.0 - smoothstep(0.42, 0.62, gap);
  float disc = smoothstep(0.56, 0.68, r) * (1.0 - smoothstep(0.86, 0.99, r));
  col += HUE_MID * disc * smoothstep(0.3, 0.8, n1) * 0.22;
  col += mix(HUE_HOT, HUE_CREST, smoothstep(0.55, 0.9, n2)) * thread * disc * mix(0.32, 0.18, smoothstep(0.6, 0.95, r));
  col = mix(col, HUE_HOLLOW, disc * smoothstep(0.55, 0.75, gap) * 0.5);
  // the photon ring, and a fainter lensed glow about it that leaves the throat black
  float r0 = 0.56 + 0.012 * sin(a * 2.0 - t * 0.4);
  float x = (r - r0) / 0.022;
  float ring = exp(-x * x);
  float beam = 0.55 + 0.45 * cos(a - 0.6 - uSpin);
  col += HUE_CREST * ring * beam * 1.15;
  col += HUE_END * ring * beam * beam * beam * 0.5;
  col += HUE_HOT * exp(-abs(r - r0) * 14.0) * 0.22 * smoothstep(0.44, 0.54, r) * (0.6 + 0.4 * beam);
  // and it flares only as it surges, or a ship comes through
  float flare = smoothstep(0.4, 1.6, boost) + smoothstep(0.05, 0.6, uSurge);
  col += (HUE_END_GLOW * exp(-r * r * 4.0) * 0.7 + HUE_END * exp(-r * r * 30.0) * 0.45 + HUE_CREST * ring * 0.8) * flare;
  return col;
}`;

// The mouth itself, the field the ring holds: a round sheet, solid, so what
// is behind it is behind it. It is a window on a tunnel: each point of it is
// drawn by where a line of sight through it meets the tunnel's wall, so the
// far end stands behind the sheet, off its middle, and the near wall slides
// across the far one as it moves. uEye: where the tunnel is seen from, in
// the sheet's own space (its plane is y = 0, its radius 1): how far off, and
// how far to one side (gateway.js sets that by where the camera stands round
// the gate). The sheet is cut a little wider than the ring's inner rim
// (EDGE), so its edge is behind the hull, and is lit there, where the
// emitters hold it. uSpin: how far the whole tunnel has turned on its own
// line (the gate to the galaxy spins; the gate home, at 0, does not).
// uSurge: 0 … 1, the gate surging, its edge charged. A pulse over the
// breath's (a surge, its end, a ship dropping out) flashes it white.
export const MOUTH_EDGE = 1.07;
export const MOUTH_VERT = /* glsl */ `
uniform vec3 uEye;
varying vec3 vP;
varying vec3 vD;
void main() {
  vP = position;
  vD = position - uEye;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
export const MOUTH_FRAG = /* glsl */ `
uniform float uT;
uniform float uPulse;
uniform float uSpin;
uniform float uSurge;
uniform vec3 uEye;
varying vec3 vP;
varying vec3 vD;
${NOISE}
${TUNNEL}
void main() {
  vec2 p = vP.xz;
  float rr = length(p);
  if (rr > EDGE) discard;
  // along the line of sight, into the tunnel (whichever side it is seen from): where it meets the wall
  vec3 d = normalize(vD);
  vec2 q = d.xz;
  float A = dot(q, q);
  float B = dot(p, q);
  float C = dot(p, p) - EDGE * EDGE;
  float s = A > 1e-7 ? (-B + sqrt(max(B * B - A * C, 0.0))) / A : 1e5;
  float depth = s * max(abs(d.y), 1e-4);
  vec2 hit = p + q * min(s, 1e5);
  // (how deep reads as how far in toward the middle: seen square on from anywhere, the tunnel fills the sheet the same)
  float r = 1.0 / (1.0 + depth / (EDGE * max(length(uEye), 0.6)));
  vec2 at = hit / max(length(hit), 1e-5) * r;
  float cs = cos(uSpin), sn = sin(uSpin);
  vec3 col = gw_tunnel(vec2(cs * at.x - sn * at.y, sn * at.x + cs * at.y), r, uT, uPulse);
  // its edge lit where the emitters hold it, the more as it surges, with a gentle filmic shoulder
  float boost = max(uPulse - 0.5, 0.0);
  float rim = smoothstep(0.86, 1.02, rr);
  col += HUE_EDGE_GLOW * rim * rim * (0.22 + 0.1 * boost + 0.75 * uSurge);
  col = 1.12 * (1.0 - exp(-col * 0.95));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

// And the crackle, on a sheet that faces the camera with it, a hair nearer:
// smooth continuous flowing plasma ionization between the ring's emitter nodes
// and a soft atmospheric containment glow along the emitter ring.
export const CRACKLE_FRAG = /* glsl */ `
uniform float uT;
uniform float uPulse;
uniform float uReach;
uniform float uSurge;
varying vec2 vUv;
${NOISE}
const float TAU = 6.2831853;
float gw_plasma(float r, float u, float a, float phase, float w, float t) {
  float bow = sin(3.14159265 * u);
  vec2 ring = vec2(cos(a), sin(a));
  float flow = gw_noise(ring * 4.5 + vec2(t * 0.9, -t * 0.65) + phase) - 0.5;
  float ripple = gw_noise(ring * 11.0 - vec2(t * 1.4, t * 1.1) + phase * 2.1) - 0.5;
  float at = NODE_AT - bow * (0.042 + 0.025 * sin(t * 1.8 + phase)) + (flow * 0.065 + ripple * 0.028) * bow;
  float x = (r - at) / w;
  return exp(-x * x) + 0.1 * exp(-abs(r - at) * 60.0);
}
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * uReach;
  float r = length(p);
  if (r > 1.02 || r < 0.7) discard;
  float a = atan(p.y, p.x);
  float f = fract(a / TAU) * NODES;
  float seg = floor(f);
  float u = f - seg;
  // two continuous counter-flowing plasma streams along the emitter ring
  float w = 0.004 + 0.004 * uSurge;
  float waveA = 0.45 + 0.55 * sin(uT * 2.3 + a * 3.0 + gw_noise(vec2(a * 2.0, uT * 0.6)) * 2.0);
  float waveB = 0.45 + 0.55 * sin(-uT * 1.9 + a * 5.0 + 1.7);
  float plasma = (0.35 + 0.65 * uSurge) * (waveA * gw_plasma(r, u, a, 1.3, w, uT) + 0.75 * waveB * gw_plasma(r, u, a, 4.7, w * 1.3, -uT * 0.85));
  // soft node halos at each emitter
  float k = floor(f + 0.5);
  float na = k / NODES * TAU;
  float nd = length(p - vec2(cos(na), sin(na)) * NODE_AT);
  float nodes = exp(-nd * nd * 240.0) * 0.52 + exp(-nd * 16.0) * 0.22;
  // soft atmospheric containment glow along the emitter ring
  float contain = exp(-(r - 0.97) * (r - 0.97) * 225.0) * 0.14 + exp(-(r - 0.92) * (r - 0.92) * 36.0) * 0.05;
  float charge = 0.9 + 0.18 * max(uPulse - 0.5, 0.0) + 1.15 * uSurge;
  vec3 col = HUE_ARC * (plasma * 0.9 + contain + nodes * 0.85) * charge;
  gl_FragColor = vec4(col * smoothstep(0.7, 0.8, r) * smoothstep(1.02, 0.97, r), 1.0);
  #include <colorspace_fragment>
}`;
