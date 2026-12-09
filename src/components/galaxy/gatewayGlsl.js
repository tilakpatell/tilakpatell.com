// The hyperspace gate's shaders (gateway.js draws with them): the little
// galaxy's stars and the gas between them, and the gate's mouth, a sheet of
// hyperspace you look down into its tunnel through, with the glare it throws.
// Each that reads noise wants an OCTAVES define (how many layers of it: the
// material's `defines`, fewer on a small device), and the mouth's and its
// light's want their colours as defines too (hues(): HYPERSPACE's blue on the
// universe map, Home's gold on the gate home, homeGateDraw.js).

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
// light at the far end and the glow round it; the fire on the mouth's edge;
// and round it the rim and arcs, the corona, the starlight falling in and
// the lens's streak. Blue is the way in (the universe map's gate).
export const HYPERSPACE = Object.freeze({
  DEEP: [0.003, 0.01, 0.06],
  MID: [0.05, 0.25, 0.95],
  HOT: [0.6, 0.84, 1.0],
  CREST: [0.32, 0.6, 1.25],
  HOLLOW: [0.1, 0.04, 0.3],
  END: [0.95, 0.98, 1.0],
  END_GLOW: [0.22, 0.5, 1.0],
  FIRE: [0.3, 0.62, 1.5],
  RIM: [0.7, 0.9, 1.5],
  CORONA: [0.2, 0.46, 1.0],
  FALL: [0.7, 0.86, 1.3],
  STREAK: [0.42, 0.66, 1.0],
});
// a set of them as a material's defines (HUE_DEEP …), any left out as hyperspace's own
export const hues = (set = HYPERSPACE) => Object.fromEntries(Object.keys(HYPERSPACE).map((k) => [`HUE_${k}`, `vec3(${(set[k] ?? HYPERSPACE[k]).map((v) => v.toFixed(4)).join(', ')})`]));

// Hyperspace, down its tunnel. `r` runs 0 at the far end to 1 at the mouth's
// edge; depth runs away to nothing at the middle, so a streak crossing the
// wall at an even pace crowds in on it.
const TUNNEL = /* glsl */ `
vec3 gw_tunnel(vec2 p, float r, float t, float pulse) {
  float a = atan(p.y, p.x);
  float z = 0.5 / (r + 0.08);
  // the wall, wound as it goes: big mottled cloud, and thin wisps drawn out down it
  float az = a + z * 0.42 + t * 0.04;
  vec2 ring = vec2(cos(az), sin(az));
  float n = gw_fbm3(vec3(ring * 2.3, z * 1.5 - t * 0.5));
  float n2 = gw_fbm3(vec3(ring * 9.0, z * 1.1 - t * 0.85) + 3.7);
  float cloud = smoothstep(0.3, 0.68, n);
  float wisp = smoothstep(0.5, 0.78, n2);
  // starlight running away down it: thin lanes of streaks, each at its own pace and its own brightness
  float u = (a / 6.2831853 + 0.5) * 220.0;
  float lane = floor(u);
  float h = gw_hash1(lane);
  float s = fract(z * (0.5 + h * 0.9) - t * (0.3 + h * 0.55) + h * 9.0);
  float thin = smoothstep(0.42, 0.05, abs(fract(u) - 0.5));
  float streak = smoothstep(0.0, 0.03, s) * smoothstep(0.22 + h * 0.4, 0.03, s) * step(0.66, gw_hash1(lane + 7.3)) * thin * (0.35 + gw_hash1(lane + 2.1));
  vec3 deep = HUE_DEEP;
  vec3 mid = HUE_MID;
  vec3 hot = HUE_HOT;
  vec3 col = mix(deep, mid, cloud * cloud) + hot * wisp * (0.06 + 0.6 * cloud);
  // the cloud's crests lit pale, another colour in its hollows, and rings of light running out along it
  col += HUE_CREST * smoothstep(0.58, 0.82, n) * 0.55;
  col += HUE_HOLLOW * (1.0 - cloud) * smoothstep(0.25, 0.9, r) * 0.2;
  col += mid * pow(0.5 + 0.5 * sin(z * 7.0 + t * 2.6 + n * 5.0), 14.0) * 0.35;
  // down the tunnel the wall is further off and dimmer, till the light at the end
  col *= 0.3 + 0.7 * smoothstep(0.08, 1.0, r);
  col += hot * streak * (0.45 + 1.5 * r);
  col += HUE_END * exp(-r * r * 150.0) * (1.25 + pulse * 0.6);
  col += HUE_END_GLOW * exp(-r * r * 12.0) * (0.3 + pulse * 0.1);
  return col;
}`;

// The mouth itself: a round sheet, solid, so what is behind it is behind it.
// It is a window on a tunnel: each point of it is drawn by where a line of
// sight through it meets the tunnel's wall, so the far end stands behind the
// sheet, off its middle, and the near wall slides across the far one as it
// moves. uEye: where the tunnel is seen from, in the sheet's own space (its
// plane is y = 0, its radius 1): how far off, and how far to one side
// (gateway.js sets that by where the camera stands round the gate). The
// sheet is cut a little wider than its radius (EDGE) and its edge flickers,
// where the field gives out. uSpin: how far the whole tunnel has turned on
// its own line (the gate to the galaxy spins; the gate home, at 0, does not).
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
uniform vec3 uEye;
varying vec3 vP;
varying vec3 vD;
${NOISE}
${TUNNEL}
void main() {
  vec2 p = vP.xz;
  float rr = length(p);
  float a0 = atan(p.y, p.x);
  float torn = EDGE - (EDGE - 1.0) * 0.3 * gw_fbm(vec2(cos(a0), sin(a0)) * 9.0 + vec2(uT * 0.6, -uT * 0.4));
  if (rr > torn) discard;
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
  // its edge on fire
  col += HUE_FIRE * pow(smoothstep(torn - 0.11, torn, rr), 2.5) * (1.0 + uPulse * 0.4);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

// And the light round it, on a sheet that faces the camera with it: a hot
// rim where the mouth's edge burns, arcs crawling round it, a corona torn
// into rays, the stars near it drawn out into lines toward it, and a long
// thin streak across it as a lens draws one. uReach: this quad's half-width
// in mouth radii. uSurge: 0 … 1, the gate surging (its arcs come thick and
// bright; the gate home never surges).
export const CORONA_FRAG = /* glsl */ `
uniform float uT;
uniform float uPulse;
uniform float uReach;
uniform float uSurge;
varying vec2 vUv;
${NOISE}
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * uReach / EDGE;
  float r = length(p);
  float a = atan(p.y, p.x);
  float out_ = max(r - 1.0, 0.0);
  vec2 ring = vec2(cos(a), sin(a));
  float tear = gw_fbm(ring * 3.0 + vec2(uT * 0.12, -uT * 0.07));
  float rays = gw_fbm(ring * 9.0 + vec2(-uT * 0.05, uT * 0.09));
  // the rim: a thin line of fire on the edge, flickering round it
  float rim = exp(-pow((r - 1.0) * 60.0, 2.0)) * (0.8 + 0.9 * tear);
  // arcs: thin bright threads that wander just off the edge, there and gone
  float wander = gw_fbm(ring * 11.0 + vec2(uT * 0.9, uT * 0.4)) - 0.5;
  float arc = exp(-pow((r - 1.04 - wander * 0.13 * (1.0 + uSurge)) * 120.0, 2.0)) * smoothstep(0.44 - uSurge * 0.2, 0.6 - uSurge * 0.2, gw_fbm(ring * 2.2 + vec2(-uT * 0.5, uT * 0.33))) * (1.0 + uSurge * 1.5);
  float corona = exp(-out_ * (6.5 - 3.0 * tear - uSurge * 1.5)) * (0.16 + 0.42 * rays) * step(1.0, r);
  float veil = exp(-out_ * 1.7) * 0.05;
  // starlight falling in: thin lines running toward the mouth, longer and quicker the nearer
  float u = (a / 6.2831853 + 0.5) * 300.0;
  float lane = floor(u);
  float h = gw_hash1(lane);
  float fall = fract(0.9 / (out_ + 0.3) * (0.4 + h * 0.5) + uT * (0.1 + h * 0.16) + h * 7.0);
  float line = smoothstep(0.5, 0.0, abs(fract(u) - 0.5)) * smoothstep(0.0, 0.04, fall) * smoothstep(0.55, 0.04, fall) * step(0.8, gw_hash1(lane + 3.3)) * (0.4 + h);
  line *= smoothstep(0.03, 0.25, out_) * exp(-out_ * 1.2);
  float streak = exp(-abs(p.y) * 30.0) * exp(-abs(p.x) * 0.95) * 0.3 + exp(-abs(p.x) * 40.0) * exp(-abs(p.y) * 2.4) * 0.07;
  vec3 col = HUE_RIM * (rim + arc * 1.4) * (1.1 + uPulse * 0.5)
    + HUE_CORONA * (corona + veil) * (0.85 + uPulse * 0.3)
    + HUE_FALL * line * 0.9
    + HUE_STREAK * streak * (0.8 + uPulse * 0.3);
  gl_FragColor = vec4(col * smoothstep(uReach / EDGE, uReach / EDGE * 0.72, r), 1.0);
  #include <colorspace_fragment>
}`;
