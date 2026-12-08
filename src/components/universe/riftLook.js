// The rift, drawn: a tear in space, not a portal. A long ragged slash at a
// slant, white-hot along its lips, cyan in the light just off them and a
// violet haze past that, with arcs crawling off its edges and motes of light
// drawn in to it; inside, somewhere else: a dark gas swirling slowly and
// stars streaming out at you, a pale light far down it. It opens and closes
// as riftRules.js's riftPhase says (a seam run out, a flash, the yawn), the
// set pieces handing the phase in each frame. Its node twin is
// riftLookNodes.js, the same sums.
//
// The quad it is drawn on is RIFT_QUAD of its radius each way (the mesh is
// scaled to its diameter, as every set piece's is), so the haze has room
// past the tear and fades out before the quad's edge.
//
// RIFT_LOOK → its shape's numbers, shared with the twin
// RIFT_QUAD → the quad's side, in the rift's diameters
// RIFT_FRAG → the fragment shader (premultiplied: the tear's inside covers what is behind it, its light adds)
// riftUniforms() → { uT, uSeam, uWidth, uFlash, uSeed }, fresh

export const RIFT_QUAD = 1.6;
export const RIFT_LOOK = Object.freeze({
  len: 0.92, // its half length, in its radii
  wide: 0.3, // its half width at the middle, open
  tilt: 0.62, // radians off upright, give or take a quarter by its seed
});

const glsl = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);

export const riftUniforms = () => ({ uT: { value: 0 }, uSeam: { value: 0 }, uWidth: { value: 0 }, uFlash: { value: 0 }, uSeed: { value: 0.5 } });

export const RIFT_FRAG = /* glsl */ `
uniform float uT;
uniform float uSeam;
uniform float uWidth;
uniform float uFlash;
uniform float uSeed;
varying vec2 vUv;
float riftHash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float riftNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(riftHash(i), riftHash(i + vec2(1.0, 0.0)), f.x), mix(riftHash(i + vec2(0.0, 1.0)), riftHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float riftFbm(vec2 p) {
  return riftNoise(p) * 0.5 + riftNoise(p * 2.03 + 5.1) * 0.3 + riftNoise(p * 4.1 + 1.7) * 0.2;
}
void main() {
  vec2 p = (vUv * 2.0 - 1.0) * ${glsl(RIFT_QUAD)}; // (in its radii)
  float t = uT;
  float tilt = ${glsl(RIFT_LOOK.tilt)} + (uSeed - 0.5) * 0.5;
  float cs = cos(tilt);
  float sn = sin(tilt);
  vec2 q = vec2(cs * p.x - sn * p.y, sn * p.x + cs * p.y); // (along it: q.y; across: q.x)
  float halfLen = ${glsl(RIFT_LOOK.len)} * max(uSeam, 0.001);
  float y = q.y / halfLen;
  float along = clamp(1.0 - y * y, 0.0, 1.0);
  // its crack wanders, as a tear's does, and its two lips are ragged each its own way, breathing
  float bend = (riftNoise(vec2(q.y * 2.3 + uSeed * 17.0, 0.5)) - 0.5) * 0.16 + sin(q.y * 3.1 + uSeed * 9.0) * 0.035;
  float x = q.x - bend * along;
  // (each lip its own: the two blended across the seam, so no line shows past its ends)
  float right = smoothstep(-0.03, 0.03, x);
  float rag = mix(riftFbm(vec2(q.y * 6.0 - 9.0 + uSeed * 31.0, t * 0.35 - 4.0)), riftFbm(vec2(q.y * 6.0 + 9.0 + uSeed * 31.0, t * 0.35 + 4.0)), right);
  float chip = abs(mix(riftNoise(vec2(q.y * 24.0 - 5.0, t * 0.6)), riftNoise(vec2(q.y * 24.0 + 5.0, t * 0.6)), right) * 2.0 - 1.0); // (its torn edge, in little teeth)
  float lip = ${glsl(RIFT_LOOK.wide)} * uWidth * pow(along, 0.6) * (0.66 + 0.5 * rag + 0.22 * chip) * (1.0 + 0.04 * sin(t * 1.7 + q.y * 2.0));
  float d = abs(x) - lip; // (past its lip; under 0, inside it)
  float past = max(abs(q.y) - halfLen, 0.0);
  float out1 = length(vec2(max(d, 0.0), past)); // how far outside it
  float inn = max(-d, 0.0) * step(past, 0.0); // how deep inside it
  float shown = smoothstep(0.0, 0.08, uSeam);
  // (out to the quad's edge, round, so no corner of it shows)
  float fade = 1.0 - smoothstep(${glsl(RIFT_QUAD * 0.62)}, ${glsl(RIFT_QUAD)}, length(p));

  // its lips: white-hot, the light off them cyan, and a violet haze past that
  float hot = exp(-out1 * 70.0);
  float near = exp(-out1 * 15.0);
  float haze = exp(-out1 * 4.2);
  vec3 col = vec3(2.4, 2.25, 2.9) * hot * 1.3 + vec3(0.3, 1.0, 1.8) * near * 0.75 + vec3(0.5, 0.16, 1.15) * haze * 0.45;
  col += vec3(0.42, 0.12, 0.85) * exp(-length(p) * 2.3) * 0.3; // (the glow round the whole of it)

  // arcs crawling off its edges, flickering
  float ridgeL = 1.0 - abs(riftFbm(vec2(q.y * 5.5 - 3.0 + uSeed * 7.0, out1 * 3.2 - t * 0.9)) * 2.0 - 1.0);
  float ridgeR = 1.0 - abs(riftFbm(vec2(q.y * 5.5 + 3.0 + uSeed * 7.0, out1 * 3.2 - t * 0.9)) * 2.0 - 1.0);
  float flick = 0.3 + 0.7 * riftNoise(vec2(floor(q.y * 4.0), t * 5.0));
  col += vec3(0.75, 1.3, 2.4) * pow(mix(ridgeL, ridgeR, right), 20.0) * exp(-out1 * 7.5) * flick * 1.6 * step(0.0, d);

  // motes of light drawn in to it
  vec2 g = vec2(q.y * 15.0, (out1 + t * 0.16) * 11.0);
  vec2 gf = fract(g) - 0.5;
  float mote = step(0.84, riftHash(floor(g) + uSeed * 7.0)) * exp(-dot(gf, gf) * 42.0) * (1.0 - smoothstep(0.18, 0.6, out1)) * smoothstep(0.0, 0.05, out1);
  col += vec3(0.8, 1.05, 1.6) * mote * 0.9;
  col *= shown;

  // inside: somewhere else, dark gas turning and stars streaming out of it
  float open = clamp(uWidth, 0.0, 1.0);
  float inside = smoothstep(0.0, 0.025, inn) * open;
  vec2 v = vec2(q.x * 2.6, q.y);
  float vr = length(v);
  float va = atan(v.y, v.x);
  float sw = t * 0.18;
  vec2 turned = vec2(cos(sw) * v.x - sin(sw) * v.y, sin(sw) * v.x + cos(sw) * v.y);
  float gas = riftFbm(turned * 2.6 + uSeed * 5.0);
  vec3 deep = vec3(0.008, 0.005, 0.026) + mix(vec3(0.02, 0.28, 0.36), vec3(0.42, 0.06, 0.34), smoothstep(0.4, 0.68, gas)) * gas * gas * 0.9;
  vec2 sg = vec2(va * 7.0, log(vr + 0.05) * 5.0 - t * 1.1);
  vec2 sf = fract(sg) - 0.5;
  float streak = step(0.78, riftHash(floor(sg) + 3.0)) * exp(-(sf.x * sf.x * 90.0 + sf.y * sf.y * 5.0)) * smoothstep(0.02, 0.5, vr);
  deep += vec3(0.85, 0.95, 1.4) * streak * 1.5;
  deep += vec3(0.75, 0.85, 1.4) * exp(-vr * 4.0) * 0.85; // (a pale light, far down it)
  deep += vec3(1.2, 0.22, 0.85) * exp(-inn * 22.0) * 0.9; // (its lips' light, on the inside)

  // the flash as it tears (and the spark as it goes)
  col += vec3(2.0, 1.75, 2.8) * uFlash * (exp(-length(p) * 4.0) * 0.9 + exp(-abs(x) * 30.0) * along * 1.4);

  float a = inside * 0.97 * fade;
  vec3 rgb = (col * (1.0 - inside) + deep * inside) * fade;
  if (max(max(rgb.r, rgb.g), rgb.b) < 0.003 && a < 0.003) discard;
  gl_FragColor = vec4(rgb, a);
}`;
